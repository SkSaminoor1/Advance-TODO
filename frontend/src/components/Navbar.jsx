import React, { useState, useRef, useEffect } from 'react';
import { 
  CheckCircle2, 
  Shield, 
  LogOut, 
  User, 
  ExternalLink,
  Building2,
  Briefcase,
  ChevronDown,
  Mail,
  Crown
} from 'lucide-react';
import NotificationBell from './NotificationBell';
import BeforTymLogo from './BeforTymLogo';

export default function Navbar({ 
  user, 
  onLogout, 
  onOpenOrgManagement,
  onOpenMailSettings,
  onToggleSuperAdmin,
  isSuperAdminView = false,
  notifications = [],
  unreadCount = 0,
  onMarkNotificationRead,
  onMarkAllNotificationsRead
}) {
  const isOrg = user?.profile?.account_type === 'ORGANIZATION';
  const org = user?.profile?.organization;
  const isOwner = user?.profile?.role === 'OWNER';
  const isSuperUser = Boolean(user?.is_superuser);
  const isSupervisorOrAdmin = isOrg && user?.profile?.is_org_supervisor;
  const djangoAdminUrl = typeof window !== 'undefined'
    ? (window.location.port === '5173'
        ? `http://${window.location.hostname}:8001/admin/`
        : '/admin/')
    : '/admin/';

  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const profileMenuRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target)) {
        setProfileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <header className="navbar">
      <div className="navbar-container">
        <div className="navbar-brand">
          <div className="brand-icon befortym-navbar-icon">
            <BeforTymLogo variant="icon" size={30} />
          </div>
          <div>
            <div className="brand-title-row">
              <span className="brand-title">
                <span className="brand-befor">Befor</span><span className="brand-tym">Tym</span>
              </span>
              {isOrg && org ? (
                <span className="brand-org-badge" title={`Organization Workspace: ${org.name}`}>
                  <Briefcase size={12} />
                  <span>{org.name}</span>
                </span>
              ) : (
                <span className="brand-badge">Personal</span>
              )}
            </div>
            <span className="brand-subtitle">
              {isOrg ? 'Organization Task Management' : 'Private Workspace'}
            </span>
          </div>
        </div>

        <div className="navbar-actions">
          {/* Org Management (Admin only) */}
          {isOwner && (
            <button 
              className="btn btn-outline btn-sm btn-org-mgmt"
              onClick={onOpenOrgManagement}
              title="Manage organization team members and invitations"
            >
              <Building2 size={15} className="text-indigo-600" />
              <span>Manage Team</span>
            </button>
          )}

          {/* In-App Notification Bell */}
          {user && (
            <NotificationBell
              notifications={notifications}
              unreadCount={unreadCount}
              onMarkRead={onMarkNotificationRead}
              onMarkAllRead={onMarkAllNotificationsRead}
            />
          )}

          {/* SuperAdmin Panel & Django Admin (Product Owner is_superuser ONLY) */}
          {isSuperUser && (
            <>
              <button
                type="button"
                className={`btn btn-sm ${isSuperAdminView ? 'btn-primary' : 'btn-outline'}`}
                onClick={onToggleSuperAdmin}
                title="Open Platform SuperAdmin Analytics & Organization Tree"
              >
                <Crown size={15} />
                <span>SuperAdmin Panel</span>
              </button>
              <a 
                href={djangoAdminUrl} 
                target="_blank" 
                rel="noopener noreferrer"
                className="btn btn-admin btn-sm"
                title="Open Django Administration portal"
              >
                <Shield size={15} />
                <span>Django Admin</span>
                <ExternalLink size={12} className="opacity-70" />
              </a>
            </>
          )}

          {/* User info & Profile Menu */}
          {user && (
            <div className="user-profile-menu" ref={profileMenuRef}>
              {isSupervisorOrAdmin ? (
                <div className="profile-dropdown-wrapper">
                  <button
                    type="button"
                    className="user-pill user-pill-btn"
                    onClick={() => setProfileMenuOpen((prev) => !prev)}
                    title="Profile & Settings"
                  >
                    <div className="user-avatar">
                      <User size={14} />
                    </div>
                    <div className="user-text-meta">
                      <span className="user-name">
                        {user.first_name ? `${user.first_name} ${user.last_name}` : user.username}
                      </span>
                      <span className={`user-role-label ${user.profile?.role?.toLowerCase()}`}>
                        {user.profile?.role === 'OWNER' && 'Owner'}
                        {user.profile?.role === 'SUPERVISOR' && 'Supervisor'}
                        {user.profile?.role === 'EMPLOYEE' && 'Employee'}
                      </span>
                    </div>
                    <ChevronDown size={14} className="profile-chevron" />
                  </button>

                  {profileMenuOpen && (
                    <div className="profile-dropdown-menu">
                      <button
                        type="button"
                        className="profile-dropdown-item"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          if (onOpenMailSettings) onOpenMailSettings();
                        }}
                      >
                        <Mail size={15} />
                        <span>Settings / Mail Provider</span>
                      </button>
                      <button
                        type="button"
                        className="profile-dropdown-item danger"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          onLogout();
                        }}
                      >
                        <LogOut size={15} />
                        <span>Log out</span>
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <>
                  <div className="user-pill">
                    <div className="user-avatar">
                      <User size={14} />
                    </div>
                    <div className="user-text-meta">
                      <span className="user-name">
                        {user.first_name ? `${user.first_name} ${user.last_name}` : user.username}
                      </span>
                      {isOrg ? (
                        <span className={`user-role-label ${user.profile?.role?.toLowerCase()}`}>
                          {user.profile?.role === 'OWNER' && 'Owner'}
                          {user.profile?.role === 'SUPERVISOR' && 'Supervisor'}
                          {user.profile?.role === 'EMPLOYEE' && 'Employee'}
                        </span>
                      ) : (
                        <span className="user-role-label personal">Personal</span>
                      )}
                    </div>
                  </div>

                  <button 
                    className="btn-icon logout-btn" 
                    onClick={onLogout}
                    title="Log out of session"
                  >
                    <LogOut size={16} />
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
