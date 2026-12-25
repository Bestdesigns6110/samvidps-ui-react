import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { AccessDenied } from '../pages/AccessDenied/AccessDenied';
import { LoadingSkeleton } from '../components/Common/LoadingSkeleton';

export function ProtectedRoute({ allowedRoles = null, children }) {
  const { isAuthenticated, authLoading, roleType } = useAuth();
  const location = useLocation();

  if (authLoading) {
    return (
      <div style={{ padding: 32 }}>
        <LoadingSkeleton variant="table" count={4} />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(roleType)) {
    return <AccessDenied requiredRoles={allowedRoles} />;
  }

  return children;
}
