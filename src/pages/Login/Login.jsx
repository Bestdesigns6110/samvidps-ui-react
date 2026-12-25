import React, { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Eye,
  EyeOff,
  Lock,
  LogIn,
  ShieldCheck,
  User,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { forgotPasswordApi } from '../../services/authApi';
import { Modal } from '../../components/Modals/Modal';
import { FormInput } from '../../components/Forms/FormControls';
import samvidLogo from '../../assets/samvid-logo.png';
import tax from '../../assets/trax.png';
import './Login.css';

export function Login() {
  const { isAuthenticated, login } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [employeeId, setEmployeeId] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [forgotOpen, setForgotOpen] = useState(false);
  const [resetId, setResetId] = useState('');
  const [resetError, setResetError] = useState('');
  const [resetSubmitting, setResetSubmitting] = useState(false);

  const redirectTo = location.state?.from?.pathname || '/dashboard';

  if (isAuthenticated) {
    return <Navigate to={redirectTo} replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    const trimmedId = employeeId.trim();
    if (!trimmedId) {
      setError('Please enter your Employee ID.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await login(trimmedId, password, rememberMe);
      if (!result.ok) {
        setError(result.error);
        return;
      }

      toast.success(
        `Signed in as ${result.user.fullName} (${result.roleType}).`,
        'Welcome back'
      );
      navigate(redirectTo, { replace: true });
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotSubmit = async (e) => {
    e.preventDefault();
    const identifier = resetId.trim();
    if (!identifier) {
      setResetError('Enter your Employee ID or corporate email.');
      return;
    }
    setResetError('');
    setResetSubmitting(true);
    try {
      const res = await forgotPasswordApi({ identifier });
      setForgotOpen(false);
      setResetId('');
      toast.success(
        res?.message || 'If an account matches, password reset instructions have been sent.',
        'Password Reset Requested'
      );
    } catch (err) {
      setResetError(err?.message || 'Failed to send password reset request.');
    } finally {
      setResetSubmitting(false);
    }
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
              <p>Enter your corporate Employee ID or email and password to access your portal.</p>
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
                  onChange={(e) => setEmployeeId(e.target.value)}
                  placeholder="e.g. EMP001 or name@samvidtrax.com"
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
              <LogIn size={18} />
            </button>
          </form>
        </main>
      </div>

      {/* Forgot Password Modal */}
      <Modal
        isOpen={forgotOpen}
        onClose={() => {
          if (!resetSubmitting) {
            setForgotOpen(false);
            setResetError('');
          }
        }}
        title="Reset your password"
        subtitle="Enter your Employee ID to request a password reset."
        size="sm"
        footer={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                setForgotOpen(false);
                setResetError('');
              }}
              disabled={resetSubmitting}
            >
              Cancel
            </button>
            <button
              type="submit"
              form="forgot-form"
              className="btn btn-primary"
              disabled={resetSubmitting}
            >
              {resetSubmitting ? 'Sending...' : 'Send Reset Link'}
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
            If an active account matches your details, reset instructions will be sent to your
            registered work email.
          </p>
        </form>
      </Modal>
    </div>
  );
}
