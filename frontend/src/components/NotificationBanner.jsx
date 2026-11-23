import React from 'react';
import { BellRing, AlertTriangle, CheckCircle, X, Volume2 } from 'lucide-react';

export default function NotificationBanner({ urgentTasks, onDismiss, onCompleteTask }) {
  if (!urgentTasks || urgentTasks.length === 0) return null;

  return (
    <div className="urgent-notification-banner animate-fade-in">
      <div className="urgent-banner-icon">
        <BellRing size={22} className="pulse-alert-icon" />
      </div>

      <div className="urgent-banner-content">
        <div className="urgent-banner-title">
          <strong>1-Hour Deadline Alert!</strong>
          <span className="urgent-sound-tag">
            <Volume2 size={13} /> Chime Played
          </span>
        </div>
        <div className="urgent-banner-list">
          {urgentTasks.map((task) => (
            <div key={task.id} className="urgent-task-item">
              <span className="urgent-task-title">{task.title}</span>
              <span className="urgent-task-time">
                (Due in {task.minutesLeft} minutes)
              </span>
              <button 
                className="urgent-complete-btn"
                onClick={() => onCompleteTask(task.id)}
              >
                <CheckCircle size={13} />
                <span>Mark Done</span>
              </button>
            </div>
          ))}
        </div>
      </div>

      <button 
        className="urgent-banner-dismiss" 
        onClick={onDismiss}
        title="Dismiss alert banner"
      >
        <X size={18} />
      </button>
    </div>
  );
}
