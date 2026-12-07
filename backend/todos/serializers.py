import secrets
from datetime import timedelta
from django.utils import timezone
from django.contrib.auth.models import User
from rest_framework import serializers

from .models import Todo, Organization, UserProfile, OrganizationInvitation, OrganizationEmailSettings


class OrganizationSerializer(serializers.ModelSerializer):
    owner_username = serializers.ReadOnlyField(source='owner.username')
    members_count = serializers.SerializerMethodField()

    class Meta:
        model = Organization
        fields = ['id', 'name', 'domain', 'owner', 'owner_username', 'members_count', 'created_at']
        read_only_fields = ['id', 'owner', 'owner_username', 'members_count', 'created_at']

    def get_members_count(self, obj):
        return obj.members.count()


class UserProfileSerializer(serializers.ModelSerializer):
    organization = OrganizationSerializer(read_only=True)
    is_org_admin = serializers.ReadOnlyField()
    is_org_supervisor = serializers.ReadOnlyField()

    class Meta:
        model = UserProfile
        fields = [
            'account_type',
            'organization',
            'role',
            'can_supervise',
            'is_org_admin',
            'is_org_supervisor',
        ]


class UserSerializer(serializers.ModelSerializer):
    profile = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            'id',
            'username',
            'email',
            'first_name',
            'last_name',
            'is_staff',
            'is_superuser',
            'date_joined',
            'profile',
        ]
        read_only_fields = ['id', 'is_staff', 'is_superuser', 'date_joined']

    def get_profile(self, obj):
        profile, _ = UserProfile.objects.get_or_create(user=obj)
        return UserProfileSerializer(profile).data


class RegisterSerializer(serializers.Serializer):
    username = serializers.CharField(max_length=150)
    email = serializers.EmailField(required=False, allow_blank=True)
    password = serializers.CharField(write_only=True, min_length=6)
    first_name = serializers.CharField(required=False, allow_blank=True, default='')
    last_name = serializers.CharField(required=False, allow_blank=True, default='')

    # Multi-tenancy fields
    account_type = serializers.ChoiceField(
        choices=UserProfile.ACCOUNT_TYPE_CHOICES,
        default='PERSONAL'
    )
    org_name = serializers.CharField(required=False, allow_blank=True, default='')
    org_domain = serializers.CharField(required=False, allow_blank=True, default='')

    def validate_username(self, value):
        if User.objects.filter(username__iexact=value).exists():
            raise serializers.ValidationError("A user with that username already exists.")
        return value

    def validate(self, attrs):
        account_type = attrs.get('account_type', 'PERSONAL')
        if account_type == 'ORGANIZATION':
            org_name = attrs.get('org_name', '').strip()
            if not org_name:
                raise serializers.ValidationError({"org_name": "Organization Name is required for Organization accounts."})
            
            email = attrs.get('email', '').strip()
            if not email:
                raise serializers.ValidationError({"email": "Corporate email address is required for Organization accounts."})
            
            # Auto-infer domain from email if not provided
            org_domain = attrs.get('org_domain', '').strip()
            if not org_domain and '@' in email:
                attrs['org_domain'] = email.split('@')[1].lower()
            elif org_domain:
                attrs['org_domain'] = org_domain.lower()

        return attrs

    def create(self, validated_data):
        account_type = validated_data.get('account_type', 'PERSONAL')
        user = User.objects.create_user(
            username=validated_data['username'],
            email=validated_data.get('email', ''),
            password=validated_data['password'],
            first_name=validated_data.get('first_name', ''),
            last_name=validated_data.get('last_name', '')
        )

        profile, _ = UserProfile.objects.get_or_create(user=user)

        if account_type == 'ORGANIZATION':
            org_name = validated_data.get('org_name', '').strip()
            org_domain = validated_data.get('org_domain', '').strip()
            org = Organization.objects.create(
                name=org_name,
                domain=org_domain,
                owner=user
            )
            profile.account_type = 'ORGANIZATION'
            profile.organization = org
            profile.role = 'OWNER'
            profile.can_supervise = True
            profile.save()
        else:
            profile.account_type = 'PERSONAL'
            profile.organization = None
            profile.role = None
            profile.can_supervise = False
            profile.save()

        return user


class OrganizationInvitationSerializer(serializers.ModelSerializer):
    invited_by_username = serializers.ReadOnlyField(source='invited_by.username')
    organization_name = serializers.ReadOnlyField(source='organization.name')
    is_valid = serializers.ReadOnlyField()
    is_expired = serializers.ReadOnlyField()

    class Meta:
        model = OrganizationInvitation
        fields = [
            'id',
            'organization',
            'organization_name',
            'email',
            'token',
            'role',
            'is_accepted',
            'is_expired',
            'is_valid',
            'expires_at',
            'created_at',
            'invited_by_username',
        ]
        read_only_fields = [
            'id',
            'organization',
            'organization_name',
            'token',
            'is_accepted',
            'is_expired',
            'is_valid',
            'expires_at',
            'created_at',
            'invited_by_username',
        ]


class AcceptInviteSerializer(serializers.Serializer):
    token = serializers.CharField()
    username = serializers.CharField(max_length=150)
    password = serializers.CharField(write_only=True, min_length=6)
    first_name = serializers.CharField(required=False, allow_blank=True, default='')
    last_name = serializers.CharField(required=False, allow_blank=True, default='')

    def validate_username(self, value):
        if User.objects.filter(username__iexact=value).exists():
            raise serializers.ValidationError("A user with that username already exists.")
        return value

    def validate(self, attrs):
        token = attrs.get('token')
        try:
            invitation = OrganizationInvitation.objects.get(token=token)
        except OrganizationInvitation.DoesNotExist:
            raise serializers.ValidationError({"token": "Invalid invitation token."})

        if invitation.is_accepted:
            raise serializers.ValidationError({"token": "This invitation has already been accepted."})

        if invitation.is_expired:
            raise serializers.ValidationError({"token": "This invitation has expired. Please request a new invite."})

        attrs['invitation'] = invitation
        return attrs

    def create(self, validated_data):
        invitation = validated_data['invitation']
        user = User.objects.create_user(
            username=validated_data['username'],
            email=invitation.email,
            password=validated_data['password'],
            first_name=validated_data.get('first_name', ''),
            last_name=validated_data.get('last_name', '')
        )

        profile, _ = UserProfile.objects.get_or_create(user=user)
        profile.account_type = 'ORGANIZATION'
        profile.organization = invitation.organization
        profile.role = invitation.role or 'EMPLOYEE'
        profile.can_supervise = (invitation.role == 'SUPERVISOR')
        profile.save()

        invitation.is_accepted = True
        invitation.save()

        return user


class MemberSummarySerializer(serializers.Serializer):
    id = serializers.IntegerField()
    username = serializers.CharField()
    email = serializers.CharField()
    first_name = serializers.CharField()
    last_name = serializers.CharField()
    full_name = serializers.SerializerMethodField()
    role = serializers.CharField()
    can_supervise = serializers.BooleanField()
    date_joined = serializers.DateTimeField()
    total_tasks = serializers.IntegerField()
    active_tasks = serializers.IntegerField()
    completed_tasks = serializers.IntegerField()
    urgent_tasks = serializers.IntegerField()

    def get_full_name(self, obj):
        name = f"{obj.get('first_name', '')} {obj.get('last_name', '')}".strip()
        return name if name else obj.get('username')


class TodoSerializer(serializers.ModelSerializer):
    user_username = serializers.ReadOnlyField(source='user.username')
    user_first_name = serializers.ReadOnlyField(source='user.first_name')
    user_last_name = serializers.ReadOnlyField(source='user.last_name')
    organization_name = serializers.ReadOnlyField(source='organization.name')
    is_overdue = serializers.ReadOnlyField()
    minutes_until_deadline = serializers.ReadOnlyField()

    class Meta:
        model = Todo
        fields = [
            'id',
            'user',
            'user_username',
            'user_first_name',
            'user_last_name',
            'organization',
            'organization_name',
            'title',
            'description',
            'deadline',
            'priority',
            'image',
            'is_completed',
            'created_at',
            'updated_at',
            'is_overdue',
            'minutes_until_deadline',
        ]


def mask_app_password(password):
    if not password:
        return ''
    if len(password) <= 4:
        return '•' * len(password)
    return ('•' * 12) + password[-4:]


class OrganizationEmailSettingsSerializer(serializers.ModelSerializer):
    masked_app_password = serializers.SerializerMethodField()
    has_app_password = serializers.SerializerMethodField()

    class Meta:
        model = OrganizationEmailSettings
        fields = [
            'id',
            'organization',
            'sender_email',
            'masked_app_password',
            'has_app_password',
            'display_name',
            'is_active',
            'updated_at',
        ]
        read_only_fields = ['id', 'organization', 'masked_app_password', 'has_app_password', 'updated_at']

    def get_masked_app_password(self, obj):
        return mask_app_password(obj.app_password)

    def get_has_app_password(self, obj):
        return bool(obj.app_password)
        read_only_fields = [
            'id',
            'user',
            'user_username',
            'user_first_name',
            'user_last_name',
            'organization',
            'organization_name',
            'created_at',
            'updated_at',
            'is_overdue',
            'minutes_until_deadline',
        ]


def mask_app_password(password):
    if not password:
        return ''
    if len(password) <= 4:
        return '•' * len(password)
    return ('•' * 12) + password[-4:]


class OrganizationEmailSettingsSerializer(serializers.ModelSerializer):
    masked_app_password = serializers.SerializerMethodField()
    has_app_password = serializers.SerializerMethodField()

    class Meta:
        model = OrganizationEmailSettings
        fields = [
            'id',
            'organization',
            'sender_email',
            'masked_app_password',
            'has_app_password',
            'display_name',
            'is_active',
            'updated_at',
        ]
        read_only_fields = ['id', 'organization', 'masked_app_password', 'has_app_password', 'updated_at']

    def get_masked_app_password(self, obj):
        return mask_app_password(obj.app_password)

    def get_has_app_password(self, obj):
        return bool(obj.app_password)
