import React from 'react';
import './Common.css';

export function LoadingSkeleton({ variant = 'table', count = 4 }) {
  if (variant === 'cards') {
    return (
      <div className="grid-kpi-4">
        {Array.from({ length: count }).map((_, idx) => (
          <div key={idx} className="skeleton skeleton-card" />
        ))}
      </div>
    );
  }

  return (
    <div>
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="skeleton-row">
          <div className="skeleton skeleton-line" />
          <div className="skeleton skeleton-line" />
          <div className="skeleton skeleton-line" />
          <div className="skeleton skeleton-line" />
        </div>
      ))}
    </div>
  );
}
