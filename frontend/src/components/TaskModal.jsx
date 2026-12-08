import React, { useState, useEffect, useRef } from 'react';
import { 
  X, 
  Calendar, 
  AlertTriangle, 
  Sparkles, 
  User, 
  Check, 
  ImagePlus, 
  Trash2,
  FileImage,
  Flame,
  Info,
  FolderKanban
} from 'lucide-react';
import { toDateTimeLocalString } from '../utils/dateUtils';

export default function TaskModal({ 
  isOpen, 
  onClose, 
  onSave, 
  taskToEdit, 
  assignedMember,
  initialProject = null,
  projects = [],
  orgMembers = [],
  isOrgSupervisor = false,
  isOrgAccount = false
}) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [deadline, setDeadline] = useState('');
  const [priority, setPriority] = useState('Medium');
  const [isCompleted, setIsCompleted] = useState(false);
  const [assignedUserId, setAssignedUserId] = useState('');
  const [projectId, setProjectId] = useState('');
  const [error, setError] = useState('');

  // Image attachment state (Max 1 image, purely optional)
  const [image, setImage] = useState('');
  const [imageFileName, setImageFileName] = useState('');
  const [imageFileSize, setImageFileSize] = useState('');
  const [requiresProofImage, setRequiresProofImage] = useState(false);
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (taskToEdit) {
      setTitle(taskToEdit.title || '');
      setDescription(taskToEdit.description || '');
      if (taskToEdit.deadline) {
        setDeadline(toDateTimeLocalString(taskToEdit.deadline));
      } else {
        setDeadline('');
      }
      setPriority(taskToEdit.priority || 'Medium');
      setIsCompleted(taskToEdit.is_completed || false);
      setAssignedUserId(taskToEdit.user || '');
      setProjectId(taskToEdit.project || '');
      setImage(taskToEdit.image || '');
      setImageFileName(taskToEdit.image ? 'Attached Image' : '');
      setImageFileSize('');
      setRequiresProofImage(Boolean(taskToEdit.requires_proof_image));
    } else {
      const defaultDate = new Date(Date.now() + 2 * 60 * 60 * 1000);
      setTitle('');
      setDescription('');
      setDeadline(toDateTimeLocalString(defaultDate));
      setPriority('Medium');
      setIsCompleted(false);
      setAssignedUserId(assignedMember ? assignedMember.id : '');
      setProjectId(initialProject ? initialProject.id : '');
      setImage('');
      setImageFileName('');
      setImageFileSize('');
      setRequiresProofImage(false);
    }
    setError('');
  }, [taskToEdit, assignedMember, initialProject, isOpen]);

  if (!isOpen) return null;

  // Preset button to test the 55-60 minute 1-Hour alert
  const setDeadlinePreset = (minutesFromNow) => {
    const target = new Date(Date.now() + minutesFromNow * 60 * 1000);
    setDeadline(toDateTimeLocalString(target));
  };

  const handleImageChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Check file size (max 5MB)
    if (file.size > 5 * 1024 * 1024) {
      setError('Image file is too large (maximum 5MB). Please select a smaller image.');
      return;
    }

    setError('');
    setImageFileName(file.name);
    setImageFileSize((file.size / 1024).toFixed(1) + ' KB');

    const reader = new FileReader();
    reader.onload = (uploadEvent) => {
      setImage(uploadEvent.target.result); // Base64 data URL
      setRequiresProofImage(true);
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveImage = () => {
    setImage('');
    setImageFileName('');
    setImageFileSize('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Please provide a task title.');
      return;
    }
    if (!deadline) {
      setError('Please choose a due date and time.');
      return;
    }

    const payload = {
      title: title.trim(),
      description: description.trim(),
      deadline: new Date(deadline).toISOString(),
      priority,
      is_completed: isCompleted,
      image: image || null, // Optional 1 image
      requires_proof_image: requiresProofImage,
    };

    if (assignedUserId) {
      payload.assigned_user_id = assignedUserId;
    }
    if (projectId) {
      payload.project = Number(projectId);
    }

    onSave(payload);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-dialog modal-task-dialog" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h3>
              {taskToEdit ? 'Edit Task' : (assignedMember ? `Assign Task to ${assignedMember.first_name || assignedMember.username}` : 'Create New Task')}
            </h3>
            <p className="modal-header-sub">Set details, urgency level, and optional image attachment</p>
          </div>
          <button className="btn-close" onClick={onClose} aria-label="Close modal">
            <X size={20} />
          </button>
        </div>

        {error && (
          <div className="modal-error">
            <AlertTriangle size={16} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="task-form">
          <div className="modal-form-body">
            {/* Assigned Team Member (for Org Supervisors/Admins) */}
          {isOrgSupervisor && orgMembers.length > 0 && !taskToEdit && (
            <div className="form-group">
              <label htmlFor="assignedUser">
                Assignee (Employee Folder)
              </label>
              <div className="input-with-icon">
                <User size={18} className="input-icon" />
                <select 
                  id="assignedUser"
                  value={assignedUserId}
                  onChange={(e) => setAssignedUserId(e.target.value)}
                  className="role-select"
                >
                  <option value="">Myself (Current User)</option>
                  {orgMembers.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.first_name ? `${m.first_name} ${m.last_name} (${m.username})` : m.username} - {m.role}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {/* Optional Project Folder (for Org Accounts) */}
          {isOrgAccount && projects.length > 0 && (
            <div className="form-group">
              <label htmlFor="task-project">Project Folder (Optional)</label>
              <div className="input-with-icon">
                <FolderKanban size={18} className="input-icon" />
                <select
                  id="task-project"
                  value={projectId}
                  onChange={(e) => setProjectId(e.target.value)}
                  className="role-select"
                >
                  <option value="">No Project (General Task)</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {/* Title */}
          <div className="form-group">
            <label htmlFor="task-title">
              Task Title <span className="required">*</span>
            </label>
            <input
              id="task-title"
              type="text"
              required
              placeholder="e.g. Prepare quarterly presentation"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              autoFocus
            />
          </div>

          {/* Description */}
          <div className="form-group">
            <label htmlFor="task-desc">Description</label>
            <textarea
              id="task-desc"
              rows={2}
              placeholder="Add extra details, checklist items or requirements..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          {/* Deadline */}
          <div className="form-group">
            <div className="label-with-hint">
              <label htmlFor="task-deadline">
                Due Date & Time <span className="required">*</span>
              </label>
              <button
                type="button"
                className="btn-preset-chip"
                onClick={() => setDeadlinePreset(57)}
                title="Sets deadline to 57 minutes from now so the 1-hour alert triggers immediately"
              >
                <Sparkles size={13} className="text-amber-500" />
                <span>Due in 57m (Trigger 1-Hr Alert)</span>
              </button>
            </div>
            <div className="input-with-icon">
              <Calendar size={18} className="input-icon" />
              <input
                id="task-deadline"
                type="datetime-local"
                required
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
              />
            </div>
            <span className="input-help">
              Browser alert chime & banner will activate 55-60 minutes before this deadline.
            </span>
          </div>

          {/* Modern Priority Selection Cards */}
          <div className="form-group">
            <label className="form-label-title">Priority Level</label>
            <div className="priority-cards-selector">
              {/* Low Priority */}
              <div 
                className={`priority-select-card priority-card-low ${priority === 'Low' ? 'selected' : ''}`}
                onClick={() => setPriority('Low')}
                role="button"
                tabIndex={0}
              >
                <div className="priority-card-top">
                  <span className="priority-card-dot dot-low"></span>
                  <span className="priority-card-name">Low</span>
                  {priority === 'Low' && <Check size={14} className="priority-check" />}
                </div>
                <span className="priority-card-desc">Flexible deadline</span>
              </div>

              {/* Medium Priority */}
              <div 
                className={`priority-select-card priority-card-medium ${priority === 'Medium' ? 'selected' : ''}`}
                onClick={() => setPriority('Medium')}
                role="button"
                tabIndex={0}
              >
                <div className="priority-card-top">
                  <span className="priority-card-dot dot-medium"></span>
                  <span className="priority-card-name">Medium</span>
                  {priority === 'Medium' && <Check size={14} className="priority-check" />}
                </div>
                <span className="priority-card-desc">Standard urgency</span>
              </div>

              {/* High Priority */}
              <div 
                className={`priority-select-card priority-card-high ${priority === 'High' ? 'selected' : ''}`}
                onClick={() => setPriority('High')}
                role="button"
                tabIndex={0}
              >
                <div className="priority-card-top">
                  <span className="priority-card-dot dot-high"></span>
                  <span className="priority-card-name">High</span>
                  {priority === 'High' && <Check size={14} className="priority-check" />}
                </div>
                <span className="priority-card-desc">Urgent alert</span>
              </div>
            </div>
          </div>

          {/* Optional Image Upload (Max 1 Image) */}
          <div className="form-group">
            <div className="label-with-hint">
              <label>Attachment Image (Optional)</label>
              <span className="optional-tag">Max 1 Image</span>
            </div>

            {!image ? (
              <div 
                className="image-upload-dropzone"
                onClick={() => fileInputRef.current?.click()}
                role="button"
                tabIndex={0}
              >
                <input 
                  type="file"
                  ref={fileInputRef}
                  onChange={handleImageChange}
                  accept="image/png, image/jpeg, image/webp, image/gif"
                  style={{ display: 'none' }}
                />
                <div className="upload-dropzone-content">
                  <div className="upload-icon-circle">
                    <ImagePlus size={20} />
                  </div>
                  <div>
                    <span className="upload-main-text">Upload Image (Optional)</span>
                    <span className="upload-sub-text">PNG, JPG, WEBP, or GIF up to 5MB</span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="image-preview-card">
                <div className="image-preview-thumb-wrap">
                  <img src={image} alt="Task attachment preview" className="image-preview-thumb" />
                </div>
                <div className="image-preview-info">
                  <span className="image-file-name">{imageFileName || 'Attached Image'}</span>
                  {imageFileSize && <span className="image-file-size">{imageFileSize}</span>}
                </div>
                <button 
                  type="button" 
                  className="btn-remove-image" 
                  onClick={handleRemoveImage}
                  title="Remove attached image"
                >
                  <Trash2 size={15} />
                  <span>Remove</span>
                </button>
              </div>
            )}
            <small className="form-hint">Upload is completely optional. You can create tasks with or without an image.</small>
          </div>

          {/* Require Proof of Work Toggle */}
          <div className="form-group checkbox-group">
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={requiresProofImage}
                onChange={(e) => setRequiresProofImage(e.target.checked)}
              />
              <span>Require proof-of-work image when completing this task</span>
            </label>
          </div>

          {/* Completion Status (only on edit) */}
          {taskToEdit && (
            <div className="form-group checkbox-group">
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={isCompleted}
                  onChange={(e) => setIsCompleted(e.target.checked)}
                />
                <span>Mark task as completed</span>
              </label>
            </div>
          )}

          </div>

          {/* Modal Actions */}
          <div className="modal-actions">
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              {taskToEdit ? 'Save Changes' : 'Create Task'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
