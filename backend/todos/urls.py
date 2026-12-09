from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import (
    TodoViewSet,
    ProjectViewSet,
    RegisterView,
    LoginView,
    LogoutView,
    CurrentUserView,
    OrganizationInviteView,
    InviteInfoView,
    AcceptInviteView,
    OrganizationMembersView,
    OrganizationMemberDetailView,
    OrganizationInvitationsView,
    OrganizationEmailSettingsView,
    OrganizationEmailTestConnectionView,
    OrganizationAuditLogsView,
    NotificationListView,
    NotificationMarkReadView,
    NotificationMarkAllReadView,
    SuperAdminOverviewView,
    ContactQueryCreateView,
    SuperAdminQueriesView,
    SuperAdminQueryDetailView,
)

router = DefaultRouter()
router.register(r'todos', TodoViewSet, basename='todo')
router.register(r'projects', ProjectViewSet, basename='project')

urlpatterns = [
    # Auth endpoints
    path('auth/register/', RegisterView.as_view(), name='register'),
    path('auth/login/', LoginView.as_view(), name='login'),
    path('auth/logout/', LogoutView.as_view(), name='logout'),
    path('auth/user/', CurrentUserView.as_view(), name='current_user'),

    # Organization & Multi-tenancy endpoints
    path('organization/invite/', OrganizationInviteView.as_view(), name='org_invite'),
    path('organization/invite-info/', InviteInfoView.as_view(), name='org_invite_info'),
    path('organization/accept-invite/', AcceptInviteView.as_view(), name='org_accept_invite'),
    path('organization/members/', OrganizationMembersView.as_view(), name='org_members'),
    path('organization/members/<int:pk>/', OrganizationMemberDetailView.as_view(), name='org_member_detail'),
    path('organization/invitations/', OrganizationInvitationsView.as_view(), name='org_invitations'),
    path('organization/invitations/<int:pk>/', OrganizationInvitationsView.as_view(), name='org_invitation_detail'),
    path('organization/email-settings/', OrganizationEmailSettingsView.as_view(), name='org_email_settings'),
    path('organization/email-settings/test-connection/', OrganizationEmailTestConnectionView.as_view(), name='org_email_test_connection'),
    path('organization/audit-logs/', OrganizationAuditLogsView.as_view(), name='org_audit_logs'),

    # In-App Notifications
    path('notifications/', NotificationListView.as_view(), name='notifications_list'),
    path('notifications/read-all/', NotificationMarkAllReadView.as_view(), name='notifications_read_all'),
    path('notifications/<int:pk>/read/', NotificationMarkReadView.as_view(), name='notification_mark_read'),

    # Product Owner / SuperAdmin Platform Analytics & Contact Queries
    path('superadmin/overview/', SuperAdminOverviewView.as_view(), name='superadmin_overview'),
    path('superadmin/queries/', SuperAdminQueriesView.as_view(), name='superadmin_queries'),
    path('superadmin/queries/<int:pk>/', SuperAdminQueryDetailView.as_view(), name='superadmin_query_detail'),
    path('contact/', ContactQueryCreateView.as_view(), name='contact_query_create'),

    # Todo CRUD and custom actions
    path('', include(router.urls)),
]
