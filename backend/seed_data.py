import os
import django
from datetime import timedelta

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'todo_backend.settings')
django.setup()

from django.contrib.auth.models import User
from django.utils import timezone
from todos.models import Todo

def seed():
    # Create or update superuser
    admin_user, created = User.objects.get_or_create(
        username='admin',
        defaults={
            'email': 'admin@example.com',
            'is_staff': True,
            'is_superuser': True,
        }
    )
    admin_user.set_password('admin123')
    admin_user.is_staff = True
    admin_user.is_superuser = True
    admin_user.save()

    print(f"{'Created' if created else 'Updated'} superuser: admin (password: admin123)")

    # Clear prior demo tasks for clean state
    admin_user.todos.all().delete()

    now = timezone.now()

    # Task 1: Due in 58 minutes (triggers 55-60 min 1-Hour alert!)
    Todo.objects.create(
        user=admin_user,
        title="Quarterly Client Roadmap Review",
        description="Verify all sprint deliverables and prepare presentation slides for leadership meeting.",
        deadline=now + timedelta(minutes=58),
        priority="High",
        is_completed=False
    )

    # Task 2: Due in 3 hours
    Todo.objects.create(
        user=admin_user,
        title="Code Review for Authentication Module",
        description="Check DRF TokenAuthentication, user isolation querysets, and permissions.",
        deadline=now + timedelta(hours=3),
        priority="Medium",
        is_completed=False
    )

    # Task 3: Due tomorrow
    Todo.objects.create(
        user=admin_user,
        title="Weekly Team Sync Preparation",
        description="Compile weekly achievements, blockers, and update backlog items.",
        deadline=now + timedelta(days=1, hours=2),
        priority="Low",
        is_completed=False
    )

    # Task 4: Completed task
    Todo.objects.create(
        user=admin_user,
        title="Setup Django REST Framework & CORS",
        description="Configure settings.py with corsheaders and authtoken app.",
        deadline=now - timedelta(hours=2),
        priority="High",
        is_completed=True
    )

    print(f"Successfully seeded {admin_user.todos.count()} sample tasks for 'admin'.")

if __name__ == '__main__':
    seed()
