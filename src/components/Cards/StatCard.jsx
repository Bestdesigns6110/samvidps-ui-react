import React from 'react';
import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import './Cards.css';

export function StatCard({
  label,
  value,
  icon: Icon,
  tone = 'blue',
  hint,
  trend,
  trendTone = 'neutral',
  onClick,
}) {
  const isInteractive = typeof onClick === 'function';

  return (
    <div
      className={`stat-card tone-${tone} ${isInteractive ? 'clickable' : ''}`}
      onClick={onClick}
      role={isInteractive ? 'button' : undefined}
      tabIndex={isInteractive ? 0 : undefined}
      onKeyDown={
        isInteractive
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
    >
      <div className="stat-card-top">
        {Icon && (
          <div className={`stat-card-icon ${tone}`}>
            <Icon size={17} strokeWidth={2.2} />
          </div>
        )}
        <div className="stat-card-copy">
          <span className="stat-card-label">{label}</span>
          <span className="stat-card-value">{value}</span>
        </div>
      </div>

      {(hint || trend) && (
        <div className="stat-card-footer">
          {hint && <span className="stat-card-pill truncate">{hint}</span>}
          {trend && (
            <span className={`stat-trend ${trendTone}`}>
              {trendTone === 'positive' && <ArrowUpRight size={12} />}
              {trendTone === 'negative' && <ArrowDownRight size={12} />}
              {trend}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
