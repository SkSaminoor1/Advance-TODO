import React, { useState, useEffect } from 'react';
import { 
  LogIn, 
  UserPlus, 
  AlertCircle, 
  CheckCircle, 
  Lock, 
  User, 
  Mail, 
  Building2, 
  Globe, 
  ShieldCheck, 
  UserCheck, 
  KeyRound,
  Check
} from 'lucide-react';
import { api } from '../api/client';
import BeforTymLogo from './BeforTymLogo';

export default function AuthModal({
  onLoginSuccess,
  initialInviteToken,
  requestedMode,
  onModeChange,
}) {
  const [mode, setMode] = useState(initialInviteToken ? 'invite' : (requestedMode || 'login')); // 'login', 'register', 'invite'

  useEffect(() => {
    if (!initialInviteToken && requestedMode && (requestedMode === 'login' || requestedMode === 'register')) {
      setMode(requestedMode);
      setError(null);
    }
  }, [requestedMode, initialInviteToken]);
  
  // Registration account type: 'PERSONAL' or 'ORGANIZATION'
  const [accountType, setAccountType] = useState('PERSONAL');

  // Common fields
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');

  // Organization-specific fields
  const [orgName, setOrgName] = useState('');
  const [orgDomain, setOrgDomain] = useState('');

  // Invite-specific fields
  const [inviteToken, setInviteToken] = useState(initialInviteToken || '');
  const [inviteInfo, setInviteInfo] = useState(null);
  const [inviteLoading, setInviteLoading] = useState(false);

  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [loading, setLoading] = useState(false);

  // If initialInviteToken is present, load invitation metadata
  useEffect(() => {
    if (initialInviteToken) {
      setInviteToken(initialInviteToken);
      setMode('invite');
      setInviteLoading(true);
      api.getInviteInfo(initialInviteToken)
        .then((info) => {
          setInviteInfo(info);
          setEmail(info.email || '');
        })
        .catch((err) => {
          setError(err.message || 'Invitation is invalid or has expired.');
        })
        .finally(() => {
          setInviteLoading(false);
        });
    }
  }, [initialInviteToken]);

  // When changing email in org mode, auto-suggest domain if empty
  const handleOrgEmailChange = (val) => {
    setEmail(val);
    if (val.includes('@') && !orgDomain) {
      const parts = val.split('@');
      if (parts[1]) {
        setOrgDomain(parts[1].toLowerCase());
      }
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setLoading(true);

    try {
      if (mode === 'login') {
        const res = await api.login(username.trim(), password);
        onLoginSuccess(res.user);
      } else if (mode === 'register') {
        const payload = {
          username: username.trim(),
          email: email.trim(),
          password,
          first_name: firstName.trim(),
          last_name: lastName.trim(),
          account_type: accountType,
          org_name: accountType === 'ORGANIZATION' ? orgName.trim() : '',
          org_domain: accountType === 'ORGANIZATION' ? orgDomain.trim() : '',
        };
        const res = await api.register(payload);
        setSuccess('Account created successfully! Logging you in...');
        setTimeout(() => {
          onLoginSuccess(res.user);
        }, 500);
      } else if (mode === 'invite') {
        const payload = {
          token: inviteToken,
          username: username.trim(),
          password,
          first_name: firstName.trim(),
          last_name: lastName.trim(),
        };
        const res = await api.acceptInvite(payload);
        setSuccess('Account activated! Welcome to the organization...');
        setTimeout(() => {
          onLoginSuccess(res.user);
        }, 500);
      }
    } catch (err) {
      setError(err.message || 'Authentication failed. Please check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  const fillDemoAccount = (u, p) => {
    setUsername(u);
    setPassword(p);
    setMode('login');
    setError(null);
  };

  return (
    <div className="auth-overlay">
      <div className="auth-card">
        <div className="auth-header">
          <div className="auth-befortym-brand">
            <BeforTymLogo variant="full" size={40} wordmarkClassName="auth-wordmark" />
          </div>
          <h2>
            {mode === 'login' && (
              <>Sign In to <span className="brand-befor">Befor</span><span className="brand-tym">Tym</span></>
            )}
            {mode === 'register' && 'Create Your Account'}
            {mode === 'invite' && 'Activate Employee Account'}
          </h2>
          <p className="auth-subtitle">
            {mode === 'login' && 'Manage your personal todos or collaborate with your organization team.'}
            {mode === 'register' && 'Select your account type to get started with smart deadline monitoring.'}
            {mode === 'invite' && (inviteInfo ? `Join ${inviteInfo.organization_name} as an Employee` : 'Loading your invitation details...')}
          </p>
        </div>

        {/* Tab switch (only if not onboarding via invite) */}
        {mode !== 'invite' && (
          <div className="auth-tabs">
            <button 
              type="button" 
              className={`auth-tab ${mode === 'login' ? 'active' : ''}`}
              onClick={() => {
                setMode('login');
                setError(null);
                if (onModeChange) onModeChange('login');
              }}
            >
              <LogIn size={16} />
              <span>Sign In</span>
            </button>
            <button 
              type="button" 
              className={`auth-tab ${mode === 'register' ? 'active' : ''}`}
              onClick={() => {
                setMode('register');
                setError(null);
                if (onModeChange) onModeChange('register');
              }}
            >
              <UserPlus size={16} />
              <span>Register</span>
            </button>
          </div>
        )}

        {/* Error & Success Messages */}
        {error && (
          <div className="auth-alert error">
            <AlertCircle size={18} />
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div className="auth-alert success">
            <CheckCircle size={18} />
            <span>{success}</span>
          </div>
        )}

        {/* INVITE ONBOARDING BANNER */}
        {mode === 'invite' && inviteInfo && (
          <div className="invite-onboarding-box">
            <div className="invite-box-header">
              <Building2 size={20} className="text-indigo-600" />
              <div>
                <strong>{inviteInfo.organization_name}</strong>
                <span className="invite-role-tag">{inviteInfo.role}</span>
              </div>
            </div>
            <p className="invite-box-desc">
              Your corporate email <strong>{inviteInfo.email}</strong> has been authorized. Enter your username and set a password to activate your workspace.
            </p>
          </div>
        )}

        {/* REGISTRATION: Account Type Selector */}
        {mode === 'register' && (
          <div className="account-type-selector">
            <label className="type-label">Select Account Type:</label>
            <div className="type-grid">
              <div 
                className={`type-card ${accountType === 'PERSONAL' ? 'selected' : ''}`}
                onClick={() => setAccountType('PERSONAL')}
              >
                <div className="type-card-header">
                  <User size={18} />
                  <span className="type-title">Personal Use</span>
                  {accountType === 'PERSONAL' && <Check size={16} className="check-icon" />}
                </div>
                <p className="type-desc">
                  Default for individuals. 100% private, isolated workspace where no one else can access your tasks.
                </p>
              </div>

              <div 
                className={`type-card ${accountType === 'ORGANIZATION' ? 'selected' : ''}`}
                onClick={() => setAccountType('ORGANIZATION')}
              >
                <div className="type-card-header">
                  <Building2 size={18} />
                  <span className="type-title">Organization</span>
                  {accountType === 'ORGANIZATION' && <Check size={16} className="check-icon" />}
                </div>
                <p className="type-desc">
                  For teams & companies. Create an Organization entity and register as Owner / Admin with full oversight.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} className="auth-form">
          {/* Organization fields (Registration Only) */}
          {mode === 'register' && accountType === 'ORGANIZATION' && (
            <div className="org-fields-box">
              <div className="form-group">
                <label htmlFor="orgName">Organization / Company Name <span className="req">*</span></label>
                <div className="input-with-icon">
                  <Building2 size={18} className="input-icon" />
                  <input 
                    id="orgName"
                    type="text" 
                    required 
                    placeholder="e.g. Acme Corporation" 
                    value={orgName}
                    onChange={(e) => setOrgName(e.target.value)}
                  />
                </div>
              </div>

              <div className="form-group">
                <label htmlFor="orgDomain">Company Domain (e.g., acme.com)</label>
                <div className="input-with-icon">
                  <Globe size={18} className="input-icon" />
                  <input 
                    id="orgDomain"
                    type="text" 
                    placeholder="e.g. acmeworks.com" 
                    value={orgDomain}
                    onChange={(e) => setOrgDomain(e.target.value)}
                  />
                </div>
                <small className="form-hint">Invited employees must use emails ending with this domain.</small>
              </div>
            </div>
          )}

          {/* First & Last Name (Register or Invite) */}
          {(mode === 'register' || mode === 'invite') && (
            <div className="form-row">
              <div className="form-group">
                <label htmlFor="firstName">First Name</label>
                <input 
                  id="firstName"
                  type="text" 
                  placeholder="e.g. Alex" 
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                />
              </div>
              <div className="form-group">
                <label htmlFor="lastName">Last Name</label>
                <input 
                  id="lastName"
                  type="text" 
                  placeholder="e.g. Morgan" 
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                />
              </div>
            </div>
          )}

          {/* Username or Email (Login) / Username (Register & Invite) */}
          <div className="form-group">
            <label htmlFor="username">
              {mode === 'login'
                ? 'Username or Email'
                : (mode === 'register' && accountType === 'ORGANIZATION' ? 'Admin Username' : 'Username')}{' '}
              <span className="req">*</span>
            </label>
            <div className="input-with-icon">
              <User size={18} className="input-icon" />
              <input 
                id="username"
                type="text" 
                required 
                placeholder={mode === 'login' ? 'Enter username or registered email' : 'Choose username'} 
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoComplete="username"
              />
            </div>
          </div>

          {/* Email */}
          {mode === 'register' && (
            <div className="form-group">
              <label htmlFor="email">
                {accountType === 'ORGANIZATION' ? 'Corporate Email (Work)' : 'Email Address'} 
                {accountType === 'ORGANIZATION' && <span className="req">*</span>}
              </label>
              <div className="input-with-icon">
                <Mail size={18} className="input-icon" />
                <input 
                  id="email"
                  type="email" 
                  required={accountType === 'ORGANIZATION'}
                  placeholder={accountType === 'ORGANIZATION' ? 'admin@company.com' : 'you@example.com'} 
                  value={email}
                  onChange={(e) => accountType === 'ORGANIZATION' ? handleOrgEmailChange(e.target.value) : setEmail(e.target.value)}
                />
              </div>
            </div>
          )}

          {/* Locked Email for Invite */}
          {mode === 'invite' && (
            <div className="form-group">
              <label>Authorized Email Address (Locked)</label>
              <div className="input-with-icon locked">
                <Mail size={18} className="input-icon" />
                <input 
                  type="email" 
                  disabled 
                  value={email} 
                />
              </div>
            </div>
          )}

          {/* Password */}
          <div className="form-group">
            <label htmlFor="password">Password <span className="req">*</span></label>
            <div className="input-with-icon">
              <Lock size={18} className="input-icon" />
              <input 
                id="password"
                type="password" 
                required 
                minLength={6}
                placeholder="At least 6 characters" 
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              />
            </div>
          </div>

          <button 
            type="submit" 
            className="btn btn-primary btn-block auth-submit-btn" 
            disabled={loading || (mode === 'invite' && inviteLoading)}
          >
            {loading ? 'Please wait...' : (
              mode === 'login' 
                ? 'Sign In' 
                : (mode === 'register' 
                    ? (accountType === 'ORGANIZATION' ? 'Create Organization & Sign In' : 'Create Personal Account')
                    : 'Activate Account & Join')
            )}
          </button>
        </form>

        {/* Quick Demo Logins for Fast Review */}
        <div className="auth-demo-section">
          <div className="demo-label">
            <KeyRound size={13} />
            <span>Quick Test Accounts (Seeded Demo Data):</span>
          </div>
          <div className="demo-chips-grid">
            <button 
              type="button" 
              className="demo-chip chip-admin"
              onClick={() => fillDemoAccount('admin', 'admin123')}
              title="Acme Corp Organization Owner / Admin"
            >
              <ShieldCheck size={14} />
              <span>Admin (Owner)</span>
            </button>
            <button 
              type="button" 
              className="demo-chip chip-sup"
              onClick={() => fillDemoAccount('sarah_manager', 'sarah123')}
              title="Supervisor / Manager with employee inspection rights"
            >
              <UserCheck size={14} />
              <span>Supervisor</span>
            </button>
            <button 
              type="button" 
              className="demo-chip chip-emp"
              onClick={() => fillDemoAccount('marcus_dev', 'marcus123')}
              title="Employee with isolated workspace"
            >
              <User size={14} />
              <span>Employee</span>
            </button>
            <button 
              type="button" 
              className="demo-chip chip-pers"
              onClick={() => fillDemoAccount('john_doe', 'john123')}
              title="Standard Personal User (100% private)"
            >
              <User size={14} />
              <span>Personal User</span>
            </button>
          </div>
        </div>

        {mode === 'invite' && (
          <div className="auth-footer text-center">
            <button 
              type="button" 
              className="btn-link"
              onClick={() => { setMode('login'); setError(null); }}
            >
              Already have an account? Sign In
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
