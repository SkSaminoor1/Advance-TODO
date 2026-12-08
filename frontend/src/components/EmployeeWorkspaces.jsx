import React, { useState, useEffect } from 'react';
import { 
  Folder, 
  FolderOpen, 
  Users, 
  ChevronRight, 
  ArrowLeft, 
  Clock, 
  AlertTriangle, 
  CheckCircle2, 
  Plus, 
  Search, 
  Filter, 
  ShieldCheck, 
  UserCheck, 
  User, 
  Briefcase
} from 'lucide-react';
import { api } from '../api/client';
import TaskCard from './TaskCard';
import PerformanceMeter from './PerformanceMeter';

export default function EmployeeWorkspaces({ 
  user, 
  onAddTaskForEmployee, 
  onEditTask, 
  onToggleComplete, 
  onDeleteTask,
  refreshKey = 0
}) {
  const [members, setMembers] = useState([]);
  const [loadingMembers, setLoadingMembers] = useState(true);
  const [selectedMember, setSelectedMember] = useState(null);
  
  // Tasks inside the inspected employee's folder
  const [memberTasks, setMemberTasks] = useState([]);
  const [loadingTasks, setLoadingTasks] = useState(false);
  const [taskFilter, setTaskFilter] = useState('active'); // 'active', 'completed', 'all'
  const [priorityFilter, setPriorityFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [sendingReminderId, setSendingReminderId] = useState(null);
  const [reminderFeedback, setReminderFeedback] = useState(null); // { type: 'success'|'error', text: string }

  const orgName = user?.profile?.organization?.name || 'Organization';
  const orgDomain = user?.profile?.organization?.domain;
  const isOwner = user?.profile?.role === 'OWNER';

  // Load organization members and task metrics
  const fetchMembers = async () => {
    setLoadingMembers(true);
    try {
      const data = await api.getOrgMembers();
      const visibleMembers = isOwner ? data : data.filter((m) => m.role !== 'OWNER');
      setMembers(visibleMembers);
    } catch (err) {
      console.error('Failed to load org members:', err);
    } finally {
      setLoadingMembers(false);
    }
  };

  useEffect(() => {
    fetchMembers();
  }, []);

  useEffect(() => {
    if (refreshKey > 0 && selectedMember) {
      fetchMemberTasks(selectedMember);
    }
  }, [refreshKey]);

  // When a member folder is selected, fetch their tasks
  const fetchMemberTasks = async (member) => {
    setLoadingTasks(true);
    try {
      const tasks = await api.getTodos({ employee_id: member.id });
      setMemberTasks(tasks);
    } catch (err) {
      console.error(`Failed to load tasks for ${member.username}:`, err);
    } finally {
      setLoadingTasks(false);
    }
  };

  const handleSelectMember = (member) => {
    setSelectedMember(member);
    setSearchQuery('');
    setPriorityFilter('ALL');
    setTaskFilter('active');
    fetchMemberTasks(member);
  };

  const handleBackToFolders = () => {
    setSelectedMember(null);
    setMemberTasks([]);
    fetchMembers(); // refresh counters
  };

  const handleToggleTask = async (task) => {
    await onToggleComplete(task);
    if (selectedMember && task.is_completed) {
      fetchMemberTasks(selectedMember);
    }
  };

  const handleDelete = async (taskId, title) => {
    await onDeleteTask(taskId, title);
    if (selectedMember) {
      fetchMemberTasks(selectedMember);
    }
  };

  const handleSendReminder = async (task) => {
    setSendingReminderId(task.id);
    setReminderFeedback(null);
    try {
      const res = await api.sendTaskReminder(task.id);
      if (res.todo) {
        setMemberTasks((prev) => prev.map((t) => (t.id === res.todo.id ? res.todo : t)));
      }
      setReminderFeedback({
        type: 'success',
        text: res.message || `Reminder email sent for "${task.title}".`,
      });
    } catch (err) {
      setReminderFeedback({
        type: 'error',
        text: err.message || 'Failed to send reminder email.',
      });
    } finally {
      setSendingReminderId(null);
    }
  };

  // Filter tasks in the current folder
  const filteredTasks = memberTasks.filter((task) => {
    if (taskFilter === 'active' && task.is_completed) return false;
    if (taskFilter === 'completed' && !task.is_completed) return false;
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
    <div className="workspaces-container">
      {/* Header & Breadcrumb */}
      <div className="workspaces-header">
        <div className="workspaces-title-area">
          <div className="org-breadcrumb">
            <span className="breadcrumb-root">
              <Briefcase size={16} />
              {orgName} {orgDomain && `(@${orgDomain})`}
            </span>
            <ChevronRight size={15} className="breadcrumb-arrow" />
            {selectedMember ? (
              <span className="breadcrumb-current">
                📁 {selectedMember.first_name ? `${selectedMember.first_name} ${selectedMember.last_name}` : selectedMember.username}'s Folder
              </span>
            ) : (
              <span className="breadcrumb-current">Employee Workspaces</span>
            )}
          </div>
          <h2>
            {selectedMember ? (
              <div className="member-view-heading">
                <button 
                  className="btn btn-secondary btn-sm back-folders-btn"
                  onClick={handleBackToFolders}
                >
                  <ArrowLeft size={16} />
                  <span>All Folders</span>
                </button>
                <span>{selectedMember.first_name ? `${selectedMember.first_name} ${selectedMember.last_name}` : selectedMember.username}</span>
                <span className={`role-badge ${selectedMember.role?.toLowerCase()}`}>
                  {selectedMember.role === 'OWNER' && 'Admin / Owner'}
                  {selectedMember.role === 'SUPERVISOR' && 'Supervisor'}
                  {selectedMember.role === 'EMPLOYEE' && 'Employee'}
                </span>
              </div>
            ) : (
              'Team Member Workspace Folders'
            )}
          </h2>
          <p className="workspaces-subtitle">
            {selectedMember 
              ? `Inspecting assigned tasks, progress status, and upcoming deadlines for ${selectedMember.email}.`
              : 'Folder-style hierarchy: click any employee folder below to inspect their task list, workload, and urgent deadlines.'}
          </p>
        </div>

        {selectedMember && (
          <div className="workspace-header-actions">
            <button 
              className="btn btn-primary"
              onClick={() => onAddTaskForEmployee(selectedMember)}
            >
              <Plus size={16} />
              <span>Assign Task to {selectedMember.first_name || selectedMember.username}</span>
            </button>
          </div>
        )}
      </div>

      {/* VIEW A: FOLDER NAVIGATION LIST */}
      {!selectedMember && (
        <div className="folders-view">
          {loadingMembers ? (
            <div className="folders-loading">
              <div className="spinner"></div>
              <span>Loading team member workspaces...</span>
            </div>
          ) : members.length === 0 ? (
            <div className="folders-empty">
              <Users size={48} className="empty-icon" />
              <h3>No team members found</h3>
              <p>Invite employees using the Organization Management tab to begin monitoring workspaces.</p>
            </div>
          ) : (
            <div className="folders-grid">
              {members.map((member) => {
                const displayName = member.first_name 
                  ? `${member.first_name} ${member.last_name}`.trim() 
                  : member.username;
                const isCurrentUser = member.id === user.id;

                return (
                  <div 
                    key={member.id} 
                    className={`folder-card ${member.urgent_tasks > 0 ? 'has-urgent' : ''}`}
                    onClick={() => handleSelectMember(member)}
                  >
                    <div className="folder-card-top">
                      <div className="folder-icon-wrapper">
                        <Folder size={26} className="folder-icon" />
                      </div>
                      <div className="folder-meta">
                        <span className={`role-badge ${member.role?.toLowerCase()}`}>
                          {member.role === 'OWNER' && 'Admin / Owner'}
                          {member.role === 'SUPERVISOR' && 'Supervisor'}
                          {member.role === 'EMPLOYEE' && 'Employee'}
                        </span>
                        {typeof member.punctuality_score === 'number' && (
                          <span
                            className={`folder-score-badge ${
                              member.punctuality_score <= 25
                                ? 'poor'
                                : member.punctuality_score <= 50
                                ? 'fair'
                                : member.punctuality_score <= 75
                                ? 'good'
                                : 'excellent'
                            }`}
                            title="Punctuality Score (0-100)"
                          >
                            {member.punctuality_score}/100
                          </span>
                        )}
                        {isCurrentUser && <span className="you-pill">You</span>}
                      </div>
                    </div>

                    <div className="folder-card-body">
                      <h3 className="folder-name">{displayName}</h3>
                      <span className="folder-email">{member.email || `@${member.username}`}</span>
                    </div>

                    <div className="folder-card-stats">
                      <div className="folder-stat">
                        <span className="stat-label">Tasks</span>
                        <span className="stat-val">{member.total_tasks}</span>
                      </div>
                      <div className="folder-stat">
                        <span className="stat-label">Active</span>
                        <span className="stat-val stat-active">{member.active_tasks}</span>
                      </div>
                      <div className="folder-stat">
                        <span className="stat-label">Done</span>
                        <span className="stat-val stat-done">{member.completed_tasks}</span>
                      </div>
                      {member.urgent_tasks > 0 && (
                        <div className="folder-stat urgent">
                          <span className="stat-label">Urgent</span>
                          <span className="stat-val stat-urgent">
                            <AlertTriangle size={12} />
                            {member.urgent_tasks}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="folder-card-footer">
                      <span>Open Workspace</span>
                      <ChevronRight size={16} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* VIEW B: INSPECTED EMPLOYEE TASK DASHBOARD */}
      {selectedMember && (
        <div className="member-tasks-view">
          {!loadingTasks && (
            <div className="member-performance-row">
              <PerformanceMeter
                tasks={memberTasks}
                title={`${selectedMember.first_name || selectedMember.username}'s Punctuality`}
                compact
              />
            </div>
          )}

          {reminderFeedback && (
            <div className={`auth-alert ${reminderFeedback.type}`} style={{ marginBottom: '1rem' }}>
              {reminderFeedback.type === 'success' ? <CheckCircle2 size={18} /> : <AlertTriangle size={18} />}
              <span>{reminderFeedback.text}</span>
            </div>
          )}
          {/* Controls Bar: Search, Filters */}
          <div className="controls-bar">
            {/* Tab switch */}
            <div className="tabs-group">
              <button 
                type="button"
                className={`tab-btn ${taskFilter === 'active' ? 'active' : ''}`}
                onClick={() => setTaskFilter('active')}
              >
                <span>Active</span>
                <span className="tab-pill-badge">{memberTasks.filter(t => !t.is_completed).length}</span>
              </button>
              <button 
                type="button"
                className={`tab-btn ${taskFilter === 'completed' ? 'active' : ''}`}
                onClick={() => setTaskFilter('completed')}
              >
                <span>Completed</span>
                <span className="tab-pill-badge">{memberTasks.filter(t => t.is_completed).length}</span>
              </button>
              <button 
                type="button"
                className={`tab-btn ${taskFilter === 'all' ? 'active' : ''}`}
                onClick={() => setTaskFilter('all')}
              >
                <span>All Tasks</span>
                <span className="tab-pill-badge">{memberTasks.length}</span>
              </button>
            </div>

            {/* Search & Priority */}
            <div className="filters-group">
              <div className="search-box">
                <Search size={16} className="search-icon" />
                <input 
                  type="text" 
                  placeholder={`Search ${selectedMember.first_name || selectedMember.username}'s tasks...`}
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

          {/* Task List */}
          {loadingTasks ? (
            <div className="folders-loading">
              <div className="spinner-large"></div>
              <span>Fetching tasks...</span>
            </div>
          ) : filteredTasks.length === 0 ? (
            <div className="empty-tasks-box">
              <div className="empty-icon-circle">
                <CheckCircle2 size={32} className="text-emerald-500" />
              </div>
              <h3>No tasks found in this folder</h3>
              <p>
                {searchQuery || priorityFilter !== 'ALL' 
                  ? 'No tasks match your filter criteria.'
                  : `${selectedMember.first_name || selectedMember.username} has no ${taskFilter} tasks right now.`}
              </p>
              <button 
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => onAddTaskForEmployee(selectedMember)}
              >
                <Plus size={15} />
                <span>Create Task for this Employee</span>
              </button>
            </div>
          ) : (
            <div className="task-cards-grid">
              {filteredTasks.map((task) => {
                const canComplete = isOwner || selectedMember.id === user.id;
                return (
                  <TaskCard 
                    key={task.id} 
                    task={task} 
                    onEdit={() => onEditTask(task)}
                    onToggleComplete={canComplete ? () => handleToggleTask(task) : undefined}
                    canComplete={canComplete}
                    onSendReminder={!task.is_completed ? handleSendReminder : undefined}
                    sendingReminder={sendingReminderId === task.id}
                    onDelete={() => handleDelete(task.id, task.title)}
                    isUrgent={task.minutes_until_deadline !== null && task.minutes_until_deadline <= 60 && task.minutes_until_deadline >= 0}
                  />
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
