import React from 'react';
import { AlertTriangle, CheckCircle2, Info, ShieldAlert } from 'lucide-react';
import { Modal } from './Modal';

const TONE_ICONS = {
  danger: ShieldAlert,
  warning: AlertTriangle,
  success: CheckCircle2,
  primary: Info,
};

export function ConfirmDialog({
  isOpen,
  onClose,
  onConfirm,
  title = 'Confirm Action',
  message = 'Are you sure you want to proceed?',
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'warning',
  children = null,
}) {
  const Icon = TONE_ICONS[tone] || AlertTriangle;
  const confirmBtnClass =
    tone === 'danger' ? 'btn-danger' : tone === 'success' ? 'btn-success' : 'btn-primary';

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      size="sm"
      layer="confirm"
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            {cancelLabel}
          </button>
          <button type="button" className={`btn ${confirmBtnClass}`} onClick={onConfirm}>
            {confirmLabel}
          </button>
        </>
      }
    >
      <div className="confirm-body">
        <div className={`confirm-icon ${tone}`}>
          <Icon size={22} />
        </div>
        <p className="confirm-message">{message}</p>
        {children}
      </div>
    </Modal>
  );
}
