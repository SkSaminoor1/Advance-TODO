import React, { useState, useRef, useEffect } from 'react';
import {
  Shield,
  LogOut,
  User,
  ExternalLink,
  Building2,
  Briefcase,
  ChevronDown,
  Mail,
  Crown,
  Menu,
  X,
  Sun,
  Moon,
} from 'lucide-react';
import NotificationBell from './NotificationBell';
import BeforTymLogo from './BeforTymLogo';

export default function Navbar({
  user,
  onLogout,
  activePage = 'home',
  onSelectPage,
  authMode = 'login',
  onSelectAuthMode,
  theme = 'light',
  onToggleTheme,
  onOpenOrgManagement,
  onOpenMailSettings,
  onToggleSuperAdmin,
  isSuperAdminView = false,
  notifications = [],
  unreadCount = 0,
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
}) {
  const isOrg = user?.profile?.account_type === 'ORGANIZATION';
  const org = user?.profile?.organization;
  const isOwner = user?.profile?.role === 'OWNER';
  const isSuperUser = Boolean(user?.is_superuser);
  const isSupervisorOrAdmin = isOrg && user?.profile?.is_org_supervisor;
  const djangoAdminUrl =
    typeof window !== 'undefined'
      ? `http://${window.location.hostname}:8001/admin/`
      : 'http://127.0.0.1:8001/admin/';

  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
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

  const handleNavClick = (page) => {
    setMobileMenuOpen(false);
    if (onSelectPage) onSelectPage(page);
  };

  const handleAuthAction = (targetMode) => {
    setMobileMenuOpen(false);
    if (onSelectPage) onSelectPage('home');
    if (onSelectAuthMode) onSelectAuthMode(targetMode);
  };

  return (
    <header className="navbar">
      <div className="navbar-container minimal-navbar-grid">
        {/* Left: Brand */}
        <div
          className="navbar-brand"
          onClick={() => handleNavClick('home')}
          style={{ cursor: 'pointer' }}
        >
          <div className="brand-icon befortym-navbar-icon">
            <BeforTymLogo variant="icon" size={30} />
          </div>
          <div>
            <div className="brand-title-row">
              <span className="brand-title">
                <span className="brand-befor">Befor</span>
                <span className="brand-tym">Tym</span>
              </span>
              {user && (
                isOrg && org ? (
                  <span className="brand-org-badge" title={`Organization Workspace: ${org.name}`}>
                    <Briefcase size={12} />
                    <span>{org.name}</span>
                  </span>
                ) : (
                  <span className="brand-badge">Personal</span>
                )
              )}
            </div>
            <span className="brand-subtitle">
              {user
                ? isOrg
                  ? 'Organization Task Management'
                  : 'Private Workspace'
                : 'Deadline & Proof-of-Work Platform'}
            </span>
          </div>
        </div>

        {/* Center: Minimal Text Links (Desktop) */}
        <nav className="minimal-nav-links" aria-label="Primary navigation">
          <button
            type="button"
            className={`minimal-nav-link ${activePage === 'home' ? 'active' : ''}`}
            onClick={() => handleNavClick('home')}
          >
            Home
          </button>
          <button
            type="button"
            className={`minimal-nav-link ${activePage === 'about' ? 'active' : ''}`}
            onClick={() => handleNavClick('about')}
          >
            About
          </button>
          <button
            type="button"
            className={`minimal-nav-link ${activePage === 'contact' ? 'active' : ''}`}
            onClick={() => handleNavClick('contact')}
          >
            Contact
          </button>
        </nav>

        {/* Right: Auth Buttons (logged out) OR Workspace Actions (logged in) + Mobile Hamburger */}
        <div className="navbar-right-zone">
          {!user ? (
            <div className="navbar-auth-buttons">
              <button
                type="button"
                className={`btn btn-sm btn-befor-solid ${authMode === 'register' && activePage === 'home' ? 'is-current' : ''}`}
                onClick={() => handleAuthAction('register')}
              >
                Sign Up
              </button>
              <button
                type="button"
                className={`btn btn-sm btn-befor-outline ${authMode === 'login' && activePage === 'home' ? 'is-current' : ''}`}
                onClick={() => handleAuthAction('login')}
              >
                Sign In
              </button>
            </div>
          ) : (
            <div className="navbar-actions">
              {isOwner && (
                <button
                  className="btn btn-outline btn-sm btn-org-mgmt desktop-only-action"
                  onClick={onOpenOrgManagement}
                  title="Manage organization team members and invitations"
                >
                  <Building2 size={15} className="text-indigo-600" />
                  <span>Manage Team</span>
                </button>
              )}

              {isSuperUser && (
                <>
                  <button
                    type="button"
                    className={`btn btn-sm desktop-only-action ${isSuperAdminView ? 'btn-primary' : 'btn-outline'}`}
                    onClick={onToggleSuperAdmin}
                    title="Open Platform SuperAdmin Analytics & Organization Tree"
                  >
                    <Crown size={15} />
                    <span>SuperAdmin</span>
                  </button>
                  <a
                    href={djangoAdminUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-admin btn-sm desktop-only-action"
                    title="Open Django Administration portal"
                  >
                    <Shield size={15} />
                    <span>Django Admin</span>
                    <ExternalLink size={12} className="opacity-70" />
                  </a>
                </>
              )}

              <NotificationBell
                notifications={notifications}
                unreadCount={unreadCount}
                onMarkRead={onMarkNotificationRead}
                onMarkAllRead={onMarkAllNotificationsRead}
              />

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
                          <span className="user-role-label personal">
                            {isSuperUser ? 'SuperAdmin' : 'Personal'}
                          </span>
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
            </div>
          )}

          {/* Mobile Hamburger Toggle */}
          <button
            type="button"
            className="mobile-hamburger-btn"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label="Toggle navigation menu"
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>

          {/* Dark / Light Mode Toggle (Right of Profile) */}
          {onToggleTheme && (
            <button
              type="button"
              className="theme-toggle-btn"
              onClick={onToggleTheme}
              title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              aria-label={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            >
              {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            </button>
          )}
        </div>
      </div>

      {/* Mobile Collapsible Drawer */}
      {mobileMenuOpen && (
        <div className="mobile-nav-drawer">
          <button
            type="button"
            className={`mobile-drawer-link ${activePage === 'home' ? 'active' : ''}`}
            onClick={() => handleNavClick('home')}
          >
            Home
          </button>
          <button
            type="button"
            className={`mobile-drawer-link ${activePage === 'about' ? 'active' : ''}`}
            onClick={() => handleNavClick('about')}
          >
            About
          </button>
          <button
            type="button"
            className={`mobile-drawer-link ${activePage === 'contact' ? 'active' : ''}`}
            onClick={() => handleNavClick('contact')}
          >
            Contact
          </button>

          {!user ? (
            <div className="mobile-drawer-auth">
              <button
                type="button"
                className="btn btn-sm btn-befor-outline"
                onClick={() => handleAuthAction('login')}
              >
                Sign In
              </button>
              <button
                type="button"
                className="btn btn-sm btn-befor-solid"
                onClick={() => handleAuthAction('register')}
              >
                Sign Up
              </button>
            </div>
          ) : (
            <div className="mobile-drawer-actions">
              {isOwner && (
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenOrgManagement();
                  }}
                >
                  <Building2 size={15} />
                  <span>Manage Team</span>
                </button>
              )}
              {isSuperUser && (
                <>
                  <button
                    type="button"
                    className={`btn btn-sm ${isSuperAdminView ? 'btn-primary' : 'btn-outline'}`}
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onToggleSuperAdmin();
                    }}
                  >
                    <Crown size={15} />
                    <span>SuperAdmin Panel</span>
                  </button>
                  <a
                    href={djangoAdminUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-admin btn-sm"
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    <Shield size={15} />
                    <span>Django Admin</span>
                  </a>
                </>
              )}
            </div>
          )}
        </div>
      )}
    </header>
  );
}
