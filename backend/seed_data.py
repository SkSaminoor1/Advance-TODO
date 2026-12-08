import os
import django
from datetime import timedelta

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'todo_backend.settings')
django.setup()

from django.contrib.auth.models import User
from django.utils import timezone
from todos.models import Todo, Organization, UserProfile

def seed():
    now = timezone.now()

    # 1. Admin / Organization Owner (Acme Corporation) - customer org owner, NOT platform superuser
    admin_user, _ = User.objects.get_or_create(
        username='admin',
        defaults={
            'email': 'admin@acmeworks.com',
            'first_name': 'Alexander',
            'last_name': 'Pierce',
            'is_staff': False,
            'is_superuser': False,
        }
    )
    admin_user.set_password('admin123')
    admin_user.is_staff = False
    admin_user.is_superuser = False
    admin_user.email = 'admin@acmeworks.com'
    admin_user.first_name = 'Alexander'
    admin_user.last_name = 'Pierce'
    admin_user.save()

    acme_org, _ = Organization.objects.get_or_create(
        name='Acme Corporation',
        defaults={
            'domain': 'acmeworks.com',
            'owner': admin_user
        }
    )
    acme_org.owner = admin_user
    acme_org.domain = 'acmeworks.com'
    acme_org.save()

    admin_profile, _ = UserProfile.objects.get_or_create(user=admin_user)
    admin_profile.account_type = 'ORGANIZATION'
    admin_profile.organization = acme_org
    admin_profile.role = 'OWNER'
    admin_profile.can_supervise = True
    admin_profile.save()

    # 2. Supervisor / Manager (Sarah Jenkins)
    supervisor_user, _ = User.objects.get_or_create(
        username='sarah_manager',
        defaults={
            'email': 'sarah@acmeworks.com',
            'first_name': 'Sarah',
            'last_name': 'Jenkins',
        }
    )
    supervisor_user.set_password('sarah123')
    supervisor_user.email = 'sarah@acmeworks.com'
    supervisor_user.first_name = 'Sarah'
    supervisor_user.last_name = 'Jenkins'
    supervisor_user.save()

    sup_profile, _ = UserProfile.objects.get_or_create(user=supervisor_user)
    sup_profile.account_type = 'ORGANIZATION'
    sup_profile.organization = acme_org
    sup_profile.role = 'SUPERVISOR'
    sup_profile.can_supervise = True
    sup_profile.save()

    # 3. Employee (Marcus Vance)
    employee_user, _ = User.objects.get_or_create(
        username='marcus_dev',
        defaults={
            'email': 'marcus@acmeworks.com',
            'first_name': 'Marcus',
            'last_name': 'Vance',
        }
    )
    employee_user.set_password('marcus123')
    employee_user.email = 'marcus@acmeworks.com'
    employee_user.first_name = 'Marcus'
    employee_user.last_name = 'Vance'
    employee_user.save()

    emp_profile, _ = UserProfile.objects.get_or_create(user=employee_user)
    emp_profile.account_type = 'ORGANIZATION'
    emp_profile.organization = acme_org
    emp_profile.role = 'EMPLOYEE'
    emp_profile.can_supervise = False
    emp_profile.save()

    # 4. Standard Personal User (Completely isolated)
    personal_user, _ = User.objects.get_or_create(
        username='john_doe',
        defaults={
            'email': 'john.doe@gmail.com',
            'first_name': 'John',
            'last_name': 'Doe',
        }
    )
    personal_user.set_password('john123')
    personal_user.email = 'john.doe@gmail.com'
    personal_user.first_name = 'John'
    personal_user.last_name = 'Doe'
    personal_user.save()

    pers_profile, _ = UserProfile.objects.get_or_create(user=personal_user)
    pers_profile.account_type = 'PERSONAL'
    pers_profile.organization = None
    pers_profile.role = None
    pers_profile.can_supervise = False
    pers_profile.save()

    # Clear prior demo tasks
    Todo.objects.filter(user__in=[admin_user, supervisor_user, employee_user, personal_user]).delete()

    # Admin's Tasks (Org)
    Todo.objects.create(
        user=admin_user,
        organization=acme_org,
        title="Quarterly Client Roadmap Review",
        description="Verify all sprint deliverables and prepare presentation slides for leadership meeting.",
        deadline=now + timedelta(minutes=58),
        priority="High",
        is_completed=False
    )
    Todo.objects.create(
        user=admin_user,
        organization=acme_org,
        title="Annual Budget Approval",
        description="Review departmental resource requests and sign off on FY27 budget.",
        deadline=now + timedelta(hours=6),
        priority="Medium",
        is_completed=False
    )

    # Supervisor's Tasks (Org)
    Todo.objects.create(
        user=supervisor_user,
        organization=acme_org,
        title="Weekly Sprint Retrospective",
        description="Review team blockers, sprint velocity, and update Jira backlog.",
        deadline=now + timedelta(hours=4),
        priority="High",
        is_completed=False
    )

    # Employee's Tasks (Org)
    Todo.objects.create(
        user=employee_user,
        organization=acme_org,
        title="Deploy Authentication Hotfix",
        description="Implement DRF token refresh and test login session durability.",
        deadline=now + timedelta(minutes=56), # Urgent 1-hr test task for Marcus!
        priority="High",
        is_completed=False
    )
    Todo.objects.create(
        user=employee_user,
        organization=acme_org,
        title="Write API Unit Tests for Multi-Tenancy",
        description="Ensure personal accounts and organization workspaces remain strictly isolated.",
        deadline=now + timedelta(days=1),
        priority="Medium",
        is_completed=False
    )
    Todo.objects.create(
        user=employee_user,
        organization=acme_org,
        title="Update Swagger API Documentation",
        description="Document new organization invitation and member endpoints.",
        deadline=now - timedelta(hours=2),
        priority="Low",
        is_completed=True
    )

    # Personal User's Tasks (100% Private)
    Todo.objects.create(
        user=personal_user,
        organization=None,
        title="Personal Weekend Grocery Shopping",
        description="Organic milk, eggs, sourdough bread, and coffee beans.",
        deadline=now + timedelta(hours=2),
        priority="Medium",
        is_completed=False
    )
    Todo.objects.create(
        user=personal_user,
        organization=None,
        title="Plan Family Vacation",
        description="Book flights and hotel reservations for summer trip.",
        deadline=now + timedelta(days=5),
        priority="Low",
        is_completed=False
    )

    print("Successfully seeded users and demo tasks:")
    print(" - Product Owner (SuperAdmin): superadmin / super123 (Platform-level)")
    print(" - Admin (Owner): admin / admin123 (Acme Corporation)")
    print(" - Supervisor: sarah_manager / sarah123 (Acme Corporation)")
    print(" - Employee: marcus_dev / marcus123 (Acme Corporation)")
    print(" - Personal User: john_doe / john123 (Private Workspace)")

    # 5. Dedicated Product Owner / SuperAdmin (platform-level, not tied to any customer org)
    super_user, _ = User.objects.get_or_create(
        username='superadmin',
        defaults={
            'email': 'owner@befortym.com',
            'first_name': 'BeforTym',
            'last_name': 'SuperAdmin',
            'is_staff': True,
            'is_superuser': True,
        }
    )
    super_user.set_password('super123')
    super_user.email = 'owner@befortym.com'
    super_user.first_name = 'BeforTym'
    super_user.last_name = 'SuperAdmin'
    super_user.is_staff = True
    super_user.is_superuser = True
    super_user.save()

    super_profile, _ = UserProfile.objects.get_or_create(user=super_user)
    super_profile.account_type = 'PERSONAL'
    super_profile.organization = None
    super_profile.role = None
    super_profile.can_supervise = False
    super_profile.save()

if __name__ == '__main__':
    seed()
