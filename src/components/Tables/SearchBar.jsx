import React from 'react';
import { Search, X } from 'lucide-react';
import './Tables.css';

export function SearchBar({ value, onChange, placeholder = 'Search records...' }) {
  return (
    <div className="search-bar">
      <span className="search-bar-icon">
        <Search size={15} />
      </span>
      <input
        type="text"
        className="search-bar-input"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
      />
      {value && (
        <button
          type="button"
          className="search-bar-clear"
          onClick={() => onChange('')}
          aria-label="Clear search"
        >
          <X size={13} />
        </button>
      )}
    </div>
  );
}
