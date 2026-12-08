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
  FileImage,
  ShieldCheck,
  Mail,
  Download,
  User
} from 'lucide-react';
import { formatDateTime, getDeadlineInfo } from '../utils/dateUtils';

export default function TaskCard({ 
  task, 
  onToggleComplete, 
  onEdit, 
  onDelete,
  onSendReminder,
  sendingReminder = false,
  canComplete = true
}) {
  const {
    is_completed,
    priority,
    title,
    description,
    deadline,
    image,
    requires_proof_image,
    completion_proof_image,
    proof_image,
    task_code,
    created_by_name,
    created_at,
    completed_at,
    user_username,
    user_first_name,
    user_last_name,
  } = task;
  const deadlineInfo = getDeadlineInfo(deadline, is_completed);
  const [lightboxImage, setLightboxImage] = useState(null); // { src, type: 'reference' | 'proof' }
  const resolvedProofSrc = completion_proof_image || proof_image || '';
  const uploaderDisplayName = user_first_name
    ? `${user_first_name} ${user_last_name || ''}`.trim()
    : user_username;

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

        {/* Task Images: Reference Image & Completion Proof */}
        {(image || (is_completed && resolvedProofSrc)) && (
          <div className={`task-card-media-row ${image && is_completed && resolvedProofSrc ? 'two-col' : ''}`}>
            {image && (
              <div
                className="task-card-image-wrapper"
                onClick={() => setLightboxImage({ src: image, type: 'reference' })}
                title="Click to view Reference Image"
                role="button"
                tabIndex={0}
              >
                <span className="media-type-chip reference">Reference Image</span>
                <img src={image} alt={`${title} reference`} className="task-card-image" />
                <div className="task-card-image-overlay">
                  <Maximize2 size={14} />
                  <span>Preview</span>
                </div>
              </div>
            )}

            {is_completed && resolvedProofSrc && (
              <div
                className="task-card-image-wrapper proof-thumb-wrapper"
                onClick={() => setLightboxImage({ src: resolvedProofSrc, type: 'proof' })}
                title="Click to view Completion Proof"
                role="button"
                tabIndex={0}
              >
                <span className="media-type-chip proof">
                  <ShieldCheck size={11} />
                  <span>Completion Proof</span>
                </span>
                <img src={resolvedProofSrc} alt={`${title} completion proof`} className="task-card-image" />
                <div className="task-card-image-overlay">
                  <Maximize2 size={14} />
                  <span>View Proof</span>
                </div>
              </div>
            )}
          </div>
        )}

        <div className="task-card-header">
          {/* Toggle checkbox button (hidden when Supervisor views another employee's task) */}
          {canComplete && onToggleComplete && (
            <button 
              className={`task-checkbox ${is_completed ? 'checked' : ''}`}
              onClick={() => onToggleComplete(task.id)}
              title={is_completed ? "Mark as active" : "Mark as completed"}
              aria-label={is_completed ? "Mark as active" : "Mark as completed"}
            >
              {is_completed && <Check size={14} strokeWidth={3} />}
            </button>
          )}

          <div className="task-title-area">
            <div className="task-meta-pills">
              {task_code && <span className="task-code-pill">{task_code}</span>}
              {created_by_name && (
                <span className="task-creator-pill" title={created_at ? `Created ${formatDateTime(created_at)}` : ''}>
                  <User size={11} />
                  <span>By {created_by_name}</span>
                </span>
              )}
            </div>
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

            {requires_proof_image && (
              <span className="proof-required-badge" title="Proof-of-work image required to complete">
                <ShieldCheck size={12} />
                <span>{completion_proof_image ? 'Proof Uploaded' : 'Proof Required'}</span>
              </span>
            )}
          </div>

          <div className="task-actions">
            {!is_completed && onSendReminder && (
              <button
                type="button"
                className={`btn btn-sm btn-nudge ${task.reminder_sent ? 'sent' : ''}`}
                onClick={() => onSendReminder(task)}
                disabled={sendingReminder}
                title={task.reminder_sent ? 'Reminder email sent (click to nudge again)' : 'Send email reminder to employee'}
              >
                <Mail size={13} />
                <span>{sendingReminder ? 'Sending...' : (task.reminder_sent ? 'Reminded' : 'Send Reminder')}</span>
              </button>
            )}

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
      {lightboxImage && (
        <div className="modal-backdrop lightbox-backdrop" onClick={() => setLightboxImage(null)}>
          <div className="lightbox-content" onClick={(e) => e.stopPropagation()}>
            <button 
              className="lightbox-close-btn"
              onClick={() => setLightboxImage(null)}
              aria-label="Close image preview"
            >
              <X size={22} />
            </button>
            <img src={lightboxImage.src} alt={title} className="lightbox-img" />
            <div className="lightbox-caption lightbox-caption-bar">
              <div>
                <span className={`media-type-chip inline ${lightboxImage.type}`}>
                  {lightboxImage.type === 'proof' ? 'Completion Proof' : 'Reference Image'}
                </span>
                <strong style={{ marginLeft: '0.5rem' }}>{task_code ? `${task_code}: ` : ''}{title}</strong>
                {lightboxImage.type === 'proof' && (
                  <div className="lightbox-submeta">
                    Uploaded by <strong>{uploaderDisplayName || 'User'}</strong>
                    {completed_at ? ` on ${formatDateTime(completed_at)}` : ''}
                  </div>
                )}
              </div>
              <a
                href={lightboxImage.src}
                download={`${task_code || 'task'}-${lightboxImage.type}.png`}
                className="btn btn-sm btn-primary lightbox-download-btn"
              >
                <Download size={14} />
                <span>Download</span>
              </a>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
