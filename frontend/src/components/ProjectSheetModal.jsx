import React, { useState, useMemo } from 'react';
import { X, Download, FileSpreadsheet, RefreshCw } from 'lucide-react';
import { api } from '../api/client';
import { formatDateTime } from '../utils/dateUtils';

export default function ProjectSheetModal({
  isOpen,
  onClose,
  project,
  tasks = [],
  onRefresh,
}) {
  const members = project?.members_detail || [];
  const [activeSheet, setActiveSheet] = useState('SUMMARY');
  const [downloading, setDownloading] = useState(false);

  const visibleTasks = useMemo(() => {
    if (activeSheet === 'SUMMARY') {
      return tasks;
    }
    return tasks.filter((t) => String(t.user) === String(activeSheet));
  }, [tasks, activeSheet]);

  if (!isOpen || !project) return null;

  const getStatusMeta = (task) => {
    if (task.is_completed) {
      return { label: 'Completed', className: 'sheet-status completed' };
    }
    if (task.deadline && new Date(task.deadline).getTime() < Date.now()) {
      return { label: 'Overdue', className: 'sheet-status overdue' };
    }
    return { label: 'Active', className: 'sheet-status active' };
  };

  const handleDownloadXlsx = async () => {
    setDownloading(true);
    try {
      await api.exportProjectExcel(project.id, project.name);
    } catch (err) {
      alert(err.message || 'Failed to download .xlsx file.');
    } finally {
      setDownloading(false);
    }
  };

  const memberDisplayName = (m) =>
    m.first_name ? `${m.first_name} ${m.last_name || ''}`.trim() : m.username;

  return (
    <div className="modal-backdrop sheet-modal-backdrop" onClick={onClose}>
      <div className="modal-dialog sheet-modal-dialog" onClick={(e) => e.stopPropagation()}>
        {/* Top Excel Toolbar */}
        <div className="modal-header sheet-modal-header">
          <div className="sheet-title-group">
            <div className="sheet-excel-icon">
              <FileSpreadsheet size={20} />
            </div>
            <div>
              <h3>{project.name} — Online Task Sheet</h3>
              <p className="modal-header-sub">
                Live synced with project tasks ({tasks.length} total) &bull; Read-only multi-sheet view
              </p>
            </div>
          </div>

          <div className="sheet-toolbar-actions">
            {onRefresh && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={onRefresh}
                title="Refresh live sheet data"
              >
                <RefreshCw size={14} />
                <span>Sync</span>
              </button>
            )}
            <button
              type="button"
              className="btn btn-success btn-sm"
              onClick={handleDownloadXlsx}
              disabled={downloading}
            >
              <Download size={14} />
              <span>{downloading ? 'Exporting...' : 'Download .xlsx'}</span>
            </button>
            <button className="btn-close" onClick={onClose} aria-label="Close Excel view">
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Excel-Style Grid Body */}
        <div className="sheet-grid-body">
          <table className="excel-grid-table">
            <thead>
              <tr>
                <th className="excel-row-num-col">#</th>
                <th>Task ID</th>
                <th>Task Title</th>
                <th>Description</th>
                {activeSheet === 'SUMMARY' && <th>Assignee</th>}
                <th>Priority</th>
                <th>Status</th>
                <th>Due Date &amp; Time</th>
                <th>Assigned By</th>
                <th>Completed At</th>
              </tr>
            </thead>
            <tbody>
              {visibleTasks.length === 0 ? (
                <tr>
                  <td colSpan={activeSheet === 'SUMMARY' ? 10 : 9} className="excel-empty-cell">
                    No tasks in this sheet yet.
                  </td>
                </tr>
              ) : (
                visibleTasks.map((task, idx) => {
                  const st = getStatusMeta(task);
                  const assigneeName = task.user_first_name
                    ? `${task.user_first_name} ${task.user_last_name || ''}`.trim()
                    : task.user_username;
                  return (
                    <tr key={task.id}>
                      <td className="excel-row-num-col">{idx + 1}</td>
                      <td className="excel-code-cell">{task.task_code || `TSK-${task.id}`}</td>
                      <td className="excel-title-cell">{task.title}</td>
                      <td className="excel-desc-cell">{task.description || '—'}</td>
                      {activeSheet === 'SUMMARY' && <td>{assigneeName || '—'}</td>}
                      <td>
                        <span className={`priority-badge priority-${task.priority?.toLowerCase()}`}>
                          {task.priority}
                        </span>
                      </td>
                      <td>
                        <span className={st.className}>{st.label}</span>
                      </td>
                      <td className="excel-date-cell">{task.deadline ? formatDateTime(task.deadline) : '—'}</td>
                      <td>{task.created_by_name || assigneeName || '—'}</td>
                      <td className="excel-date-cell">
                        {task.completed_at ? formatDateTime(task.completed_at) : '—'}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Bottom Microsoft Excel-Style Sheet Tabs */}
        <div className="excel-bottom-tabs-bar">
          {members.map((m) => {
            const label = `${memberDisplayName(m)} Task Sheet`;
            return (
              <button
                key={m.id}
                type="button"
                className={`excel-sheet-tab ${String(activeSheet) === String(m.id) ? 'active' : ''}`}
                onClick={() => setActiveSheet(m.id)}
              >
                <span>{label}</span>
              </button>
            );
          })}
          <button
            type="button"
            className={`excel-sheet-tab ${activeSheet === 'SUMMARY' ? 'active' : ''}`}
            onClick={() => setActiveSheet('SUMMARY')}
          >
            <span>All Members Summary</span>
          </button>
        </div>
      </div>
    </div>
  );
}
