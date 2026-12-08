from django.contrib import admin
from django.contrib.auth.admin import UserAdmin
from django.contrib.auth.models import User
from django.utils.html import format_html
from django.utils import timezone
from .models import Todo, Organization, UserProfile, OrganizationInvitation


class TodoInline(admin.TabularInline):
    model = Todo
    fk_name = 'user'
    extra = 0
    fields = ('title', 'priority', 'deadline', 'is_completed', 'created_at')
    readonly_fields = ('created_at',)
    ordering = ('deadline',)


class UserProfileInline(admin.StackedInline):
    model = UserProfile
    can_delete = False
    verbose_name_plural = 'Account Type & Organization Profile'
    fk_name = 'user'
    fields = ('account_type', 'organization', 'role', 'can_supervise')


class CustomUserAdmin(UserAdmin):
    inlines = [UserProfileInline, TodoInline]
    list_display = (
        'username',
        'email',
        'first_name',
        'last_name',
        'get_account_type',
        'get_organization',
        'get_role',
        'is_staff',
        'total_tasks',
        'active_tasks'
    )
    list_filter = (
        'is_staff',
        'is_superuser',
        'profile__account_type',
        'profile__role',
        'profile__organization'
    )

    def get_account_type(self, obj):
        profile = getattr(obj, 'profile', None)
        return profile.account_type if profile else 'PERSONAL'
    get_account_type.short_description = 'Account Type'

    def get_organization(self, obj):
        profile = getattr(obj, 'profile', None)
        return profile.organization.name if (profile and profile.organization) else '-'
    get_organization.short_description = 'Organization'

    def get_role(self, obj):
        profile = getattr(obj, 'profile', None)
        return profile.role if profile else '-'
    get_role.short_description = 'Org Role'

    def total_tasks(self, obj):
        return obj.todos.count()
    total_tasks.short_description = 'Total Tasks'

    def active_tasks(self, obj):
        return obj.todos.filter(is_completed=False).count()
    active_tasks.short_description = 'Active Tasks'


admin.site.unregister(User)
admin.site.register(User, CustomUserAdmin)


@admin.register(Organization)
class OrganizationAdmin(admin.ModelAdmin):
    list_display = ('name', 'domain', 'owner', 'member_count', 'created_at')
    search_fields = ('name', 'domain', 'owner__username', 'owner__email')
    readonly_fields = ('created_at',)

    def member_count(self, obj):
        return obj.members.count()
    member_count.short_description = 'Members'


@admin.register(OrganizationInvitation)
class OrganizationInvitationAdmin(admin.ModelAdmin):
    list_display = ('email', 'organization', 'role', 'invited_by', 'is_accepted', 'is_valid_badge', 'expires_at')
    list_filter = ('organization', 'role', 'is_accepted')
    search_fields = ('email', 'organization__name', 'token')
    readonly_fields = ('created_at', 'token')

    def is_valid_badge(self, obj):
        if obj.is_accepted:
            return format_html('<span style="color: green; font-weight: 600;">Accepted</span>')
        if obj.is_expired:
            return format_html('<span style="color: red; font-weight: 600;">Expired</span>')
        return format_html('<span style="color: blue; font-weight: 600;">Active</span>')
    is_valid_badge.short_description = 'Status'


@admin.register(Todo)
class TodoAdmin(admin.ModelAdmin):
    list_display = (
        'title',
        'user',
        'organization',
        'priority_badge',
        'deadline_formatted',
        'status_badge',
        'is_completed',
        'created_at'
    )
    list_filter = ('is_completed', 'priority', 'deadline', 'organization', 'user')
    search_fields = ('title', 'description', 'user__username', 'user__email', 'organization__name')
    list_editable = ('is_completed',)
    date_hierarchy = 'deadline'
    ordering = ('deadline', '-priority')
    autocomplete_fields = ['user', 'organization']

    fieldsets = (
        ('Task Details', {
            'fields': ('user', 'organization', 'title', 'description', 'image')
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
            'High': '#dc2626',
            'Medium': '#f59e0b',
            'Low': '#10b981',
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
admin.site.index_title = "Task, User & Organization Management"
