import React, { useRef, useState } from 'react';
import { FileText, Trash2, UploadCloud } from 'lucide-react';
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
