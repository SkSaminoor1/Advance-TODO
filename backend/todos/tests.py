from django.test import TestCase
from django.contrib.auth.models import User
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework import status
from datetime import timedelta
from .models import Todo


class TodoAPITestCase(TestCase):
    def setUp(self):
        self.client = APIClient()

        # Create two distinct users to verify isolation
        self.user1 = User.objects.create_user(username='user1', password='password123', email='user1@example.com')
        self.user2 = User.objects.create_user(username='user2', password='password123', email='user2@example.com')

        # Create tasks for user1
        self.deadline1 = timezone.now() + timedelta(hours=2)
        self.todo1 = Todo.objects.create(
            user=self.user1,
            title='User1 Task 1',
            description='Description 1',
            deadline=self.deadline1,
            priority='High',
            is_completed=False
        )
        self.todo2 = Todo.objects.create(
            user=self.user1,
            title='User1 Task 2 (Completed)',
            description='Description 2',
            deadline=timezone.now() + timedelta(days=1),
            priority='Medium',
            is_completed=True
        )

        # Create task for user2
        self.todo_user2 = Todo.objects.create(
            user=self.user2,
            title='User2 Task',
            description='User 2 Private Task',
            deadline=timezone.now() + timedelta(hours=5),
            priority='Low',
            is_completed=False
        )

    def test_registration_and_login(self):
        # Register new user
        reg_resp = self.client.post('/api/auth/register/', {
            'username': 'newuser',
            'email': 'newuser@example.com',
            'password': 'strongpassword123'
        }, format='json')
        self.assertEqual(reg_resp.status_code, status.HTTP_201_CREATED)
        self.assertIn('token', reg_resp.data)
        self.assertEqual(reg_resp.data['user']['username'], 'newuser')

        # Login
        login_resp = self.client.post('/api/auth/login/', {
            'username': 'newuser',
            'password': 'strongpassword123'
        }, format='json')
        self.assertEqual(login_resp.status_code, status.HTTP_200_OK)
        self.assertIn('token', login_resp.data)

        # Get current user
        self.client.credentials(HTTP_AUTHORIZATION='Token ' + login_resp.data['token'])
        user_resp = self.client.get('/api/auth/user/')
        self.assertEqual(user_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(user_resp.data['user']['username'], 'newuser')

    def test_user_task_isolation(self):
        # Login as user1
        login_resp = self.client.post('/api/auth/login/', {
            'username': 'user1',
            'password': 'password123'
        }, format='json')
        token = login_resp.data['token']
        self.client.credentials(HTTP_AUTHORIZATION='Token ' + token)

        # User1 lists tasks - should only see their 2 tasks
        resp = self.client.get('/api/todos/')
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertEqual(len(resp.data), 2)
        titles = [item['title'] for item in resp.data]
        self.assertIn('User1 Task 1', titles)
        self.assertNotIn('User2 Task', titles)

        # User1 tries to access user2's task directly - should 404
        user2_task_resp = self.client.get(f'/api/todos/{self.todo_user2.id}/')
        self.assertEqual(user2_task_resp.status_code, status.HTTP_404_NOT_FOUND)

    def test_filter_active_tasks(self):
        login_resp = self.client.post('/api/auth/login/', {
            'username': 'user1',
            'password': 'password123'
        }, format='json')
        self.client.credentials(HTTP_AUTHORIZATION='Token ' + login_resp.data['token'])

        # Filter active (incomplete) tasks
        resp = self.client.get('/api/todos/?is_completed=false')
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertEqual(len(resp.data), 1)
        self.assertEqual(resp.data[0]['title'], 'User1 Task 1')

        # Filter completed tasks
        resp_comp = self.client.get('/api/todos/?is_completed=true')
        self.assertEqual(resp_comp.status_code, status.HTTP_200_OK)
        self.assertEqual(len(resp_comp.data), 1)
        self.assertEqual(resp_comp.data[0]['title'], 'User1 Task 2 (Completed)')

    def test_create_and_toggle_task(self):
        login_resp = self.client.post('/api/auth/login/', {
            'username': 'user1',
            'password': 'password123'
        }, format='json')
        self.client.credentials(HTTP_AUTHORIZATION='Token ' + login_resp.data['token'])

        # Create task
        new_deadline = (timezone.now() + timedelta(hours=1)).isoformat()
        create_resp = self.client.post('/api/todos/', {
            'title': 'Brand New Task',
            'description': 'Details here',
            'deadline': new_deadline,
            'priority': 'High'
        }, format='json')
        self.assertEqual(create_resp.status_code, status.HTTP_201_CREATED)
        task_id = create_resp.data['id']
        self.assertFalse(create_resp.data['is_completed'])

        # Toggle task
        toggle_resp = self.client.post(f'/api/todos/{task_id}/toggle/')
        self.assertEqual(toggle_resp.status_code, status.HTTP_200_OK)
        self.assertTrue(toggle_resp.data['is_completed'])
