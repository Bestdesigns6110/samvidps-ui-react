import React, { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  Crown,
  Eye,
  EyeOff,
  Lock,
  LogIn,
  ShieldCheck,
  User,
  Users,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { DEMO_ACCOUNTS } from '../../utils/constants';
import { Modal } from '../../components/Modals/Modal';
import { FormInput } from '../../components/Forms/FormControls';
import samvidLogo from '../../assets/samvid-logo.png';
import tax from '../../assets/trax.png';
import './Login.css';

const DEMO_ICONS = {
  ceo: Crown,
  admin: ShieldCheck,
  lead: Users,
  employee: User,
};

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
    <div className="login-stage">
      {/* Decorative Abstract Background Shapes */}
      <div className="login-bg-wave login-bg-wave-1" aria-hidden="true" />
      <div className="login-bg-wave login-bg-wave-2" aria-hidden="true" />
      <div className="login-ring-group login-ring-tl" aria-hidden="true">
        <span className="login-ring-solid" />
        <span className="login-ring-mid" />
        <span className="login-ring-outer" />
      </div>
      <div className="login-ring-group login-ring-br" aria-hidden="true">
        <span className="login-ring-solid" />
        <span className="login-ring-mid" />
        <span className="login-ring-outer" />
      </div>
      <div className="login-dot-grid login-dots-tr" aria-hidden="true" />
      <div className="login-dot-grid login-dots-bl" aria-hidden="true" />

      <div className="login-center-wrap">
        {/* Top Centered Brand Identity */}
        <header className="login-brand-header">
          <img src={samvidLogo} alt="Samvid" className="login-brand-logo-img" />
          <div className="login-brand-tagline">
            <span className="login-tagline-line" aria-hidden="true" />
            <span>Enterprise Operations Suite</span>
            <span className="login-tagline-line" aria-hidden="true" />
          </div>
        </header>

        {/* Centered Elevated Login Card */}
        <main className="login-card-v2 animate-slide-up">
          <div className="login-card-corner" aria-hidden="true" />

          {/* Card Header with Shield Orbit Emblem */}
          <div className="login-card-top">
            <div className="login-shield-emblem" aria-hidden="true">
              <span className="login-orbit login-orbit-1" />
              <span className="login-orbit login-orbit-2" />
              <div className="login-shield-inner">
                <ShieldCheck size={34} strokeWidth={1.7} />
                <Lock size={13} className="login-shield-lock" strokeWidth={2.4} />
              </div>
            </div>

            <div className="login-header-divider" aria-hidden="true" />

            <div className="login-card-heading">
              <h2>
                Sign in to{' '}
                <span>
                  <img src={tax} alt="SamvidTrax" className="login-inline-logo" />
                </span>
              </h2>
              <p>Enter your corporate Employee ID and password to access your portal.</p>
            </div>
          </div>

          {error && (
            <div className="login-error-alert" role="alert">
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}

          {/* Sign-In Form */}
          <form className="login-form-v2" onSubmit={handleSubmit} noValidate>
            <div className="login-field">
              <label className="login-field-label" htmlFor="login-employee-id">
                Employee ID <span className="form-required">*</span>
              </label>
              <div className="login-input-wrap">
                <User size={17} className="login-input-icon" aria-hidden="true" />
                <input
                  id="login-employee-id"
                  type="text"
                  className="login-input"
                  value={employeeId}
                  onChange={(e) => setEmployeeId(e.target.value.toUpperCase())}
                  placeholder="EMP001"
                  autoComplete="username"
                  required
                />
              </div>
            </div>

            <div className="login-field">
              <label className="login-field-label" htmlFor="login-password">
                Password <span className="form-required">*</span>
              </label>
              <div className="login-input-wrap">
                <Lock size={17} className="login-input-icon" aria-hidden="true" />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  className="login-input has-trailing"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  className="login-eye-btn"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </div>

            <div className="login-options-row">
              <label className="login-remember">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                />
                <span>Remember me</span>
              </label>
              <button
                type="button"
                className="login-forgot-link"
                onClick={() => setForgotOpen(true)}
              >
                Forgot password?
              </button>
            </div>

            <button type="submit" className="login-submit-btn" disabled={submitting}>
              <span>{submitting ? 'Signing in...' : 'Sign In to Workspace'}</span>
              {/* <ArrowRight size={18} /> */}
              <LogIn size={18} />
            </button>
          </form>

          {/* Quick Demo Sign-In Section */}
          <div className="login-demo-section">
            <div className="login-demo-heading">
              <span className="login-demo-line" aria-hidden="true" />
              <span>Quick Demo Sign-In</span>
              <span className="login-demo-line" aria-hidden="true" />
            </div>

            <div className="login-demo-grid">
              {DEMO_ACCOUNTS.map((acc) => {
                const IconComp = DEMO_ICONS[acc.roleType] || User;
                const isActive = employeeId === acc.employeeId;
                return (
                  <button
                    key={acc.employeeId}
                    type="button"
                    className={`login-demo-card ${isActive ? 'active' : ''}`}
                    onClick={() => applyDemo(acc)}
                  >
                    <span className="login-demo-icon">
                      <IconComp size={20} strokeWidth={2} />
                    </span>
                    <span className="login-demo-text">
                      <span className="login-demo-role">
                        {acc.label} <span className="login-demo-desig">({acc.displayDesignation})</span>
                      </span>
                      <span className="login-demo-id">{acc.employeeId}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Bottom Trust Indicators */}
          {/* <footer className="login-trust-bar">
            <span className="login-trust-item">
              <ShieldCheck size={15} />
              Granular Role Security
            </span>
            <span className="login-trust-sep" aria-hidden="true" />
            <span className="login-trust-item">
              <BarChart3 size={15} />
              Real-time KPI Analytics
            </span>
            <span className="login-trust-sep" aria-hidden="true" />
            <span className="login-trust-item">
              <Lock size={15} />
              Protected Route Access
            </span>
          </footer> */}
        </main>
      </div>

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
