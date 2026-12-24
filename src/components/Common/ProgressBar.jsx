import React from 'react';
import './Common.css';

export function ProgressBar({ value = 0, size = 'md', showLabel = true, tone }) {
  const clamped = Math.max(0, Math.min(100, Math.round(Number(value) || 0)));
  const resolvedTone =
    tone || (clamped >= 100 ? 'success' : clamped >= 65 ? 'primary' : clamped >= 35 ? 'warning' : 'danger');

  return (
    <div className="progress-wrap">
      <div className={`progress-track ${size}`}>
        <div
          className={`progress-fill ${resolvedTone}`}
          style={{ width: `${clamped}%` }}
          role="progressbar"
          aria-valuenow={clamped}
          aria-valuemin={0}
          aria-valuemax={100}
        />
      </div>
      {showLabel && <span className="progress-label">{clamped}%</span>}
    </div>
  );
}
