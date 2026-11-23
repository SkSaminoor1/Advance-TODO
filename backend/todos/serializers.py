from rest_framework import serializers
from django.contrib.auth.models import User
from .models import Todo


class UserSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ['id', 'username', 'email', 'first_name', 'last_name', 'is_staff', 'is_superuser', 'date_joined']
        read_only_fields = ['id', 'is_staff', 'is_superuser', 'date_joined']


class RegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, min_length=6)

    class Meta:
        model = User
        fields = ['username', 'email', 'password']

    def validate_username(self, value):
        if User.objects.filter(username__iexact=value).exists():
            raise serializers.ValidationError("A user with that username already exists.")
        return value

    def create(self, validated_data):
        user = User.objects.create_user(
            username=validated_data['username'],
            email=validated_data.get('email', ''),
            password=validated_data['password']
        )
        return user


class TodoSerializer(serializers.ModelSerializer):
    user_username = serializers.ReadOnlyField(source='user.username')
    is_overdue = serializers.ReadOnlyField()
    minutes_until_deadline = serializers.ReadOnlyField()

    class Meta:
        model = Todo
        fields = [
            'id',
            'user',
            'user_username',
            'title',
            'description',
            'deadline',
            'priority',
            'is_completed',
            'created_at',
            'updated_at',
            'is_overdue',
            'minutes_until_deadline',
        ]
        read_only_fields = ['id', 'user', 'created_at', 'updated_at', 'is_overdue', 'minutes_until_deadline']
