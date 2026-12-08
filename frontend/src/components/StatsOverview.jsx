import React from 'react';
import { ListTodo, CheckCircle2, Clock, AlertCircle } from 'lucide-react';
import PerformanceMeter from './PerformanceMeter';

export default function StatsOverview({ todos = [], tasks }) {
  const list = tasks || todos || [];
  const total = list.length;
  const completed = list.filter((t) => t.is_completed).length;
  const active = total - completed;

  const now = Date.now();
  const dueWithinOneHour = list.filter((t) => {
    if (t.is_completed || !t.deadline) return false;
    const diffMins = Math.round((new Date(t.deadline).getTime() - now) / 60000);
    return diffMins >= 0 && diffMins <= 60;
  }).length;

  const highPriorityActive = list.filter(
    (t) => !t.is_completed && t.priority === 'High'
  ).length;

  return (
    <div className="stats-overview-wrapper">
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-icon-wrapper icon-blue">
            <ListTodo size={22} />
          </div>
          <div className="stat-info">
            <span className="stat-value">{active}</span>
            <span className="stat-label">Active Tasks</span>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon-wrapper icon-amber">
            <Clock size={22} />
          </div>
          <div className="stat-info">
            <span className="stat-value">{dueWithinOneHour}</span>
            <span className="stat-label">Due &lt; 1 Hour</span>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon-wrapper icon-red">
            <AlertCircle size={22} />
          </div>
          <div className="stat-info">
            <span className="stat-value">{highPriorityActive}</span>
            <span className="stat-label">High Priority</span>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon-wrapper icon-green">
            <CheckCircle2 size={22} />
          </div>
          <div className="stat-info">
            <span className="stat-value">{completed}</span>
            <span className="stat-label">Completed</span>
          </div>
        </div>
      </div>

      <PerformanceMeter tasks={list} title="Punctuality Score" />
    </div>
  );
}
