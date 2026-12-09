import React, { useState, useEffect, useRef, useCallback } from 'react';
import Navbar from './components/Navbar';
import AuthModal from './components/AuthModal';
import TaskModal from './components/TaskModal';
import TaskCard from './components/TaskCard';
import NotificationBanner from './components/NotificationBanner';
import StatsOverview from './components/StatsOverview';
import EmployeeWorkspaces from './components/EmployeeWorkspaces';
import OrgManagementModal from './components/OrgManagementModal';
import MailSettingsModal from './components/MailSettingsModal';
import CompleteTaskModal from './components/CompleteTaskModal';
import AuditLogView from './components/AuditLogView';
import ProjectFolders from './components/ProjectFolders';
import SuperAdminPanel from './components/SuperAdminPanel';
import AboutUsView from './components/AboutUsView';
import ContactUsView from './components/ContactUsView';
import { api, getAuthToken, getStoredUser } from './api/client';
import { playAlertChime } from './utils/sound';
import { 
  Plus, 
  Search, 
  Filter, 
  Inbox,
  FolderOpen,
  LayoutDashboard,
  ClipboardList,
  FolderKanban
} from 'lucide-react';
import './App.css';

const NOTIFIED_STORAGE_KEY = 'todo_notified_task_ids';

function getStoredNotifiedIds() {
  try {
    const raw = localStorage.getItem(NOTIFIED_STORAGE_KEY);
    return raw ? new Set(JSON.parse(raw)) : new Set();
  } catch {
    return new Set();
  }
}

function storeNotifiedIds(idsSet) {
  try {
    localStorage.setItem(NOTIFIED_STORAGE_KEY, JSON.stringify(Array.from(idsSet)));
  } catch (err) {
    console.error('Failed to save notified IDs:', err);
  }
}

export default function App() {
  // Query param detection for invite onboarding link: ?invite=<token>
  const [inviteToken, setInviteToken] = useState(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      return params.get('invite') || '';
    }
    return '';
  });

  // Authentication state
  const [user, setUser] = useState(getStoredUser());
  const [isAuthenticated, setIsAuthenticated] = useState(!!getAuthToken() && !inviteToken);

  // Top-level navbar page: 'home' | 'about' | 'contact'
  const [activePage, setActivePage] = useState('home');
  const [authMode, setAuthMode] = useState('login');

  // Theme state: 'light' | 'dark'
  const [theme, setTheme] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('befortym_theme') || 'light';
    }
    return 'light';
  });

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-theme', theme);
      localStorage.setItem('befortym_theme', theme);
    }
  }, [theme]);

  const toggleTheme = () => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));

  // Main navigation view for Admins & Supervisors: 'my_tasks' or 'employee_workspaces'
  const [mainView, setMainView] = useState('my_tasks');

  // Task state for "My Tasks"
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState('active'); // 'active', 'completed', 'all'
  const [priorityFilter, setPriorityFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Modals state
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [taskToEdit, setTaskToEdit] = useState(null);
  const [assignedMemberForTask, setAssignedMemberForTask] = useState(null);
  const [projectForTask, setProjectForTask] = useState(null);
  const [orgMembersList, setOrgMembersList] = useState([]);
  const [projectsList, setProjectsList] = useState([]);
  const [orgManagementOpen, setOrgManagementOpen] = useState(false);
  const [mailSettingsOpen, setMailSettingsOpen] = useState(false);
  const [taskToComplete, setTaskToComplete] = useState(null);
  const [workspaceRefreshKey, setWorkspaceRefreshKey] = useState(0);

  // In-app notifications state
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);

  // 1-Hour Urgent notification state (in-app banner)
  const [urgentTasks, setUrgentTasks] = useState([]);

  const tasksRef = useRef(tasks);
  tasksRef.current = tasks;

  const isSupervisorOrAdmin = user?.profile?.is_org_supervisor;
  const isOrgAdmin = Boolean(user?.profile?.is_org_admin);
  const isOrgAccount = user?.profile?.account_type === 'ORGANIZATION';
  const isSuperUser = Boolean(user?.is_superuser);

  const fetchNotifications = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const data = await api.getNotifications();
      setNotifications(data.notifications || []);
      setUnreadCount(data.unread_count || 0);
    } catch {
      // Ignore background polling errors
    }
  }, [isAuthenticated]);

  const handleMarkNotificationRead = async (id) => {
    try {
      await api.markNotificationRead(id);
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, is_read: true } : n))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch (err) {
      console.error('Failed to mark notification read:', err);
    }
  };

  const handleMarkAllNotificationsRead = async () => {
    try {
      await api.markAllNotificationsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
      setUnreadCount(0);
    } catch (err) {
      console.error('Failed to mark all notifications read:', err);
    }
  };

  // 1-Hour Deadline Checker Algorithm
  const checkOneHourDeadlines = useCallback((taskList) => {
    if (!taskList || taskList.length === 0) return;

    const now = Date.now();
    const notifiedIds = getStoredNotifiedIds();
    const currentUrgent = [];
    let triggerAudio = false;

    taskList.forEach((task) => {
      if (task.is_completed || !task.deadline) return;

      const deadlineMs = new Date(task.deadline).getTime();
      const diffMinutes = Math.round((deadlineMs - now) / (1000 * 60));

      // SPECIFICATION: Between 55 and 60 minutes away from deadline
      if (diffMinutes >= 55 && diffMinutes <= 60) {
        currentUrgent.push({
          ...task,
          minutesLeft: diffMinutes,
        });

        if (!notifiedIds.has(task.id)) {
          notifiedIds.add(task.id);
          storeNotifiedIds(notifiedIds);
          triggerAudio = true;

          if ('Notification' in window && Notification.permission === 'granted') {
            try {
              new Notification(`⚡ 1-Hour Deadline Alert!`, {
                body: `Task "${task.title}" is due in ${diffMinutes} minutes! Priority: ${task.priority}`,
                tag: `todo-alert-${task.id}`,
              });
            } catch (err) {
              console.warn('Browser notification error:', err);
            }
          }
        }
      }
    });

    if (currentUrgent.length > 0) {
      setUrgentTasks(currentUrgent);
    } else {
      setUrgentTasks([]);
    }

    if (triggerAudio) {
      playAlertChime();
    }
  }, []);

  // Fetch tasks for the current user
  const fetchTasks = useCallback(async () => {
    if (!isAuthenticated) return;
    setLoading(true);
    try {
      const data = await api.getTodos({ view: 'mine' });
      setTasks(data);
      checkOneHourDeadlines(data);
    } catch (err) {
      if (err.status === 401) {
        handleLogout();
      } else {
        console.error('Failed to fetch tasks:', err);
      }
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, checkOneHourDeadlines]);

  // Initial load: verify token and load user + tasks
  useEffect(() => {
    if (isAuthenticated) {
      api.getCurrentUser()
        .then((currUser) => {
          setUser(currUser);
          fetchTasks();
          fetchNotifications();
          if (currUser?.is_superuser) {
            setMainView('superadmin_panel');
          }
          if (currUser?.profile?.is_org_supervisor) {
            api.getOrgMembers().then(setOrgMembersList).catch(() => {});
          }
          if (currUser?.profile?.account_type === 'ORGANIZATION') {
            api.getProjects().then(setProjectsList).catch(() => {});
          }
        })
        .catch(() => {
          handleLogout();
        });
    }
  }, [isAuthenticated]);

  // Periodic 30-sec check for 1-hour deadlines and in-app notifications
  useEffect(() => {
    if (!isAuthenticated) return;

    const interval = setInterval(() => {
      checkOneHourDeadlines(tasksRef.current);
      fetchNotifications();
    }, 30000);

    return () => clearInterval(interval);
  }, [isAuthenticated, checkOneHourDeadlines, fetchNotifications]);

  // Auth handlers
  const handleLoginSuccess = (userData) => {
    setUser(userData);
    setIsAuthenticated(true);
    setInviteToken('');
    if (userData?.is_superuser) {
      setMainView('superadmin_panel');
    } else {
      setMainView('my_tasks');
    }
    // Clean URL if invite token was in query params
    if (window.history.replaceState) {
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  };

  const handleLogout = async () => {
    await api.logout();
    setUser(null);
    setIsAuthenticated(false);
    setTasks([]);
    setUrgentTasks([]);
    setNotifications([]);
    setUnreadCount(0);
    setMainView('my_tasks');
  };

  // Task actions
  const handleSaveTask = async (taskPayload) => {
    try {
      if (taskToEdit) {
        const updated = await api.updateTodo(taskToEdit.id, taskPayload);
        setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      } else {
        const created = await api.createTodo(taskPayload);
        // If assigned to current user, prepend to tasks list
        if (!taskPayload.assigned_user_id || taskPayload.assigned_user_id === user.id) {
          setTasks((prev) => [created, ...prev]);
        }
      }
      setTaskModalOpen(false);
      setTaskToEdit(null);
      setAssignedMemberForTask(null);
      setProjectForTask(null);
      setWorkspaceRefreshKey((k) => k + 1);
      setTimeout(() => checkOneHourDeadlines(tasksRef.current), 200);
      fetchNotifications();
    } catch (err) {
      alert(`Error saving task: ${err.message}`);
    }
  };

  const handleToggleComplete = async (taskOrId) => {
    const taskObj = typeof taskOrId === 'object' ? taskOrId : tasks.find((t) => t.id === taskOrId);
    if (taskObj && !taskObj.is_completed) {
      setTaskToComplete(taskObj);
      return;
    }

    const taskId = typeof taskOrId === 'object' ? taskOrId.id : taskOrId;
    try {
      const updated = await api.toggleComplete(taskId);
      setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      if (updated.is_completed) {
        setUrgentTasks((prev) => prev.filter((t) => t.id !== taskId));
      }
      setWorkspaceRefreshKey((k) => k + 1);
      return updated;
    } catch (err) {
      alert(`Failed to update status: ${err.message}`);
    }
  };

  const handleConfirmComplete = async (taskId, proofFile = null) => {
    const updated = await api.toggleComplete(taskId, proofFile);
    setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
    if (updated.is_completed) {
      setUrgentTasks((prev) => prev.filter((t) => t.id !== taskId));
    }
    setWorkspaceRefreshKey((k) => k + 1);
    return updated;
  };

  const handleDeleteTask = async (taskId, taskTitle) => {
    if (!window.confirm(`Delete task "${taskTitle}"?`)) return;
    try {
      await api.deleteTodo(taskId);
      setTasks((prev) => prev.filter((t) => t.id !== taskId));
      setUrgentTasks((prev) => prev.filter((t) => t.id !== taskId));
    } catch (err) {
      alert(`Failed to delete task: ${err.message}`);
    }
  };

  const handleOpenAddTask = (assignedMember = null, project = null) => {
    setTaskToEdit(null);
    setAssignedMemberForTask(assignedMember);
    setProjectForTask(project);
    setTaskModalOpen(true);
  };

  const handleOpenEditTask = (task) => {
    setTaskToEdit(task);
    setAssignedMemberForTask(null);
    setTaskModalOpen(true);
  };

  // Filter tasks for personal view
  const filteredTasks = tasks.filter((task) => {
    if (activeTab === 'active' && task.is_completed) return false;
    if (activeTab === 'completed' && !task.is_completed) return false;
    if (priorityFilter !== 'ALL' && task.priority !== priorityFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchTitle = task.title.toLowerCase().includes(q);
      const matchDesc = task.description && task.description.toLowerCase().includes(q);
      if (!matchTitle && !matchDesc) return false;
    }
    return true;
  });

  return (
    <div className="app-layout">
      {/* Top Navbar (Always Visible — including Login, About & Contact) */}
      <Navbar
        user={user}
        onLogout={handleLogout}
        activePage={activePage}
        onSelectPage={(page) => setActivePage(page)}
        authMode={authMode}
        onSelectAuthMode={(m) => setAuthMode(m)}
        theme={theme}
        onToggleTheme={toggleTheme}
        onOpenOrgManagement={() => setOrgManagementOpen(true)}
        onOpenMailSettings={() => setMailSettingsOpen(true)}
        isSuperAdminView={activePage === 'home' && mainView === 'superadmin_panel'}
        onToggleSuperAdmin={() => {
          setActivePage('home');
          setMainView((prev) => (prev === 'superadmin_panel' ? 'my_tasks' : 'superadmin_panel'));
        }}
        notifications={notifications}
        unreadCount={unreadCount}
        onMarkNotificationRead={handleMarkNotificationRead}
        onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
      />

      {/* Unauthenticated Views: About Us, Contact Us, or Auth Screen (with Navbar above) */}
      {(!isAuthenticated || inviteToken) && (
        activePage === 'about' ? (
          <main className="main-content">
            <div className="content-container">
              <AboutUsView onNavigateContact={() => setActivePage('contact')} />
            </div>
          </main>
        ) : activePage === 'contact' ? (
          <main className="main-content">
            <div className="content-container">
              <ContactUsView user={null} />
            </div>
          </main>
        ) : (
          <AuthModal
            onLoginSuccess={handleLoginSuccess}
            initialInviteToken={inviteToken}
            requestedMode={authMode}
            onModeChange={setAuthMode}
          />
        )
      )}

      {/* Main Content Area (Authenticated) */}
      {isAuthenticated && !inviteToken && (
        <main className="main-content">
          {/* Top Banner for Urgent 1-Hour Tasks */}
          {urgentTasks.length > 0 && (
            <NotificationBanner
              urgentTasks={urgentTasks}
              onCompleteTask={handleToggleComplete}
              onDismiss={(id) => setUrgentTasks((prev) => prev.filter((t) => t.id !== id))}
            />
          )}

          <div className="content-container">
            {activePage === 'about' ? (
              <AboutUsView onNavigateContact={() => setActivePage('contact')} />
            ) : activePage === 'contact' ? (
              <ContactUsView user={user} />
            ) : (
              <>
            {/* View Switcher for Organization Users */}
            {isOrgAccount && (
              <div className="view-mode-tabs">
                <button
                  type="button"
                  className={`view-tab ${mainView === 'my_tasks' ? 'active' : ''}`}
                  onClick={() => setMainView('my_tasks')}
                >
                  <LayoutDashboard size={18} />
                  <span>My Tasks Dashboard</span>
                </button>
                {isSupervisorOrAdmin && (
                  <button
                    type="button"
                    className={`view-tab ${mainView === 'employee_workspaces' ? 'active' : ''}`}
                    onClick={() => setMainView('employee_workspaces')}
                  >
                    <FolderOpen size={18} />
                    <span>Employee Workspaces / Folders</span>
                    <span className="view-tab-tag">Supervisor View</span>
                  </button>
                )}
                <button
                  type="button"
                  className={`view-tab ${mainView === 'project_folders' ? 'active' : ''}`}
                  onClick={() => setMainView('project_folders')}
                >
                  <FolderKanban size={18} />
                  <span>Project Folders</span>
                </button>
                {isOrgAdmin && (
                  <button
                    type="button"
                    className={`view-tab ${mainView === 'audit_logs' ? 'active' : ''}`}
                    onClick={() => setMainView('audit_logs')}
                  >
                    <ClipboardList size={18} />
                    <span>Audit Logs</span>
                    <span className="view-tab-tag">Admin Only</span>
                  </button>
                )}
              </div>
            )}

            {/* TAB 0: PRODUCT OWNER / SUPERADMIN PANEL */}
            {isSuperUser && mainView === 'superadmin_panel' ? (
              <SuperAdminPanel onBackToMyTasks={() => setMainView('my_tasks')} />
            ) : isOrgAdmin && mainView === 'audit_logs' ? (
              <AuditLogView />
            ) : isOrgAccount && mainView === 'project_folders' ? (
              <ProjectFolders
                user={user}
                orgMembers={orgMembersList}
                onAddTaskForProject={(project, member) => handleOpenAddTask(member || null, project)}
                onEditTask={handleOpenEditTask}
                onToggleComplete={handleToggleComplete}
                onDeleteTask={handleDeleteTask}
                onNotificationRefresh={fetchNotifications}
                refreshKey={workspaceRefreshKey}
              />
            ) : isSupervisorOrAdmin && mainView === 'employee_workspaces' ? (
              <EmployeeWorkspaces
                user={user}
                onAddTaskForEmployee={(member) => handleOpenAddTask(member)}
                onEditTask={handleOpenEditTask}
                onToggleComplete={handleToggleComplete}
                onDeleteTask={handleDeleteTask}
                refreshKey={workspaceRefreshKey}
              />
            ) : (
              /* TAB 2: MY PERSONAL / INDIVIDUAL TASKS DASHBOARD */
              <div className="dashboard-view">
                {/* Dashboard Stats */}
                <StatsOverview todos={tasks} tasks={tasks} />

                {/* Dashboard Header & Quick Add */}
                <div className="dashboard-header">
                  <div className="dashboard-header-text">
                    <h2 className="dashboard-title">
                      {user?.profile?.account_type === 'ORGANIZATION' ? 'My Assigned Tasks' : 'My Tasks'}
                    </h2>
                    <p className="dashboard-subtitle">
                      {user?.profile?.account_type === 'ORGANIZATION'
                        ? 'Your personal task queue within the organization.'
                        : 'Private personal workspace. Monitored for 1-hour deadlines.'}
                    </p>
                  </div>
                  <button className="btn btn-primary add-task-btn" onClick={() => handleOpenAddTask(null)}>
                    <Plus size={18} />
                    <span>Add Task</span>
                  </button>
                </div>

                {/* Controls Bar: Tabs, Search, Priority Filters */}
                <div className="controls-bar">
                  <div className="tabs-group">
                    <button
                      type="button"
                      className={`tab-btn ${activeTab === 'active' ? 'active' : ''}`}
                      onClick={() => setActiveTab('active')}
                    >
                      <span>Active</span>
                      <span className="tab-pill-badge">{tasks.filter((t) => !t.is_completed).length}</span>
                    </button>
                    <button
                      type="button"
                      className={`tab-btn ${activeTab === 'completed' ? 'active' : ''}`}
                      onClick={() => setActiveTab('completed')}
                    >
                      <span>Completed</span>
                      <span className="tab-pill-badge">{tasks.filter((t) => t.is_completed).length}</span>
                    </button>
                    <button
                      type="button"
                      className={`tab-btn ${activeTab === 'all' ? 'active' : ''}`}
                      onClick={() => setActiveTab('all')}
                    >
                      <span>All Tasks</span>
                      <span className="tab-pill-badge">{tasks.length}</span>
                    </button>
                  </div>

                  <div className="filters-group">
                    <div className="search-box">
                      <Search size={16} className="search-icon" />
                      <input
                        type="text"
                        placeholder="Search tasks..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                      />
                      {searchQuery && (
                        <button
                          type="button"
                          className="search-clear-btn"
                          onClick={() => setSearchQuery('')}
                          aria-label="Clear search"
                        >
                          ×
                        </button>
                      )}
                    </div>

                    <div className="filter-dropdown">
                      <Filter size={15} className="filter-icon" />
                      <select
                        value={priorityFilter}
                        onChange={(e) => setPriorityFilter(e.target.value)}
                      >
                        <option value="ALL">All Priorities</option>
                        <option value="High">High Priority</option>
                        <option value="Medium">Medium Priority</option>
                        <option value="Low">Low Priority</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* Task Grid */}
                {loading ? (
                  <div className="folders-loading">
                    <div className="spinner-large"></div>
                    <span>Loading tasks...</span>
                  </div>
                ) : filteredTasks.length === 0 ? (
                  <div className="empty-tasks-box">
                    <div className="empty-icon-circle">
                      <Inbox size={32} />
                    </div>
                    <h3>
                      {activeTab === 'active' && tasks.some((t) => t.is_completed)
                        ? 'All Caught Up!'
                        : 'No tasks found'}
                    </h3>
                    <p>
                      {searchQuery || priorityFilter !== 'ALL'
                        ? 'No tasks match your current search or filter criteria.'
                        : activeTab === 'active' && tasks.some((t) => t.is_completed)
                        ? `You have completed all active tasks! Switch to the Completed tab to review them, or create a new task.`
                        : activeTab === 'completed'
                        ? 'You haven’t completed any tasks yet.'
                        : 'Your task list is empty. Create a new task to get started!'}
                    </p>
                    <div className="empty-actions">
                      {activeTab === 'active' && tasks.some((t) => t.is_completed) && (
                        <button
                          type="button"
                          className="btn btn-secondary"
                          onClick={() => setActiveTab('completed')}
                        >
                          <span>View Completed ({tasks.filter((t) => t.is_completed).length})</span>
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => handleOpenAddTask(null)}
                      >
                        <Plus size={16} />
                        <span>Create New Task</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="task-cards-grid">
                    {filteredTasks.map((task) => {
                      const isUrgent = urgentTasks.some((u) => u.id === task.id);
                      return (
                        <TaskCard
                          key={task.id}
                          task={task}
                          onEdit={() => handleOpenEditTask(task)}
                          onToggleComplete={() => handleToggleComplete(task)}
                          onDelete={() => handleDeleteTask(task.id, task.title)}
                          isUrgent={isUrgent}
                        />
                      );
                    })}
                  </div>
                )}
              </div>
            )}
              </>
            )}
          </div>
        </main>
      )}

      {/* Task Creation & Editing Modal */}
      <TaskModal
        isOpen={taskModalOpen}
        onClose={() => {
          setTaskModalOpen(false);
          setTaskToEdit(null);
          setAssignedMemberForTask(null);
          setProjectForTask(null);
        }}
        onSave={handleSaveTask}
        taskToEdit={taskToEdit}
        assignedMember={assignedMemberForTask}
        initialProject={projectForTask}
        projects={projectsList}
        orgMembers={orgMembersList}
        isOrgSupervisor={isSupervisorOrAdmin}
        isOrgAccount={isOrgAccount}
      />

      {/* Organization Management Modal (Admin / Owner Only) */}
      {user?.profile?.role === 'OWNER' && (
        <OrgManagementModal
          isOpen={orgManagementOpen}
          onClose={() => setOrgManagementOpen(false)}
          user={user}
          onTeamUpdated={() => {
            api.getOrgMembers().then(setOrgMembersList).catch(() => {});
          }}
        />
      )}

      {/* Organization Mail Provider Settings Modal (Admin / Supervisor Only) */}
      {isSupervisorOrAdmin && (
        <MailSettingsModal
          key={`${user?.id || 'anon'}-${user?.profile?.organization?.id || 'no-org'}`}
          isOpen={mailSettingsOpen}
          onClose={() => setMailSettingsOpen(false)}
          user={user}
        />
      )}

      {/* Complete Task Confirmation & Proof-of-Work Modal */}
      <CompleteTaskModal
        isOpen={Boolean(taskToComplete)}
        onClose={() => setTaskToComplete(null)}
        onConfirm={handleConfirmComplete}
        task={taskToComplete}
      />
    </div>
  );
}
