import React, { useState, useEffect, useMemo } from 'react';
import {
  Crown,
  Users,
  User,
  Building2,
  CheckCircle2,
  ListTodo,
  TrendingUp,
  ChevronDown,
  ChevronRight,
  Shield,
  FolderKanban,
  Search,
  RefreshCw,
  AlertCircle,
  MessageSquare
} from 'lucide-react';
import { api } from '../api/client';

export default function SuperAdminPanel({ onBackToMyTasks }) {
  const [data, setData] = useState(null);
  const [queries, setQueries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedOrgs, setExpandedOrgs] = useState({});
  const [expandedBranches, setExpandedBranches] = useState({});

  const fetchOverview = async () => {
    setLoading(true);
    setError('');
    try {
      const [res, queriesRes] = await Promise.all([
        api.getSuperAdminOverview(),
        api.getSuperAdminQueries().catch(() => []),
      ]);
      setData(res);
      setQueries(queriesRes || []);
      // Expand first org by default
      if (res.organizations && res.organizations.length > 0) {
        const firstId = res.organizations[0].id;
        setExpandedOrgs((prev) => (Object.keys(prev).length === 0 ? { [firstId]: true } : prev));
      }
    } catch (err) {
      setError(err.message || 'Failed to load SuperAdmin overview.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOverview();
  }, []);

  const toggleOrg = (orgId) => {
    setExpandedOrgs((prev) => ({ ...prev, [orgId]: !prev[orgId] }));
  };

  const toggleBranch = (key) => {
    setExpandedBranches((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleQueryStatusChange = async (queryId, newStatus) => {
    try {
      const updated = await api.updateSuperAdminQueryStatus(queryId, newStatus);
      setQueries((prev) => prev.map((q) => (q.id === updated.id ? updated : q)));
    } catch (err) {
      alert(err.message || 'Failed to update query status.');
    }
  };

  const filteredOrgs = useMemo(() => {
    if (!data?.organizations) return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return data.organizations;

    return data.organizations.filter((org) => {
      if (org.name.toLowerCase().includes(q) || (org.domain || '').toLowerCase().includes(q)) {
        return true;
      }
      if (
        org.owner &&
        (org.owner.username.toLowerCase().includes(q) ||
          org.owner.full_name.toLowerCase().includes(q) ||
          (org.owner.email || '').toLowerCase().includes(q))
      ) {
        return true;
      }
      const matchList = (arr) =>
        (arr || []).some(
          (m) =>
            m.username.toLowerCase().includes(q) ||
            m.full_name.toLowerCase().includes(q) ||
            (m.email || '').toLowerCase().includes(q)
        );
      if (matchList(org.supervisors) || matchList(org.employees)) return true;
      if ((org.projects || []).some((p) => p.name.toLowerCase().includes(q))) return true;
      return false;
    });
  }, [data, searchQuery]);

  if (loading) {
    return (
      <div className="folders-loading">
        <div className="spinner-large"></div>
        <span>Loading platform analytics &amp; organization tree...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="auth-alert error">
        <AlertCircle size={18} />
        <span>{error}</span>
      </div>
    );
  }

  const summary = data?.summary || {};
  const split = summary.user_split || {};
  const priority = summary.priority_breakdown || {};
  const totalTasks = summary.total_tasks || 0;
  const activePct = totalTasks ? Math.round((summary.active_tasks / totalTasks) * 100) : 0;
  const completedPct = totalTasks ? Math.round((summary.completed_tasks / totalTasks) * 100) : 0;
  const overduePct = totalTasks ? Math.round((summary.overdue_tasks / totalTasks) * 100) : 0;

  return (
    <div className="superadmin-container">
      {/* Header */}
      <div className="workspaces-header">
        <div className="workspaces-title-area">
          <div className="org-breadcrumb">
            <span className="breadcrumb-root">
              <Crown size={16} />
              <span>BeforTym Product Owner</span>
            </span>
            <ChevronRight size={15} className="breadcrumb-arrow" />
            <span className="breadcrumb-current">SuperAdmin Analytics &amp; Org Tree</span>
          </div>
          <h2>Platform Overview &amp; Organization Hierarchy</h2>
          <p className="workspaces-subtitle">
            Monitor platform-wide adoption, task completion metrics, customer organization trees, and personal user counts.
          </p>
        </div>
        <div className="project-header-actions">
          <button type="button" className="btn btn-secondary btn-sm" onClick={fetchOverview}>
            <RefreshCw size={14} />
            <span>Refresh</span>
          </button>
          {onBackToMyTasks && (
            <button type="button" className="btn btn-outline btn-sm" onClick={onBackToMyTasks}>
              <span>My Tasks</span>
            </button>
          )}
        </div>
      </div>

      {/* Section A: Platform KPI Cards */}
      <div className="superadmin-kpi-grid">
        <div className="stat-card">
          <div className="stat-icon-wrapper icon-blue">
            <Users size={20} />
          </div>
          <div className="stat-info">
            <span className="stat-value">{summary.total_users ?? 0}</span>
            <span className="stat-label">Total Users</span>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon-wrapper icon-green">
            <User size={20} />
          </div>
          <div className="stat-info">
            <span className="stat-value">{summary.personal_users_count ?? 0}</span>
            <span className="stat-label">Personal Users</span>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon-wrapper icon-amber">
            <Building2 size={20} />
          </div>
          <div className="stat-info">
            <span className="stat-value">{summary.organizations_count ?? 0}</span>
            <span className="stat-label">Organizations</span>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon-wrapper icon-blue">
            <Shield size={20} />
          </div>
          <div className="stat-info">
            <span className="stat-value">{summary.org_members_count ?? 0}</span>
            <span className="stat-label">Org Members</span>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon-wrapper icon-red">
            <ListTodo size={20} />
          </div>
          <div className="stat-info">
            <span className="stat-value">{summary.total_tasks ?? 0}</span>
            <span className="stat-label">Total Tasks</span>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon-wrapper icon-green">
            <TrendingUp size={20} />
          </div>
          <div className="stat-info">
            <span className="stat-value">{summary.completion_rate_percent ?? 0}%</span>
            <span className="stat-label">Completion Rate</span>
          </div>
        </div>
      </div>

      {/* Visual Breakdown Bars */}
      <div className="superadmin-charts-grid">
        <div className="superadmin-chart-card">
          <h4>Personal vs. Organization Users</h4>
          <div className="ratio-bar-track">
            <div
              className="ratio-bar-seg personal"
              style={{ width: `${split.personal_percent || 0}%` }}
              title={`Personal: ${split.personal_count || 0} (${split.personal_percent || 0}%)`}
            />
            <div
              className="ratio-bar-seg org"
              style={{ width: `${split.org_percent || 0}%` }}
              title={`Organization: ${split.org_count || 0} (${split.org_percent || 0}%)`}
            />
          </div>
          <div className="ratio-legend">
            <span>
              <i className="dot personal" /> Personal: <strong>{split.personal_count || 0}</strong> ({split.personal_percent || 0}%)
            </span>
            <span>
              <i className="dot org" /> Organization: <strong>{split.org_count || 0}</strong> ({split.org_percent || 0}%)
            </span>
          </div>
        </div>

        <div className="superadmin-chart-card">
          <h4>Platform Task Status &amp; Priority</h4>
          <div className="ratio-bar-track">
            <div
              className="ratio-bar-seg completed"
              style={{ width: `${completedPct}%` }}
              title={`Completed: ${summary.completed_tasks || 0}`}
            />
            <div
              className="ratio-bar-seg active"
              style={{ width: `${activePct}%` }}
              title={`Active: ${summary.active_tasks || 0}`}
            />
            <div
              className="ratio-bar-seg overdue"
              style={{ width: `${overduePct}%` }}
              title={`Overdue: ${summary.overdue_tasks || 0}`}
            />
          </div>
          <div className="ratio-legend">
            <span><i className="dot completed" /> Completed: <strong>{summary.completed_tasks || 0}</strong></span>
            <span><i className="dot active" /> Active: <strong>{summary.active_tasks || 0}</strong></span>
            <span><i className="dot overdue" /> Overdue: <strong>{summary.overdue_tasks || 0}</strong></span>
          </div>
          <div className="priority-summary-pills">
            <span className="priority-badge priority-high">High: {priority.High || 0}</span>
            <span className="priority-badge priority-medium">Medium: {priority.Medium || 0}</span>
            <span className="priority-badge priority-low">Low: {priority.Low || 0}</span>
          </div>
        </div>
      </div>

      {/* Section B: Interactive Organization Tree View */}
      <div className="superadmin-section-card">
        <div className="superadmin-section-header">
          <h3>Organization Hierarchy Tree ({filteredOrgs.length})</h3>
          <div className="search-box" style={{ minWidth: '260px' }}>
            <Search size={16} className="search-icon" />
            <input
              type="text"
              placeholder="Filter orgs, owners, employees..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchQuery && (
              <button
                type="button"
                className="search-clear-btn"
                onClick={() => setSearchQuery('')}
              >
                ×
              </button>
            )}
          </div>
        </div>

        {filteredOrgs.length === 0 ? (
          <p className="empty-subtext">No organizations match your filter.</p>
        ) : (
          <div className="org-tree-list">
            {filteredOrgs.map((org) => {
              const isOpen = !!expandedOrgs[org.id];
              const supOpen = !!expandedBranches[`sup-${org.id}`];
              const empOpen = !!expandedBranches[`emp-${org.id}`];
              const projOpen = !!expandedBranches[`proj-${org.id}`];

              return (
                <div key={org.id} className="org-tree-node">
                  <button
                    type="button"
                    className="org-tree-root-btn"
                    onClick={() => toggleOrg(org.id)}
                  >
                    <div className="org-tree-root-left">
                      {isOpen ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
                      <Building2 size={18} className="text-indigo-600" />
                      <strong>{org.name}</strong>
                      {org.domain && <span className="org-tree-domain">(@{org.domain})</span>}
                    </div>
                    <div className="org-tree-root-meta">
                      <span>{org.total_members} Members</span>
                      <span>&bull;</span>
                      <span>{org.total_tasks} Tasks ({org.completed_tasks} done)</span>
                    </div>
                  </button>

                  {isOpen && (
                    <div className="org-tree-children">
                      {/* Owner Node */}
                      {org.owner && (
                        <div className="org-tree-leaf owner-leaf">
                          <Crown size={15} className="text-amber-500" />
                          <span className="tree-role-tag owner">Owner</span>
                          <strong>{org.owner.full_name}</strong>
                          <span className="text-secondary">({org.owner.email || org.owner.username})</span>
                          <span className="tree-count-pill">{org.owner.task_count} tasks</span>
                        </div>
                      )}

                      {/* Supervisors Branch */}
                      <div className="org-tree-branch">
                        <button
                          type="button"
                          className="org-tree-branch-btn"
                          onClick={() => toggleBranch(`sup-${org.id}`)}
                        >
                          {supOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                          <Shield size={15} className="text-indigo-600" />
                          <span>Supervisors ({org.supervisors.length})</span>
                        </button>
                        {supOpen && (
                          <div className="org-tree-sublist">
                            {org.supervisors.length === 0 ? (
                              <span className="tree-empty">No supervisors</span>
                            ) : (
                              org.supervisors.map((s) => (
                                <div key={s.id} className="org-tree-leaf">
                                  <strong>{s.full_name}</strong>
                                  <span className="text-secondary">({s.email || s.username})</span>
                                  <span className="tree-count-pill">
                                    {s.active_tasks} active / {s.completed_tasks} done
                                  </span>
                                </div>
                              ))
                            )}
                          </div>
                        )}
                      </div>

                      {/* Employees Branch */}
                      <div className="org-tree-branch">
                        <button
                          type="button"
                          className="org-tree-branch-btn"
                          onClick={() => toggleBranch(`emp-${org.id}`)}
                        >
                          {empOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                          <Users size={15} className="text-emerald-600" />
                          <span>Employees ({org.employees.length})</span>
                        </button>
                        {empOpen && (
                          <div className="org-tree-sublist">
                            {org.employees.length === 0 ? (
                              <span className="tree-empty">No employees</span>
                            ) : (
                              org.employees.map((emp) => (
                                <div key={emp.id} className="org-tree-leaf">
                                  <strong>{emp.full_name}</strong>
                                  <span className="text-secondary">({emp.email || emp.username})</span>
                                  <span className="tree-count-pill">
                                    {emp.active_tasks} active / {emp.completed_tasks} done
                                  </span>
                                </div>
                              ))
                            )}
                          </div>
                        )}
                      </div>

                      {/* Projects Branch */}
                      <div className="org-tree-branch">
                        <button
                          type="button"
                          className="org-tree-branch-btn"
                          onClick={() => toggleBranch(`proj-${org.id}`)}
                        >
                          {projOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                          <FolderKanban size={15} className="text-amber-600" />
                          <span>Projects ({org.projects.length})</span>
                        </button>
                        {projOpen && (
                          <div className="org-tree-sublist">
                            {org.projects.length === 0 ? (
                              <span className="tree-empty">No projects</span>
                            ) : (
                              org.projects.map((p) => (
                                <div key={p.id} className="org-tree-leaf">
                                  <strong>{p.name}</strong>
                                  <span className="tree-count-pill">
                                    {p.members_count} members &bull; {p.tasks_count} tasks
                                  </span>
                                </div>
                              ))
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Section C: Personal Users Summary Table */}
      <div className="superadmin-section-card">
        <div className="superadmin-section-header">
          <h3>Personal Users ({(data?.personal_users || []).length})</h3>
        </div>
        <div className="table-responsive">
          <table className="org-table">
            <thead>
              <tr>
                <th>Username</th>
                <th>Name</th>
                <th>Email</th>
                <th>Joined Date</th>
                <th>Tasks Count</th>
              </tr>
            </thead>
            <tbody>
              {(data?.personal_users || []).length === 0 ? (
                <tr>
                  <td colSpan={5} className="text-secondary">No personal users registered.</td>
                </tr>
              ) : (
                data.personal_users.map((pu) => (
                  <tr key={pu.id}>
                    <td className="font-semibold">@{pu.username}</td>
                    <td>{pu.full_name}</td>
                    <td className="text-secondary">{pu.email || '—'}</td>
                    <td className="text-secondary">
                      {pu.date_joined ? new Date(pu.date_joined).toLocaleDateString() : '—'}
                    </td>
                    <td>
                      <span className="tree-count-pill">
                        {pu.total_tasks} total ({pu.completed_tasks} done)
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      {/* Section D: Contact Us Queries */}
      <div className="superadmin-section-card">
        <div className="superadmin-section-header">
          <h3>
            <MessageSquare size={17} style={{ display: 'inline', marginRight: 6, verticalAlign: '-3px' }} />
            Customer &amp; Organization Queries ({queries.length})
          </h3>
        </div>
        <div className="table-responsive">
          <table className="org-table">
            <thead>
              <tr>
                <th>From</th>
                <th>Account / Org</th>
                <th>Category</th>
                <th>Subject &amp; Message</th>
                <th>Submitted</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {queries.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-secondary">No Contact Us queries submitted yet.</td>
                </tr>
              ) : (
                queries.map((q) => (
                  <tr key={q.id}>
                    <td>
                      <div className="font-semibold">{q.name}</div>
                      <div className="text-secondary" style={{ fontSize: '0.78rem' }}>{q.email}</div>
                    </td>
                    <td>
                      {q.organization_name ? (
                        <span className="role-badge supervisor">{q.organization_name}</span>
                      ) : (
                        <span className="role-badge employee">Personal</span>
                      )}
                    </td>
                    <td><span className="tree-count-pill">{q.category}</span></td>
                    <td style={{ maxWidth: '340px' }}>
                      <div className="font-semibold">{q.subject}</div>
                      <div className="text-secondary" style={{ fontSize: '0.8rem', whiteSpace: 'pre-wrap' }}>
                        {q.message}
                      </div>
                    </td>
                    <td className="text-secondary" style={{ whiteSpace: 'nowrap' }}>
                      {q.created_at ? new Date(q.created_at).toLocaleString() : '—'}
                    </td>
                    <td>
                      <select
                        value={q.status}
                        onChange={(e) => handleQueryStatusChange(q.id, e.target.value)}
                        className="role-select"
                        style={{ padding: '0.3rem 0.5rem', fontSize: '0.78rem' }}
                      >
                        <option value="NEW">NEW</option>
                        <option value="REVIEWED">REVIEWED</option>
                        <option value="RESOLVED">RESOLVED</option>
                      </select>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
