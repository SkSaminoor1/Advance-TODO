from datetime import timedelta
from django.test import TestCase
from django.contrib.auth.models import User
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework import status

from todos.models import Todo, Organization, UserProfile, OrganizationInvitation


class MultiTenancyTodoAPITestCase(TestCase):
    def setUp(self):
        self.client = APIClient()

        # 1. Register an Organization Owner (admin@acmeworks.com)
        self.owner = User.objects.create_user(
            username='acme_admin',
            email='admin@acmeworks.com',
            password='password123',
            first_name='Admin',
            last_name='User'
        )
        self.org = Organization.objects.create(
            name='Acme Corp',
            domain='acmeworks.com',
            owner=self.owner
        )
        self.owner_profile = self.owner.profile
        self.owner_profile.account_type = 'ORGANIZATION'
        self.owner_profile.organization = self.org
        self.owner_profile.role = 'OWNER'
        self.owner_profile.can_supervise = True
        self.owner_profile.save()

        # 2. Register an Organization Supervisor
        self.supervisor = User.objects.create_user(
            username='acme_sup',
            email='supervisor@acmeworks.com',
            password='password123'
        )
        self.sup_profile = self.supervisor.profile
        self.sup_profile.account_type = 'ORGANIZATION'
        self.sup_profile.organization = self.org
        self.sup_profile.role = 'SUPERVISOR'
        self.sup_profile.can_supervise = True
        self.sup_profile.save()

        # 3. Register an Organization Employee
        self.employee = User.objects.create_user(
            username='acme_emp',
            email='employee@acmeworks.com',
            password='password123'
        )
        self.emp_profile = self.employee.profile
        self.emp_profile.account_type = 'ORGANIZATION'
        self.emp_profile.organization = self.org
        self.emp_profile.role = 'EMPLOYEE'
        self.emp_profile.can_supervise = False
        self.emp_profile.save()

        # 4. Register a Personal User (Completely isolated)
        self.personal_user = User.objects.create_user(
            username='personal_john',
            email='john@gmail.com',
            password='password123'
        )
        self.pers_profile = self.personal_user.profile
        self.pers_profile.account_type = 'PERSONAL'
        self.pers_profile.organization = None
        self.pers_profile.save()

        # Create tasks
        now = timezone.now()
        self.emp_task = Todo.objects.create(
            user=self.employee,
            organization=self.org,
            title='Employee Internal Task',
            deadline=now + timedelta(hours=2),
            priority='High'
        )

        self.owner_task = Todo.objects.create(
            user=self.owner,
            organization=self.org,
            title='Executive Strategy Task',
            deadline=now + timedelta(hours=4),
            priority='Medium'
        )

        self.personal_task = Todo.objects.create(
            user=self.personal_user,
            organization=None,
            title='Personal Private Groceries',
            deadline=now + timedelta(hours=1),
            priority='Low'
        )

    def test_personal_registration(self):
        """Test default personal account registration."""
        resp = self.client.post('/api/auth/register/', {
            'username': 'new_individual',
            'email': 'indi@example.com',
            'password': 'securepassword123',
            'account_type': 'PERSONAL'
        }, format='json')
        self.assertEqual(resp.status_code, status.HTTP_201_CREATED)
        self.assertEqual(resp.data['user']['profile']['account_type'], 'PERSONAL')
        self.assertIsNone(resp.data['user']['profile']['organization'])

    def test_organization_registration(self):
        """Test registering as an organization owner."""
        resp = self.client.post('/api/auth/register/', {
            'username': 'tech_lead',
            'email': 'lead@techcorp.io',
            'password': 'securepassword123',
            'account_type': 'ORGANIZATION',
            'org_name': 'TechCorp Systems',
            'org_domain': 'techcorp.io'
        }, format='json')
        self.assertEqual(resp.status_code, status.HTTP_201_CREATED)
        profile = resp.data['user']['profile']
        self.assertEqual(profile['account_type'], 'ORGANIZATION')
        self.assertEqual(profile['role'], 'OWNER')
        self.assertTrue(profile['can_supervise'])
        self.assertEqual(profile['organization']['name'], 'TechCorp Systems')
        self.assertEqual(profile['organization']['domain'], 'techcorp.io')

    def test_personal_task_isolation(self):
        """Ensure personal users only see their own tasks and cannot access org tasks."""
        login_resp = self.client.post('/api/auth/login/', {
            'username': 'personal_john',
            'password': 'password123'
        }, format='json')
        self.client.credentials(HTTP_AUTHORIZATION='Token ' + login_resp.data['token'])

        resp = self.client.get('/api/todos/')
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertEqual(len(resp.data), 1)
        self.assertEqual(resp.data[0]['title'], 'Personal Private Groceries')

        # Personal user cannot view org employee task
        forbidden_resp = self.client.get(f'/api/todos/{self.emp_task.id}/')
        self.assertEqual(forbidden_resp.status_code, status.HTTP_404_NOT_FOUND)

    def test_employee_visibility_isolation(self):
        """Employee can only see their own tasks in the org."""
        login_resp = self.client.post('/api/auth/login/', {
            'username': 'acme_emp',
            'password': 'password123'
        }, format='json')
        self.client.credentials(HTTP_AUTHORIZATION='Token ' + login_resp.data['token'])

        resp = self.client.get('/api/todos/')
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertEqual(len(resp.data), 1)
        self.assertEqual(resp.data[0]['title'], 'Employee Internal Task')

        # Cannot see owner's task
        resp_owner_task = self.client.get(f'/api/todos/{self.owner_task.id}/')
        self.assertEqual(resp_owner_task.status_code, status.HTTP_404_NOT_FOUND)

    def test_supervisor_folder_workspace_view(self):
        """Supervisor can inspect employee workspace using ?employee_id=<id>."""
        login_resp = self.client.post('/api/auth/login/', {
            'username': 'acme_sup',
            'password': 'password123'
        }, format='json')
        self.client.credentials(HTTP_AUTHORIZATION='Token ' + login_resp.data['token'])

        # Inspect employee folder
        resp = self.client.get(f'/api/todos/?employee_id={self.employee.id}')
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertEqual(len(resp.data), 1)
        self.assertEqual(resp.data[0]['title'], 'Employee Internal Task')

        # Supervisor can view non-owner tasks in org (OWNER tasks are hidden)
        all_resp = self.client.get('/api/todos/?view=all')
        self.assertEqual(all_resp.status_code, status.HTTP_200_OK)
        titles = [t['title'] for t in all_resp.data]
        self.assertIn('Employee Internal Task', titles)
        self.assertNotIn('Executive Strategy Task', titles)
        self.assertNotIn('Personal Private Groceries', titles) # Personal user is never included!

        # Supervisor cannot see OWNER in organization members list
        members_resp = self.client.get('/api/organization/members/')
        self.assertEqual(members_resp.status_code, status.HTTP_200_OK)
        member_roles = [m['role'] for m in members_resp.data]
        self.assertNotIn('OWNER', member_roles)

        # Supervisor cannot toggle or PATCH is_completed on employee's task (403 Forbidden)
        toggle_resp = self.client.post(f'/api/todos/{self.emp_task.id}/toggle/')
        self.assertEqual(toggle_resp.status_code, status.HTTP_403_FORBIDDEN)

        patch_resp = self.client.patch(f'/api/todos/{self.emp_task.id}/', {'is_completed': True}, format='json')
        self.assertEqual(patch_resp.status_code, status.HTTP_403_FORBIDDEN)

        # Owner CAN see all members and toggle employee's task
        self.client.force_authenticate(user=self.owner)
        owner_members = self.client.get('/api/organization/members/')
        self.assertIn('OWNER', [m['role'] for m in owner_members.data])
        owner_toggle = self.client.post(f'/api/todos/{self.emp_task.id}/toggle/')
        self.assertEqual(owner_toggle.status_code, status.HTTP_200_OK)
        self.assertTrue(owner_toggle.data['is_completed'])

    def test_employee_invite_and_onboarding_flow(self):
        """Admin invites employee, domain checked, employee signs up via token."""
        # 1. Admin logs in
        login_resp = self.client.post('/api/auth/login/', {
            'username': 'acme_admin',
            'password': 'password123'
        }, format='json')
        self.client.credentials(HTTP_AUTHORIZATION='Token ' + login_resp.data['token'])

        # Domain mismatch error check
        fail_invite = self.client.post('/api/organization/invite/', {
            'email': 'hacker@otherdomain.com'
        }, format='json')
        self.assertEqual(fail_invite.status_code, status.HTTP_400_BAD_REQUEST)

        # Valid domain invite
        invite_resp = self.client.post('/api/organization/invite/', {
            'email': 'newhire@acmeworks.com',
            'role': 'EMPLOYEE'
        }, format='json')
        self.assertEqual(invite_resp.status_code, status.HTTP_201_CREATED)
        token = invite_resp.data['invite_token']

        # 2. Public lookup for onboarding screen
        self.client.credentials() # Logout
        info_resp = self.client.get(f'/api/organization/invite-info/?token={token}')
        self.assertEqual(info_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(info_resp.data['organization_name'], 'Acme Corp')
        self.assertEqual(info_resp.data['email'], 'newhire@acmeworks.com')

        # 3. Employee activates account
        accept_resp = self.client.post('/api/organization/accept-invite/', {
            'token': token,
            'username': 'newhire_dev',
            'password': 'hirepassword123',
            'first_name': 'New',
            'last_name': 'Hire'
        }, format='json')
        self.assertEqual(accept_resp.status_code, status.HTTP_201_CREATED)
        self.assertIn('token', accept_resp.data)
        user_data = accept_resp.data['user']
        self.assertEqual(user_data['username'], 'newhire_dev')
        self.assertEqual(user_data['email'], 'newhire@acmeworks.com')
        self.assertEqual(user_data['profile']['organization']['name'], 'Acme Corp')
        self.assertEqual(user_data['profile']['role'], 'EMPLOYEE')


    def test_email_settings_permissions_and_persistence(self):
        """Only Owner/Supervisor can GET/POST email settings; password is masked and preserved."""
        # Employee is forbidden
        self.client.force_authenticate(user=self.employee)
        emp_get = self.client.get('/api/organization/email-settings/')
        self.assertEqual(emp_get.status_code, status.HTTP_403_FORBIDDEN)

        # Personal user is forbidden
        self.client.force_authenticate(user=self.personal_user)
        pers_get = self.client.get('/api/organization/email-settings/')
        self.assertEqual(pers_get.status_code, status.HTTP_403_FORBIDDEN)

        # Supervisor gets pre-filled defaults before configuring
        self.client.force_authenticate(user=self.supervisor)
        sup_get = self.client.get('/api/organization/email-settings/')
        self.assertEqual(sup_get.status_code, status.HTTP_200_OK)
        self.assertFalse(sup_get.data['is_configured'])
        self.assertEqual(sup_get.data['sender_email'], 'supervisor@acmeworks.com')
        self.assertIn('Acme Corp', sup_get.data['display_name'])

        # Owner saves settings with 16-char password (with spaces)
        self.client.force_authenticate(user=self.owner)
        save_resp = self.client.post('/api/organization/email-settings/', {
            'sender_email': 'alerts@acmeworks.com',
            'app_password': 'abcd efgh ijkl mnop',
            'display_name': 'Acme BeforTym',
            'is_active': True,
        }, format='json')
        self.assertEqual(save_resp.status_code, status.HTTP_200_OK)
        self.assertTrue(save_resp.data['is_configured'])
        self.assertTrue(save_resp.data['has_app_password'])
        self.assertNotIn('abcdefghijklmnop', save_resp.data['masked_app_password'])
        self.assertTrue(save_resp.data['masked_app_password'].endswith('mnop'))

        # Updating without changing masked password preserves the stored password
        update_resp = self.client.post('/api/organization/email-settings/', {
            'sender_email': 'alerts@acmeworks.com',
            'app_password': save_resp.data['masked_app_password'],
            'display_name': 'Acme Alerts Updated',
            'is_active': False,
        }, format='json')
        self.assertEqual(update_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(update_resp.data['display_name'], 'Acme Alerts Updated')
        self.assertFalse(update_resp.data['is_active'])
        from .models import OrganizationEmailSettings
        stored = OrganizationEmailSettings.objects.get(organization=self.org)
        self.assertEqual(stored.app_password, 'abcdefghijklmnop')


    def test_proof_of_work_image_required_on_completion(self):
        """Tasks created with an image or requires_proof_image=True require proof on completion."""
        import io
        from PIL import Image
        from django.core.files.uploadedfile import SimpleUploadedFile

        self.client.force_authenticate(user=self.employee)

        # Creating a task with an image auto-sets requires_proof_image=True
        create_resp = self.client.post('/api/todos/', {
            'title': 'Inspect Server Rack',
            'deadline': (timezone.now() + timedelta(hours=3)).isoformat(),
            'priority': 'High',
            'image': 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
        }, format='json')
        self.assertEqual(create_resp.status_code, status.HTTP_201_CREATED)
        self.assertTrue(create_resp.data['requires_proof_image'])
        task_id = create_resp.data['id']

        # Completing without proof via PATCH fails with 400
        patch_fail = self.client.patch(f'/api/todos/{task_id}/', {'is_completed': True}, format='json')
        self.assertEqual(patch_fail.status_code, status.HTTP_400_BAD_REQUEST)

        # Completing without proof via /toggle/ fails with 400
        toggle_fail = self.client.post(f'/api/todos/{task_id}/toggle/')
        self.assertEqual(toggle_fail.status_code, status.HTTP_400_BAD_REQUEST)

        # Completing WITH a valid multipart image succeeds
        img_io = io.BytesIO()
        Image.new('RGB', (10, 10), color='green').save(img_io, format='PNG')
        img_io.seek(0)
        proof_file = SimpleUploadedFile('proof.png', img_io.read(), content_type='image/png')

        toggle_ok = self.client.post(
            f'/api/todos/{task_id}/toggle/',
            {'completion_proof_image': proof_file},
            format='multipart',
        )
        self.assertEqual(toggle_ok.status_code, status.HTTP_200_OK)
        self.assertTrue(toggle_ok.data['is_completed'])
        self.assertTrue(bool(toggle_ok.data['completion_proof_image']))


    def test_organization_only_deadline_reminders_and_manual_nudge(self):
        """Automated reminders only target org High/Medium tasks due within 1h and reset on reopen/extend."""
        from unittest.mock import patch
        from todos.services.reminders import process_due_deadline_reminders

        # Create a due-in-45m personal task (must NEVER receive org reminders)
        personal_due = Todo.objects.create(
            user=self.personal_user,
            organization=None,
            title='Personal Due Soon',
            deadline=timezone.now() + timedelta(minutes=45),
            priority='High',
            is_completed=False,
        )
        # Create a due-in-45m org Low-priority task (must be skipped)
        org_low_due = Todo.objects.create(
            user=self.employee,
            organization=self.org,
            title='Org Low Priority Due',
            deadline=timezone.now() + timedelta(minutes=45),
            priority='Low',
            is_completed=False,
        )
        # Create a due-in-45m org High-priority task (must be reminded)
        org_high_due = Todo.objects.create(
            user=self.employee,
            organization=self.org,
            title='Org High Priority Due',
            deadline=timezone.now() + timedelta(minutes=45),
            priority='High',
            is_completed=False,
        )

        result = process_due_deadline_reminders(use_console_fallback=True)
        self.assertEqual(result['checked'], 1)
        self.assertEqual(result['sent'], 1)

        personal_due.refresh_from_db()
        org_low_due.refresh_from_db()
        org_high_due.refresh_from_db()
        self.assertFalse(personal_due.reminder_sent)
        self.assertFalse(org_low_due.reminder_sent)
        self.assertTrue(org_high_due.reminder_sent)
        self.assertIsNotNone(org_high_due.reminder_sent_at)

        # Extending deadline forward resets reminder_sent
        org_high_due.deadline = timezone.now() + timedelta(hours=4)
        org_high_due.save()
        org_high_due.refresh_from_db()
        self.assertFalse(org_high_due.reminder_sent)

        # Employee cannot call manual send-reminder
        self.client.force_authenticate(user=self.employee)
        emp_nudge = self.client.post(f'/api/todos/{org_high_due.id}/send-reminder/')
        self.assertEqual(emp_nudge.status_code, status.HTTP_403_FORBIDDEN)

        # Supervisor CAN call manual send-reminder
        self.client.force_authenticate(user=self.supervisor)
        with patch('todos.services.reminders.send_task_reminder_email', return_value=(True, 'Reminder sent!')) as mock_send:
            sup_nudge = self.client.post(f'/api/todos/{org_high_due.id}/send-reminder/')
            self.assertEqual(sup_nudge.status_code, status.HTTP_200_OK)
            mock_send.assert_called_once()


    def test_low_performance_warning_escalation_and_recovery(self):
        """Score < 25 triggers escalation (Employee->Supervisor, Supervisor->Admin) and resets on recovery >= 25."""
        from django.core import mail
        from django.test import override_settings
        from todos.models import OrganizationEmailSettings
        from todos.services.reminders import check_and_send_performance_warning
        from todos.utils.scoring import calculate_user_performance_score

        OrganizationEmailSettings.objects.create(
            organization=self.org,
            sender_email='alerts@acmeworks.com',
            app_password='abcdefghijklmnop',
            display_name='Acme Alerts',
            is_active=True,
        )

        # Create 6 late completed tasks for employee -> 75 - 60 = 15 (< 25)
        for i in range(6):
            Todo.objects.create(
                user=self.employee,
                organization=self.org,
                title=f'Late Emp Task {i}',
                deadline=timezone.now() - timedelta(hours=2),
                priority='High',
                is_completed=True,
                completed_at=timezone.now(),
            )
        self.assertEqual(calculate_user_performance_score(self.employee, organization=self.org), 15)

        with override_settings(EMAIL_BACKEND='django.core.mail.backends.locmem.EmailBackend'):
            # Bypass SMTP network by patching get_connection to locmem
            from unittest.mock import patch
            from django.core.mail import get_connection as real_get_connection

            def locmem_conn(*args, **kwargs):
                return real_get_connection(backend='django.core.mail.backends.locmem.EmailBackend')

            with patch('todos.services.reminders.get_connection', side_effect=locmem_conn):
                ok, _ = check_and_send_performance_warning(self.employee)
                self.assertTrue(ok)
                self.assertEqual(len(mail.outbox), 1)
                emp_msg = mail.outbox[0]
                self.assertIn('15/100', emp_msg.subject)
                self.assertEqual(emp_msg.to, ['employee@acmeworks.com'])
                self.assertEqual(emp_msg.reply_to, ['supervisor@acmeworks.com'])
                self.assertIn('Supervisor', emp_msg.from_email)

                self.employee.profile.refresh_from_db()
                self.assertTrue(self.employee.profile.low_performance_alert_sent)
                self.assertIsNotNone(self.employee.profile.last_performance_warning_at)

                # Anti-spam: second check does not send duplicate
                ok2, _ = check_and_send_performance_warning(self.employee)
                self.assertFalse(ok2)
                self.assertEqual(len(mail.outbox), 1)

                # Recovery: 2 early completions (+14 -> 29 >= 25) resets flag
                for j in range(2):
                    Todo.objects.create(
                        user=self.employee,
                        organization=self.org,
                        title=f'Early Recovery Task {j}',
                        deadline=timezone.now() + timedelta(hours=5),
                        priority='Medium',
                        is_completed=True,
                        completed_at=timezone.now(),
                    )
                self.assertEqual(calculate_user_performance_score(self.employee, organization=self.org), 29)
                check_and_send_performance_warning(self.employee)
                self.employee.profile.refresh_from_db()
                self.assertFalse(self.employee.profile.low_performance_alert_sent)

                # Supervisor < 25 -> escalated from Organization Admin (OWNER) (75 - 60 = 15)
                for i in range(6):
                    Todo.objects.create(
                        user=self.supervisor,
                        organization=self.org,
                        title=f'Late Sup Task {i}',
                        deadline=timezone.now() - timedelta(hours=2),
                        priority='High',
                        is_completed=True,
                        completed_at=timezone.now(),
                    )
                ok_sup, _ = check_and_send_performance_warning(self.supervisor)
                self.assertTrue(ok_sup)
                self.assertEqual(len(mail.outbox), 2)
                sup_msg = mail.outbox[1]
                self.assertEqual(sup_msg.to, ['supervisor@acmeworks.com'])
                self.assertEqual(sup_msg.reply_to, ['admin@acmeworks.com'])
                self.assertIn('Organization Admin', sup_msg.from_email)

    def test_login_with_username_and_registered_email(self):
        """Users can log in using either their username or registered email (case-insensitive)."""
        # Login with username
        resp_user = self.client.post('/api/auth/login/', {
            'username': 'personal_john',
            'password': 'password123',
        }, format='json')
        self.assertEqual(resp_user.status_code, status.HTTP_200_OK)
        self.assertIn('token', resp_user.data)

        # Login with registered email (mixed case)
        resp_email = self.client.post('/api/auth/login/', {
            'username': 'John@Gmail.com',
            'password': 'password123',
        }, format='json')
        self.assertEqual(resp_email.status_code, status.HTTP_200_OK)
        self.assertEqual(resp_email.data['user']['username'], 'personal_john')

        # Wrong password with email fails
        resp_bad = self.client.post('/api/auth/login/', {
            'username': 'john@gmail.com',
            'password': 'wrongpassword',
        }, format='json')
        self.assertEqual(resp_bad.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_register_duplicate_email_rejected(self):
        """Registering with an email already used by another user is rejected."""
        resp = self.client.post('/api/auth/register/', {
            'username': 'another_john',
            'email': 'JOHN@gmail.com',
            'password': 'password123',
            'account_type': 'PERSONAL',
        }, format='json')
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('email', resp.data)


    def test_admin_only_audit_log_and_lifecycle_persistence(self):
        """CREATED, COMPLETED, and DELETED logs persist after task deletion; only OWNER can view."""
        from todos.models import TaskAuditLog

        # 1. Supervisor creates a task assigned to Employee
        self.client.force_authenticate(user=self.supervisor)
        create_resp = self.client.post('/api/todos/', {
            'title': 'Audit Lifecycle Task',
            'deadline': (timezone.now() + timedelta(hours=3)).isoformat(),
            'priority': 'High',
            'assigned_user_id': self.employee.id,
        }, format='json')
        self.assertEqual(create_resp.status_code, status.HTTP_201_CREATED)
        task_id = create_resp.data['id']
        task_code = create_resp.data['task_code']
        self.assertTrue(task_code.startswith('TSK-'))
        self.assertEqual(create_resp.data['created_by'], self.supervisor.id)

        # 2. Employee completes the task
        self.client.force_authenticate(user=self.employee)
        toggle_resp = self.client.post(f'/api/todos/{task_id}/toggle/')
        self.assertEqual(toggle_resp.status_code, status.HTTP_200_OK)

        # 3. Supervisor deletes the task
        self.client.force_authenticate(user=self.supervisor)
        del_resp = self.client.delete(f'/api/todos/{task_id}/')
        self.assertEqual(del_resp.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(Todo.objects.filter(id=task_id).exists())

        # 4. Logs persist after deletion
        logs = TaskAuditLog.objects.filter(organization=self.org, task_id=task_id).order_by('id')
        self.assertEqual([l.action for l in logs], ['CREATED', 'COMPLETED', 'DELETED'])
        self.assertEqual(logs[0].performed_by_role, 'SUPERVISOR')
        self.assertEqual(logs[1].performed_by_role, 'EMPLOYEE')
        self.assertEqual(logs[2].performed_by_role, 'SUPERVISOR')
        self.assertIsNotNone(logs[2].task_completed_at)

        # 5. Strictly Admin-only: Supervisor, Employee, and Personal get 403
        self.client.force_authenticate(user=self.supervisor)
        self.assertEqual(self.client.get('/api/organization/audit-logs/').status_code, status.HTTP_403_FORBIDDEN)
        self.client.force_authenticate(user=self.employee)
        self.assertEqual(self.client.get('/api/organization/audit-logs/').status_code, status.HTTP_403_FORBIDDEN)
        self.client.force_authenticate(user=self.personal_user)
        self.assertEqual(self.client.get('/api/organization/audit-logs/').status_code, status.HTTP_403_FORBIDDEN)

        # 6. Admin (OWNER) gets 200 OK and filters work
        self.client.force_authenticate(user=self.owner)
        admin_resp = self.client.get(f'/api/organization/audit-logs/?action=DELETED&search={task_code}')
        self.assertEqual(admin_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(len(admin_resp.data), 1)
        self.assertEqual(admin_resp.data[0]['task_code'], task_code)
        self.assertEqual(admin_resp.data[0]['action'], 'DELETED')


    def test_in_app_notifications_assignment_reminder_and_read_isolation(self):
        """Task assignment & manual reminder create notifications; read endpoints are user-scoped."""
        from unittest.mock import patch
        from todos.models import Notification

        # 1. Creating a task for yourself does NOT create TASK_ASSIGNED notification
        self.client.force_authenticate(user=self.supervisor)
        self_task = self.client.post('/api/todos/', {
            'title': 'Self Task',
            'deadline': (timezone.now() + timedelta(hours=3)).isoformat(),
            'priority': 'Low',
        }, format='json')
        self.assertEqual(self_task.status_code, status.HTTP_201_CREATED)
        self.assertEqual(Notification.objects.filter(recipient=self.supervisor).count(), 0)

        # 2. Supervisor assigns a task to Employee -> creates TASK_ASSIGNED for Employee
        assigned_resp = self.client.post('/api/todos/', {
            'title': 'Prepare Release Notes',
            'deadline': (timezone.now() + timedelta(hours=4)).isoformat(),
            'priority': 'High',
            'assigned_user_id': self.employee.id,
        }, format='json')
        self.assertEqual(assigned_resp.status_code, status.HTTP_201_CREATED)
        assigned_task_id = assigned_resp.data['id']

        emp_notifs = Notification.objects.filter(recipient=self.employee, notification_type='TASK_ASSIGNED')
        self.assertEqual(emp_notifs.count(), 1)
        self.assertIn('Prepare Release Notes', emp_notifs.first().message)

        # 3. Supervisor sends manual reminder -> creates TASK_REMINDER for Employee
        with patch('todos.services.reminders.send_task_reminder_email', return_value=(True, 'Reminder sent!')):
            nudge_resp = self.client.post(f'/api/todos/{assigned_task_id}/send-reminder/')
            self.assertEqual(nudge_resp.status_code, status.HTTP_200_OK)

        reminder_notifs = Notification.objects.filter(recipient=self.employee, notification_type='TASK_REMINDER')
        self.assertEqual(reminder_notifs.count(), 1)

        # 4. Employee fetches notifications -> unread_count == 2
        self.client.force_authenticate(user=self.employee)
        list_resp = self.client.get('/api/notifications/')
        self.assertEqual(list_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(list_resp.data['unread_count'], 2)
        first_notif_id = list_resp.data['notifications'][0]['id']

        # 5. Another user (Supervisor) cannot mark Employee's notification as read (404)
        self.client.force_authenticate(user=self.supervisor)
        other_read = self.client.post(f'/api/notifications/{first_notif_id}/read/')
        self.assertEqual(other_read.status_code, status.HTTP_404_NOT_FOUND)
        self.client.post('/api/notifications/read-all/')

        # Employee still has 2 unread notifications
        self.client.force_authenticate(user=self.employee)
        self.assertEqual(self.client.get('/api/notifications/').data['unread_count'], 2)

        # 6. Employee marks one read, then read-all
        one_read = self.client.post(f'/api/notifications/{first_notif_id}/read/')
        self.assertEqual(one_read.status_code, status.HTTP_200_OK)
        self.assertTrue(one_read.data['is_read'])
        self.assertEqual(self.client.get('/api/notifications/').data['unread_count'], 1)

        all_read = self.client.post('/api/notifications/read-all/')
        self.assertEqual(all_read.status_code, status.HTTP_200_OK)
        self.assertEqual(self.client.get('/api/notifications/').data['unread_count'], 0)


    def test_project_folders_permissions_and_excel_export(self):
        """Admin/Supervisor can add project members; only Admin can remove; export-excel returns multi-sheet xlsx."""
        import io
        import openpyxl

        # Personal user is excluded (403)
        self.client.force_authenticate(user=self.personal_user)
        self.assertEqual(self.client.get('/api/projects/').status_code, status.HTTP_403_FORBIDDEN)

        # Supervisor creates a project
        self.client.force_authenticate(user=self.supervisor)
        create_resp = self.client.post('/api/projects/', {
            'name': 'Mobile App v2',
            'description': 'Release milestones',
        }, format='json')
        self.assertEqual(create_resp.status_code, status.HTTP_201_CREATED)
        proj_id = create_resp.data['id']

        # Supervisor can add employee to project
        add_resp = self.client.post(f'/api/projects/{proj_id}/add-member/', {'user_id': self.employee.id}, format='json')
        self.assertEqual(add_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(add_resp.data['members_count'], 1)

        # Supervisor CANNOT remove employee from project (403 Forbidden)
        sup_remove = self.client.post(f'/api/projects/{proj_id}/remove-member/', {'user_id': self.employee.id}, format='json')
        self.assertEqual(sup_remove.status_code, status.HTTP_403_FORBIDDEN)

        # Create a task inside the project for employee
        task_resp = self.client.post('/api/todos/', {
            'title': 'Implement Push Notifications',
            'description': 'FCM setup',
            'deadline': (timezone.now() + timedelta(hours=5)).isoformat(),
            'priority': 'High',
            'assigned_user_id': self.employee.id,
            'project': proj_id,
        }, format='json')
        self.assertEqual(task_resp.status_code, status.HTTP_201_CREATED)
        self.assertEqual(task_resp.data['project'], proj_id)

        # Export multi-sheet .xlsx
        export_resp = self.client.get(f'/api/projects/{proj_id}/export-excel/')
        self.assertEqual(export_resp.status_code, status.HTTP_200_OK)
        self.assertIn('.xlsx', export_resp['Content-Disposition'])

        wb = openpyxl.load_workbook(io.BytesIO(export_resp.content))
        self.assertIn('All Members Summary', wb.sheetnames)
        self.assertGreaterEqual(len(wb.sheetnames), 2)
        emp_sheet = wb[wb.sheetnames[1]]
        self.assertEqual(emp_sheet.cell(row=2, column=2).value, 'Implement Push Notifications')

        # Admin (OWNER) CAN remove employee from project
        self.client.force_authenticate(user=self.owner)
        admin_remove = self.client.post(f'/api/projects/{proj_id}/remove-member/', {'user_id': self.employee.id}, format='json')
        self.assertEqual(admin_remove.status_code, status.HTTP_200_OK)
        self.assertEqual(admin_remove.data['members_count'], 0)


    def test_superadmin_overview_permissions_and_tree(self):
        """Only is_superuser can access /api/superadmin/overview/; Org OWNER, Supervisor, Employee, Personal get 403."""
        # Non-superusers must all get 403
        for user in [self.owner, self.supervisor, self.employee, self.personal_user]:
            self.client.force_authenticate(user=user)
            resp = self.client.get('/api/superadmin/overview/')
            self.assertEqual(resp.status_code, status.HTTP_403_FORBIDDEN)

        # Create a Product Owner / SuperAdmin
        super_user = User.objects.create_user(
            username='platform_super',
            email='owner@befortym.com',
            password='superpassword',
            is_staff=True,
            is_superuser=True,
        )
        self.client.force_authenticate(user=super_user)
        ok_resp = self.client.get('/api/superadmin/overview/')
        self.assertEqual(ok_resp.status_code, status.HTTP_200_OK)

        summary = ok_resp.data['summary']
        self.assertEqual(summary['organizations_count'], 1)
        self.assertEqual(summary['org_members_count'], 3)
        self.assertEqual(summary['personal_users_count'], 1)
        self.assertEqual(summary['total_users'], 4)

        orgs = ok_resp.data['organizations']
        self.assertEqual(len(orgs), 1)
        self.assertEqual(orgs[0]['name'], 'Acme Corp')
        self.assertEqual(orgs[0]['owner']['username'], 'acme_admin')
        self.assertEqual(len(orgs[0]['supervisors']), 1)
        self.assertEqual(len(orgs[0]['employees']), 1)

        personal_users = ok_resp.data['personal_users']
        self.assertEqual(len(personal_users), 1)
        self.assertEqual(personal_users[0]['username'], 'personal_john')


    def test_contact_us_query_notifies_superadmin_and_status_update(self):
        """Personal & Org users can submit Contact Us queries; SuperAdmin receives notification & manages queries."""
        from todos.models import ContactQuery, Notification

        super_user = User.objects.create_user(
            username='platform_sa_contact',
            email='owner@befortym.com',
            password='superpassword',
            is_staff=True,
            is_superuser=True,
        )

        # Employee submits an organization query
        self.client.force_authenticate(user=self.employee)
        resp = self.client.post('/api/contact/', {
            'name': 'Marcus Employee',
            'email': 'employee@acmeworks.com',
            'category': 'Organization Support',
            'subject': 'Need help with Excel export',
            'message': 'Can we export archived projects?',
        }, format='json')
        self.assertEqual(resp.status_code, status.HTTP_201_CREATED)
        query_id = resp.data['query']['id']
        self.assertEqual(resp.data['query']['organization_name'], 'Acme Corp')

        # SuperAdmin receives a CONTACT_QUERY notification
        sa_notifs = Notification.objects.filter(recipient=super_user, notification_type='CONTACT_QUERY')
        self.assertEqual(sa_notifs.count(), 1)
        self.assertIn('Need help with Excel export', sa_notifs.first().title)

        # Non-superusers cannot list or update queries (403)
        self.assertEqual(self.client.get('/api/superadmin/queries/').status_code, status.HTTP_403_FORBIDDEN)
        self.client.force_authenticate(user=self.owner)
        self.assertEqual(self.client.get('/api/superadmin/queries/').status_code, status.HTTP_403_FORBIDDEN)

        # SuperAdmin can list and mark query RESOLVED
        self.client.force_authenticate(user=super_user)
        list_resp = self.client.get('/api/superadmin/queries/')
        self.assertEqual(list_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(len(list_resp.data), 1)

        patch_resp = self.client.patch(f'/api/superadmin/queries/{query_id}/', {'status': 'RESOLVED'}, format='json')
        self.assertEqual(patch_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(patch_resp.data['status'], 'RESOLVED')
        self.assertEqual(ContactQuery.objects.get(id=query_id).status, 'RESOLVED')
