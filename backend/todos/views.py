import secrets
from datetime import timedelta
from django.contrib.auth import authenticate
from django.contrib.auth.models import User
from django.core.mail import get_connection, EmailMessage
from django.db.models import Q
from django.utils import timezone
from rest_framework import viewsets, permissions, status
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.authtoken.models import Token
from rest_framework.decorators import action

from .models import Todo, Organization, UserProfile, OrganizationInvitation, OrganizationEmailSettings, TaskAuditLog, Notification, Project, ContactQuery
from .serializers import (
    TodoSerializer,
    UserSerializer,
    RegisterSerializer,
    OrganizationSerializer,
    OrganizationInvitationSerializer,
    AcceptInviteSerializer,
    MemberSummarySerializer,
    OrganizationEmailSettingsSerializer,
    TaskAuditLogSerializer,
    NotificationSerializer,
    ProjectSerializer,
    ContactQuerySerializer,
    mask_app_password,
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
        identifier = (
            request.data.get('username')
            or request.data.get('identifier')
            or request.data.get('email')
            or ''
        ).strip()
        password = request.data.get('password')

        if not identifier or not password:
            return Response(
                {'error': 'Please provide both username/email and password.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        user = authenticate(username=identifier, password=password)
        if not user and '@' in identifier:
            # Allow login with registered email address (case-insensitive)
            matching_users = User.objects.filter(email__iexact=identifier)
            for candidate in matching_users:
                authed = authenticate(username=candidate.username, password=password)
                if authed:
                    user = authed
                    break

        if not user:
            return Response(
                {'error': 'Invalid credentials. Please verify your username/email and password.'},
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
        if not profile.is_org_admin:
            members_qs = members_qs.exclude(profile__role='OWNER')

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

            from .utils.scoring import calculate_user_performance_score
            punctuality_score = calculate_user_performance_score(m, organization=org)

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
                'punctuality_score': punctuality_score,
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


def _is_masked_password(value):
    if not value:
        return True
    return '•' in value or set(value) == {'*'}


class OrganizationEmailSettingsView(APIView):
    """GET/POST organization mail provider settings (Owner & active Supervisors only)."""
    permission_classes = [permissions.IsAuthenticated]

    def _get_supervisor_org(self, request):
        profile, _ = UserProfile.objects.get_or_create(user=request.user)
        if profile.account_type != 'ORGANIZATION' or not profile.organization or not profile.is_org_supervisor:
            return None
        return profile.organization

    def get(self, request):
        org = self._get_supervisor_org(request)
        if not org:
            return Response(
                {'error': 'Only Organization Owners and Supervisors can manage mail settings.'},
                status=status.HTTP_403_FORBIDDEN
            )

        settings_obj = OrganizationEmailSettings.objects.filter(organization=org).first()
        if settings_obj:
            data = OrganizationEmailSettingsSerializer(settings_obj).data
            data['is_configured'] = True
            return Response(data)

        default_email = (request.user.email or '').strip()
        default_display = f"BeforTym - {org.name}" if org.name else (f"BeforTym ({default_email})" if default_email else "BeforTym Notifications")
        return Response({
            'is_configured': False,
            'organization': org.id,
            'sender_email': default_email,
            'masked_app_password': '',
            'has_app_password': False,
            'display_name': default_display,
            'is_active': True,
            'updated_at': None,
        })

    def post(self, request):
        org = self._get_supervisor_org(request)
        if not org:
            return Response(
                {'error': 'Only Organization Owners and Supervisors can manage mail settings.'},
                status=status.HTTP_403_FORBIDDEN
            )

        sender_email = (request.data.get('sender_email') or '').strip()
        raw_password = (request.data.get('app_password') or '').replace(' ', '').strip()
        display_name = (request.data.get('display_name') or '').strip()
        is_active = request.data.get('is_active', True)
        if isinstance(is_active, str):
            is_active = is_active.lower() in ('true', '1', 'yes')
        else:
            is_active = bool(is_active)

        if not sender_email:
            return Response({'error': 'Sender email is required.'}, status=status.HTTP_400_BAD_REQUEST)

        existing = OrganizationEmailSettings.objects.filter(organization=org).first()
        if existing:
            app_password = existing.app_password if _is_masked_password(raw_password) else raw_password
            if not app_password:
                return Response({'error': 'Google App Password is required.'}, status=status.HTTP_400_BAD_REQUEST)
            existing.sender_email = sender_email
            existing.app_password = app_password
            existing.display_name = display_name or f"BeforTym - {org.name}"
            existing.is_active = is_active
            existing.save()
            settings_obj = existing
        else:
            if not raw_password or _is_masked_password(raw_password):
                return Response({'error': '16-character Google App Password is required.'}, status=status.HTTP_400_BAD_REQUEST)
            settings_obj = OrganizationEmailSettings.objects.create(
                organization=org,
                sender_email=sender_email,
                app_password=raw_password,
                display_name=display_name or f"BeforTym - {org.name}",
                is_active=is_active,
            )

        data = OrganizationEmailSettingsSerializer(settings_obj).data
        data['is_configured'] = True
        data['message'] = 'Mail provider settings saved and activated.' if settings_obj.is_active else 'Mail provider settings saved (automated reminders paused).'
        return Response(data, status=status.HTTP_200_OK)

    def delete(self, request):
        org = self._get_supervisor_org(request)
        if not org:
            return Response(
                {'error': 'Only Organization Owners and Supervisors can delete mail settings.'},
                status=status.HTTP_403_FORBIDDEN
            )

        deleted_count, _ = OrganizationEmailSettings.objects.filter(organization=org).delete()
        default_email = (request.user.email or '').strip()
        default_display = f"BeforTym - {org.name}" if org.name else (f"BeforTym ({default_email})" if default_email else "BeforTym Notifications")
        return Response({
            'is_configured': False,
            'organization': org.id,
            'sender_email': default_email,
            'masked_app_password': '',
            'has_app_password': False,
            'display_name': default_display,
            'is_active': True,
            'updated_at': None,
            'message': 'Saved mail provider settings deleted.' if deleted_count else 'No saved mail provider settings found.',
        }, status=status.HTTP_200_OK)


class OrganizationEmailTestConnectionView(APIView):
    """Test SMTP connection via smtp.gmail.com (port 587, TLS) by sending a test email."""
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        profile, _ = UserProfile.objects.get_or_create(user=request.user)
        if profile.account_type != 'ORGANIZATION' or not profile.organization or not profile.is_org_supervisor:
            return Response(
                {'error': 'Only Organization Owners and Supervisors can test mail settings.'},
                status=status.HTTP_403_FORBIDDEN
            )

        org = profile.organization
        existing = OrganizationEmailSettings.objects.filter(organization=org).first()

        sender_email = (request.data.get('sender_email') or (existing.sender_email if existing else '') or '').strip()
        raw_password = (request.data.get('app_password') or '').replace(' ', '').strip()
        display_name = (request.data.get('display_name') or (existing.display_name if existing else '') or '').strip()

        if _is_masked_password(raw_password):
            app_password = existing.app_password if existing else ''
        else:
            app_password = raw_password

        if not sender_email:
            return Response({'error': 'Sender email is required to test connection.'}, status=status.HTTP_400_BAD_REQUEST)
        if not app_password:
            return Response({'error': 'Google App Password is required to test connection.'}, status=status.HTTP_400_BAD_REQUEST)

        from_header = f"{display_name} <{sender_email}>" if display_name else sender_email

        try:
            connection = get_connection(
                backend='django.core.mail.backends.smtp.EmailBackend',
                host='smtp.gmail.com',
                port=587,
                username=sender_email,
                password=app_password,
                use_tls=True,
                fail_silently=False,
                timeout=15,
            )
            msg = EmailMessage(
                subject=f"[BeforTym] Test Email Connection - {org.name}",
                body=(
                    f"Hello,\n\n"
                    f"Your BeforTym mail provider connection for '{org.name}' is working properly!\n"
                    f"Sender: {from_header}\n"
                    f"SMTP Host: smtp.gmail.com:587 (TLS)\n"
                ),
                from_email=from_header,
                to=[sender_email],
                connection=connection,
            )
            msg.send(fail_silently=False)
            return Response({
                'success': True,
                'message': f"Test email sent successfully to {sender_email} via smtp.gmail.com:587."
            }, status=status.HTTP_200_OK)
        except Exception as exc:
            return Response({
                'success': False,
                'error': f"SMTP connection failed: {str(exc)}"
            }, status=status.HTTP_400_BAD_REQUEST)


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
                elif self.action in ['retrieve', 'update', 'partial_update', 'destroy', 'toggle_completed', 'send_reminder']:
                    queryset = Todo.objects.filter(organization=org)
                else:
                    # Default for supervisor if no specific scope is given: show their own tasks
                    queryset = Todo.objects.filter(organization=org, user=user)

                if not profile.is_org_admin:
                    queryset = queryset.exclude(user__profile__role='OWNER')
            else:
                # Organization Employee: strictly isolated to their own tasks within the org
                queryset = Todo.objects.filter(organization=org, user=user)
        else:
            # Personal account: 100% private and isolated, strictly their own tasks
            queryset = Todo.objects.filter(user=user)

        # Filter by project
        project_id = self.request.query_params.get('project_id', None)
        if project_id:
            queryset = queryset.filter(project_id=project_id)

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

        # Validate optional project belongs to the same organization
        project_obj = None
        project_id = self.request.data.get('project') or self.request.data.get('project_id')
        if project_id and org:
            try:
                project_obj = Project.objects.get(id=project_id, organization=org)
                if assigned_user not in project_obj.members.all():
                    project_obj.members.add(assigned_user)
            except Project.DoesNotExist:
                project_obj = None

        serializer.save(
            user=assigned_user,
            created_by=self.request.user,
            organization=org,
            project=project_obj,
        )
        _log_task_audit(serializer.instance, 'CREATED', self.request.user)

        todo = serializer.instance
        if todo.user_id != self.request.user.id:
            sender_name = _display_name_for_user(self.request.user)
            sender_role = _role_label_for_user(self.request.user)
            Notification.objects.create(
                recipient=todo.user,
                sender=self.request.user,
                organization=org,
                todo=todo,
                notification_type='TASK_ASSIGNED',
                title='New Task Assigned',
                message=f"{sender_name} ({sender_role}) assigned you task {todo.task_code}: {todo.title}",
            )

    def check_task_permission(self, todo):
        user = self.request.user
        profile, _ = UserProfile.objects.get_or_create(user=user)
        if profile.account_type == 'ORGANIZATION' and profile.organization == todo.organization:
            if profile.is_org_admin:
                return True
            if profile.is_org_supervisor:
                owner_profile = getattr(todo.user, 'profile', None)
                return not (owner_profile and owner_profile.role == 'OWNER')
            return todo.user == user
        elif todo.user == user:
            return True
        return False

    def can_toggle_completion(self, todo):
        user = self.request.user
        if todo.user == user:
            return True
        profile, _ = UserProfile.objects.get_or_create(user=user)
        return (
            profile.account_type == 'ORGANIZATION'
            and profile.organization == todo.organization
            and profile.is_org_admin
        )

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop('partial', False)
        todo = self.get_object()
        if not self.check_task_permission(todo):
            return Response({'error': 'Permission denied.'}, status=status.HTTP_403_FORBIDDEN)

        serializer = self.get_serializer(todo, data=request.data, partial=partial)
        serializer.is_valid(raise_exception=True)

        if 'is_completed' in serializer.validated_data:
            new_completed = serializer.validated_data['is_completed']
            if new_completed != todo.is_completed and not self.can_toggle_completion(todo):
                return Response(
                    {'error': 'Supervisors cannot mark another employee\'s task as completed or uncompleted.'},
                    status=status.HTTP_403_FORBIDDEN
                )

        was_completed = todo.is_completed
        self.perform_update(serializer)
        if serializer.instance.is_completed != was_completed:
            action_name = 'COMPLETED' if serializer.instance.is_completed else 'REOPENED'
            _log_task_audit(serializer.instance, action_name, request.user)
        try:
            from .services.reminders import check_and_send_performance_warning
            check_and_send_performance_warning(serializer.instance.user)
        except Exception:
            pass
        return Response(serializer.data)

    @action(detail=True, methods=['post'], url_path='toggle')
    def toggle_completed(self, request, pk=None):
        todo = self.get_object()
        if not self.check_task_permission(todo):
            return Response({'error': 'Permission denied.'}, status=status.HTTP_403_FORBIDDEN)
        if not self.can_toggle_completion(todo):
            return Response(
                {'error': 'Supervisors cannot mark another employee\'s task as completed or uncompleted.'},
                status=status.HTTP_403_FORBIDDEN
            )

        target_completed = not todo.is_completed
        if target_completed:
            uploaded_proof = request.FILES.get('completion_proof_image') or request.data.get('completion_proof_image')
            if uploaded_proof:
                todo.completion_proof_image = uploaded_proof
            if todo.requires_proof_image and not todo.completion_proof_image:
                return Response(
                    {'error': 'A proof-of-work image is required to complete this task.'},
                    status=status.HTTP_400_BAD_REQUEST
                )

        todo.is_completed = target_completed
        todo.save()
        _log_task_audit(todo, 'COMPLETED' if todo.is_completed else 'REOPENED', request.user)
        try:
            from .services.reminders import check_and_send_performance_warning
            check_and_send_performance_warning(todo.user)
        except Exception:
            pass
        return Response(self.get_serializer(todo).data)

    @action(detail=True, methods=['post'], url_path='send-reminder')
    def send_reminder(self, request, pk=None):
        """Manually send a deadline reminder email for an organization incomplete task (Admin/Supervisor only)."""
        profile, _ = UserProfile.objects.get_or_create(user=request.user)
        if profile.account_type != 'ORGANIZATION' or not profile.organization or not profile.is_org_supervisor:
            return Response(
                {'error': 'Only Organization Admins and Supervisors can send manual task reminders.'},
                status=status.HTTP_403_FORBIDDEN
            )

        todo = self.get_object()
        if not self.check_task_permission(todo) or not todo.organization_id:
            return Response({'error': 'Permission denied.'}, status=status.HTTP_403_FORBIDDEN)

        if todo.is_completed:
            return Response(
                {'error': 'Cannot send a reminder for an already completed task.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        from .services.reminders import send_task_reminder_email
        ok, message = send_task_reminder_email(todo, is_manual=True, sender_user=request.user)
        if not ok:
            return Response({'error': message}, status=status.HTTP_400_BAD_REQUEST)

        sender_name = _display_name_for_user(request.user)
        sender_role = _role_label_for_user(request.user)
        Notification.objects.create(
            recipient=todo.user,
            sender=request.user,
            organization=todo.organization,
            todo=todo,
            notification_type='TASK_REMINDER',
            title='Task Reminder',
            message=f"{sender_name} ({sender_role}) sent a reminder for {todo.task_code}: {todo.title}",
        )

        return Response({
            'message': message,
            'todo': self.get_serializer(todo).data,
        }, status=status.HTTP_200_OK)

    def destroy(self, request, *args, **kwargs):
        todo = self.get_object()
        if not self.check_task_permission(todo):
            return Response({'error': 'Permission denied.'}, status=status.HTTP_403_FORBIDDEN)
        _log_task_audit(todo, 'DELETED', request.user)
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


def _display_name_for_user(user):
    if not user:
        return ''
    full = f"{user.first_name} {user.last_name}".strip()
    return full or user.username


def _log_task_audit(todo, action, performed_by, details=''):
    """Record an immutable audit log entry for organization tasks."""
    if not todo or not todo.organization_id:
        return
    performer_profile = getattr(performed_by, 'profile', None) if performed_by else None
    performer_role = (performer_profile.role or 'EMPLOYEE') if performer_profile else 'EMPLOYEE'

    TaskAuditLog.objects.create(
        organization=todo.organization,
        task_id=todo.id,
        task_code=todo.task_code,
        task_title=todo.title,
        task_owner=todo.user,
        task_owner_name=_display_name_for_user(todo.user),
        action=action,
        performed_by=performed_by,
        performed_by_name=_display_name_for_user(performed_by),
        performed_by_role=performer_role,
        task_created_at=todo.created_at,
        task_completed_at=todo.completed_at,
        details=details,
    )


class OrganizationAuditLogsView(APIView):
    """Strictly Admin-only (OWNER) immutable task audit log endpoint."""
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        profile, _ = UserProfile.objects.get_or_create(user=request.user)
        if profile.account_type != 'ORGANIZATION' or not profile.organization or profile.role != 'OWNER':
            return Response(
                {'error': 'Only Organization Admins (Owners) can view task audit logs.'},
                status=status.HTTP_403_FORBIDDEN
            )

        logs = TaskAuditLog.objects.filter(organization=profile.organization).order_by('-timestamp')

        action_filter = (request.query_params.get('action') or '').strip().upper()
        if action_filter in ['CREATED', 'COMPLETED', 'REOPENED', 'DELETED']:
            logs = logs.filter(action=action_filter)

        search = (request.query_params.get('search') or '').strip()
        if search:
            logs = logs.filter(
                Q(task_code__icontains=search)
                | Q(task_title__icontains=search)
                | Q(task_owner_name__icontains=search)
                | Q(performed_by_name__icontains=search)
            )

        return Response(TaskAuditLogSerializer(logs, many=True).data)


def _role_label_for_user(user):
    profile = getattr(user, 'profile', None)
    if not profile:
        return 'Member'
    if profile.role == 'OWNER':
        return 'Admin'
    if profile.role == 'SUPERVISOR' or profile.can_supervise:
        return 'Supervisor'
    return 'Employee'


class NotificationListView(APIView):
    """Return unread count and latest 30 notifications for the logged-in user."""
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        qs = Notification.objects.filter(recipient=request.user).order_by('-created_at')
        unread_count = qs.filter(is_read=False).count()
        latest = qs[:30]
        return Response({
            'unread_count': unread_count,
            'notifications': NotificationSerializer(latest, many=True).data,
        })


class NotificationMarkReadView(APIView):
    """Mark a single notification owned by request.user as read."""
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk):
        try:
            notif = Notification.objects.get(pk=pk, recipient=request.user)
        except Notification.DoesNotExist:
            return Response({'error': 'Notification not found.'}, status=status.HTTP_404_NOT_FOUND)

        if not notif.is_read:
            notif.is_read = True
            notif.save(update_fields=['is_read'])
        return Response(NotificationSerializer(notif).data)


class NotificationMarkAllReadView(APIView):
    """Mark all unread notifications for request.user as read."""
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        updated = Notification.objects.filter(recipient=request.user, is_read=False).update(is_read=True)
        return Response({'marked_read': updated, 'unread_count': 0})


def _sanitize_sheet_title(title, existing_titles):
    """Sanitize an Excel worksheet title to <= 31 chars and ensure uniqueness."""
    invalid = set('[]:*?/\\')
    cleaned = ''.join('_' if ch in invalid else ch for ch in (title or 'Sheet')).strip() or 'Sheet'
    base = cleaned[:31]
    candidate = base
    idx = 2
    while candidate in existing_titles:
        suffix = f" ({idx})"
        candidate = f"{base[:31 - len(suffix)]}{suffix}"
        idx += 1
    existing_titles.add(candidate)
    return candidate


class ProjectViewSet(viewsets.ModelViewSet):
    """Organization-only Project Folders with RBAC and multi-sheet .xlsx export."""
    serializer_class = ProjectSerializer
    permission_classes = [permissions.IsAuthenticated]

    def _get_org_profile(self, request):
        profile, _ = UserProfile.objects.get_or_create(user=request.user)
        if profile.account_type != 'ORGANIZATION' or not profile.organization:
            return None
        return profile

    def get_queryset(self):
        profile = self._get_org_profile(self.request)
        if not profile:
            return Project.objects.none()
        qs = Project.objects.filter(organization=profile.organization)
        if not profile.is_org_supervisor:
            qs = qs.filter(members=self.request.user)
        return qs.distinct()

    def list(self, request, *args, **kwargs):
        if not self._get_org_profile(request):
            return Response(
                {'error': 'Project Folders are only available for Organization accounts.'},
                status=status.HTTP_403_FORBIDDEN
            )
        return super().list(request, *args, **kwargs)

    def retrieve(self, request, *args, **kwargs):
        if not self._get_org_profile(request):
            return Response(
                {'error': 'Project Folders are only available for Organization accounts.'},
                status=status.HTTP_403_FORBIDDEN
            )
        return super().retrieve(request, *args, **kwargs)

    def create(self, request, *args, **kwargs):
        profile = self._get_org_profile(request)
        if not profile or not profile.is_org_supervisor:
            return Response(
                {'error': 'Only Organization Admins and Supervisors can create projects.'},
                status=status.HTTP_403_FORBIDDEN
            )

        name = (request.data.get('name') or '').strip()
        if not name:
            return Response({'error': 'Project name is required.'}, status=status.HTTP_400_BAD_REQUEST)

        project = Project.objects.create(
            organization=profile.organization,
            name=name,
            description=(request.data.get('description') or '').strip(),
            created_by=request.user,
        )

        member_ids = request.data.get('member_ids') or []
        if isinstance(member_ids, list) and member_ids:
            members = User.objects.filter(id__in=member_ids, profile__organization=profile.organization)
            if not profile.is_org_admin:
                members = members.exclude(profile__role='OWNER')
            project.members.add(*members)

        serializer = self.get_serializer(project)
        return Response(serializer.data, status=status.HTTP_201_CREATED)

    def destroy(self, request, *args, **kwargs):
        profile = self._get_org_profile(request)
        if not profile or not profile.is_org_admin:
            return Response(
                {'error': 'Only Organization Admins (Owners) can delete projects.'},
                status=status.HTTP_403_FORBIDDEN
            )
        return super().destroy(request, *args, **kwargs)

    @action(detail=True, methods=['post'], url_path='add-member')
    def add_member(self, request, pk=None):
        profile = self._get_org_profile(request)
        if not profile or not profile.is_org_supervisor:
            return Response(
                {'error': 'Only Organization Admins and Supervisors can add members to a project.'},
                status=status.HTTP_403_FORBIDDEN
            )

        project = self.get_object()
        user_id = request.data.get('user_id')
        if not user_id:
            return Response({'error': 'user_id is required.'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            target_user = User.objects.get(id=user_id, profile__organization=profile.organization)
        except User.DoesNotExist:
            return Response({'error': 'Organization member not found.'}, status=status.HTTP_404_NOT_FOUND)

        if not profile.is_org_admin and getattr(target_user, 'profile', None) and target_user.profile.role == 'OWNER':
            return Response(
                {'error': 'Supervisors cannot add Organization Owners to a project.'},
                status=status.HTTP_403_FORBIDDEN
            )

        project.members.add(target_user)
        return Response(self.get_serializer(project).data, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'], url_path='remove-member')
    def remove_member(self, request, pk=None):
        profile = self._get_org_profile(request)
        if not profile or not profile.is_org_admin:
            return Response(
                {'error': 'Only Organization Admins (Owners) can remove members from a project.'},
                status=status.HTTP_403_FORBIDDEN
            )

        project = self.get_object()
        user_id = request.data.get('user_id')
        if not user_id:
            return Response({'error': 'user_id is required.'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            target_user = User.objects.get(id=user_id, profile__organization=profile.organization)
        except User.DoesNotExist:
            return Response({'error': 'Organization member not found.'}, status=status.HTTP_404_NOT_FOUND)

        project.members.remove(target_user)
        return Response(self.get_serializer(project).data, status=status.HTTP_200_OK)

    @action(detail=True, methods=['get'], url_path='export-excel')
    def export_excel(self, request, pk=None):
        profile = self._get_org_profile(request)
        if not profile or not profile.is_org_supervisor:
            return Response(
                {'error': 'Only Organization Admins and Supervisors can export project Excel sheets.'},
                status=status.HTTP_403_FORBIDDEN
            )

        project = self.get_object()

        import io
        from django.http import HttpResponse
        import openpyxl
        from openpyxl.styles import Font, PatternFill, Alignment, Border, Side

        wb = openpyxl.Workbook()
        # Remove default empty sheet after building ours, or reuse it for summary
        summary_ws = wb.active
        existing_titles = set()
        summary_ws.title = _sanitize_sheet_title('All Members Summary', existing_titles)

        header_fill = PatternFill(start_color='4F46E5', end_color='4F46E5', fill_type='solid')
        header_font = Font(bold=True, color='FFFFFF', size=11)
        thin_side = Side(style='thin', color='CBD5E1')
        cell_border = Border(left=thin_side, right=thin_side, top=thin_side, bottom=thin_side)
        wrap_align = Alignment(vertical='top', wrap_text=True)

        now = timezone.now()

        def compute_status(task):
            if task.is_completed:
                return 'Completed'
            if task.deadline and now > task.deadline:
                return 'Overdue'
            return 'Active'

        def populate_sheet(ws, headers, rows):
            ws.append(headers)
            for col_idx in range(1, len(headers) + 1):
                c = ws.cell(row=1, column=col_idx)
                c.fill = header_fill
                c.font = header_font
                c.alignment = Alignment(horizontal='left', vertical='center', wrap_text=True)
                c.border = cell_border
            ws.row_dimensions[1].height = 24

            for r_idx, row_vals in enumerate(rows, start=2):
                ws.append(row_vals)
                for col_idx in range(1, len(headers) + 1):
                    c = ws.cell(row=r_idx, column=col_idx)
                    c.alignment = wrap_align
                    c.border = cell_border

            for col_idx, col_cells in enumerate(ws.columns, start=1):
                max_len = 0
                for cell in col_cells:
                    val = str(cell.value or '')
                    longest_line = max((len(line) for line in val.splitlines()), default=0)
                    if longest_line > max_len:
                        max_len = longest_line
                col_letter = openpyxl.utils.get_column_letter(col_idx)
                ws.column_dimensions[col_letter].width = min(max(max_len + 4, 14), 48)

        # 1. Summary sheet across all project tasks
        all_tasks = project.tasks.select_related('user', 'created_by').order_by('deadline')
        if not profile.is_org_admin:
            all_tasks = all_tasks.exclude(user__profile__role='OWNER')

        summary_headers = [
            'Task ID', 'Task Title', 'Description', 'Assignee',
            'Priority', 'Status', 'Due Date & Time', 'Assigned By', 'Completed At'
        ]
        summary_rows = []
        for t in all_tasks:
            summary_rows.append([
                t.task_code,
                t.title,
                t.description or '',
                _display_name_for_user(t.user),
                t.priority,
                compute_status(t),
                t.deadline.strftime('%Y-%m-%d %H:%M UTC') if t.deadline else '',
                _display_name_for_user(t.created_by) if t.created_by else _display_name_for_user(t.user),
                t.completed_at.strftime('%Y-%m-%d %H:%M UTC') if t.completed_at else '—',
            ])
        populate_sheet(summary_ws, summary_headers, summary_rows)

        # 2. One worksheet per visible member in the project
        members_qs = project.members.select_related('profile').order_by('date_joined')
        if not profile.is_org_admin:
            members_qs = members_qs.exclude(profile__role='OWNER')

        member_headers = [
            'Task ID', 'Task Title', 'Description', 'Priority',
            'Status', 'Due Date & Time', 'Assigned By', 'Completed At'
        ]
        for member in members_qs:
            member_name = _display_name_for_user(member)
            ws_title = _sanitize_sheet_title(f"{member_name} Task Sheet", existing_titles)
            ws = wb.create_sheet(title=ws_title)
            member_tasks = project.tasks.filter(user=member).select_related('created_by').order_by('deadline')
            member_rows = []
            for t in member_tasks:
                member_rows.append([
                    t.task_code,
                    t.title,
                    t.description or '',
                    t.priority,
                    compute_status(t),
                    t.deadline.strftime('%Y-%m-%d %H:%M UTC') if t.deadline else '',
                    _display_name_for_user(t.created_by) if t.created_by else member_name,
                    t.completed_at.strftime('%Y-%m-%d %H:%M UTC') if t.completed_at else '—',
                ])
            populate_sheet(ws, member_headers, member_rows)

        buf = io.BytesIO()
        wb.save(buf)
        buf.seek(0)

        safe_proj_name = ''.join(ch if ch.isalnum() or ch in ('-', '_') else '_' for ch in project.name).strip('_') or 'Project'
        response = HttpResponse(
            buf.getvalue(),
            content_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        )
        response['Content-Disposition'] = f'attachment; filename="{safe_proj_name}_Tasks.xlsx"'
        return response


class SuperAdminOverviewView(APIView):
    """
    Platform-wide analytics and organization hierarchy tree strictly for Product Owner (is_superuser).
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        if not request.user.is_superuser:
            return Response(
                {'error': 'Forbidden. Platform SuperAdmin access required.'},
                status=status.HTTP_403_FORBIDDEN
            )

        now = timezone.now()
        non_superusers = User.objects.filter(is_superuser=False).select_related('profile', 'profile__organization')

        personal_qs = non_superusers.filter(Q(profile__account_type='PERSONAL') | Q(profile__isnull=True))
        org_members_qs = non_superusers.filter(profile__account_type='ORGANIZATION', profile__organization__isnull=False)

        total_users = non_superusers.count()
        personal_users_count = personal_qs.count()
        org_members_count = org_members_qs.count()
        organizations_qs = Organization.objects.select_related('owner').order_by('name')
        organizations_count = organizations_qs.count()

        all_tasks = Todo.objects.all()
        total_tasks = all_tasks.count()
        completed_tasks = all_tasks.filter(is_completed=True).count()
        active_tasks = all_tasks.filter(is_completed=False).count()
        overdue_tasks = all_tasks.filter(is_completed=False, deadline__lt=now).count()
        completion_rate_percent = round((completed_tasks / total_tasks) * 100, 1) if total_tasks > 0 else 0.0

        priority_breakdown = {
            'High': all_tasks.filter(priority='High').count(),
            'Medium': all_tasks.filter(priority='Medium').count(),
            'Low': all_tasks.filter(priority='Low').count(),
        }

        personal_percent = round((personal_users_count / total_users) * 100, 1) if total_users > 0 else 0.0
        org_percent = round((org_members_count / total_users) * 100, 1) if total_users > 0 else 0.0

        organizations_data = []
        for org in organizations_qs:
            members = User.objects.filter(profile__organization=org).select_related('profile').order_by('date_joined')
            org_tasks = Todo.objects.filter(organization=org)

            owner_data = None
            supervisors_list = []
            employees_list = []

            for m in members:
                m_prof = getattr(m, 'profile', None)
                m_role = m_prof.role if m_prof else 'EMPLOYEE'
                m_tasks = org_tasks.filter(user=m)
                m_total = m_tasks.count()
                m_active = m_tasks.filter(is_completed=False).count()
                m_completed = m_tasks.filter(is_completed=True).count()

                member_entry = {
                    'id': m.id,
                    'username': m.username,
                    'full_name': _display_name_for_user(m),
                    'email': m.email,
                    'task_count': m_total,
                    'active_tasks': m_active,
                    'completed_tasks': m_completed,
                }

                if m_role == 'OWNER':
                    owner_data = {
                        'id': m.id,
                        'username': m.username,
                        'full_name': _display_name_for_user(m),
                        'email': m.email,
                        'task_count': m_total,
                    }
                elif m_role == 'SUPERVISOR' or (m_prof and m_prof.can_supervise):
                    supervisors_list.append(member_entry)
                else:
                    employees_list.append(member_entry)

            projects_list = [
                {
                    'id': p.id,
                    'name': p.name,
                    'members_count': p.members.count(),
                    'tasks_count': p.tasks.count(),
                }
                for p in org.projects.all().order_by('-created_at')
            ]

            organizations_data.append({
                'id': org.id,
                'name': org.name,
                'domain': org.domain,
                'created_at': org.created_at,
                'total_members': members.count(),
                'total_tasks': org_tasks.count(),
                'active_tasks': org_tasks.filter(is_completed=False).count(),
                'completed_tasks': org_tasks.filter(is_completed=True).count(),
                'owner': owner_data,
                'supervisors': supervisors_list,
                'employees': employees_list,
                'projects': projects_list,
            })

        personal_users_data = []
        for pu in personal_qs.order_by('-date_joined'):
            pu_tasks = Todo.objects.filter(user=pu, organization__isnull=True)
            personal_users_data.append({
                'id': pu.id,
                'username': pu.username,
                'full_name': _display_name_for_user(pu),
                'email': pu.email,
                'date_joined': pu.date_joined,
                'total_tasks': pu_tasks.count(),
                'completed_tasks': pu_tasks.filter(is_completed=True).count(),
            })

        return Response({
            'summary': {
                'total_users': total_users,
                'personal_users_count': personal_users_count,
                'organizations_count': organizations_count,
                'org_members_count': org_members_count,
                'total_tasks': total_tasks,
                'active_tasks': active_tasks,
                'completed_tasks': completed_tasks,
                'overdue_tasks': overdue_tasks,
                'completion_rate_percent': completion_rate_percent,
                'priority_breakdown': priority_breakdown,
                'user_split': {
                    'personal_count': personal_users_count,
                    'org_count': org_members_count,
                    'personal_percent': personal_percent,
                    'org_percent': org_percent,
                },
            },
            'organizations': organizations_data,
            'personal_users': personal_users_data,
        })


class ContactQueryCreateView(APIView):
    """Submit a Contact Us query (Guest, Personal, or Organization) and notify SuperAdmins."""
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        is_authed = bool(request.user and request.user.is_authenticated)
        profile = None
        if is_authed:
            profile, _ = UserProfile.objects.get_or_create(user=request.user)

        default_name = _display_name_for_user(request.user) if is_authed else ''
        default_email = (request.user.email or '') if is_authed else ''
        name = (request.data.get('name') or default_name).strip()
        email = (request.data.get('email') or default_email).strip()
        category = (request.data.get('category') or 'General').strip()
        subject = (request.data.get('subject') or '').strip()
        message = (request.data.get('message') or '').strip()

        if not name or not email or not subject or not message:
            return Response(
                {'error': 'Name, email, subject, and message are required.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        org_name = (
            profile.organization.name
            if (profile and profile.account_type == 'ORGANIZATION' and profile.organization)
            else ''
        )
        account_type = profile.account_type if profile else 'GUEST'

        query = ContactQuery.objects.create(
            user=request.user if is_authed else None,
            name=name,
            email=email,
            account_type=account_type,
            organization_name=org_name,
            category=category,
            subject=subject,
            message=message,
        )

        scope_label = f"{org_name} (Organization)" if org_name else ("Personal Account" if is_authed else "Visitor")
        snippet = message[:140] + ('...' if len(message) > 140 else '')
        superusers = User.objects.filter(is_superuser=True)
        for sa in superusers:
            Notification.objects.create(
                recipient=sa,
                sender=request.user if is_authed else None,
                organization=profile.organization if org_name else None,
                notification_type='CONTACT_QUERY',
                title=f"New Query: {subject}",
                message=f"{name} [{scope_label}] ({category}): {snippet}",
            )

        return Response({
            'message': 'Your query has been sent to the BeforTym SuperAdmin team!',
            'query': ContactQuerySerializer(query).data,
        }, status=status.HTTP_201_CREATED)


class SuperAdminQueriesView(APIView):
    """List all Contact Us queries strictly for Platform SuperAdmin (is_superuser)."""
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        if not request.user.is_superuser:
            return Response(
                {'error': 'Forbidden. Platform SuperAdmin access required.'},
                status=status.HTTP_403_FORBIDDEN
            )
        queries = ContactQuery.objects.select_related('user').order_by('-created_at')
        return Response(ContactQuerySerializer(queries, many=True).data)


class SuperAdminQueryDetailView(APIView):
    """Update status of a ContactQuery (NEW / REVIEWED / RESOLVED) for SuperAdmin."""
    permission_classes = [permissions.IsAuthenticated]

    def patch(self, request, pk):
        if not request.user.is_superuser:
            return Response(
                {'error': 'Forbidden. Platform SuperAdmin access required.'},
                status=status.HTTP_403_FORBIDDEN
            )
        try:
            query = ContactQuery.objects.get(pk=pk)
        except ContactQuery.DoesNotExist:
            return Response({'error': 'Query not found.'}, status=status.HTTP_404_NOT_FOUND)

        new_status = (request.data.get('status') or '').strip().upper()
        if new_status not in ['NEW', 'REVIEWED', 'RESOLVED']:
            return Response({'error': 'Invalid status.'}, status=status.HTTP_400_BAD_REQUEST)

        query.status = new_status
        query.save(update_fields=['status'])
        return Response(ContactQuerySerializer(query).data)
