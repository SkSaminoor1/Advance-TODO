import React, { useState, useEffect } from 'react';
import {
  FolderKanban,
  Folder,
  ChevronRight,
  ArrowLeft,
  Plus,
  UserPlus,
  Trash2,
  Users,
  AlertTriangle,
  FileSpreadsheet,
  CheckCircle2,
  X,
} from 'lucide-react';
import { api } from '../api/client';
import TaskCard from './TaskCard';
import PerformanceMeter from './PerformanceMeter';
import ProjectSheetModal from './ProjectSheetModal';

export default function ProjectFolders({
  user,
  orgMembers = [],
  onAddTaskForProject,
  onEditTask,
  onToggleComplete,
  onDeleteTask,
  onNotificationRefresh,
  refreshKey = 0,
}) {
  const [projects, setProjects] = useState([]);
  const [loadingProjects, setLoadingProjects] = useState(true);
  const [selectedProject, setSelectedProject] = useState(null);
  const [selectedMember, setSelectedMember] = useState(null);

  const [projectTasks, setProjectTasks] = useState([]);
  const [loadingTasks, setLoadingTasks] = useState(false);

  // Create Project Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [creating, setCreating] = useState(false);

  // Add Employee Modal
  const [addMemberOpen, setAddMemberOpen] = useState(false);
  const [memberToAddId, setMemberToAddId] = useState('');
  const [addingMember, setAddingMember] = useState(false);

  // Online Excel Sheet Modal
  const [sheetOpen, setSheetOpen] = useState(false);

  // Reminder feedback
  const [sendingReminderId, setSendingReminderId] = useState(null);
  const [reminderFeedback, setReminderFeedback] = useState(null);

  const isOwner = user?.profile?.role === 'OWNER';
  const isSupervisorOrAdmin = Boolean(user?.profile?.is_org_supervisor);

  const fetchProjects = async () => {
    setLoadingProjects(true);
    try {
      const data = await api.getProjects();
      setProjects(data);
      if (selectedProject) {
        const updated = data.find((p) => p.id === selectedProject.id);
        if (updated) setSelectedProject(updated);
      }
    } catch (err) {
      console.error('Failed to load projects:', err);
    } finally {
      setLoadingProjects(false);
    }
  };

  const fetchProjectTasks = async (project) => {
    if (!project) return;
    setLoadingTasks(true);
    try {
      const params = { project_id: project.id };
      if (isSupervisorOrAdmin) {
        params.view = 'all';
      }
      const data = await api.getTodos(params);
      setProjectTasks(data);
    } catch (err) {
      console.error('Failed to load project tasks:', err);
    } finally {
      setLoadingTasks(false);
    }
  };

  useEffect(() => {
    fetchProjects();
  }, []);

  useEffect(() => {
    if (refreshKey > 0) {
      fetchProjects();
      if (selectedProject) {
        fetchProjectTasks(selectedProject);
      }
    }
  }, [refreshKey]);

  const handleOpenProject = (proj) => {
    setSelectedProject(proj);
    setSelectedMember(null);
    setReminderFeedback(null);
    fetchProjectTasks(proj);
  };

  const handleCreateProject = async (e) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setCreating(true);
    try {
      const created = await api.createProject({
        name: newName.trim(),
        description: newDesc.trim(),
      });
      setProjects((prev) => [created, ...prev]);
      setNewName('');
      setNewDesc('');
      setCreateOpen(false);
    } catch (err) {
      alert(err.message || 'Failed to create project.');
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteProject = async (e, proj) => {
    e.stopPropagation();
    if (!window.confirm(`Delete project "${proj.name}"? Tasks will remain in individual folders.`)) return;
    try {
      await api.deleteProject(proj.id);
      setProjects((prev) => prev.filter((p) => p.id !== proj.id));
      if (selectedProject?.id === proj.id) {
        setSelectedProject(null);
        setSelectedMember(null);
      }
    } catch (err) {
      alert(err.message || 'Failed to delete project.');
    }
  };

  const handleAddMemberSubmit = async (e) => {
    e.preventDefault();
    if (!memberToAddId || !selectedProject) return;
    setAddingMember(true);
    try {
      const updated = await api.addProjectMember(selectedProject.id, Number(memberToAddId));
      setSelectedProject(updated);
      setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      setMemberToAddId('');
      setAddMemberOpen(false);
    } catch (err) {
      alert(err.message || 'Failed to add member to project.');
    } finally {
      setAddingMember(false);
    }
  };

  const handleRemoveMember = async (e, member) => {
    e.stopPropagation();
    if (!selectedProject) return;
    const name = member.first_name ? `${member.first_name} ${member.last_name || ''}`.trim() : member.username;
    if (!window.confirm(`Remove ${name} from project "${selectedProject.name}"?`)) return;
    try {
      const updated = await api.removeProjectMember(selectedProject.id, member.id);
      setSelectedProject(updated);
      setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      if (selectedMember?.id === member.id) {
        setSelectedMember(null);
      }
    } catch (err) {
      alert(err.message || 'Failed to remove member.');
    }
  };

  const handleSendReminder = async (task) => {
    setSendingReminderId(task.id);
    setReminderFeedback(null);
    try {
      const res = await api.sendTaskReminder(task.id);
      if (res.todo) {
        setProjectTasks((prev) => prev.map((t) => (t.id === res.todo.id ? res.todo : t)));
      }
      setReminderFeedback({
        type: 'success',
        text: res.message || `Reminder sent for "${task.title}".`,
      });
      if (onNotificationRefresh) onNotificationRefresh();
    } catch (err) {
      setReminderFeedback({
        type: 'error',
        text: err.message || 'Failed to send reminder.',
      });
    } finally {
      setSendingReminderId(null);
    }
  };

  const availableToAdd = orgMembers.filter((m) => {
    if (!isOwner && m.role === 'OWNER') return false;
    return !(selectedProject?.members_detail || []).some((pm) => pm.id === m.id);
  });

  const memberTasks = selectedMember
    ? projectTasks.filter((t) => t.user === selectedMember.id)
    : projectTasks.filter((t) => t.user === user?.id);

  return (
    <div className="workspaces-container">
      {/* Header & Breadcrumb */}
      <div className="workspaces-header">
        <div className="workspaces-title-area">
          <div className="org-breadcrumb">
            <span className="breadcrumb-root">
              <FolderKanban size={16} />
              <span>Project Folders</span>
            </span>
            {selectedProject && (
              <>
                <ChevronRight size={15} className="breadcrumb-arrow" />
                <span className="breadcrumb-current">{selectedProject.name}</span>
              </>
            )}
            {selectedMember && (
              <>
                <ChevronRight size={15} className="breadcrumb-arrow" />
                <span className="breadcrumb-current">
                  {selectedMember.first_name
                    ? `${selectedMember.first_name} ${selectedMember.last_name || ''}`.trim()
                    : selectedMember.username}
                </span>
              </>
            )}
          </div>

          <h2>
            {!selectedProject ? (
              'Organization Project Folders'
            ) : (
              <div className="member-view-heading">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm back-folders-btn"
                  onClick={() => {
                    if (selectedMember) {
                      setSelectedMember(null);
                    } else {
                      setSelectedProject(null);
                    }
                  }}
                >
                  <ArrowLeft size={16} />
                  <span>{selectedMember ? 'Project Members' : 'All Projects'}</span>
                </button>
                <span>{selectedProject.name}</span>
              </div>
            )}
          </h2>
          <p className="workspaces-subtitle">
            {!selectedProject
              ? 'Group team members and tasks into dedicated project folders with live multi-sheet Excel reporting.'
              : selectedProject.description || 'Manage project team members, tasks, and live Excel task sheets.'}
          </p>
        </div>

        <div className="workspace-header-actions project-header-actions">
          {!selectedProject && isSupervisorOrAdmin && (
            <button type="button" className="btn btn-primary" onClick={() => setCreateOpen(true)}>
              <Plus size={16} />
              <span>Create Project</span>
            </button>
          )}

          {selectedProject && isSupervisorOrAdmin && (
            <>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setAddMemberOpen(true)}
              >
                <UserPlus size={15} />
                <span>Add Employee</span>
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => onAddTaskForProject(selectedProject, selectedMember)}
              >
                <Plus size={15} />
                <span>Assign Task</span>
              </button>
              <button
                type="button"
                className="btn btn-success btn-sm"
                onClick={() => setSheetOpen(true)}
              >
                <FileSpreadsheet size={15} />
                <span>Online Excel Sheet</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* VIEW 1: PROJECT CARDS GRID */}
      {!selectedProject && (
        <div className="folders-view">
          {loadingProjects ? (
            <div className="folders-loading">
              <div className="spinner"></div>
              <span>Loading projects...</span>
            </div>
          ) : projects.length === 0 ? (
            <div className="folders-empty">
              <FolderKanban size={48} className="empty-icon" />
              <h3>No projects yet</h3>
              <p>
                {isSupervisorOrAdmin
                  ? 'Create a project folder to organize employees, assign project tasks, and export multi-sheet Excel reports.'
                  : 'You have not been added to any project folders yet.'}
              </p>
            </div>
          ) : (
            <div className="folders-grid">
              {projects.map((proj) => (
                <div
                  key={proj.id}
                  className={`folder-card ${proj.urgent_tasks > 0 ? 'has-urgent' : ''}`}
                  onClick={() => handleOpenProject(proj)}
                >
                  <div className="folder-card-top">
                    <div className="folder-icon-wrapper">
                      <FolderKanban size={24} className="folder-icon" />
                    </div>
                    <div className="folder-meta">
                      <span className="role-badge supervisor">
                        <Users size={11} style={{ marginRight: 4 }} />
                        {proj.members_count} Member{proj.members_count === 1 ? '' : 's'}
                      </span>
                      {isOwner && (
                        <button
                          type="button"
                          className="btn-icon-sm delete-btn"
                          onClick={(e) => handleDeleteProject(e, proj)}
                          title="Delete project (Admin only)"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="folder-card-body">
                    <h3 className="folder-name">{proj.name}</h3>
                    <span className="folder-email">
                      {proj.description || 'No description provided'}
                    </span>
                  </div>

                  <div className="folder-card-stats">
                    <div className="folder-stat">
                      <span className="stat-label">Tasks</span>
                      <span className="stat-val">{proj.total_tasks}</span>
                    </div>
                    <div className="folder-stat">
                      <span className="stat-label">Running</span>
                      <span className="stat-val stat-active">{proj.active_tasks}</span>
                    </div>
                    <div className="folder-stat">
                      <span className="stat-label">Done</span>
                      <span className="stat-val stat-done">{proj.completed_tasks}</span>
                    </div>
                    {proj.urgent_tasks > 0 && (
                      <div className="folder-stat urgent">
                        <span className="stat-label">Urgent</span>
                        <span className="stat-val stat-urgent">
                          <AlertTriangle size={12} />
                          {proj.urgent_tasks}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="folder-card-footer">
                    <span>Open Project</span>
                    <ChevronRight size={16} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* VIEW 2: EMPLOYEES INSIDE PROJECT (for Admin / Supervisor) */}
      {selectedProject && isSupervisorOrAdmin && !selectedMember && (
        <div className="folders-view">
          {(selectedProject.members_detail || []).length === 0 ? (
            <div className="folders-empty">
              <Users size={48} className="empty-icon" />
              <h3>No employees in this project</h3>
              <p>Click &ldquo;Add Employee&rdquo; above to add team members to {selectedProject.name}.</p>
            </div>
          ) : (
            <div className="folders-grid">
              {selectedProject.members_detail.map((member) => {
                const displayName = member.first_name
                  ? `${member.first_name} ${member.last_name || ''}`.trim()
                  : member.username;
                return (
                  <div
                    key={member.id}
                    className={`folder-card ${member.urgent_tasks > 0 ? 'has-urgent' : ''}`}
                    onClick={() => setSelectedMember(member)}
                  >
                    <div className="folder-card-top">
                      <div className="folder-icon-wrapper">
                        <Folder size={24} className="folder-icon" />
                      </div>
                      <div className="folder-meta">
                        <span className={`role-badge ${member.role?.toLowerCase()}`}>
                          {member.role === 'OWNER' && 'Admin'}
                          {member.role === 'SUPERVISOR' && 'Supervisor'}
                          {member.role === 'EMPLOYEE' && 'Employee'}
                        </span>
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
                        >
                          {member.punctuality_score}/100
                        </span>
                        {isOwner && (
                          <button
                            type="button"
                            className="btn-icon-sm delete-btn"
                            onClick={(e) => handleRemoveMember(e, member)}
                            title="Remove from project (Admin only)"
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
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
                    </div>

                    <div className="folder-card-footer">
                      <span>View Project Tasks</span>
                      <ChevronRight size={16} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* VIEW 3: TASKS FOR SELECTED MEMBER (OR EMPLOYEE'S OWN PROJECT TASKS) */}
      {selectedProject && (selectedMember || !isSupervisorOrAdmin) && (
        <div className="member-tasks-view">
          {!loadingTasks && (
            <div className="member-performance-row">
              <PerformanceMeter
                tasks={memberTasks}
                title={`${
                  selectedMember
                    ? selectedMember.first_name || selectedMember.username
                    : 'Your'
                } Project Punctuality`}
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

          {loadingTasks ? (
            <div className="folders-loading">
              <div className="spinner-large"></div>
              <span>Loading project tasks...</span>
            </div>
          ) : memberTasks.length === 0 ? (
            <div className="empty-tasks-box">
              <h3>No tasks in this project yet</h3>
              <p>Tasks assigned under {selectedProject.name} will appear here.</p>
            </div>
          ) : (
            <div className="task-cards-grid">
              {memberTasks.map((task) => {
                const canComplete = isOwner || task.user === user?.id;
                return (
                  <TaskCard
                    key={task.id}
                    task={task}
                    onEdit={() => onEditTask(task)}
                    onToggleComplete={canComplete ? () => onToggleComplete(task) : undefined}
                    canComplete={canComplete}
                    onSendReminder={
                      isSupervisorOrAdmin && !task.is_completed ? handleSendReminder : undefined
                    }
                    sendingReminder={sendingReminderId === task.id}
                    onDelete={() => onDeleteTask(task.id, task.title)}
                  />
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Create Project Modal */}
      {createOpen && (
        <div className="modal-backdrop" onClick={() => setCreateOpen(false)}>
          <div className="modal-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Create Project Folder</h3>
              <button className="btn-close" onClick={() => setCreateOpen(false)}>
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleCreateProject} className="task-form">
              <div className="modal-form-body">
                <div className="form-group">
                  <label htmlFor="proj-name">
                    Project Name <span className="required">*</span>
                  </label>
                  <input
                    id="proj-name"
                    type="text"
                    required
                    placeholder="e.g. Q4 Client Portal Launch"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    autoFocus
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="proj-desc">Description</label>
                  <textarea
                    id="proj-desc"
                    rows={2}
                    placeholder="Brief overview of project goals..."
                    value={newDesc}
                    onChange={(e) => setNewDesc(e.target.value)}
                  />
                </div>
              </div>
              <div className="modal-actions">
                <button type="button" className="btn btn-secondary" onClick={() => setCreateOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={creating}>
                  {creating ? 'Creating...' : 'Create Project'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Employee Modal */}
      {addMemberOpen && selectedProject && (
        <div className="modal-backdrop" onClick={() => setAddMemberOpen(false)}>
          <div className="modal-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Add Employee to {selectedProject.name}</h3>
              <button className="btn-close" onClick={() => setAddMemberOpen(false)}>
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleAddMemberSubmit} className="task-form">
              <div className="modal-form-body">
                <div className="form-group">
                  <label htmlFor="add-proj-member">Select Organization Member</label>
                  <select
                    id="add-proj-member"
                    value={memberToAddId}
                    onChange={(e) => setMemberToAddId(e.target.value)}
                    className="role-select"
                    required
                  >
                    <option value="">-- Choose an employee --</option>
                    {availableToAdd.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.first_name ? `${m.first_name} ${m.last_name || ''}`.trim() : m.username} ({m.role})
                      </option>
                    ))}
                  </select>
                  {availableToAdd.length === 0 && (
                    <small className="form-hint">All eligible organization members are already in this project.</small>
                  )}
                </div>
              </div>
              <div className="modal-actions">
                <button type="button" className="btn btn-secondary" onClick={() => setAddMemberOpen(false)}>
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={addingMember || !memberToAddId}
                >
                  {addingMember ? 'Adding...' : 'Add to Project'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Live Multi-Sheet Online Excel Modal */}
      <ProjectSheetModal
        isOpen={sheetOpen}
        onClose={() => setSheetOpen(false)}
        project={selectedProject}
        tasks={projectTasks}
        onRefresh={() => fetchProjectTasks(selectedProject)}
      />
    </div>
  );
}
