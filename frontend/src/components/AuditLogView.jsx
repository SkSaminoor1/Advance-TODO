import React, { useState, useEffect } from 'react';
import {
  ShieldAlert,
  Search,
  RefreshCw,
  CheckCircle2,
  PlusCircle,
  Trash2,
  RotateCcw,
} from 'lucide-react';
import { api } from '../api/client';
import { formatDateTime } from '../utils/dateUtils';

const ACTION_FILTERS = [
  { key: 'ALL', label: 'All' },
  { key: 'CREATED', label: 'Created' },
  { key: 'COMPLETED', label: 'Completed' },
  { key: 'DELETED', label: 'Deleted' },
];

export default function AuditLogView() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionFilter, setActionFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const fetchLogs = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api.getAuditLogs({
        action: actionFilter,
        search: searchQuery.trim(),
      });
      setLogs(data);
    } catch (err) {
      setError(err.message || 'Failed to load audit logs.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, [actionFilter]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    fetchLogs();
  };

  const renderActionBadge = (action) => {
    switch (action) {
      case 'CREATED':
        return (
          <span className="audit-action-badge created">
            <PlusCircle size={12} />
            <span>CREATED</span>
          </span>
        );
      case 'COMPLETED':
        return (
          <span className="audit-action-badge completed">
            <CheckCircle2 size={12} />
            <span>COMPLETED</span>
          </span>
        );
      case 'REOPENED':
        return (
          <span className="audit-action-badge reopened">
            <RotateCcw size={12} />
            <span>REOPENED</span>
          </span>
        );
      case 'DELETED':
        return (
          <span className="audit-action-badge deleted">
            <Trash2 size={12} />
            <span>DELETED</span>
          </span>
        );
      default:
        return <span className="audit-action-badge">{action}</span>;
    }
  };

  const formatRoleLabel = (role) => {
    if (role === 'OWNER') return 'Admin';
    if (role === 'SUPERVISOR') return 'Supervisor';
    return 'Employee';
  };

  return (
    <div className="audit-log-container">
      <div className="workspaces-header">
        <div className="workspaces-title-area">
          <h2>Immutable Task Audit Log</h2>
          <p className="workspaces-subtitle">
            Admin-only history of task creation, completion, and deletion across your organization. Deleted tasks remain permanently recorded.
          </p>
        </div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={fetchLogs} disabled={loading}>
          <RefreshCw size={15} />
          <span>Refresh</span>
        </button>
      </div>

      <div className="controls-bar">
        <div className="tabs-group">
          {ACTION_FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              className={`tab-btn ${actionFilter === f.key ? 'active' : ''}`}
              onClick={() => setActionFilter(f.key)}
            >
              <span>{f.label}</span>
            </button>
          ))}
        </div>

        <form onSubmit={handleSearchSubmit} className="filters-group">
          <div className="search-box">
            <Search size={16} className="search-icon" />
            <input
              type="text"
              placeholder="Search TSK-ID, title, or user..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchQuery && (
              <button
                type="button"
                className="search-clear-btn"
                onClick={() => {
                  setSearchQuery('');
                  setTimeout(fetchLogs, 0);
                }}
                aria-label="Clear search"
              >
                ×
              </button>
            )}
          </div>
          <button type="submit" className="btn btn-primary btn-sm">
            Search
          </button>
        </form>
      </div>

      {error && (
        <div className="auth-alert error" style={{ marginBottom: '1rem' }}>
          <ShieldAlert size={18} />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="folders-loading">
          <div className="spinner-large"></div>
          <span>Loading audit logs...</span>
        </div>
      ) : logs.length === 0 ? (
        <div className="empty-tasks-box">
          <h3>No audit records found</h3>
          <p>Task creation, completion, and deletion events will appear here automatically.</p>
        </div>
      ) : (
        <div className="audit-table-card">
          <div className="table-responsive">
            <table className="org-table audit-table">
              <thead>
                <tr>
                  <th>Task ID</th>
                  <th>Task Title</th>
                  <th>Action</th>
                  <th>Assigned To</th>
                  <th>Performed By</th>
                  <th>Created At</th>
                  <th>Completed At</th>
                  <th>Action / Deleted At</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((log) => (
                  <tr key={log.id}>
                    <td>
                      <span className="task-code-pill">{log.task_code}</span>
                    </td>
                    <td className="font-semibold">{log.task_title}</td>
                    <td>{renderActionBadge(log.action)}</td>
                    <td>{log.task_owner_name || '—'}</td>
                    <td>
                      <div className="audit-performer-cell">
                        <span>{log.performed_by_name || 'System'}</span>
                        <span className={`role-badge ${(log.performed_by_role || 'employee').toLowerCase()}`}>
                          {formatRoleLabel(log.performed_by_role)}
                        </span>
                      </div>
                    </td>
                    <td className="text-secondary">
                      {log.task_created_at ? formatDateTime(log.task_created_at) : '—'}
                    </td>
                    <td className="text-secondary">
                      {log.task_completed_at ? formatDateTime(log.task_completed_at) : '—'}
                    </td>
                    <td className="text-secondary">
                      {log.timestamp ? formatDateTime(log.timestamp) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
