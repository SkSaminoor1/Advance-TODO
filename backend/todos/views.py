import secrets
from datetime import timedelta
from django.contrib.auth import authenticate
from django.contrib.auth.models import User
from django.db.models import Q
from django.utils import timezone
from rest_framework import viewsets, permissions, status
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.authtoken.models import Token
from rest_framework.decorators import action

from .models import Todo, Organization, UserProfile, OrganizationInvitation
from .serializers import (
    TodoSerializer,
    UserSerializer,
    RegisterSerializer,
    OrganizationSerializer,
    OrganizationInvitationSerializer,
    AcceptInviteSerializer,
    MemberSummarySerializer,
)


class RegisterView(APIView):
    authentication_classes = []
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        if serializer.is_valid():
            user = serializer.save()
            token, _ = Token.objects.get_or_create(user=user)
            return Response({
                'token': token.key,
                'user': UserSerializer(user).data,
                'message': 'Registration successful!'
            }, status=status.HTTP_201_CREATED)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


class LoginView(APIView):
    authentication_classes = []
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        username = request.data.get('username')
        password = request.data.get('password')

        if not username or not password:
            return Response(
                {'error': 'Please provide both username and password.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        user = authenticate(username=username, password=password)
        if not user:
            return Response(
                {'error': 'Invalid credentials. Please verify your username and password.'},
                status=status.HTTP_401_UNAUTHORIZED
            )

        token, _ = Token.objects.get_or_create(user=user)
        return Response({
            'token': token.key,
            'user': UserSerializer(user).data,
            'message': 'Login successful!'
        }, status=status.HTTP_200_OK)


class LogoutView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        try:
            request.user.auth_token.delete()
        except Exception:
            pass
        return Response({'message': 'Logged out successfully.'}, status=status.HTTP_200_OK)


class CurrentUserView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        return Response({
            'user': UserSerializer(request.user).data
        })


# --- Multi-Tenancy & Organization Endpoints ---

class OrganizationInviteView(APIView):
    """Organization Admins can invite team members matching the company domain."""
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        profile, _ = UserProfile.objects.get_or_create(user=request.user)
        if not profile.is_org_admin or not profile.organization:
            return Response(
                {'error': 'Only Organization Owners / Admins can send invitations.'},
                status=status.HTTP_403_FORBIDDEN
            )

        org = profile.organization
        email = request.data.get('email', '').strip().lower()
        role = request.data.get('role', 'EMPLOYEE')

        if not email:
            return Response({'error': 'Employee email is required.'}, status=status.HTTP_400_BAD_REQUEST)

        # Domain verification: if org has a registered domain, verify email matches it
        if org.domain:
            expected_domain = org.domain.lower().strip()
            if not email.endswith(f"@{expected_domain}") and not email.endswith(f".{expected_domain}"):
                return Response({
                    'error': f"Employee email must match organization domain (@{expected_domain})."
                }, status=status.HTTP_400_BAD_REQUEST)

        # Check if an active member in this org already has this email
        if User.objects.filter(email__iexact=email, profile__organization=org).exists():
            return Response({
                'error': f"A member with email '{email}' is already in this organization."
            }, status=status.HTTP_400_BAD_REQUEST)

        # Generate a secure token and 7-day expiration
        token = secrets.token_urlsafe(32)
        expires_at = timezone.now() + timedelta(days=7)

        # Deactivate any previous unused invites for this email in this org
        OrganizationInvitation.objects.filter(
            organization=org,
            email__iexact=email,
            is_accepted=False
        ).delete()

        invitation = OrganizationInvitation.objects.create(
            organization=org,
            email=email,
            token=token,
            role=role if role in ['EMPLOYEE', 'SUPERVISOR'] else 'EMPLOYEE',
            expires_at=expires_at,
            invited_by=request.user
        )

        return Response({
            'message': f"Invitation generated for {email}",
            'invitation': OrganizationInvitationSerializer(invitation).data,
            'invite_token': token,
            'invite_link': f"/?invite={token}",
        }, status=status.HTTP_201_CREATED)


class InviteInfoView(APIView):
    """Retrieve invite details for the employee onboarding screen."""
    authentication_classes = []
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        token = request.query_params.get('token')
        if not token:
            return Response({'error': 'Invitation token is missing.'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            inv = OrganizationInvitation.objects.get(token=token)
        except OrganizationInvitation.DoesNotExist:
            return Response({'error': 'Invitation not found or invalid.'}, status=status.HTTP_404_NOT_FOUND)

        if inv.is_accepted:
            return Response({'error': 'This invitation has already been accepted.'}, status=status.HTTP_400_BAD_REQUEST)

        if inv.is_expired:
            return Response({'error': 'This invitation has expired.'}, status=status.HTTP_400_BAD_REQUEST)

        return Response({
            'valid': True,
            'token': inv.token,
            'email': inv.email,
            'organization_id': inv.organization.id,
            'organization_name': inv.organization.name,
            'organization_domain': inv.organization.domain,
            'role': inv.role,
            'expires_at': inv.expires_at,
        })


class AcceptInviteView(APIView):
    """Activate employee account and join organization."""
    authentication_classes = []
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        serializer = AcceptInviteSerializer(data=request.data)
        if serializer.is_valid():
            user = serializer.save()
            token, _ = Token.objects.get_or_create(user=user)
            return Response({
                'token': token.key,
                'user': UserSerializer(user).data,
                'message': 'Account activated! You have successfully joined the organization.'
            }, status=status.HTTP_201_CREATED)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


class OrganizationMembersView(APIView):
    """List and manage members in the organization."""
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        profile, _ = UserProfile.objects.get_or_create(user=request.user)
        if not profile.is_org_supervisor or not profile.organization:
            return Response(
                {'error': 'Permission denied. Organization supervisor or admin access required.'},
                status=status.HTTP_403_FORBIDDEN
            )

        org = profile.organization
        members_qs = User.objects.filter(profile__organization=org).select_related('profile').order_by('date_joined')

        now = timezone.now()
        urgent_cutoff = now + timedelta(minutes=60)

        members_data = []
        for m in members_qs:
            m_profile = getattr(m, 'profile', None)
            tasks = Todo.objects.filter(organization=org, user=m)
            total = tasks.count()
            completed = tasks.filter(is_completed=True).count()
            active = tasks.filter(is_completed=False).count()
            # Urgent: incomplete tasks with deadline in next 60m or overdue
            urgent = tasks.filter(
                is_completed=False,
                deadline__lte=urgent_cutoff
            ).count()

            members_data.append({
                'id': m.id,
                'username': m.username,
                'email': m.email,
                'first_name': m.first_name,
                'last_name': m.last_name,
                'role': m_profile.role if m_profile else 'EMPLOYEE',
                'can_supervise': m_profile.can_supervise if m_profile else False,
                'date_joined': m.date_joined,
                'total_tasks': total,
                'active_tasks': active,
                'completed_tasks': completed,
                'urgent_tasks': urgent,
            })

        serializer = MemberSummarySerializer(members_data, many=True)
        return Response(serializer.data)


class OrganizationMemberDetailView(APIView):
    """Admin endpoint to update permissions or remove an employee."""
    permission_classes = [permissions.IsAuthenticated]

    def patch(self, request, pk):
        profile, _ = UserProfile.objects.get_or_create(user=request.user)
        if not profile.is_org_admin or not profile.organization:
            return Response({'error': 'Only Organization Admins can manage members.'}, status=status.HTTP_403_FORBIDDEN)

        try:
            target_user = User.objects.get(pk=pk, profile__organization=profile.organization)
        except User.DoesNotExist:
            return Response({'error': 'Member not found.'}, status=status.HTTP_404_NOT_FOUND)

        if target_user.id == request.user.id:
            return Response({'error': 'Cannot change permissions for yourself.'}, status=status.HTTP_400_BAD_REQUEST)

        target_profile = target_user.profile
        can_supervise = request.data.get('can_supervise')
        role = request.data.get('role')

        if can_supervise is not None:
            target_profile.can_supervise = bool(can_supervise)
        if role in ['EMPLOYEE', 'SUPERVISOR']:
            target_profile.role = role
            if role == 'SUPERVISOR':
                target_profile.can_supervise = True

        target_profile.save()
        return Response({'message': 'Member permissions updated successfully.'})

    def delete(self, request, pk):
        profile, _ = UserProfile.objects.get_or_create(user=request.user)
        if not profile.is_org_admin or not profile.organization:
            return Response({'error': 'Only Organization Admins can remove members.'}, status=status.HTTP_403_FORBIDDEN)

        try:
            target_user = User.objects.get(pk=pk, profile__organization=profile.organization)
        except User.DoesNotExist:
            return Response({'error': 'Member not found.'}, status=status.HTTP_404_NOT_FOUND)

        if target_user.id == request.user.id:
            return Response({'error': 'Organization owner cannot be removed.'}, status=status.HTTP_400_BAD_REQUEST)

        target_profile = target_user.profile
        target_profile.organization = None
        target_profile.account_type = 'PERSONAL'
        target_profile.role = None
        target_profile.can_supervise = False
        target_profile.save()

        return Response({'message': f"Member {target_user.username} removed from organization."})


class OrganizationInvitationsView(APIView):
    """Admin endpoint to view and manage pending invites."""
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        profile, _ = UserProfile.objects.get_or_create(user=request.user)
        if not profile.is_org_admin or not profile.organization:
            return Response({'error': 'Admin access required.'}, status=status.HTTP_403_FORBIDDEN)

        invites = OrganizationInvitation.objects.filter(
            organization=profile.organization,
            is_accepted=False
        ).order_by('-created_at')
        return Response(OrganizationInvitationSerializer(invites, many=True).data)

    def delete(self, request, pk):
        profile, _ = UserProfile.objects.get_or_create(user=request.user)
        if not profile.is_org_admin or not profile.organization:
            return Response({'error': 'Admin access required.'}, status=status.HTTP_403_FORBIDDEN)

        try:
            invite = OrganizationInvitation.objects.get(pk=pk, organization=profile.organization)
            invite.delete()
            return Response({'message': 'Invitation revoked.'})
        except OrganizationInvitation.DoesNotExist:
            return Response({'error': 'Invitation not found.'}, status=status.HTTP_404_NOT_FOUND)


# --- Tasks ViewSet with Multi-Tenancy Scoping ---

class TodoViewSet(viewsets.ModelViewSet):
    serializer_class = TodoSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        profile, _ = UserProfile.objects.get_or_create(user=user)

        # Multi-tenancy Scoping
        if profile.account_type == 'ORGANIZATION' and profile.organization:
            org = profile.organization
            if profile.is_org_supervisor:
                # Supervisor / Owner can filter by employee_id or view all organization tasks
                employee_id = self.request.query_params.get('employee_id')
                view_scope = self.request.query_params.get('view')

                if employee_id:
                    queryset = Todo.objects.filter(organization=org, user_id=employee_id)
                elif view_scope in ['all', 'organization']:
                    queryset = Todo.objects.filter(organization=org)
                elif view_scope == 'mine':
                    queryset = Todo.objects.filter(organization=org, user=user)
                else:
                    # Default for supervisor if no specific scope is given: show their own tasks
                    queryset = Todo.objects.filter(organization=org, user=user)
            else:
                # Organization Employee: strictly isolated to their own tasks within the org
                queryset = Todo.objects.filter(organization=org, user=user)
        else:
            # Personal account: 100% private and isolated, strictly their own tasks
            queryset = Todo.objects.filter(user=user)

        # Filter by active (uncompleted) or completed status
        is_completed = self.request.query_params.get('is_completed', None)
        if is_completed is not None:
            if is_completed.lower() in ['true', '1']:
                queryset = queryset.filter(is_completed=True)
            elif is_completed.lower() in ['false', '0']:
                queryset = queryset.filter(is_completed=False)

        # Filter by priority
        priority = self.request.query_params.get('priority', None)
        if priority:
            queryset = queryset.filter(priority__iexact=priority)

        # Search parameter for title/description
        search = self.request.query_params.get('search', None)
        if search:
            queryset = queryset.filter(
                Q(title__icontains=search) | Q(description__icontains=search)
            )

        return queryset

    def perform_create(self, serializer):
        profile, _ = UserProfile.objects.get_or_create(user=self.request.user)
        org = profile.organization if profile.account_type == 'ORGANIZATION' else None

        # Allow supervisors to assign task to a specific team member
        assigned_user = self.request.user
        assigned_user_id = self.request.data.get('assigned_user_id')
        if assigned_user_id and profile.is_org_supervisor and org:
            try:
                target_user = User.objects.get(id=assigned_user_id, profile__organization=org)
                assigned_user = target_user
            except User.DoesNotExist:
                pass

        serializer.save(user=assigned_user, organization=org)

    def check_task_permission(self, todo):
        user = self.request.user
        profile, _ = UserProfile.objects.get_or_create(user=user)
        if profile.account_type == 'ORGANIZATION' and profile.organization == todo.organization:
            if profile.is_org_supervisor or todo.user == user:
                return True
        elif todo.user == user:
            return True
        return False

    @action(detail=True, methods=['post'], url_path='toggle')
    def toggle_completed(self, request, pk=None):
        todo = self.get_object()
        if not self.check_task_permission(todo):
            return Response({'error': 'Permission denied.'}, status=status.HTTP_403_FORBIDDEN)

        todo.is_completed = not todo.is_completed
        todo.save()
        return Response(self.get_serializer(todo).data)

    def destroy(self, request, *args, **kwargs):
        todo = self.get_object()
        if not self.check_task_permission(todo):
            return Response({'error': 'Permission denied.'}, status=status.HTTP_403_FORBIDDEN)
        return super().destroy(request, *args, **kwargs)

    @action(detail=False, methods=['get'], url_path='active')
    def active_todos(self, request):
        queryset = self.get_queryset().filter(is_completed=False).order_by('deadline')
        serializer = self.get_serializer(queryset, many=True)
        return Response(serializer.data)

    @action(detail=False, methods=['get'], url_path='summary')
    def summary(self, request):
        queryset = self.get_queryset()
        total = queryset.count()
        completed = queryset.filter(is_completed=True).count()
        active = queryset.filter(is_completed=False).count()
        high_priority = queryset.filter(is_completed=False, priority='High').count()
        return Response({
            'total': total,
            'completed': completed,
            'active': active,
            'high_priority': high_priority,
        })
