import React, { useState } from 'react';
import { Info } from 'lucide-react';
import { calculatePerformanceScore } from '../utils/scoreUtils';

const SEGMENTS = [
  { label: 'POOR', color: '#EF4444', startDeg: 180, endDeg: 135, textAngle: -67.5 },
  { label: 'FAIR', color: '#F59E0B', startDeg: 135, endDeg: 90, textAngle: -22.5 },
  { label: 'GOOD', color: '#84CC16', startDeg: 90, endDeg: 45, textAngle: 22.5 },
  { label: 'EXCELLENT', color: '#16A34A', startDeg: 45, endDeg: 0, textAngle: 67.5 },
];

function polarToCartesian(cx, cy, radius, angleInDegrees) {
  const rad = (angleInDegrees * Math.PI) / 180;
  return {
    x: cx + radius * Math.cos(rad),
    y: cy - radius * Math.sin(rad),
  };
}

function createWedgePath(cx, cy, innerR, outerR, startDeg, endDeg) {
  const outerStart = polarToCartesian(cx, cy, outerR, startDeg);
  const outerEnd = polarToCartesian(cx, cy, outerR, endDeg);
  const innerEnd = polarToCartesian(cx, cy, innerR, endDeg);
  const innerStart = polarToCartesian(cx, cy, innerR, startDeg);

  return [
    `M ${outerStart.x.toFixed(2)} ${outerStart.y.toFixed(2)}`,
    `A ${outerR} ${outerR} 0 0 1 ${outerEnd.x.toFixed(2)} ${outerEnd.y.toFixed(2)}`,
    `L ${innerEnd.x.toFixed(2)} ${innerEnd.y.toFixed(2)}`,
    `A ${innerR} ${innerR} 0 0 0 ${innerStart.x.toFixed(2)} ${innerStart.y.toFixed(2)}`,
    'Z',
  ].join(' ');
}

export default function PerformanceMeter({ tasks = [], title = 'Punctuality Score', compact = false }) {
  const [showHistory, setShowHistory] = useState(false);
  const { score, label, color, angle, completedCount, recentChanges } = calculatePerformanceScore(tasks);

  const cx = 130;
  const cy = 126;
  const outerR = 90;
  const innerR = 52;
  const labelR = 104;

  return (
    <div
      className={`performance-meter-card ${compact ? 'compact' : ''}`}
      onMouseEnter={() => setShowHistory(true)}
      onMouseLeave={() => setShowHistory(false)}
      onFocus={() => setShowHistory(true)}
      onBlur={() => setShowHistory(false)}
      tabIndex={0}
      aria-label={`${title}: ${score} out of 100 (${label}). Hover to view last 5 point changes.`}
    >
      <div className="performance-meter-header">
        <span className="performance-meter-title">
          {title}
          <Info size={13} className="performance-info-icon" />
        </span>
        <span className="performance-meter-sub">
          {completedCount === 0
            ? 'Baseline (0 completed)'
            : `Based on ${completedCount} completed task${completedCount === 1 ? '' : 's'}`}
        </span>
      </div>

      <div className="performance-svg-wrap">
        <svg viewBox="0 0 260 150" className="performance-svg" role="img" aria-label={`${title}: ${score} out of 100 (${label})`}>
          {/* 4-Color Semi-Circular Arcs */}
          {SEGMENTS.map((seg) => (
            <path
              key={seg.label}
              d={createWedgePath(cx, cy, innerR, outerR, seg.startDeg, seg.endDeg)}
              fill={seg.color}
              stroke="#ffffff"
              strokeWidth="1.5"
            />
          ))}

          {/* Perimeter Zone Labels */}
          {SEGMENTS.map((seg) => {
            const midDeg = (seg.startDeg + seg.endDeg) / 2;
            const pos = polarToCartesian(cx, cy, labelR, midDeg);
            return (
              <text
                key={`lbl-${seg.label}`}
                x={pos.x}
                y={pos.y}
                textAnchor="middle"
                dominantBaseline="middle"
                transform={`rotate(${seg.textAngle} ${pos.x} ${pos.y})`}
                className="meter-zone-label"
              >
                {seg.label}
              </text>
            );
          })}

          {/* Min / Max Scale Labels */}
          <text x={cx - (outerR + innerR) / 2} y={cy + 15} textAnchor="middle" className="meter-scale-min">
            0
          </text>
          <text x={cx + (outerR + innerR) / 2} y={cy + 15} textAnchor="middle" className="meter-scale-max">
            100
          </text>

          {/* Animated Needle */}
          <g
            className="meter-needle-group"
            style={{
              transform: `rotate(${angle}deg)`,
              transformOrigin: `${cx}px ${cy}px`,
            }}
          >
            <polygon
              points={`${cx - 5.5},${cy} ${cx},${cy - 78} ${cx + 5.5},${cy}`}
              fill="#1e293b"
            />
            <circle cx={cx} cy={cy} r="9" fill="#1e293b" />
            <circle cx={cx} cy={cy} r="4.5" fill="#ffffff" />
          </g>
        </svg>
      </div>

      <div className="performance-meter-footer">
        <span className="performance-score-num">{score}</span>
        <span className="performance-score-max">/ 100</span>
        <span
          className="performance-rating-pill"
          style={{
            backgroundColor: `${color}1A`,
            color,
            borderColor: `${color}4D`,
          }}
        >
          {label}
        </span>
      </div>

      {showHistory && (
        <div className="performance-history-popover" role="tooltip">
          <div className="history-popover-header">
            <span>Last 5 Point Changes</span>
            <span className="history-baseline-tag">
              Base: {completedCount === 0 ? 75 : 50}
            </span>
          </div>
          {recentChanges.length === 0 ? (
            <p className="history-empty">
              No completed tasks yet. Complete tasks early (+7), near deadline (-3), or late (-10).
            </p>
          ) : (
            <ul className="history-list">
              {recentChanges.map((item) => (
                <li key={item.id} className="history-item">
                  <div className="history-item-info">
                    <span className="history-task-title" title={item.title}>
                      {item.taskCode ? `${item.taskCode} · ` : ''}{item.title}
                    </span>
                    <span className="history-task-reason">{item.reason}</span>
                  </div>
                  <span className={`history-delta ${item.tone}`}>
                    {item.delta > 0 ? `+${item.delta}` : item.delta}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
