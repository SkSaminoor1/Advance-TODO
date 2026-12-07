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

        # Supervisor can view all tasks in org
        all_resp = self.client.get('/api/todos/?view=all')
        self.assertEqual(all_resp.status_code, status.HTTP_200_OK)
        titles = [t['title'] for t in all_resp.data]
        self.assertIn('Employee Internal Task', titles)
        self.assertIn('Executive Strategy Task', titles)
        self.assertNotIn('Personal Private Groceries', titles) # Personal user is never included!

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
        self.assertIn('supervisor@acmeworks.com', sup_get.data['display_name'])

        # Owner saves settings with 16-char password (with spaces)
        self.client.force_authenticate(user=self.owner)
        save_resp = self.client.post('/api/organization/email-settings/', {
            'sender_email': 'alerts@acmeworks.com',
            'app_password': 'abcd efgh ijkl mnop',
            'display_name': 'Acme TaskMaster',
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
