from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import (
    TodoViewSet,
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
)

router = DefaultRouter()
router.register(r'todos', TodoViewSet, basename='todo')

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

    # Todo CRUD and custom actions
    path('', include(router.urls)),
]
