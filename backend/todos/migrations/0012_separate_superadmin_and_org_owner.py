from django.db import migrations


def demote_org_owners_from_django_admin(apps, schema_editor):
    User = apps.get_model('auth', 'User')
    UserProfile = apps.get_model('todos', 'UserProfile')
    owner_user_ids = UserProfile.objects.filter(role='OWNER').values_list('user_id', flat=True)
    User.objects.filter(id__in=owner_user_ids).update(is_staff=False, is_superuser=False)


class Migration(migrations.Migration):

    dependencies = [
        ('todos', '0011_project_todo_project'),
    ]

    operations = [
        migrations.RunPython(demote_org_owners_from_django_admin, migrations.RunPython.noop),
    ]
