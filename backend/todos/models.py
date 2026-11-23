from django.db import models
from django.contrib.auth.models import User
from django.utils import timezone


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
        help_text="Owner of the task"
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
    is_completed = models.BooleanField(
        default=False,
        help_text="Whether task is completed"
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
        return f"{self.title} ({self.priority}) - {self.user.username}"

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
