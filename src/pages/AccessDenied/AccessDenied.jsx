import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, LayoutDashboard, ShieldOff } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import './AccessDenied.css';

export function AccessDenied({ requiredRoles = [] }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { currentUser, roleType } = useAuth();

  return (
    <div className="status-page animate-fade">
      <div className="status-card">
        <div className="status-icon-wrap denied">
          <ShieldOff size={30} />
        </div>
        <span className="status-code">Error 403 • Restricted Module</span>
        <h1 className="status-title">Access Denied</h1>
        <p className="status-desc">
          Your current account ({currentUser?.id}) does not have permission to view{' '}
          <strong>{location.pathname}</strong>. Contact your Operations Manager if you believe
          this is an error.
        </p>

        <div className="status-meta-box">
          <span>
            Current Role: <strong style={{ textTransform: 'capitalize', color: '#111827' }}>{roleType}</strong>
          </span>
          {requiredRoles.length > 0 && (
            <span>
              Permitted:{' '}
              <strong style={{ textTransform: 'capitalize', color: '#2563EB' }}>
                {requiredRoles.join(', ')}
              </strong>
            </span>
          )}
        </div>

        <div className="status-actions">
          <button type="button" className="btn btn-secondary" onClick={() => navigate(-1)}>
            <ArrowLeft size={16} />
            Go Back
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => navigate('/dashboard')}
          >
            <LayoutDashboard size={16} />
            Return to Dashboard
          </button>
        </div>
      </div>
    </div>
  );
}
