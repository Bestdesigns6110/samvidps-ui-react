import React from 'react';
import './Charts.css';

export function ChartCard({ title, subtitle, action = null, children }) {
  return (
    <div className="chart-card">
      <div className="chart-card-header">
        <div>
          <h3 className="chart-card-title">{title}</h3>
          {subtitle && <p className="chart-card-sub">{subtitle}</p>}
        </div>
        {action && <div>{action}</div>}
      </div>
      <div className="chart-card-body">{children}</div>
    </div>
  );
}

export function CustomChartTooltip({ active, payload, label, suffix = '' }) {
  if (!active || !payload || payload.length === 0) return null;

  return (
    <div className="chart-tooltip">
      {label && <div className="chart-tooltip-label">{label}</div>}
      {payload.map((entry, index) => (
        <div key={entry.name || index} className="chart-tooltip-row">
          <span className="chart-tooltip-key">
            <span
              className="chart-tooltip-dot"
              style={{ background: entry.color || entry.payload?.fill || '#2563EB' }}
            />
            {entry.name}
          </span>
          <span className="chart-tooltip-val">
            {entry.value}
            {suffix}
          </span>
        </div>
      ))}
    </div>
  );
}

export function DonutLegend({ items = [] }) {
  return (
    <div className="donut-legend">
      {items.map((item) => (
        <div key={item.name} className="donut-legend-item">
          <span className="donut-legend-label">
            <span className="donut-legend-dot" style={{ background: item.color }} />
            <span className="truncate">{item.name}</span>
          </span>
          <span className="donut-legend-val">{item.value}</span>
        </div>
      ))}
    </div>
  );
}
