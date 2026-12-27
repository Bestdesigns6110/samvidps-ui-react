import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AppLayout } from '../components/Layout/AppLayout';
import { ProtectedRoute } from './ProtectedRoute';
import { Login } from '../pages/Login/Login';
import { Dashboard } from '../pages/Dashboard/Dashboard';
import { Roles } from '../pages/Roles/Roles';
import { BidRequests } from '../pages/BidRequests/BidRequests';
import { Clients } from '../pages/Clients/Clients';
import { Employees } from '../pages/Employees/Employees';
import { EmployeeDetails } from '../pages/Employees/EmployeeDetails';
import { Hierarchy } from '../pages/Hierarchy/Hierarchy';
import { Projects } from '../pages/Projects/Projects';
import { ProjectDetails } from '../pages/Projects/ProjectDetails';
import { ProjectForm } from '../pages/Projects/ProjectForm';
import { Packages } from '../pages/Packages/Packages';
import { Activities } from '../pages/Activities/Activities';
import { Assignments } from '../pages/Assignments/Assignments';
import { Tasks } from '../pages/Tasks/Tasks';
import { MyTasks } from '../pages/MyTasks/MyTasks';
import { Timesheet } from '../pages/Timesheet/Timesheet';
import { Leaves } from '../pages/Leaves/Leaves';
import { Library } from '../pages/Library/Library';
import { Calculator } from '../pages/Calculator/Calculator';
import { Notifications } from '../pages/Notifications/Notifications';
import { Reports } from '../pages/Reports/Reports';
import { Settings } from '../pages/Settings/Settings';
import { NotFound } from '../pages/AccessDenied/NotFound';

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />

      <Route
        element={
          <ProtectedRoute>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="/dashboard" element={<Dashboard />} />

        {/* CEO Only */}
        <Route
          path="/roles"
          element={
            <ProtectedRoute allowedRoles={['ceo']}>
              <Roles />
            </ProtectedRoute>
          }
        />
        <Route
          path="/bid-requests"
          element={
            <ProtectedRoute allowedRoles={['ceo']}>
              <BidRequests />
            </ProtectedRoute>
          }
        />
        <Route
          path="/clients"
          element={
            <ProtectedRoute allowedRoles={['ceo']}>
              <Clients />
            </ProtectedRoute>
          }
        />
        {/* CEO & Admin (HR) */}
        <Route
          path="/employees"
          element={
            <ProtectedRoute allowedRoles={['ceo', 'admin']}>
              <Employees />
            </ProtectedRoute>
          }
        />
        <Route
          path="/employees/:id"
          element={
            <ProtectedRoute allowedRoles={['ceo', 'admin', 'lead']}>
              <EmployeeDetails />
            </ProtectedRoute>
          }
        />

        {/* CEO, Admin & Lead */}
        <Route
          path="/hierarchy"
          element={
            <ProtectedRoute allowedRoles={['ceo', 'admin', 'lead']}>
              <Hierarchy />
            </ProtectedRoute>
          }
        />
        <Route
          path="/projects"
          element={
            <ProtectedRoute allowedRoles={['ceo', 'admin', 'lead']}>
              <Projects />
            </ProtectedRoute>
          }
        />
        <Route
          path="/projects/new"
          element={
            <ProtectedRoute allowedRoles={['ceo', 'admin']}>
              <ProjectForm />
            </ProtectedRoute>
          }
        />
        <Route
          path="/projects/:id/edit"
          element={
            <ProtectedRoute allowedRoles={['ceo', 'admin']}>
              <ProjectForm />
            </ProtectedRoute>
          }
        />
        <Route
          path="/projects/:id"
          element={
            <ProtectedRoute allowedRoles={['ceo', 'admin', 'lead', 'employee']}>
              <ProjectDetails />
            </ProtectedRoute>
          }
        />
        <Route
          path="/packages"
          element={
            <ProtectedRoute allowedRoles={['ceo', 'admin', 'lead']}>
              <Packages />
            </ProtectedRoute>
          }
        />
        <Route
          path="/activities"
          element={
            <ProtectedRoute allowedRoles={['ceo', 'admin', 'lead']}>
              <Activities />
            </ProtectedRoute>
          }
        />
        <Route
          path="/assignments"
          element={
            <ProtectedRoute allowedRoles={['ceo', 'admin', 'lead']}>
              <Assignments />
            </ProtectedRoute>
          }
        />
        <Route
          path="/tasks"
          element={
            <ProtectedRoute allowedRoles={['ceo', 'admin', 'lead']}>
              <Tasks />
            </ProtectedRoute>
          }
        />
        <Route
          path="/reports"
          element={
            <ProtectedRoute allowedRoles={['ceo', 'admin', 'lead']}>
              <Reports />
            </ProtectedRoute>
          }
        />

        {/* Employee Workspace Exclusive Views */}
        <Route
          path="/my-tasks"
          element={
            <ProtectedRoute allowedRoles={['employee', 'lead', 'admin', 'ceo']}>
              <MyTasks />
            </ProtectedRoute>
          }
        />
        <Route path="/library" element={<Library />} />
        <Route path="/calculator" element={<Calculator />} />

        {/* Shared Authenticated Modules */}
        <Route path="/timesheet" element={<Timesheet />} />
        <Route path="/leaves" element={<Leaves />} />
        <Route path="/notifications" element={<Notifications />} />
        <Route path="/settings" element={<Settings />} />

        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
