import React, { useState, useEffect, useRef, useCallback } from 'react';
import Navbar from './components/Navbar';
import AuthModal from './components/AuthModal';
import TaskModal from './components/TaskModal';
import TaskCard from './components/TaskCard';
import NotificationBanner from './components/NotificationBanner';
import StatsOverview from './components/StatsOverview';
import TestAlertModal from './components/TestAlertModal';
import { api, getAuthToken, getStoredUser } from './api/client';
import { playAlertChime } from './utils/sound';
import { 
  Plus, 
  Search, 
  Filter, 
  CheckCircle2, 
  ListFilter, 
  Clock, 
  AlertCircle,
  Inbox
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
  // Authentication state
  const [user, setUser] = useState(getStoredUser());
  const [isAuthenticated, setIsAuthenticated] = useState(!!getAuthToken());

  // Task state
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState('active'); // 'active', 'completed', 'all'
  const [priorityFilter, setPriorityFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Modals state
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [taskToEdit, setTaskToEdit] = useState(null);
  const [testModalOpen, setTestModalOpen] = useState(false);

  // 1-Hour Urgent notification state
  const [urgentTasks, setUrgentTasks] = useState([]);
  const [notificationPermission, setNotificationPermission] = useState(
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'denied'
  );

  const tasksRef = useRef(tasks);
  tasksRef.current = tasks;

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
      // Only incomplete tasks with a deadline
      if (task.is_completed || !task.deadline) return;

      const deadlineMs = new Date(task.deadline).getTime();
      const diffMinutes = Math.round((deadlineMs - now) / (1000 * 60));

      // SPECIFICATION: Between 55 and 60 minutes away from deadline
      if (diffMinutes >= 55 && diffMinutes <= 60) {
        currentUrgent.push({
          ...task,
          minutesLeft: diffMinutes,
        });

        // Trigger native notification & audio if not already notified
        if (!notifiedIds.has(task.id)) {
          notifiedIds.add(task.id);
          storeNotifiedIds(notifiedIds);
          triggerAudio = true;

          // Native HTML5 Browser Notification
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

  // Fetch tasks from DRF API
  const fetchTasks = useCallback(async () => {
    if (!isAuthenticated) return;
    setLoading(true);
    try {
      const data = await api.getTodos();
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

  // Initial load: verify token and load tasks
  useEffect(() => {
    if (isAuthenticated) {
      api.getCurrentUser()
        .then((currUser) => {
          setUser(currUser);
          fetchTasks();
        })
        .catch(() => {
          handleLogout();
        });
    }
  }, [isAuthenticated]);

  // 1-Minute Interval Check for Deadlines (per specification)
  useEffect(() => {
    if (!isAuthenticated) return;

    // Run check every 30 seconds for responsive accuracy
    const interval = setInterval(() => {
      checkOneHourDeadlines(tasksRef.current);
    }, 30000);

    return () => clearInterval(interval);
  }, [isAuthenticated, checkOneHourDeadlines]);

  // Auth handlers
  const handleLoginSuccess = (userData) => {
    setUser(userData);
    setIsAuthenticated(true);
    // Automatically prompt for notification permission on login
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
  };

  // Task actions
  const handleSaveTask = async (taskPayload) => {
    try {
      if (taskToEdit) {
        const updated = await api.updateTodo(taskToEdit.id, taskPayload);
        setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      } else {
        const created = await api.createTodo(taskPayload);
        setTasks((prev) => [created, ...prev]);
      }
      setTaskModalOpen(false);
      setTaskToEdit(null);
      // Re-run deadline check
      setTimeout(() => checkOneHourDeadlines(tasksRef.current), 200);
    } catch (err) {
      alert(`Error saving task: ${err.message}`);
    }
  };

  const handleToggleComplete = async (taskId) => {
    try {
      const updated = await api.toggleComplete(taskId);
      setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      // If completed, remove from urgent banner if present
      if (updated.is_completed) {
        setUrgentTasks((prev) => prev.filter((t) => t.id !== taskId));
      }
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

  // Helper: Create a real test task due in 57 minutes
  const handleCreateTestTask = async () => {
    const deadline57m = new Date(Date.now() + 57 * 60 * 1000).toISOString();
    const testPayload = {
      title: `⚡ 1-Hour Alert Test (${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`,
      description: 'Automatically created to test the 55-60 minute deadline alert system.',
      deadline: deadline57m,
      priority: 'High',
      is_completed: false,
    };

    // Remove from notified storage so alert fires fresh
    const notified = getStoredNotifiedIds();
    storeNotifiedIds(notified);

    const created = await api.createTodo(testPayload);
    const updatedTasks = [created, ...tasks];
    setTasks(updatedTasks);
    checkOneHourDeadlines(updatedTasks);
  };

  // Helper: Trigger simulated urgent alert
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

  // Filter tasks based on tabs, priority, and search
  const filteredTasks = tasks.filter((task) => {
    // Tab filter: Active vs Completed vs All
    if (activeTab === 'active' && task.is_completed) return false;
    if (activeTab === 'completed' && !task.is_completed) return false;

    // Priority filter
    if (priorityFilter !== 'ALL' && task.priority !== priorityFilter) return false;

    // Search query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchTitle = task.title.toLowerCase().includes(q);
      const matchDesc = task.description && task.description.toLowerCase().includes(q);
      if (!matchTitle && !matchDesc) return false;
    }

    return true;
  });

  const activeCount = tasks.filter((t) => !t.is_completed).length;
  const completedCount = tasks.filter((t) => t.is_completed).length;

  return (
    <div className="app-layout">
      {/* Navbar with brand, Admin portal link, alerts status, test button, user info */}
      <Navbar
        user={user}
        onLogout={handleLogout}
        notificationPermission={notificationPermission}
        onRequestNotificationPermission={requestNotificationPermission}
        onOpenTestAlert={() => setTestModalOpen(true)}
      />

      {/* Auth Screen Modal if not logged in */}
      {!isAuthenticated && <AuthModal onLoginSuccess={handleLoginSuccess} />}

      {isAuthenticated && (
        <main className="main-content">
          <div className="content-container">
            {/* 1-Hour Deadline Urgent Alert Banner */}
            <NotificationBanner
              urgentTasks={urgentTasks}
              onDismiss={() => setUrgentTasks([])}
              onCompleteTask={handleToggleComplete}
            />

            {/* Quick Stats Overview */}
            <StatsOverview todos={tasks} />

            {/* Dashboard Controls Bar */}
            <div className="dashboard-controls">
              {/* Tabs: Active / Completed / All */}
              <div className="tab-pills">
                <button
                  className={`tab-pill ${activeTab === 'active' ? 'active' : ''}`}
                  onClick={() => setActiveTab('active')}
                >
                  <Clock size={16} />
                  <span>Active Tasks</span>
                  <span className="tab-badge">{activeCount}</span>
                </button>

                <button
                  className={`tab-pill ${activeTab === 'completed' ? 'active' : ''}`}
                  onClick={() => setActiveTab('completed')}
                >
                  <CheckCircle2 size={16} />
                  <span>Completed</span>
                  <span className="tab-badge">{completedCount}</span>
                </button>

                <button
                  className={`tab-pill ${activeTab === 'all' ? 'active' : ''}`}
                  onClick={() => setActiveTab('all')}
                >
                  <ListFilter size={16} />
                  <span>All Tasks</span>
                  <span className="tab-badge">{tasks.length}</span>
                </button>
              </div>

              {/* Add Task Primary Action Button */}
              <button
                className="btn btn-primary add-task-btn"
                onClick={() => {
                  setTaskToEdit(null);
                  setTaskModalOpen(true);
                }}
              >
                <Plus size={18} />
                <span>Add Task</span>
              </button>
            </div>

            {/* Filters & Search Row */}
            <div className="filter-search-bar">
              <div className="search-input-box">
                <Search size={16} className="search-icon" />
                <input
                  type="text"
                  placeholder="Search tasks by name or description..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
                {searchQuery && (
                  <button className="clear-search-btn" onClick={() => setSearchQuery('')}>
                    ×
                  </button>
                )}
              </div>

              {/* Priority Filter */}
              <div className="priority-filter-box">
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

            {/* Task Cards Grid */}
            <div className="tasks-container">
              {loading && tasks.length === 0 ? (
                <div className="loading-state">
                  <div className="spinner-large"></div>
                  <p>Loading your tasks...</p>
                </div>
              ) : filteredTasks.length === 0 ? (
                <div className="empty-state">
                  <div className="empty-icon-circle">
                    <Inbox size={40} />
                  </div>
                  <h3>
                    {searchQuery
                      ? 'No matching tasks found'
                      : activeTab === 'completed'
                      ? 'No completed tasks yet'
                      : 'No active tasks right now!'}
                  </h3>
                  <p>
                    {searchQuery
                      ? 'Try adjusting your search terms or priority filters.'
                      : activeTab === 'completed'
                      ? 'Complete some of your active tasks to view them here.'
                      : 'Add your first task with a deadline to stay on track.'}
                  </p>
                  {!searchQuery && activeTab !== 'completed' && (
                    <button
                      className="btn btn-primary mt-4"
                      onClick={() => {
                        setTaskToEdit(null);
                        setTaskModalOpen(true);
                      }}
                    >
                      <Plus size={16} />
                      <span>Create New Task</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="task-cards-grid">
                  {filteredTasks.map((task) => (
                    <TaskCard
                      key={task.id}
                      task={task}
                      onToggleComplete={handleToggleComplete}
                      onEdit={(t) => {
                        setTaskToEdit(t);
                        setTaskModalOpen(true);
                      }}
                      onDelete={handleDeleteTask}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        </main>
      )}

      {/* Task Creation / Edit Modal */}
      <TaskModal
        isOpen={taskModalOpen}
        onClose={() => {
          setTaskModalOpen(false);
          setTaskToEdit(null);
        }}
        onSave={handleSaveTask}
        taskToEdit={taskToEdit}
      />

      {/* 1-Hour Alert Testing Modal */}
      <TestAlertModal
        isOpen={testModalOpen}
        onClose={() => setTestModalOpen(false)}
        onCreateTestTask={handleCreateTestTask}
        onTriggerSimulatedAlert={handleTriggerSimulatedAlert}
      />
    </div>
  );
}
