import React from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import './Common.css';

const ICON_MAP = {
  success: CheckCircle2,
  error: AlertCircle,
  warning: AlertTriangle,
  info: Info,
};

export function ToastContainer() {
  const { toasts, dismissToast } = useToast();

  if (toasts.length === 0) return null;

  return (
    <div className="toast-container" aria-live="polite" aria-atomic="true">
      {toasts.map((item) => {
        const Icon = ICON_MAP[item.type] || Info;
        return (
          <div key={item.id} className={`toast ${item.type}`} role="status">
            <span className="toast-icon">
              <Icon size={18} />
            </span>
            <div className="toast-body">
              {item.title && <div className="toast-title">{item.title}</div>}
              {item.message && <div className="toast-message">{item.message}</div>}
            </div>
            <button
              type="button"
              className="toast-close"
              onClick={() => dismissToast(item.id)}
              aria-label="Dismiss notification"
            >
              <X size={15} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
