import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { AccessDenied } from '../pages/AccessDenied/AccessDenied';

export function ProtectedRoute({ allowedRoles = null, children }) {
  const { isAuthenticated, roleType } = useAuth();

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(roleType)) {
    return <AccessDenied requiredRoles={allowedRoles} />;
  }

  return children;
}
