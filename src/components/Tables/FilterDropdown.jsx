import React from 'react';
import './Tables.css';

export function FilterDropdown({ value, onChange, options = [], allLabel = 'All', ariaLabel }) {
  return (
    <select
      className="filter-select"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-label={ariaLabel || allLabel}
    >
      <option value="">{allLabel}</option>
      {options.map((opt) => {
        const val = typeof opt === 'string' ? opt : opt.value;
        const lbl = typeof opt === 'string' ? opt : opt.label;
        return (
          <option key={val} value={val}>
            {lbl}
          </option>
        );
      })}
    </select>
  );
}
