import React, { useState } from 'react';
import { 
  Check, 
  Clock, 
  Calendar, 
  Trash2, 
  Edit3, 
  BellRing,
  Maximize2,
  X,
  FileImage
} from 'lucide-react';
import { formatDateTime, getDeadlineInfo } from '../utils/dateUtils';

export default function TaskCard({ 
  task, 
  onToggleComplete, 
  onEdit, 
  onDelete 
}) {
  const { is_completed, priority, title, description, deadline, image } = task;
  const deadlineInfo = getDeadlineInfo(deadline, is_completed);
  const [showImageLightbox, setShowImageLightbox] = useState(false);

  // Priority badge styling
  const priorityStyles = {
    High: {
      bg: '#fee2e2',
      text: '#b91c1c',
      dot: '#ef4444',
      border: '#fca5a5',
    },
    Medium: {
      bg: '#fef3c7',
      text: '#b45309',
      dot: '#f59e0b',
      border: '#fcd34d',
    },
    Low: {
      bg: '#d1fae5',
      text: '#047857',
      dot: '#10b981',
      border: '#6ee7b7',
    },
  };

  const currentPriorityStyle = priorityStyles[priority] || priorityStyles.Medium;

  return (
    <>
      <div className={`task-card ${is_completed ? 'completed' : ''} ${deadlineInfo.isOneHourWindow ? 'urgent-1hr' : ''}`}>
        {/* 1-Hour Alert Indicator Banner on Card */}
        {deadlineInfo.isOneHourWindow && !is_completed && (
          <div className="card-alert-strip">
            <BellRing size={14} className="pulse-icon" />
            <span>Due within 1 hour! ({deadlineInfo.minutesLeft}m left)</span>
          </div>
        )}

        {/* Optional Image Header Thumbnail */}
        {image && (
          <div 
            className="task-card-image-wrapper"
            onClick={() => setShowImageLightbox(true)}
            title="Click to view full image"
            role="button"
            tabIndex={0}
          >
            <img src={image} alt={title} className="task-card-image" />
            <div className="task-card-image-overlay">
              <Maximize2 size={14} />
              <span>Preview</span>
            </div>
          </div>
        )}

        <div className="task-card-header">
          {/* Toggle checkbox button */}
          <button 
            className={`task-checkbox ${is_completed ? 'checked' : ''}`}
            onClick={() => onToggleComplete(task.id)}
            title={is_completed ? "Mark as active" : "Mark as completed"}
            aria-label={is_completed ? "Mark as active" : "Mark as completed"}
          >
            {is_completed && <Check size={14} strokeWidth={3} />}
          </button>

          <div className="task-title-area">
            <h4 className={`task-title ${is_completed ? 'line-through' : ''}`}>
              {title}
            </h4>
          </div>

          {/* Priority Badge */}
          <span 
            className="priority-badge"
            style={{
              backgroundColor: currentPriorityStyle.bg,
              color: currentPriorityStyle.text,
              borderColor: currentPriorityStyle.border,
            }}
          >
            <span 
              className="priority-indicator-dot" 
              style={{ backgroundColor: currentPriorityStyle.dot }}
            />
            {priority}
          </span>
        </div>

        {/* Description */}
        {description && (
          <p className="task-description">
            {description}
          </p>
        )}

        {/* Footer: Deadline & Action buttons */}
        <div className="task-card-footer">
          <div className="task-deadline-info">
            <div className="deadline-date" title={formatDateTime(deadline)}>
              <Calendar size={13} />
              <span>{formatDateTime(deadline)}</span>
            </div>

            {/* Countdown / Status Tag */}
            <span className={`countdown-tag ${deadlineInfo.badgeClass}`}>
              <Clock size={12} />
              <span>{deadlineInfo.badgeText}</span>
            </span>
          </div>

          <div className="task-actions">
            <button 
              className="action-btn edit-btn"
              onClick={() => onEdit(task)}
              title="Edit task"
              aria-label="Edit task"
            >
              <Edit3 size={15} />
            </button>

            <button 
              className="action-btn delete-btn"
              onClick={() => onDelete(task.id, task.title)}
              title="Delete task"
              aria-label="Delete task"
            >
              <Trash2 size={15} />
            </button>
          </div>
        </div>
      </div>

      {/* Full Size Image Lightbox Modal */}
      {showImageLightbox && (
        <div className="modal-backdrop lightbox-backdrop" onClick={() => setShowImageLightbox(false)}>
          <div className="lightbox-content" onClick={(e) => e.stopPropagation()}>
            <button 
              className="lightbox-close-btn"
              onClick={() => setShowImageLightbox(false)}
              aria-label="Close image preview"
            >
              <X size={22} />
            </button>
            <img src={image} alt={title} className="lightbox-img" />
            <div className="lightbox-caption">
              <strong>{title}</strong>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
