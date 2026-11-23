import React from 'react';
import { 
  CheckCircle2, 
  Shield, 
  Bell, 
  BellRing, 
  LogOut, 
  User, 
  Sparkles,
  ExternalLink
} from 'lucide-react';

export default function Navbar({ 
  user, 
  onLogout, 
  notificationPermission, 
  onRequestNotificationPermission,
  onOpenTestAlert
}) {
  return (
    <header className="navbar">
      <div className="navbar-container">
        <div className="navbar-brand">
          <div className="brand-icon">
            <CheckCircle2 size={24} className="icon-main" />
          </div>
          <div>
            <span className="brand-title">TaskMaster</span>
            <span className="brand-badge">Full-Stack TODO</span>
          </div>
        </div>

        <div className="navbar-actions">
          {/* Quick 1-Hour Alert Tester */}
          <button 
            className="btn btn-secondary btn-sm"
            onClick={onOpenTestAlert}
            title="Create a sample task due in 57 mins to test 1-hour alert"
          >
            <Sparkles size={16} className="text-amber-500" />
            <span>Test 1-Hr Alert</span>
          </button>

          {/* Browser Notification Permission status / toggle */}
          {notificationPermission === 'granted' ? (
            <div className="notification-status granted" title="Native browser notifications enabled">
              <BellRing size={16} />
              <span>Alerts Active</span>
            </div>
          ) : (
            <button 
              className="btn btn-outline btn-sm notification-status-btn"
              onClick={onRequestNotificationPermission}
              title="Click to enable native browser notifications"
            >
              <Bell size={16} />
              <span>Enable Alerts</span>
            </button>
          )}

          {/* Admin link for staff users */}
          {user?.is_staff && (
            <a 
              href="http://localhost:8000/admin/" 
              target="_blank" 
              rel="noopener noreferrer"
              className="btn btn-admin btn-sm"
              title="Open Django Administration portal"
            >
              <Shield size={16} />
              <span>Django Admin</span>
              <ExternalLink size={13} className="opacity-70" />
            </a>
          )}

          {/* User info & Logout */}
          {user && (
            <div className="user-profile-menu">
              <div className="user-pill">
                <div className="user-avatar">
                  <User size={14} />
                </div>
                <span className="user-name">{user.username}</span>
                {user.is_staff && <span className="staff-tag">Staff</span>}
              </div>

              <button 
                className="btn-icon logout-btn" 
                onClick={onLogout}
                title="Log out of session"
              >
                <LogOut size={17} />
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
