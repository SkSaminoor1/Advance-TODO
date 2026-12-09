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
  const isFormData = options.body instanceof FormData;
  const headers = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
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
    let errorMsg = 'An unexpected error occurred';
    if (data && typeof data === 'object') {
      if (data.detail) {
        errorMsg = data.detail;
      } else if (data.error) {
        errorMsg = data.error;
      } else {
        const errors = [];
        for (const [key, val] of Object.entries(data)) {
          const valStr = Array.isArray(val) ? val.join(' ') : String(val);
          errors.push(`${key !== 'non_field_errors' ? key + ': ' : ''}${valStr}`);
        }
        if (errors.length > 0) errorMsg = errors.join(' | ');
      }
    }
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

  register: async (payload) => {
    // payload: { username, email, password, account_type, org_name, org_domain, first_name, last_name }
    const res = await request('/auth/register/', {
      method: 'POST',
      body: JSON.stringify(payload),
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

  // Multi-Tenancy & Organization Management
  inviteEmployee: async (email, role = 'EMPLOYEE') => {
    return request('/organization/invite/', {
      method: 'POST',
      body: JSON.stringify({ email, role }),
    });
  },

  getInviteInfo: async (token) => {
    return request(`/organization/invite-info/?token=${encodeURIComponent(token)}`);
  },

  acceptInvite: async (payload) => {
    // payload: { token, username, password, first_name, last_name }
    const res = await request('/organization/accept-invite/', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setAuthToken(res.token);
    setStoredUser(res.user);
    return res;
  },

  getOrgMembers: async () => {
    return request('/organization/members/');
  },

  updateOrgMember: async (memberId, data) => {
    // data: { can_supervise, role }
    return request(`/organization/members/${memberId}/`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  },

  removeOrgMember: async (memberId) => {
    return request(`/organization/members/${memberId}/`, {
      method: 'DELETE',
    });
  },

  getOrgInvitations: async () => {
    return request('/organization/invitations/');
  },

  revokeOrgInvitation: async (inviteId) => {
    return request(`/organization/invitations/${inviteId}/`, {
      method: 'DELETE',
    });
  },

  // Organization Mail Provider Settings
  getEmailSettings: async () => {
    return request('/organization/email-settings/');
  },

  saveEmailSettings: async (payload) => {
    return request('/organization/email-settings/', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  deleteEmailSettings: async () => {
    return request('/organization/email-settings/', {
      method: 'DELETE',
    });
  },

  testEmailConnection: async (payload) => {
    return request('/organization/email-settings/test-connection/', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getAuditLogs: async (params = {}) => {
    const query = new URLSearchParams();
    if (params.action && params.action !== 'ALL') {
      query.set('action', params.action);
    }
    if (params.search) {
      query.set('search', params.search);
    }
    const qs = query.toString() ? `?${query.toString()}` : '';
    return request(`/organization/audit-logs/${qs}`);
  },

  // Todos CRUD & Scoped Queries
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
    if (params.employee_id) {
      query.set('employee_id', params.employee_id);
    }
    if (params.view) {
      query.set('view', params.view);
    }
    if (params.project_id) {
      query.set('project_id', params.project_id);
    }
    const qs = query.toString() ? `?${query.toString()}` : '';
    return request(`/todos/${qs}`);
  },

  getActiveTodos: async (params = {}) => {
    const query = new URLSearchParams();
    if (params.employee_id) query.set('employee_id', params.employee_id);
    if (params.view) query.set('view', params.view);
    const qs = query.toString() ? `?${query.toString()}` : '';
    return request(`/todos/active/${qs}`);
  },

  getSummary: async (params = {}) => {
    const query = new URLSearchParams();
    if (params.employee_id) query.set('employee_id', params.employee_id);
    if (params.view) query.set('view', params.view);
    const qs = query.toString() ? `?${query.toString()}` : '';
    return request(`/todos/summary/${qs}`);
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

  toggleComplete: async (id, proofFile = null) => {
    if (proofFile) {
      const formData = new FormData();
      formData.append('completion_proof_image', proofFile);
      return request(`/todos/${id}/toggle/`, {
        method: 'POST',
        body: formData,
      });
    }
    return request(`/todos/${id}/toggle/`, {
      method: 'POST',
    });
  },

  deleteTodo: async (id) => {
    return request(`/todos/${id}/`, {
      method: 'DELETE',
    });
  },

  sendTaskReminder: async (id) => {
    return request(`/todos/${id}/send-reminder/`, {
      method: 'POST',
    });
  },

  // In-App Notifications
  getNotifications: async () => {
    return request('/notifications/');
  },

  markNotificationRead: async (id) => {
    return request(`/notifications/${id}/read/`, {
      method: 'POST',
    });
  },

  markAllNotificationsRead: async () => {
    return request('/notifications/read-all/', {
      method: 'POST',
    });
  },

  // Project Folders & Multi-Sheet Excel Export
  getProjects: async () => {
    return request('/projects/');
  },

  createProject: async (payload) => {
    return request('/projects/', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  deleteProject: async (id) => {
    return request(`/projects/${id}/`, {
      method: 'DELETE',
    });
  },

  addProjectMember: async (projectId, userId) => {
    return request(`/projects/${projectId}/add-member/`, {
      method: 'POST',
      body: JSON.stringify({ user_id: userId }),
    });
  },

  removeProjectMember: async (projectId, userId) => {
    return request(`/projects/${projectId}/remove-member/`, {
      method: 'POST',
      body: JSON.stringify({ user_id: userId }),
    });
  },

  exportProjectExcel: async (projectId, projectName = 'Project') => {
    const token = getAuthToken();
    const res = await fetch(`${API_BASE}/projects/${projectId}/export-excel/`, {
      method: 'GET',
      headers: token ? { Authorization: `Token ${token}` } : {},
    });
    if (!res.ok) {
      throw new Error('Failed to export Excel workbook.');
    }
    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const safeName = (projectName || 'Project').replace(/[^a-zA-Z0-9_-]/g, '_');
    a.download = `${safeName}_Tasks.xlsx`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  },

  // Product Owner / SuperAdmin Overview & Contact Queries
  getSuperAdminOverview: async () => {
    return request('/superadmin/overview/');
  },

  submitContactQuery: async (payload) => {
    return request('/contact/', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getSuperAdminQueries: async () => {
    return request('/superadmin/queries/');
  },

  updateSuperAdminQueryStatus: async (id, status) => {
    return request(`/superadmin/queries/${id}/`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
  },
};
