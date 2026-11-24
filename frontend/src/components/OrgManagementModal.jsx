import React, { useState, useEffect } from 'react';
import { 
  X, 
  UserPlus, 
  Users, 
  Mail, 
  Copy, 
  Check, 
  Trash2, 
  ShieldCheck, 
  ShieldAlert, 
  AlertCircle, 
  CheckCircle, 
  Clock, 
  Building2, 
  ExternalLink
} from 'lucide-react';
import { api } from '../api/client';

export default function OrgManagementModal({ isOpen, onClose, user, onTeamUpdated }) {
  const [activeTab, setActiveTab] = useState('invite'); // 'invite' or 'members'
  const [members, setMembers] = useState([]);
  const [invitations, setInvitations] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);

  // Invite form state
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('EMPLOYEE');
  const [inviting, setInviting] = useState(false);
  const [generatedInvite, setGeneratedInvite] = useState(null);
  const [copied, setCopied] = useState(false);

  const org = user?.profile?.organization;
  const orgDomain = org?.domain?.toLowerCase() || '';

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [membersData, invitesData] = await Promise.all([
        api.getOrgMembers(),
        api.getOrgInvitations()
      ]);
      setMembers(membersData);
      setInvitations(invitesData);
    } catch (err) {
      setError(err.message || 'Failed to load organization data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadData();
      setGeneratedInvite(null);
      setSuccess(null);
      setError(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  // Domain check indicator
  const isDomainMatch = !orgDomain || inviteEmail.toLowerCase().endsWith(`@${orgDomain}`) || inviteEmail.toLowerCase().endsWith(`.${orgDomain}`);

  const handleSendInvite = async (e) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setCopied(false);

    if (!isDomainMatch) {
      setError(`Employee email must match the company domain (@${orgDomain}).`);
      return;
    }

    setInviting(true);
    try {
      const res = await api.inviteEmployee(inviteEmail.trim(), inviteRole);
      setSuccess(res.message);
      
      const fullInviteLink = `${window.location.origin}/?invite=${res.invite_token}`;
      setGeneratedInvite({
        email: inviteEmail.trim(),
        token: res.invite_token,
        link: fullInviteLink,
        role: inviteRole
      });

      setInviteEmail('');
      // Reload invites list
      const updatedInvites = await api.getOrgInvitations();
      setInvitations(updatedInvites);
    } catch (err) {
      setError(err.message || 'Failed to send invitation.');
    } finally {
      setInviting(false);
    }
  };

  const handleCopyLink = (linkToCopy) => {
    navigator.clipboard.writeText(linkToCopy);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleRevokeInvite = async (inviteId) => {
    if (!window.confirm('Revoke this invitation? The employee will no longer be able to use the link.')) return;
    try {
      await api.revokeOrgInvitation(inviteId);
      setInvitations((prev) => prev.filter((i) => i.id !== inviteId));
      if (generatedInvite && generatedInvite.id === inviteId) {
        setGeneratedInvite(null);
      }
    } catch (err) {
      setError(`Failed to revoke invite: ${err.message}`);
    }
  };

  const handleToggleSupervisor = async (member) => {
    const newStatus = !member.can_supervise;
    try {
      await api.updateOrgMember(member.id, {
        can_supervise: newStatus,
        role: newStatus ? 'SUPERVISOR' : 'EMPLOYEE'
      });
      setMembers((prev) => prev.map((m) => m.id === member.id ? { 
        ...m, 
        can_supervise: newStatus,
        role: newStatus ? 'SUPERVISOR' : 'EMPLOYEE' 
      } : m));
      if (onTeamUpdated) onTeamUpdated();
    } catch (err) {
      alert(`Error updating member permissions: ${err.message}`);
    }
  };

  const handleRemoveMember = async (member) => {
    if (!window.confirm(`Remove ${member.username} (${member.email}) from ${org?.name}? Their account will revert to personal.`)) return;
    try {
      await api.removeOrgMember(member.id);
      setMembers((prev) => prev.filter((m) => m.id !== member.id));
      if (onTeamUpdated) onTeamUpdated();
    } catch (err) {
      alert(`Error removing member: ${err.message}`);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-dialog modal-lg" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-header-with-icon">
            <div className="modal-icon-badge">
              <Building2 size={20} />
            </div>
            <div>
              <h3>Organization Management</h3>
              <p className="modal-subtitle">
                {org?.name} {orgDomain && `(@${orgDomain})`} • Admin Portal
              </p>
            </div>
          </div>
          <button className="btn-close" onClick={onClose} aria-label="Close modal">
            <X size={20} />
          </button>
        </div>

        {/* Tabs: Invite vs Members */}
        <div className="org-modal-tabs">
          <button 
            type="button" 
            className={`org-modal-tab ${activeTab === 'invite' ? 'active' : ''}`}
            onClick={() => setActiveTab('invite')}
          >
            <UserPlus size={16} />
            <span>Invite Team Members</span>
            {invitations.length > 0 && <span className="tab-counter">{invitations.length}</span>}
          </button>
          <button 
            type="button" 
            className={`org-modal-tab ${activeTab === 'members' ? 'active' : ''}`}
            onClick={() => setActiveTab('members')}
          >
            <Users size={16} />
            <span>Team Members & RBAC</span>
            <span className="tab-counter">{members.length}</span>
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

        <div className="modal-body org-modal-body">
          {/* TAB 1: INVITE EMPLOYEE */}
          {activeTab === 'invite' && (
            <div className="invite-tab-content">
              {/* Invite Form */}
              <div className="invite-creator-card">
                <h4>Send New Employee Invitation</h4>
                <p className="section-desc">
                  Invited employees will receive a secure onboarding link. Their corporate email and organization will be pre-filled and locked.
                </p>

                <form onSubmit={handleSendInvite} className="invite-form-grid">
                  <div className="form-group flex-1">
                    <label htmlFor="inviteEmail">
                      Employee Email Address <span className="req">*</span>
                    </label>
                    <div className="input-with-icon">
                      <Mail size={18} className="input-icon" />
                      <input 
                        id="inviteEmail"
                        type="email" 
                        required 
                        placeholder={orgDomain ? `employee@${orgDomain}` : 'employee@company.com'}
                        value={inviteEmail}
                        onChange={(e) => setInviteEmail(e.target.value)}
                      />
                    </div>
                    {orgDomain && (
                      <small className={`domain-hint ${isDomainMatch ? 'valid' : 'invalid'}`}>
                        {isDomainMatch ? `✓ Matches company domain @${orgDomain}` : `⚠ Must match company domain @${orgDomain}`}
                      </small>
                    )}
                  </div>

                  <div className="form-group">
                    <label htmlFor="inviteRole">Initial Role</label>
                    <select 
                      id="inviteRole"
                      value={inviteRole} 
                      onChange={(e) => setInviteRole(e.target.value)}
                      className="role-select"
                    >
                      <option value="EMPLOYEE">Employee (Task Dashboard)</option>
                      <option value="SUPERVISOR">Supervisor (Can inspect team)</option>
                    </select>
                  </div>

                  <div className="form-group form-actions-align">
                    <button 
                      type="submit" 
                      className="btn btn-primary"
                      disabled={inviting || !inviteEmail.trim() || !isDomainMatch}
                    >
                      <UserPlus size={16} />
                      <span>{inviting ? 'Generating...' : 'Generate Invite Link'}</span>
                    </button>
                  </div>
                </form>

                {/* Just Generated Link Box */}
                {generatedInvite && (
                  <div className="generated-link-box">
                    <div className="link-box-header">
                      <span className="badge-created">Invitation Ready</span>
                      <span>Invite for <strong>{generatedInvite.email}</strong> ({generatedInvite.role})</span>
                    </div>
                    <div className="link-input-row">
                      <input 
                        type="text" 
                        readOnly 
                        value={generatedInvite.link} 
                        className="link-input"
                      />
                      <button 
                        type="button" 
                        className={`btn btn-secondary ${copied ? 'btn-success' : ''}`}
                        onClick={() => handleCopyLink(generatedInvite.link)}
                      >
                        {copied ? <Check size={16} /> : <Copy size={16} />}
                        <span>{copied ? 'Copied Link!' : 'Copy Link'}</span>
                      </button>
                    </div>
                    <small className="link-hint">
                      Send this link to the employee. They will be guided through a streamlined onboarding form with email pre-locked.
                    </small>
                  </div>
                )}
              </div>

              {/* Pending Invitations Table */}
              <div className="pending-invites-section">
                <h4>Pending Invitations ({invitations.length})</h4>
                {invitations.length === 0 ? (
                  <p className="empty-subtext">No pending invitations. Generate one above to invite team members.</p>
                ) : (
                  <div className="table-responsive">
                    <table className="org-table">
                      <thead>
                        <tr>
                          <th>Invited Email</th>
                          <th>Role</th>
                          <th>Invited By</th>
                          <th>Expires</th>
                          <th>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {invitations.map((inv) => {
                          const link = `${window.location.origin}/?invite=${inv.token}`;
                          return (
                            <tr key={inv.id}>
                              <td className="font-semibold">{inv.email}</td>
                              <td>
                                <span className={`role-badge ${inv.role?.toLowerCase()}`}>
                                  {inv.role}
                                </span>
                              </td>
                              <td className="text-secondary">{inv.invited_by_username || 'Admin'}</td>
                              <td className="text-secondary">
                                {new Date(inv.expires_at).toLocaleDateString([], { month: 'short', day: 'numeric' })}
                              </td>
                              <td>
                                <div className="action-buttons-cell">
                                  <button 
                                    className="btn-icon-sm"
                                    onClick={() => handleCopyLink(link)}
                                    title="Copy invitation link"
                                  >
                                    <Copy size={14} />
                                  </button>
                                  <button 
                                    className="btn-icon-sm delete-btn"
                                    onClick={() => handleRevokeInvite(inv.id)}
                                    title="Revoke invitation"
                                  >
                                    <Trash2 size={14} />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: TEAM MEMBERS & RBAC */}
          {activeTab === 'members' && (
            <div className="members-tab-content">
              <div className="rbac-info-banner">
                <ShieldCheck size={20} className="text-indigo-600" />
                <div>
                  <strong>Role-Based Access Control (RBAC):</strong>
                  <span>
                    Admins can promote employees to <strong>Supervisor</strong> to grant them workspace inspection rights over other employees.
                  </span>
                </div>
              </div>

              {loading ? (
                <div className="folders-loading">
                  <div className="spinner"></div>
                  <span>Loading team directory...</span>
                </div>
              ) : (
                <div className="table-responsive">
                  <table className="org-table">
                    <thead>
                      <tr>
                        <th>Member</th>
                        <th>Email</th>
                        <th>Role</th>
                        <th>Supervisor Rights</th>
                        <th>Workload</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {members.map((member) => {
                        const isOwner = member.role === 'OWNER';
                        const isSelf = member.id === user.id;

                        return (
                          <tr key={member.id}>
                            <td>
                              <div className="member-name-cell">
                                <div className="member-avatar">
                                  {(member.first_name?.[0] || member.username[0]).toUpperCase()}
                                </div>
                                <div>
                                  <span className="name-bold">
                                    {member.first_name ? `${member.first_name} ${member.last_name}` : member.username}
                                  </span>
                                  {isSelf && <span className="you-pill">You</span>}
                                </div>
                              </div>
                            </td>
                            <td className="text-secondary">{member.email || '—'}</td>
                            <td>
                              <span className={`role-badge ${member.role?.toLowerCase()}`}>
                                {isOwner ? 'Owner / Admin' : (member.can_supervise ? 'Supervisor' : 'Employee')}
                              </span>
                            </td>
                            <td>
                              {isOwner ? (
                                <span className="text-muted">Full (Owner)</span>
                              ) : (
                                <label className="toggle-switch-label">
                                  <input 
                                    type="checkbox"
                                    checked={member.can_supervise}
                                    onChange={() => handleToggleSupervisor(member)}
                                    disabled={isSelf}
                                  />
                                  <span className="toggle-slider"></span>
                                  <span className="toggle-text">
                                    {member.can_supervise ? 'Can Supervise' : 'Employee Only'}
                                  </span>
                                </label>
                              )}
                            </td>
                            <td>
                              <div className="workload-pill">
                                <span>{member.active_tasks} active</span>
                                <span className="text-muted">/ {member.total_tasks} total</span>
                              </div>
                            </td>
                            <td>
                              {!isOwner && !isSelf && (
                                <button 
                                  className="btn-icon-sm delete-btn"
                                  onClick={() => handleRemoveMember(member)}
                                  title="Remove member from organization"
                                >
                                  <Trash2 size={15} />
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
