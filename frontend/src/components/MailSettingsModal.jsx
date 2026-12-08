import React, { useState, useEffect } from 'react';
import {
  X,
  Mail,
  KeyRound,
  Eye,
  EyeOff,
  UserCheck,
  Send,
  CheckCircle,
  AlertCircle,
  Info,
  Save,
  Trash2,
} from 'lucide-react';
import { api } from '../api/client';

export default function MailSettingsModal({ isOpen, onClose, user }) {
  const [senderEmail, setSenderEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [appPassword, setAppPassword] = useState('');
  const [hasStoredPassword, setHasStoredPassword] = useState(false);
  const [isActive, setIsActive] = useState(true);
  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [isConfigured, setIsConfigured] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const orgId = user?.profile?.organization?.id || null;
  const orgName = user?.profile?.organization?.name || 'Organization';

  useEffect(() => {
    setSenderEmail('');
    setDisplayName('');
    setAppPassword('');
    setHasStoredPassword(false);
    setIsConfigured(false);
    setIsActive(true);
    setError('');
    setSuccess('');
    setShowPassword(false);

    if (!isOpen || !orgId) return;
    setLoading(true);

    api.getEmailSettings()
      .then((data) => {
        setSenderEmail(data.sender_email || '');
        setDisplayName(data.display_name || '');
        setAppPassword(data.masked_app_password || '');
        setHasStoredPassword(!!data.has_app_password);
        setIsConfigured(!!data.is_configured);
        setIsActive(data.is_active !== undefined ? data.is_active : true);
      })
      .catch((err) => {
        setError(err.message || 'Failed to load mail provider settings.');
      })
      .finally(() => {
        setLoading(false);
      });
  }, [isOpen, orgId, user?.id]);

  if (!isOpen) return null;

  const handleTestConnection = async () => {
    setError('');
    setSuccess('');
    if (!senderEmail.trim()) {
      setError('Please enter a Sender Email address.');
      return;
    }
    if (!appPassword.trim() && !hasStoredPassword) {
      setError('Please enter your 16-character Google App Password.');
      return;
    }

    setTesting(true);
    try {
      const res = await api.testEmailConnection({
        sender_email: senderEmail.trim(),
        app_password: appPassword.trim(),
        display_name: displayName.trim(),
      });
      setSuccess(res.message || 'Test email sent successfully!');
    } catch (err) {
      setError(err.message || 'SMTP connection test failed.');
    } finally {
      setTesting(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!senderEmail.trim()) {
      setError('Sender Email is required.');
      return;
    }
    if (!appPassword.trim() && !hasStoredPassword) {
      setError('16-character Google App Password is required.');
      return;
    }

    setSaving(true);
    try {
      const res = await api.saveEmailSettings({
        sender_email: senderEmail.trim(),
        app_password: appPassword.trim(),
        display_name: displayName.trim(),
        is_active: isActive,
      });
      setAppPassword(res.masked_app_password || appPassword);
      setHasStoredPassword(!!res.has_app_password);
      setIsConfigured(true);
      setShowPassword(false);
      setSuccess(res.message || 'Mail provider settings saved and activated.');
    } catch (err) {
      setError(err.message || 'Failed to save mail provider settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!window.confirm(`Delete saved mail provider settings for ${orgName}? Automated reminders will stop until reconfigured.`)) {
      return;
    }
    setError('');
    setSuccess('');
    setDeleting(true);
    try {
      const res = await api.deleteEmailSettings();
      setSenderEmail(res.sender_email || '');
      setDisplayName(res.display_name || '');
      setAppPassword('');
      setHasStoredPassword(false);
      setIsConfigured(false);
      setIsActive(true);
      setShowPassword(false);
      setSuccess(res.message || 'Saved mail provider settings deleted.');
    } catch (err) {
      setError(err.message || 'Failed to delete mail provider settings.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-dialog modal-task-dialog" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-header-with-icon">
            <div className="modal-icon-badge">
              <Mail size={20} />
            </div>
            <div>
              <h3>Settings / Mail Provider</h3>
              <p className="modal-header-sub">
                Configure Gmail SMTP for automated deadline reminders ({orgName})
              </p>
            </div>
          </div>
          <button className="btn-close" onClick={onClose} aria-label="Close modal">
            <X size={20} />
          </button>
        </div>

        {error && (
          <div className="auth-alert error" style={{ margin: '1rem 1.5rem 0' }}>
            <AlertCircle size={18} />
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div className="auth-alert success" style={{ margin: '1rem 1.5rem 0' }}>
            <CheckCircle size={18} />
            <span>{success}</span>
          </div>
        )}

        {loading ? (
          <div className="folders-loading" style={{ padding: '2.5rem' }}>
            <div className="spinner"></div>
            <span>Loading mail provider settings...</span>
          </div>
        ) : (
          <form onSubmit={handleSave} className="task-form">
            <div className="modal-form-body">
              <div className="form-group">
              <label htmlFor="mail-sender-email">
                Sender Email (Gmail / Google Workspace) <span className="required">*</span>
              </label>
              <div className="input-with-icon">
                <Mail size={18} className="input-icon" />
                <input
                  id="mail-sender-email"
                  type="email"
                  required
                  placeholder="you@company.com"
                  value={senderEmail}
                  onChange={(e) => setSenderEmail(e.target.value)}
                />
              </div>
            </div>

            <div className="form-group">
              <label htmlFor="mail-display-name">Display Name</label>
              <div className="input-with-icon">
                <UserCheck size={18} className="input-icon" />
                <input
                  id="mail-display-name"
                  type="text"
                  placeholder={`BeforTym - ${orgName}`}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                />
              </div>
            </div>

            <div className="form-group">
              <label htmlFor="mail-app-password">
                16-Character Google App Password <span className="required">*</span>
              </label>
              <div className="input-with-icon password-input-wrap">
                <KeyRound size={18} className="input-icon" />
                <input
                  id="mail-app-password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="xxxx xxxx xxxx xxxx"
                  value={appPassword}
                  onChange={(e) => setAppPassword(e.target.value)}
                  autoComplete="new-password"
                />
                <button
                  type="button"
                  className="password-toggle-btn"
                  onClick={() => setShowPassword((prev) => !prev)}
                  title={showPassword ? 'Hide password' : 'Show password'}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              <div className="mail-hint-box">
                <Info size={14} className="mail-hint-icon" />
                <span>
                  Use a Google Account <strong>App Password</strong> (Google Account &rarr; Security &rarr; 2-Step Verification &rarr; App passwords), not your regular Gmail password.
                </span>
              </div>
            </div>

            <div className="form-group mail-toggle-row">
              <div>
                <span className="mail-toggle-title">Enable Automated Reminders</span>
                <p className="mail-toggle-desc">
                  Send automated 1-hour deadline email alerts to organization members using this account.
                </p>
              </div>
              <label className="toggle-switch-label">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                />
                <span className="toggle-slider"></span>
                <span className="toggle-text">{isActive ? 'Active' : 'Paused'}</span>
              </label>
            </div>

            </div>

            <div className="modal-actions mail-modal-actions">
              <div className="mail-actions-left">
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={handleTestConnection}
                  disabled={testing || saving || deleting}
                >
                  <Send size={14} />
                  <span>{testing ? 'Testing...' : 'Test Connection'}</span>
                </button>

                {(isConfigured || hasStoredPassword) && (
                  <button
                    type="button"
                    className="btn btn-danger-outline btn-sm"
                    onClick={handleDelete}
                    disabled={deleting || saving || testing}
                    title="Delete saved mail provider settings"
                  >
                    <Trash2 size={14} />
                    <span>{deleting ? 'Deleting...' : 'Delete'}</span>
                  </button>
                )}
              </div>

              <div className="mail-actions-right">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={onClose}
                  disabled={saving || deleting}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  disabled={saving || testing || deleting}
                >
                  <Save size={14} />
                  <span>{saving ? 'Saving...' : 'Save'}</span>
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
