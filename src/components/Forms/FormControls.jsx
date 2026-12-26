import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, FileText, Search, Trash2, UploadCloud, X } from 'lucide-react';
import './Forms.css';

export function FormInput({
  label,
  error,
  hint,
  required,
  className = '',
  fullWidth = false,
  ...props
}) {
  return (
    <div className={`form-group ${fullWidth ? 'form-col-full' : ''} ${className}`}>
      {label && (
        <label className="form-label" htmlFor={props.id || props.name}>
          {label}
          {required && <span className="form-required">*</span>}
        </label>
      )}
      <input
        id={props.id || props.name}
        className={`form-control ${error ? 'has-error' : ''}`}
        {...props}
      />
      {error ? (
        <span className="form-error">{error}</span>
      ) : (
        hint && <span className="form-hint">{hint}</span>
      )}
    </div>
  );
}

export function FormTextarea({
  label,
  error,
  hint,
  required,
  className = '',
  fullWidth = false,
  ...props
}) {
  return (
    <div className={`form-group ${fullWidth ? 'form-col-full' : ''} ${className}`}>
      {label && (
        <label className="form-label" htmlFor={props.id || props.name}>
          {label}
          {required && <span className="form-required">*</span>}
        </label>
      )}
      <textarea
        id={props.id || props.name}
        className={`form-control ${error ? 'has-error' : ''}`}
        {...props}
      />
      {error ? (
        <span className="form-error">{error}</span>
      ) : (
        hint && <span className="form-hint">{hint}</span>
      )}
    </div>
  );
}

export function FormSelect({
  label,
  error,
  hint,
  required,
  options = [],
  placeholder,
  className = '',
  fullWidth = false,
  ...props
}) {
  return (
    <div className={`form-group ${fullWidth ? 'form-col-full' : ''} ${className}`}>
      {label && (
        <label className="form-label" htmlFor={props.id || props.name}>
          {label}
          {required && <span className="form-required">*</span>}
        </label>
      )}
      <select
        id={props.id || props.name}
        className={`form-control ${error ? 'has-error' : ''}`}
        {...props}
      >
        {placeholder && <option value="">{placeholder}</option>}
        {options.map((opt) => {
          const val = typeof opt === 'string' ? opt : opt.value;
          const lbl = typeof opt === 'string' ? opt : opt.label;
          return (
            <option key={val} value={val} disabled={Boolean(opt.disabled)}>
              {lbl}
            </option>
          );
        })}
      </select>
      {error ? (
        <span className="form-error">{error}</span>
      ) : (
        hint && <span className="form-hint">{hint}</span>
      )}
    </div>
  );
}

export function SearchableSelect({
  label,
  name,
  id,
  value = '',
  onChange,
  error,
  hint,
  required,
  options = [],
  placeholder = 'Select an option',
  searchPlaceholder = 'Search...',
  emptyText = 'No matches found',
  disabled = false,
  className = '',
  fullWidth = false,
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef(null);
  const searchRef = useRef(null);

  const normalizedOptions = useMemo(
    () =>
      options.map((opt) =>
        typeof opt === 'string'
          ? { value: opt, label: opt, disabled: false }
          : { value: opt.value, label: opt.label, disabled: Boolean(opt.disabled) }
      ),
    [options]
  );

  const selectedOption = useMemo(
    () => normalizedOptions.find((opt) => String(opt.value) === String(value)) || null,
    [normalizedOptions, value]
  );

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return normalizedOptions;
    return normalizedOptions.filter((opt) =>
      String(opt.label || '').toLowerCase().includes(q)
    );
  }, [normalizedOptions, query]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
        setQuery('');
      }
    };
    const handleKey = (e) => {
      if (e.key === 'Escape') {
        setOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  useEffect(() => {
    if (open) {
      requestAnimationFrame(() => searchRef.current?.focus());
    }
  }, [open]);

  const emitChange = (nextVal) => {
    onChange?.({ target: { name, value: nextVal } });
  };

  const handleSelect = (opt) => {
    if (opt.disabled) return;
    emitChange(opt.value);
    setOpen(false);
    setQuery('');
  };

  const handleClear = (e) => {
    e.stopPropagation();
    emitChange('');
    setQuery('');
  };

  const controlId = id || name;

  return (
    <div
      ref={containerRef}
      className={`form-group searchable-select ${fullWidth ? 'form-col-full' : ''} ${className}`}
    >
      {label && (
        <label className="form-label" htmlFor={controlId}>
          {label}
          {required && <span className="form-required">*</span>}
        </label>
      )}
      <div className="searchable-select-wrap">
        <button
          id={controlId}
          type="button"
          className={`form-control searchable-select-trigger ${error ? 'has-error' : ''} ${open ? 'is-open' : ''}`}
          disabled={disabled}
          aria-haspopup="listbox"
          aria-expanded={open}
          onClick={() => {
            if (disabled) return;
            setOpen((prev) => {
              if (prev) setQuery('');
              return !prev;
            });
          }}
        >
          <span className={`searchable-select-value ${selectedOption ? '' : 'is-placeholder'}`}>
            {selectedOption ? selectedOption.label : placeholder}
          </span>
          <span className="searchable-select-icons">
            {selectedOption && !disabled && (
              <span
                role="button"
                tabIndex={-1}
                className="searchable-select-clear"
                onClick={handleClear}
                aria-label="Clear selection"
                title="Clear selection"
              >
                <X size={14} />
              </span>
            )}
            <ChevronDown size={16} className={`searchable-select-chevron ${open ? 'rotated' : ''}`} />
          </span>
        </button>

        {open && (
          <div className="searchable-select-menu" role="listbox">
            <div className="searchable-select-search">
              <Search size={14} className="searchable-select-search-icon" aria-hidden="true" />
              <input
                ref={searchRef}
                type="text"
                className="searchable-select-search-input"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    const firstEnabled = filteredOptions.find((opt) => !opt.disabled);
                    if (firstEnabled) handleSelect(firstEnabled);
                  }
                }}
                placeholder={searchPlaceholder}
                aria-label={searchPlaceholder}
              />
              {query && (
                <button
                  type="button"
                  className="searchable-select-clear-search"
                  onClick={() => setQuery('')}
                  aria-label="Clear search"
                >
                  <X size={13} />
                </button>
              )}
            </div>

            <div className="searchable-select-list">
              {filteredOptions.length === 0 ? (
                <div className="searchable-select-empty">{emptyText}</div>
              ) : (
                filteredOptions.map((opt) => {
                  const isSelected = String(opt.value) === String(value);
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      disabled={opt.disabled}
                      className={`searchable-select-option ${isSelected ? 'selected' : ''}`}
                      onClick={() => handleSelect(opt)}
                    >
                      <span className="searchable-select-option-label">{opt.label}</span>
                      {isSelected && <Check size={14} className="searchable-select-check" />}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>
      {error ? (
        <span className="form-error">{error}</span>
      ) : (
        hint && <span className="form-hint">{hint}</span>
      )}
    </div>
  );
}

export function DatePicker({ label, error, hint, required, fullWidth = false, ...props }) {
  return (
    <FormInput
      type="date"
      label={label}
      error={error}
      hint={hint}
      required={required}
      fullWidth={fullWidth}
      {...props}
    />
  );
}

export function ToggleSwitch({ checked, onChange, label, size = 'md', disabled = false, id }) {
  return (
    <label className={`toggle-wrap ${disabled ? 'disabled' : ''}`} htmlFor={id}>
      <input
        id={id}
        type="checkbox"
        className="toggle-input"
        checked={Boolean(checked)}
        onChange={(e) => onChange?.(e.target.checked)}
        disabled={disabled}
      />
      <span className={`toggle-track ${size}`}>
        <span className="toggle-thumb" />
      </span>
      {label && <span className="toggle-text">{label}</span>}
    </label>
  );
}

export function FileUpload({
  label,
  accept = '.pdf,.jpg,.jpeg,.png',
  hint = 'PDF, PNG or JPG up to 5 MB',
  fileName = '',
  onFileSelect,
  onClear,
  readAsDataUrl = false,
  fullWidth = false,
}) {
  const inputRef = useRef(null);
  const [dragActive, setDragActive] = useState(false);

  const handleFile = (file) => {
    if (!file) return;
    if (readAsDataUrl) {
      const reader = new FileReader();
      reader.onload = () => {
        onFileSelect?.({ name: file.name, dataUrl: String(reader.result || ''), file });
      };
      reader.readAsDataURL(file);
    } else {
      onFileSelect?.({ name: file.name, file });
    }
  };

  return (
    <div className={`form-group ${fullWidth ? 'form-col-full' : ''}`}>
      {label && <span className="form-label">{label}</span>}
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        className="sr-only"
        onChange={(e) => handleFile(e.target.files?.[0])}
      />
      {fileName ? (
        <div className="upload-file-chip">
          <div className="flex items-center gap-2" style={{ minWidth: 0 }}>
            <FileText size={16} className="text-primary" />
            <span className="truncate" style={{ fontSize: 'var(--text-xs)', fontWeight: 600 }}>
              {fileName}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => inputRef.current?.click()}
            >
              Replace
            </button>
            {onClear && (
              <button
                type="button"
                className="btn btn-ghost btn-icon-sm text-danger"
                onClick={() => {
                  if (inputRef.current) inputRef.current.value = '';
                  onClear();
                }}
                aria-label="Remove file"
              >
                <Trash2 size={14} />
              </button>
            )}
          </div>
        </div>
      ) : (
        <div
          className={`upload-zone ${dragActive ? 'drag-active' : ''}`}
          role="button"
          tabIndex={0}
          onClick={() => inputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            handleFile(e.dataTransfer.files?.[0]);
          }}
        >
          <span className="upload-zone-icon">
            <UploadCloud size={18} />
          </span>
          <span className="upload-zone-title">Click to upload or drag &amp; drop</span>
          <span className="upload-zone-sub">{hint}</span>
        </div>
      )}
    </div>
  );
}
