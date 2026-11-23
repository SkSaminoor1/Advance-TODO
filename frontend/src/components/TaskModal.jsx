import React, { useState, useEffect } from 'react';
import { X, Calendar, Clock, AlertTriangle, Check, Sparkles } from 'lucide-react';
import { toDateTimeLocalString } from '../utils/dateUtils';

export default function TaskModal({ isOpen, onClose, onSave, taskToEdit }) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [deadline, setDeadline] = useState('');
  const [priority, setPriority] = useState('Medium');
  const [isCompleted, setIsCompleted] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (taskToEdit) {
      setTitle(taskToEdit.title || '');
      setDescription(taskToEdit.description || '');
      // Format deadline for datetime-local input
      if (taskToEdit.deadline) {
        setDeadline(toDateTimeLocalString(taskToEdit.deadline));
      } else {
        setDeadline('');
      }
      setPriority(taskToEdit.priority || 'Medium');
      setIsCompleted(taskToEdit.is_completed || false);
    } else {
      // Default: 2 hours from now
      const defaultDate = new Date(Date.now() + 2 * 60 * 60 * 1000);
      setTitle('');
      setDescription('');
      setDeadline(toDateTimeLocalString(defaultDate));
      setPriority('Medium');
      setIsCompleted(false);
    }
    setError('');
  }, [taskToEdit, isOpen]);

  if (!isOpen) return null;

  // Preset button to test the 55-60 minute 1-Hour alert
  const setDeadlinePreset = (minutesFromNow) => {
    const target = new Date(Date.now() + minutesFromNow * 60 * 1000);
    setDeadline(toDateTimeLocalString(target));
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
    };

    onSave(payload);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-dialog" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>{taskToEdit ? 'Edit Task' : 'Create New Task'}</h3>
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
            <label htmlFor="task-desc">Description (Optional)</label>
            <textarea
              id="task-desc"
              rows={3}
              placeholder="Add extra context, checklist, or instructions..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          {/* Deadline Date & Time Picker */}
          <div className="form-group">
            <div className="label-with-presets">
              <label htmlFor="task-deadline">
                Due Date & Time <span className="required">*</span>
              </label>
              <span className="preset-hint">Quick Presets:</span>
            </div>

            <div className="datetime-input-wrapper">
              <input
                id="task-deadline"
                type="datetime-local"
                required
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
              />
            </div>

            {/* Quick Presets */}
            <div className="preset-buttons">
              <button
                type="button"
                className="preset-btn alert-preset"
                onClick={() => setDeadlinePreset(57)}
                title="Sets deadline to 57 minutes from now - triggers the 1-Hour Alert system!"
              >
                <Sparkles size={13} />
                <span>Due in 57m (Trigger 1-Hr Alert)</span>
              </button>
              <button
                type="button"
                className="preset-btn"
                onClick={() => setDeadlinePreset(180)}
              >
                +3 Hours
              </button>
              <button
                type="button"
                className="preset-btn"
                onClick={() => setDeadlinePreset(1440)}
              >
                Tomorrow
              </button>
              <button
                type="button"
                className="preset-btn"
                onClick={() => setDeadlinePreset(7 * 1440)}
              >
                1 Week
              </button>
            </div>
          </div>

          {/* Priority Selector */}
          <div className="form-group">
            <label>Priority Level</label>
            <div className="priority-selector">
              {[
                { key: 'Low', label: 'Low', color: 'priority-low' },
                { key: 'Medium', label: 'Medium', color: 'priority-medium' },
                { key: 'High', label: 'High', color: 'priority-high' },
              ].map((item) => (
                <button
                  type="button"
                  key={item.key}
                  className={`priority-choice ${item.color} ${
                    priority === item.key ? 'selected' : ''
                  }`}
                  onClick={() => setPriority(item.key)}
                >
                  <span className="priority-dot"></span>
                  <span>{item.label}</span>
                  {priority === item.key && <Check size={14} className="check-mark" />}
                </button>
              ))}
            </div>
          </div>

          {/* Completion status (if editing) */}
          {taskToEdit && (
            <div className="form-checkbox-group">
              <label className="checkbox-container">
                <input
                  type="checkbox"
                  checked={isCompleted}
                  onChange={(e) => setIsCompleted(e.target.checked)}
                />
                <span className="checkmark"></span>
                <span>Mark as completed</span>
              </label>
            </div>
          )}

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
