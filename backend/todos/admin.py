from django.contrib import admin
from django.contrib.auth.admin import UserAdmin
from django.contrib.auth.models import User
from django.utils.html import format_html
from django.utils import timezone
from .models import Todo


class TodoInline(admin.TabularInline):
    model = Todo
    extra = 0
    fields = ('title', 'priority', 'deadline', 'is_completed', 'created_at')
    readonly_fields = ('created_at',)
    ordering = ('deadline',)


class CustomUserAdmin(UserAdmin):
    inlines = [TodoInline]
    list_display = ('username', 'email', 'first_name', 'last_name', 'is_staff', 'total_tasks', 'active_tasks')

    def total_tasks(self, obj):
        return obj.todos.count()
    total_tasks.short_description = 'Total Tasks'

    def active_tasks(self, obj):
        return obj.todos.filter(is_completed=False).count()
    active_tasks.short_description = 'Active Tasks'


# Re-register User with customized admin
admin.site.unregister(User)
admin.site.register(User, CustomUserAdmin)


@admin.register(Todo)
class TodoAdmin(admin.ModelAdmin):
    list_display = (
        'title',
        'user',
        'priority_badge',
        'deadline_formatted',
        'status_badge',
        'is_completed',
        'created_at'
    )
    list_filter = ('is_completed', 'priority', 'deadline', 'user')
    search_fields = ('title', 'description', 'user__username', 'user__email')
    list_editable = ('is_completed',)
    date_hierarchy = 'deadline'
    ordering = ('deadline', '-priority')
    autocomplete_fields = ['user']

    fieldsets = (
        ('Task Details', {
            'fields': ('user', 'title', 'description')
        }),
        ('Schedule & Urgency', {
            'fields': ('deadline', 'priority', 'is_completed')
        }),
        ('Timestamps', {
            'fields': ('created_at', 'updated_at'),
            'classes': ('collapse',)
        }),
    )
    readonly_fields = ('created_at', 'updated_at')

    def priority_badge(self, obj):
        colors = {
            'High': '#dc2626',    # Red
            'Medium': '#f59e0b',  # Orange/Amber
            'Low': '#10b981',     # Green
        }
        color = colors.get(obj.priority, '#6b7280')
        return format_html(
            '<span style="background-color: {}; color: white; padding: 3px 8px; border-radius: 9999px; font-weight: 600; font-size: 11px;">{}</span>',
            color,
            obj.priority
        )
    priority_badge.short_description = 'Priority'

    def status_badge(self, obj):
        if obj.is_completed:
            return format_html(
                '<span style="background-color: #059669; color: white; padding: 2px 7px; border-radius: 4px; font-size: 11px;">Completed</span>'
            )
        now = timezone.now()
        if now > obj.deadline:
            return format_html(
                '<span style="background-color: #ef4444; color: white; padding: 2px 7px; border-radius: 4px; font-size: 11px;">Overdue</span>'
            )
        delta = obj.deadline - now
        minutes = delta.total_seconds() / 60
        if 0 <= minutes <= 60:
            return format_html(
                '<span style="background-color: #ea580c; color: white; padding: 2px 7px; border-radius: 4px; font-size: 11px;">Due in &lt;1 hr!</span>'
            )
        return format_html(
            '<span style="background-color: #3b82f6; color: white; padding: 2px 7px; border-radius: 4px; font-size: 11px;">Active</span>'
        )
    status_badge.short_description = 'Status'

    def deadline_formatted(self, obj):
        return obj.deadline.strftime('%Y-%m-%d %H:%M')
    deadline_formatted.short_description = 'Deadline'


admin.site.site_header = "TODO List Administration"
admin.site.site_title = "TODO Admin Portal"
admin.site.index_title = "Task & User Management"
