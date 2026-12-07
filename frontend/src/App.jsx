import React, { useState, useEffect, useRef, useCallback } from 'react';
import Navbar from './components/Navbar';
import AuthModal from './components/AuthModal';
import TaskModal from './components/TaskModal';
import TaskCard from './components/TaskCard';
import NotificationBanner from './components/NotificationBanner';
import StatsOverview from './components/StatsOverview';
import TestAlertModal from './components/TestAlertModal';
import EmployeeWorkspaces from './components/EmployeeWorkspaces';
import OrgManagementModal from './components/OrgManagementModal';
import MailSettingsModal from './components/MailSettingsModal';
import { api, getAuthToken, getStoredUser } from './api/client';
import { playAlertChime } from './utils/sound';
import { 
  Plus, 
  Search, 
  Filter, 
  Inbox,
  FolderOpen,
  LayoutDashboard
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
  const [orgMembersList, setOrgMembersList] = useState([]);
  const [testModalOpen, setTestModalOpen] = useState(false);
  const [orgManagementOpen, setOrgManagementOpen] = useState(false);
  const [mailSettingsOpen, setMailSettingsOpen] = useState(false);

  // 1-Hour Urgent notification state
  const [urgentTasks, setUrgentTasks] = useState([]);
  const [notificationPermission, setNotificationPermission] = useState(
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'denied'
  );

  const tasksRef = useRef(tasks);
  tasksRef.current = tasks;

  const isSupervisorOrAdmin = user?.profile?.is_org_supervisor;

  // Request browser notification permission
  const requestNotificationPermission = async () => {
    if ('Notification' in window) {
      try {
        const perm = await Notification.requestPermission();
        setNotificationPermission(perm);
        if (perm === 'granted') {
          playAlertChime();
          new Notification('TaskMaster Alerts Enabled', {
            body: 'You will receive notifications for tasks due in 55-60 minutes!',
          });
        }
      } catch (e) {
        console.warn('Error requesting notification permission:', e);
      }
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
          if (currUser?.profile?.is_org_supervisor) {
            api.getOrgMembers().then(setOrgMembersList).catch(() => {});
          }
        })
        .catch(() => {
          handleLogout();
        });
    }
  }, [isAuthenticated]);

  // Periodic 30-sec check for 1-hour deadlines
  useEffect(() => {
    if (!isAuthenticated) return;

    const interval = setInterval(() => {
      checkOneHourDeadlines(tasksRef.current);
    }, 30000);

    return () => clearInterval(interval);
  }, [isAuthenticated, checkOneHourDeadlines]);

  // Auth handlers
  const handleLoginSuccess = (userData) => {
    setUser(userData);
    setIsAuthenticated(true);
    setInviteToken('');
    // Clean URL if invite token was in query params
    if (window.history.replaceState) {
      window.history.replaceState({}, document.title, window.location.pathname);
    }
    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission().then((perm) => {
        setNotificationPermission(perm);
      });
    }
  };

  const handleLogout = async () => {
    await api.logout();
    setUser(null);
    setIsAuthenticated(false);
    setTasks([]);
    setUrgentTasks([]);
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
      setTimeout(() => checkOneHourDeadlines(tasksRef.current), 200);
    } catch (err) {
      alert(`Error saving task: ${err.message}`);
    }
  };

  const handleToggleComplete = async (taskId) => {
    try {
      const updated = await api.toggleComplete(taskId);
      setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      if (updated.is_completed) {
        setUrgentTasks((prev) => prev.filter((t) => t.id !== taskId));
      }
      return updated;
    } catch (err) {
      alert(`Failed to update status: ${err.message}`);
    }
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

  const handleOpenAddTask = (assignedMember = null) => {
    setTaskToEdit(null);
    setAssignedMemberForTask(assignedMember);
    setTaskModalOpen(true);
  };

  const handleOpenEditTask = (task) => {
    setTaskToEdit(task);
    setAssignedMemberForTask(null);
    setTaskModalOpen(true);
  };

  // Test 1-hr task creator
  const handleCreateTestTask = async () => {
    const deadline57m = new Date(Date.now() + 57 * 60 * 1000).toISOString();
    const testPayload = {
      title: `⚡ 1-Hour Alert Test (${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`,
      description: 'Automatically created to test the 55-60 minute deadline alert system.',
      deadline: deadline57m,
      priority: 'High',
      is_completed: false,
    };

    const notified = getStoredNotifiedIds();
    storeNotifiedIds(notified);

    const created = await api.createTodo(testPayload);
    const updatedTasks = [created, ...tasks];
    setTasks(updatedTasks);
    checkOneHourDeadlines(updatedTasks);
  };

  const handleTriggerSimulatedAlert = () => {
    const dummy = {
      id: 999999,
      title: '⚡ Simulated Urgent Task Alert',
      deadline: new Date(Date.now() + 58 * 60 * 1000).toISOString(),
      priority: 'High',
      minutesLeft: 58,
    };
    setUrgentTasks([dummy]);
    if ('Notification' in window && Notification.permission === 'granted') {
      new Notification('⚠️ 1-Hour Deadline: Simulated Urgent Task Alert', {
        body: 'Your task "Simulated Urgent Task Alert" is due in 58 minutes!',
      });
    }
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
      {/* Top Navbar */}
      <Navbar
        user={user}
        onLogout={handleLogout}
        notificationPermission={notificationPermission}
        onRequestNotificationPermission={requestNotificationPermission}
        onOpenTestAlert={() => setTestModalOpen(true)}
        onOpenOrgManagement={() => setOrgManagementOpen(true)}
        onOpenMailSettings={() => setMailSettingsOpen(true)}
      />

      {/* Auth Modal (Login / Register / Onboarding Invite) */}
      {(!isAuthenticated || inviteToken) && (
        <AuthModal 
          onLoginSuccess={handleLoginSuccess}
          initialInviteToken={inviteToken}
        />
      )}

      {/* Main Content Area */}
      {isAuthenticated && (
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
            {/* View Switcher for Organization Supervisors & Admins */}
            {isSupervisorOrAdmin && (
              <div className="view-mode-tabs">
                <button
                  type="button"
                  className={`view-tab ${mainView === 'my_tasks' ? 'active' : ''}`}
                  onClick={() => setMainView('my_tasks')}
                >
                  <LayoutDashboard size={18} />
                  <span>My Tasks Dashboard</span>
                </button>
                <button
                  type="button"
                  className={`view-tab ${mainView === 'employee_workspaces' ? 'active' : ''}`}
                  onClick={() => setMainView('employee_workspaces')}
                >
                  <FolderOpen size={18} />
                  <span>Employee Workspaces / Folders</span>
                  <span className="view-tab-tag">Supervisor View</span>
                </button>
              </div>
            )}

            {/* TAB 1: EMPLOYEE WORKSPACES HIERARCHY */}
            {isSupervisorOrAdmin && mainView === 'employee_workspaces' ? (
              <EmployeeWorkspaces
                user={user}
                onAddTaskForEmployee={(member) => handleOpenAddTask(member)}
                onEditTask={handleOpenEditTask}
                onToggleComplete={handleToggleComplete}
                onDeleteTask={handleDeleteTask}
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
                          onToggleComplete={() => handleToggleComplete(task.id)}
                          onDelete={() => handleDeleteTask(task.id, task.title)}
                          isUrgent={isUrgent}
                        />
                      );
                    })}
                  </div>
                )}
              </div>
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
        }}
        onSave={handleSaveTask}
        taskToEdit={taskToEdit}
        assignedMember={assignedMemberForTask}
        orgMembers={orgMembersList}
        isOrgSupervisor={isSupervisorOrAdmin}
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
          isOpen={mailSettingsOpen}
          onClose={() => setMailSettingsOpen(false)}
          user={user}
        />
      )}

      {/* Test Alert Modal */}
      <TestAlertModal
        isOpen={testModalOpen}
        onClose={() => setTestModalOpen(false)}
        onCreateTestTask={handleCreateTestTask}
        onTriggerSimulatedAlert={handleTriggerSimulatedAlert}
        notificationPermission={notificationPermission}
        onRequestNotificationPermission={requestNotificationPermission}
      />
    </div>
  );
}
