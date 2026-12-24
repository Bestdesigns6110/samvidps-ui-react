import React from 'react';
import { useAuth } from '../../context/AuthContext';
import { CeoDashboard } from './CeoDashboard';
import { AdminDashboard } from './AdminDashboard';
import { LeadDashboard } from './LeadDashboard';
import { EmployeeDashboard } from './EmployeeDashboard';
import './Dashboard.css';

export function Dashboard() {
  const { roleType } = useAuth();

  if (roleType === 'ceo') return <CeoDashboard />;
  if (roleType === 'admin') return <AdminDashboard />;
  if (roleType === 'lead') return <LeadDashboard />;
  return <EmployeeDashboard />;
}
