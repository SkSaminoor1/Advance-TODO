from django.db import models
from django.contrib.auth.models import User
from django.utils import timezone
from django.db.models.signals import post_save
from django.dispatch import receiver


class Organization(models.Model):
    name = models.CharField(
        max_length=255,
        help_text="Organization name (e.g., Acme Corporation)"
    )
    domain = models.CharField(
        max_length=255,
        blank=True,
        default='',
        help_text="Company email domain (e.g., acme.com)"
    )
    owner = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name='owned_organizations',
        help_text="Primary administrator / creator of the organization"
    )
    created_at = models.DateTimeField(
        auto_now_add=True
    )

    class Meta:
        ordering = ['name']
        verbose_name = 'Organization'
        verbose_name_plural = 'Organizations'

    def __str__(self):
        return f"{self.name} ({self.domain or 'No Domain'})"


class UserProfile(models.Model):
    ACCOUNT_TYPE_CHOICES = [
        ('PERSONAL', 'Personal Use'),
        ('ORGANIZATION', 'Organization'),
    ]

    ROLE_CHOICES = [
        ('OWNER', 'Owner / Admin'),
        ('SUPERVISOR', 'Supervisor / Manager'),
        ('EMPLOYEE', 'Employee'),
    ]

    user = models.OneToOneField(
        User,
        on_delete=models.CASCADE,
        related_name='profile'
    )
    account_type = models.CharField(
        max_length=20,
        choices=ACCOUNT_TYPE_CHOICES,
        default='PERSONAL',
        help_text="Personal (isolated workspace) vs Organization (collaborative workspace)"
    )
    organization = models.ForeignKey(
        Organization,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='members',
        help_text="Associated organization (only for ORGANIZATION account type)"
    )
    role = models.CharField(
        max_length=20,
        choices=ROLE_CHOICES,
        null=True,
        blank=True,
        help_text="Role within the organization: OWNER, SUPERVISOR, or EMPLOYEE"
    )
    can_supervise = models.BooleanField(
        default=False,
        help_text="Grants permission to inspect and monitor employee workspaces"
    )
    low_performance_alert_sent = models.BooleanField(
        default=False,
        help_text="Whether a low-performance warning email has already been sent for the current dip below 25"
    )
    last_performance_warning_at = models.DateTimeField(
        null=True,
        blank=True,
        help_text="Timestamp of the most recent low-performance warning email"
    )

    class Meta:
        verbose_name = 'User Profile'
        verbose_name_plural = 'User Profiles'

    def __str__(self):
        org_name = self.organization.name if self.organization else 'No Org'
        return f"{self.user.username} [{self.account_type} - {self.role or 'Member'}] ({org_name})"

    @property
    def is_org_admin(self):
        return self.account_type == 'ORGANIZATION' and self.role == 'OWNER'

    @property
    def is_org_supervisor(self):
        if self.account_type != 'ORGANIZATION':
            return False
        return self.role in ['OWNER', 'SUPERVISOR'] or self.can_supervise


@receiver(post_save, sender=User)
def ensure_user_profile(sender, instance, created, **kwargs):
    """Automatically ensure every User has a corresponding UserProfile."""
    if created:
        UserProfile.objects.get_or_create(user=instance)
    else:
        if not hasattr(instance, 'profile'):
            UserProfile.objects.get_or_create(user=instance)


class OrganizationInvitation(models.Model):
    organization = models.ForeignKey(
        Organization,
        on_delete=models.CASCADE,
        related_name='invitations'
    )
    email = models.EmailField(
        help_text="Invited employee email address"
    )
    token = models.CharField(
        max_length=64,
        unique=True,
        db_index=True,
        help_text="Secure one-time invitation token"
    )
    role = models.CharField(
        max_length=20,
        choices=UserProfile.ROLE_CHOICES,
        default='EMPLOYEE',
        help_text="Target role upon onboarding"
    )
    is_accepted = models.BooleanField(
        default=False,
        help_text="Whether this invite has been redeemed"
    )
    expires_at = models.DateTimeField(
        help_text="Expiration timestamp"
    )
    created_at = models.DateTimeField(
        auto_now_add=True
    )
    invited_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='sent_invitations'
    )

    class Meta:
        ordering = ['-created_at']
        verbose_name = 'Organization Invitation'
        verbose_name_plural = 'Organization Invitations'

    def __str__(self):
        status_text = "Accepted" if self.is_accepted else ("Expired" if self.is_expired else "Pending")
        return f"Invite for {self.email} to {self.organization.name} [{status_text}]"

    @property
    def is_expired(self):
        return timezone.now() > self.expires_at

    @property
    def is_valid(self):
        return not self.is_accepted and not self.is_expired


class Todo(models.Model):
    PRIORITY_CHOICES = [
        ('Low', 'Low'),
        ('Medium', 'Medium'),
        ('High', 'High'),
    ]

    user = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name='todos',
        help_text="Owner / assignee of the task"
    )
    created_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='created_todos',
        help_text="User who created or assigned the task"
    )
    organization = models.ForeignKey(
        Organization,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name='todos',
        help_text="Organization association for corporate workspace scoping"
    )
    project = models.ForeignKey(
        'Project',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='tasks',
        help_text="Optional project folder this task belongs to"
    )
    title = models.CharField(
        max_length=255,
        help_text="Task name / title"
    )
    description = models.TextField(
        blank=True,
        default='',
        help_text="Optional task description"
    )
    deadline = models.DateTimeField(
        help_text="Due date and time for task completion"
    )
    priority = models.CharField(
        max_length=10,
        choices=PRIORITY_CHOICES,
        default='Medium',
        help_text="Priority level: Low, Medium, or High"
    )
    image = models.TextField(
        blank=True,
        default='',
        null=True,
        help_text="Optional base64 encoded image attachment (max 1 image per task)"
    )
    completion_proof_image = models.ImageField(
        upload_to='proof_images/',
        blank=True,
        null=True,
        help_text="Proof-of-work image uploaded upon task completion"
    )
    requires_proof_image = models.BooleanField(
        default=False,
        help_text="Whether completing this task requires uploading a proof-of-work image"
    )
    is_completed = models.BooleanField(
        default=False,
        help_text="Whether task is completed"
    )
    completed_at = models.DateTimeField(
        null=True,
        blank=True,
        help_text="Timestamp when the task was marked completed"
    )
    reminder_sent = models.BooleanField(
        default=False,
        db_index=True,
        help_text="Whether an automated 1-hour deadline reminder email has been sent"
    )
    reminder_sent_at = models.DateTimeField(
        null=True,
        blank=True,
        help_text="Timestamp when the deadline reminder email was sent"
    )
    created_at = models.DateTimeField(
        auto_now_add=True
    )
    updated_at = models.DateTimeField(
        auto_now=True
    )

    class Meta:
        ordering = ['deadline', '-priority']
        verbose_name = 'Task'
        verbose_name_plural = 'Tasks'

    def __str__(self):
        org_prefix = f"[{self.organization.name}] " if self.organization else ""
        return f"{org_prefix}{self.title} ({self.priority}) - {self.user.username}"

    def save(self, *args, **kwargs):
        if self.pk:
            prev = Todo.objects.filter(pk=self.pk).values('deadline', 'is_completed').first()
            if prev:
                deadline_moved_forward = self.deadline and prev['deadline'] and self.deadline > prev['deadline']
                reopened = prev['is_completed'] and not self.is_completed
                newly_completed = (not prev['is_completed']) and self.is_completed
                if deadline_moved_forward or reopened:
                    self.reminder_sent = False
                    self.reminder_sent_at = None
                if newly_completed and not self.completed_at:
                    self.completed_at = timezone.now()
                elif not self.is_completed:
                    self.completed_at = None
        else:
            if self.is_completed and not self.completed_at:
                self.completed_at = timezone.now()
        super().save(*args, **kwargs)

    @property
    def task_code(self):
        return f"TSK-{self.id:04d}" if self.id else "TSK-NEW"

    @property
    def is_overdue(self):
        if self.is_completed:
            return False
        return timezone.now() > self.deadline

    @property
    def minutes_until_deadline(self):
        if self.is_completed:
            return None
        delta = self.deadline - timezone.now()
        return round(delta.total_seconds() / 60)


class OrganizationEmailSettings(models.Model):
    organization = models.OneToOneField(
        Organization,
        on_delete=models.CASCADE,
        related_name='email_settings',
        help_text="Organization this mail provider configuration belongs to"
    )
    sender_email = models.EmailField(
        help_text="Gmail / Google Workspace sender email address"
    )
    app_password = models.CharField(
        max_length=255,
        help_text="16-character Google App Password"
    )
    display_name = models.CharField(
        max_length=255,
        blank=True,
        default='',
        help_text="Display name shown in outgoing reminder emails"
    )
    is_active = models.BooleanField(
        default=True,
        help_text="Whether automated deadline email reminders are active"
    )
    updated_at = models.DateTimeField(
        auto_now=True
    )

    class Meta:
        verbose_name = 'Organization Email Settings'
        verbose_name_plural = 'Organization Email Settings'

    def __str__(self):
        status = 'Active' if self.is_active else 'Inactive'
        return f"{self.organization.name} Mail Settings ({self.sender_email}) [{status}]"


class TaskAuditLog(models.Model):
    ACTION_CHOICES = [
        ('CREATED', 'Created'),
        ('COMPLETED', 'Completed'),
        ('REOPENED', 'Reopened'),
        ('DELETED', 'Deleted'),
    ]

    organization = models.ForeignKey(
        Organization,
        on_delete=models.CASCADE,
        related_name='audit_logs'
    )
    task_id = models.IntegerField(db_index=True)
    task_code = models.CharField(max_length=32, db_index=True)
    task_title = models.CharField(max_length=255)
    task_owner = models.ForeignKey(
        User,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='task_audit_targets'
    )
    task_owner_name = models.CharField(max_length=255, blank=True, default='')
    action = models.CharField(max_length=20, choices=ACTION_CHOICES, db_index=True)
    performed_by = models.ForeignKey(
        User,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='task_audit_actions'
    )
    performed_by_name = models.CharField(max_length=255, blank=True, default='')
    performed_by_role = models.CharField(max_length=20, blank=True, default='')
    task_created_at = models.DateTimeField(null=True, blank=True)
    task_completed_at = models.DateTimeField(null=True, blank=True)
    timestamp = models.DateTimeField(auto_now_add=True, db_index=True)
    details = models.TextField(blank=True, default='')

    class Meta:
        ordering = ['-timestamp']
        verbose_name = 'Task Audit Log'
        verbose_name_plural = 'Task Audit Logs'

    def __str__(self):
        return f"[{self.organization.name}] {self.task_code} {self.action} by {self.performed_by_name}"


class Notification(models.Model):
    TYPE_CHOICES = [
        ('TASK_ASSIGNED', 'Task Assigned'),
        ('TASK_REMINDER', 'Task Reminder'),
        ('DEADLINE_SOON', 'Deadline Soon'),
        ('CONTACT_QUERY', 'Contact Query'),
    ]

    recipient = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name='notifications'
    )
    sender = models.ForeignKey(
        User,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='sent_notifications'
    )
    organization = models.ForeignKey(
        Organization,
        null=True,
        blank=True,
        on_delete=models.CASCADE,
        related_name='notifications'
    )
    todo = models.ForeignKey(
        Todo,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='notifications'
    )
    notification_type = models.CharField(
        max_length=24,
        choices=TYPE_CHOICES,
        db_index=True
    )
    title = models.CharField(max_length=255)
    message = models.TextField()
    is_read = models.BooleanField(default=False, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ['-created_at']
        verbose_name = 'Notification'
        verbose_name_plural = 'Notifications'

    def __str__(self):
        return f"[{self.notification_type}] -> {self.recipient.username}: {self.title}"


class Project(models.Model):
    organization = models.ForeignKey(
        Organization,
        on_delete=models.CASCADE,
        related_name='projects'
    )
    name = models.CharField(max_length=150)
    description = models.TextField(blank=True, default='')
    created_by = models.ForeignKey(
        User,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='created_projects'
    )
    members = models.ManyToManyField(
        User,
        related_name='projects',
        blank=True
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']
        verbose_name = 'Project'
        verbose_name_plural = 'Projects'

    def __str__(self):
        return f"[{self.organization.name}] {self.name}"


class ContactQuery(models.Model):
    STATUS_CHOICES = [
        ('NEW', 'New'),
        ('REVIEWED', 'Reviewed'),
        ('RESOLVED', 'Resolved'),
    ]

    user = models.ForeignKey(
        User,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='contact_queries'
    )
    name = models.CharField(max_length=150)
    email = models.EmailField()
    account_type = models.CharField(max_length=20, default='PERSONAL')
    organization_name = models.CharField(max_length=255, blank=True, default='')
    category = models.CharField(max_length=60, default='General')
    subject = models.CharField(max_length=255)
    message = models.TextField()
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='NEW', db_index=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ['-created_at']
        verbose_name = 'Contact Query'
        verbose_name_plural = 'Contact Queries'

    def __str__(self):
        return f"[{self.status}] {self.subject} - {self.email}"
