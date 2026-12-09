import React, { useState, useRef, useEffect } from 'react';
import { Bell, CheckCheck, ClipboardCheck, Mail, Clock, MessageSquare } from 'lucide-react';

function formatRelativeTime(isoString) {
  if (!isoString) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(isoString).getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay}d ago`;
}

function getTypeMeta(type) {
  switch (type) {
    case 'TASK_ASSIGNED':
      return { label: 'Assigned', className: 'assigned', Icon: ClipboardCheck };
    case 'TASK_REMINDER':
      return { label: 'Reminder', className: 'reminder', Icon: Mail };
    case 'DEADLINE_SOON':
      return { label: 'Deadline', className: 'deadline', Icon: Clock };
    case 'CONTACT_QUERY':
      return { label: 'Query', className: 'query', Icon: MessageSquare };
    default:
      return { label: 'Notice', className: 'assigned', Icon: Bell };
  }
}

export default function NotificationBell({
  notifications = [],
  unreadCount = 0,
  onMarkRead,
  onMarkAllRead,
}) {
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <div className="notification-bell-wrapper" ref={wrapperRef}>
      <button
        type="button"
        className={`notification-bell-btn ${unreadCount > 0 ? 'has-unread' : ''}`}
        onClick={() => setOpen((prev) => !prev)}
        title="Notifications"
        aria-label="Notifications"
      >
        <Bell size={18} />
        {unreadCount > 0 && (
          <span className="notification-badge-count">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="notification-dropdown-panel">
          <div className="notification-dropdown-header">
            <div className="notification-dropdown-title">
              <span>Notifications</span>
              {unreadCount > 0 && (
                <span className="notification-unread-pill">{unreadCount} new</span>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                className="notification-mark-all-btn"
                onClick={onMarkAllRead}
              >
                <CheckCheck size={14} />
                <span>Mark all as read</span>
              </button>
            )}
          </div>

          <div className="notification-dropdown-list">
            {notifications.length === 0 ? (
              <div className="notification-empty-state">
                <Bell size={24} className="notification-empty-icon" />
                <p>You&apos;re all caught up! No notifications yet.</p>
              </div>
            ) : (
              notifications.map((notif) => {
                const { label, className, Icon } = getTypeMeta(notif.notification_type);
                return (
                  <div
                    key={notif.id}
                    className={`notification-item ${!notif.is_read ? 'unread' : ''}`}
                    onClick={() => {
                      if (!notif.is_read && onMarkRead) {
                        onMarkRead(notif.id);
                      }
                    }}
                    role="button"
                    tabIndex={0}
                  >
                    <div className={`notification-type-icon ${className}`}>
                      <Icon size={15} />
                    </div>
                    <div className="notification-item-body">
                      <div className="notification-item-top">
                        <span className={`notification-type-badge ${className}`}>{label}</span>
                        <span className="notification-time">{formatRelativeTime(notif.created_at)}</span>
                      </div>
                      <div className="notification-item-title">{notif.title}</div>
                      <p className="notification-item-msg">{notif.message}</p>
                    </div>
                    {!notif.is_read && <span className="notification-unread-dot" />}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
