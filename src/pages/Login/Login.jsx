import React, { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { DEMO_ACCOUNTS } from '../../utils/constants';
import { BrandLogo } from '../../components/Sidebar/Sidebar';
import { Modal } from '../../components/Modals/Modal';
import { FormInput } from '../../components/Forms/FormControls';
import './Login.css';

export function Login() {
  const { isAuthenticated, login } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [employeeId, setEmployeeId] = useState('EMP001');
  const [password, setPassword] = useState('password123');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [forgotOpen, setForgotOpen] = useState(false);
  const [resetId, setResetId] = useState('');
  const [resetError, setResetError] = useState('');

  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  const handleSubmit = (e) => {
    e.preventDefault();
    setError('');
    if (!employeeId.trim()) {
      setError('Please enter your Employee ID.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }
    setSubmitting(true);
    const result = login(employeeId, password, rememberMe);
    setSubmitting(false);

    if (!result.ok) {
      setError(result.error);
      return;
    }

    toast.success(`Signed in as ${result.user.fullName} (${result.roleType}).`, 'Welcome back');
    navigate('/dashboard', { replace: true });
  };

  const applyDemo = (acc) => {
    setEmployeeId(acc.employeeId);
    setPassword(acc.password);
    setError('');
  };

  const handleForgotSubmit = (e) => {
    e.preventDefault();
    if (!resetId.trim()) {
      setResetError('Enter your Employee ID or corporate email.');
      return;
    }
    setResetError('');
    setForgotOpen(false);
    setResetId('');
    toast.info(
      'Demo mode: Reset instructions would be emailed. Use password123 for demo accounts.',
      'Password Reset Sent'
    );
  };

  return (
    <div className="login-shell">
      {/* Left Enterprise Brand Panel */}
      <section className="login-brand-panel" aria-label="Platform Overview">
        <div className="login-grid-bg" aria-hidden="true" />
        <div className="login-glow-orb" aria-hidden="true" />
        <div className="login-glow-orb-2" aria-hidden="true" />

        <div className="login-brand-top">
          <BrandLogo />
          <div>
            <div className="login-brand-title">SamvidTrax</div>
            <div className="login-brand-sub">Enterprise Operations Suite</div>
          </div>
        </div>

        <div className="login-hero-copy">
          <span className="login-eyebrow">
            <Sparkles size={13} />
            Unified Workforce &amp; Delivery Platform
          </span>
          <h1 className="login-headline">
            Precision control over teams, projects, and execution.
          </h1>
          <p className="login-desc">
            Empower CEO (Overall), Admin (HR), Lead (Supervisor), and Employees with tailored
            dashboards, org hierarchy, task review workflows, monthly timesheets, and multi-stage
            leave approvals — all inside one refined workspace.
          </p>

          <div className="login-stats-row">
            <div className="login-stat-box">
              <div className="login-stat-val">4 Roles</div>
              <div className="login-stat-lbl">CEO, HR, Lead, Employee</div>
            </div>
            <div className="login-stat-box">
              <div className="login-stat-val">12+ Views</div>
              <div className="login-stat-lbl">Tasks, Timesheet &amp; Leaves</div>
            </div>
            <div className="login-stat-box">
              <div className="login-stat-val">100%</div>
              <div className="login-stat-lbl">Static LocalStorage sync</div>
            </div>
          </div>
        </div>

        <div className="login-features">
          <span className="login-feature-item">
            <ShieldCheck size={16} />
            Granular Role Security
          </span>
          <span className="login-feature-item">
            <CheckCircle2 size={16} />
            Real-time KPI Analytics
          </span>
          <span className="login-feature-item">
            <Lock size={16} />
            Protected Route Access
          </span>
        </div>
      </section>

      {/* Right Sign-in Form */}
      <section className="login-form-panel">
        <div className="login-card animate-slide-up">
          <div className="login-card-header">
            <h2>Sign in to SamvidTrax</h2>
            <p>Enter your corporate Employee ID and password to access your portal.</p>
          </div>

          {error && (
            <div className="login-error-alert" role="alert">
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}

          <form className="login-form" onSubmit={handleSubmit} noValidate>
            <FormInput
              label="Employee ID"
              name="employeeId"
              value={employeeId}
              onChange={(e) => setEmployeeId(e.target.value.toUpperCase())}
              placeholder="e.g. EMP001"
              autoComplete="username"
              required
            />

            <div className="form-group">
              <label className="form-label" htmlFor="login-password">
                Password <span className="form-required">*</span>
              </label>
              <div className="password-wrap">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  className="form-control"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <div className="login-row-between">
              <label className="checkbox-wrap">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                />
                Remember me
              </label>
              <button
                type="button"
                className="login-forgot-btn"
                onClick={() => setForgotOpen(true)}
              >
                Forgot password?
              </button>
            </div>

            <button
              type="submit"
              className="btn btn-primary btn-lg w-full"
              disabled={submitting}
            >
              {submitting ? 'Signing in...' : 'Sign In to Workspace'}
              <ArrowRight size={17} />
            </button>
          </form>

          <div className="demo-box">
            <div className="demo-box-title">
              <span>Quick Demo Sign-In</span>
              <span style={{ fontWeight: 500, textTransform: 'none', letterSpacing: 0 }}>
                Pass: <code>password123</code>
              </span>
            </div>
            <div className="demo-grid">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.employeeId}
                  type="button"
                  className={`demo-pill ${employeeId === acc.employeeId ? 'active' : ''}`}
                  onClick={() => applyDemo(acc)}
                >
                  <span className="demo-pill-role">
                    {acc.label} <span style={{ fontWeight: 500, color: '#64748B' }}>({acc.displayDesignation})</span>
                  </span>
                  <span className="demo-pill-id">{acc.employeeId}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Forgot Password Modal */}
      <Modal
        isOpen={forgotOpen}
        onClose={() => {
          setForgotOpen(false);
          setResetError('');
        }}
        title="Reset your password"
        subtitle="Enter your Employee ID to receive a simulated recovery link."
        size="sm"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setForgotOpen(false)}>
              Cancel
            </button>
            <button type="submit" form="forgot-form" className="btn btn-primary">
              Send Reset Link
            </button>
          </>
        }
      >
        <form id="forgot-form" onSubmit={handleForgotSubmit}>
          <FormInput
            label="Employee ID or Work Email"
            name="resetId"
            value={resetId}
            onChange={(e) => setResetId(e.target.value)}
            placeholder="e.g. EMP001 or name@samvidtrax.com"
            error={resetError}
            required
          />
          <p className="form-hint" style={{ marginTop: 10 }}>
            All demo accounts share the default password <strong>password123</strong> until changed
            inside Settings → Security.
          </p>
        </form>
      </Modal>
    </div>
  );
}
