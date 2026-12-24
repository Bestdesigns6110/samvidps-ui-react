import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Compass, LayoutDashboard } from 'lucide-react';
import './AccessDenied.css';

export function NotFound() {
  const navigate = useNavigate();

  return (
    <div className="status-page animate-fade">
      <div className="status-card">
        <div className="status-icon-wrap notfound">
          <Compass size={30} />
        </div>
        <span className="status-code">Error 404 • Page Not Found</span>
        <h1 className="status-title">We couldn&apos;t find that page</h1>
        <p className="status-desc">
          The route you tried to access does not exist or may have been moved within SamvidTrax.
        </p>
        <div className="status-actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => navigate('/dashboard')}
          >
            <LayoutDashboard size={16} />
            Go to Dashboard
          </button>
        </div>
      </div>
    </div>
  );
}
