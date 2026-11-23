// API client for Django REST Framework backend
const API_BASE = '/api';

export const getAuthToken = () => localStorage.getItem('todo_auth_token');
export const setAuthToken = (token) => localStorage.setItem('todo_auth_token', token);
export const removeAuthToken = () => localStorage.removeItem('todo_auth_token');

export const getStoredUser = () => {
  try {
    const raw = localStorage.getItem('todo_user');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

export const setStoredUser = (user) => localStorage.setItem('todo_user', JSON.stringify(user));
export const removeStoredUser = () => localStorage.removeItem('todo_user');

async function request(endpoint, options = {}) {
  const token = getAuthToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };

  if (token) {
    headers['Authorization'] = `Token ${token}`;
  }

  const response = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers,
  });

  if (response.status === 204) {
    return null;
  }

  let data = null;
  const contentType = response.headers.get('content-type');
  if (contentType && contentType.includes('application/json')) {
    data = await response.json();
  } else {
    data = await response.text();
  }

  if (!response.ok) {
    const errorMsg = (data && typeof data === 'object')
      ? (data.detail || data.error || Object.values(data).flat().join(' '))
      : 'An unexpected error occurred';
    const err = new Error(errorMsg);
    err.status = response.status;
    err.data = data;
    throw err;
  }

  return data;
}

export const api = {
  // Auth
  login: async (username, password) => {
    const res = await request('/auth/login/', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
    setAuthToken(res.token);
    setStoredUser(res.user);
    return res;
  },

  register: async (username, email, password) => {
    const res = await request('/auth/register/', {
      method: 'POST',
      body: JSON.stringify({ username, email, password }),
    });
    setAuthToken(res.token);
    setStoredUser(res.user);
    return res;
  },

  logout: async () => {
    try {
      await request('/auth/logout/', { method: 'POST' });
    } catch {
      // Continue cleanup even if server-side token already revoked
    } finally {
      removeAuthToken();
      removeStoredUser();
    }
  },

  getCurrentUser: async () => {
    const res = await request('/auth/user/');
    setStoredUser(res.user);
    return res.user;
  },

  // Todos CRUD
  getTodos: async (params = {}) => {
    const query = new URLSearchParams();
    if (params.is_completed !== undefined) {
      query.set('is_completed', params.is_completed);
    }
    if (params.priority) {
      query.set('priority', params.priority);
    }
    if (params.search) {
      query.set('search', params.search);
    }
    const qs = query.toString() ? `?${query.toString()}` : '';
    return request(`/todos/${qs}`);
  },

  getActiveTodos: async () => {
    return request('/todos/active/');
  },

  getSummary: async () => {
    return request('/todos/summary/');
  },

  createTodo: async (todoData) => {
    return request('/todos/', {
      method: 'POST',
      body: JSON.stringify(todoData),
    });
  },

  updateTodo: async (id, todoData) => {
    return request(`/todos/${id}/`, {
      method: 'PATCH',
      body: JSON.stringify(todoData),
    });
  },

  toggleComplete: async (id) => {
    return request(`/todos/${id}/toggle/`, {
      method: 'POST',
    });
  },

  deleteTodo: async (id) => {
    return request(`/todos/${id}/`, {
      method: 'DELETE',
    });
  },
};
