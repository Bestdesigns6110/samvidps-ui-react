import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Database,
  Download,
  Lock,
  RotateCcw,
  Save,
  Sliders,
  User,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { useToast } from '../../context/ToastContext';
import { exportJsonBackup } from '../../utils/csvExport';
import { isValidEmail, isValidPhone } from '../../utils/validators';
import { Avatar } from '../../components/Common/Avatar';
import { StatusBadge } from '../../components/Common/StatusBadge';
import { ConfirmDialog } from '../../components/Modals/ConfirmDialog';
import {
  FileUpload,
  FormInput,
  ToggleSwitch,
} from '../../components/Forms/FormControls';
import './Settings.css';

export function Settings() {
  const { currentUser, currentRole, roleType, changePassword } = useAuth();
  const {
    roles,
    employees,
    projects,
    assignments,
    tasks,
    leaves,
    activities,
    preferences,
    updateEmployee,
    updatePreferences,
    resetDemoData,
  } = useData();
  const { toast } = useToast();
  const [searchParams] = useSearchParams();

  const [tab, setTab] = useState(searchParams.get('tab') || 'profile');
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);

  // Profile form state
  const [profile, setProfile] = useState({
    fullName: currentUser?.fullName || '',
    email: currentUser?.email || '',
    mobile: currentUser?.mobile || '',
    location: currentUser?.location || '',
    profileImage: currentUser?.profileImage || '',
    profileImageName: currentUser?.profileImage ? 'current-avatar' : '',
  });
  const [profileErrors, setProfileErrors] = useState({});

  // Password form state
  const [pwForm, setPwForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [pwError, setPwError] = useState('');
  const [pwSaving, setPwSaving] = useState(false);

  useEffect(() => {
    if (currentUser) {
      setProfile({
        fullName: currentUser.fullName,
        email: currentUser.email,
        mobile: currentUser.mobile,
        location: currentUser.location || '',
        profileImage: currentUser.profileImage || '',
        profileImageName: currentUser.profileImage ? 'current-avatar' : '',
      });
    }
  }, [currentUser]);

  useEffect(() => {
    const t = searchParams.get('tab');
    if (t) setTab(t);
  }, [searchParams]);

  const handleProfileSave = (e) => {
    e.preventDefault();
    const errs = {};
    if (!profile.fullName.trim()) errs.fullName = 'Full name is required.';
    if (!isValidEmail(profile.email)) errs.email = 'Enter a valid email address.';
    if (!isValidPhone(profile.mobile)) errs.mobile = 'Enter a valid phone number.';
    if (Object.keys(errs).length > 0) {
      setProfileErrors(errs);
      return;
    }
    setProfileErrors({});
    updateEmployee(
      currentUser.id,
      {
        fullName: profile.fullName.trim(),
        email: profile.email.trim(),
        mobile: profile.mobile.trim(),
        location: profile.location.trim(),
        profileImage: profile.profileImage,
      },
      currentUser.id
    );
    toast.success('Your profile settings have been saved.');
  };

  const handlePasswordSave = async (e) => {
    e.preventDefault();
    setPwError('');
    if (!pwForm.currentPassword) {
      setPwError('Enter your current password.');
      return;
    }
    if (pwForm.newPassword.length < 6) {
      setPwError('New password must be at least 6 characters.');
      return;
    }
    if (pwForm.newPassword !== pwForm.confirmPassword) {
      setPwError('New password and confirmation do not match.');
      return;
    }
    setPwSaving(true);
    try {
      const res = await changePassword(pwForm.currentPassword, pwForm.newPassword);
      if (!res.ok) {
        setPwError(res.error);
        return;
      }
      setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      toast.success('Password updated successfully for this account.');
    } finally {
      setPwSaving(false);
    }
  };

  const handleBackup = () => {
    exportJsonBackup('samvidtrax-workspace-backup.json', {
      exportedAt: new Date().toISOString(),
      roles,
      employees,
      projects,
      assignments,
      tasks,
      leaves,
      activities,
      preferences,
    });
    toast.success('Workspace snapshot exported as JSON.');
  };

  const handleResetDemo = () => {
    resetDemoData();
    setResetConfirmOpen(false);
    toast.info('All demo records and preferences have been restored to factory defaults.');
  };

  const navItems = [
    { key: 'profile', label: 'My Profile', icon: User },
    { key: 'security', label: 'Security & Password', icon: Lock },
    { key: 'preferences', label: 'Workspace Preferences', icon: Sliders },
    { key: 'data', label: 'Data Management', icon: Database },
  ];

  return (
    <div className="flex-col gap-5 animate-fade">
      <div className="page-header">
        <div className="page-header-left">
          <h1 className="page-title">Settings</h1>
          <p className="page-subtitle">
            Manage your account profile, security credentials, interface density, and LocalStorage
            demo data.
          </p>
        </div>
      </div>

      <div className="settings-layout">
        <nav className="settings-nav" aria-label="Settings sections">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.key}
                type="button"
                className={`settings-nav-btn ${tab === item.key ? 'active' : ''}`}
                onClick={() => setTab(item.key)}
              >
                <Icon size={17} />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="panel">
          {tab === 'profile' && (
            <>
              <div className="panel-header">
                <div>
                  <h3 className="panel-title">Personal Profile</h3>
                  <p className="panel-subtitle">Update your contact details and display avatar</p>
                </div>
                <StatusBadge status={currentRole?.name || roleType} tone="navy" />
              </div>
              <form onSubmit={handleProfileSave} className="panel-body flex-col gap-5">
                <div className="emp-profile-upload">
                  <Avatar name={profile.fullName} src={profile.profileImage} size="xl" />
                  <div style={{ flex: 1, minWidth: 220 }}>
                    <FileUpload
                      label="Display Avatar"
                      accept=".png,.jpg,.jpeg,.webp"
                      hint="PNG or JPG square image"
                      fileName={profile.profileImageName}
                      readAsDataUrl
                      onFileSelect={({ name, dataUrl }) =>
                        setProfile((prev) => ({
                          ...prev,
                          profileImage: dataUrl,
                          profileImageName: name,
                        }))
                      }
                      onClear={() =>
                        setProfile((prev) => ({
                          ...prev,
                          profileImage: '',
                          profileImageName: '',
                        }))
                      }
                    />
                  </div>
                </div>

                <div className="form-grid">
                  <FormInput
                    label="Employee ID"
                    name="empId"
                    value={currentUser?.id || ''}
                    disabled
                    readOnly
                  />
                  <FormInput
                    label="Department"
                    name="dept"
                    value={currentUser?.department || ''}
                    disabled
                    readOnly
                  />
                  <FormInput
                    label="Full Name"
                    name="fullName"
                    value={profile.fullName}
                    onChange={(e) => setProfile({ ...profile, fullName: e.target.value })}
                    error={profileErrors.fullName}
                    required
                  />
                  <FormInput
                    label="Designation"
                    name="designation"
                    value={currentUser?.designation || ''}
                    disabled
                    readOnly
                    hint="Managed by Operations Manager"
                  />
                  <FormInput
                    label="Email Address"
                    name="email"
                    type="email"
                    value={profile.email}
                    onChange={(e) => setProfile({ ...profile, email: e.target.value })}
                    error={profileErrors.email}
                    required
                  />
                  <FormInput
                    label="Mobile Number"
                    name="mobile"
                    value={profile.mobile}
                    onChange={(e) => setProfile({ ...profile, mobile: e.target.value })}
                    error={profileErrors.mobile}
                    required
                  />
                  <FormInput
                    label="Base Location"
                    name="location"
                    value={profile.location}
                    onChange={(e) => setProfile({ ...profile, location: e.target.value })}
                    fullWidth
                  />
                </div>

                <div className="flex justify-end">
                  <button type="submit" className="btn btn-primary">
                    <Save size={16} />
                    Save Profile
                  </button>
                </div>
              </form>
            </>
          )}

          {tab === 'security' && (
            <>
              <div className="panel-header">
                <div>
                  <h3 className="panel-title">Security &amp; Password</h3>
                  <p className="panel-subtitle">
                    Update your simulated sign-in password stored locally in this browser
                  </p>
                </div>
              </div>
              <form onSubmit={handlePasswordSave} className="panel-body flex-col gap-4" style={{ maxWidth: 480 }}>
                {pwError && (
                  <div className="login-error-alert" role="alert">
                    {pwError}
                  </div>
                )}
                <FormInput
                  label="Current Password"
                  name="currentPassword"
                  type="password"
                  value={pwForm.currentPassword}
                  onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })}
                  placeholder="Enter your current password"
                  required
                />
                <FormInput
                  label="New Password"
                  name="newPassword"
                  type="password"
                  value={pwForm.newPassword}
                  onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
                  placeholder="Minimum 6 characters"
                  required
                />
                <FormInput
                  label="Confirm New Password"
                  name="confirmPassword"
                  type="password"
                  value={pwForm.confirmPassword}
                  onChange={(e) => setPwForm({ ...pwForm, confirmPassword: e.target.value })}
                  placeholder="Re-enter new password"
                  required
                />
                <div>
                  <button type="submit" className="btn btn-primary" disabled={pwSaving}>
                    <Lock size={16} />
                    {pwSaving ? 'Updating...' : 'Update Password'}
                  </button>
                </div>
              </form>
            </>
          )}

          {tab === 'preferences' && (
            <>
              <div className="panel-header">
                <div>
                  <h3 className="panel-title">Workspace Preferences</h3>
                  <p className="panel-subtitle">Personalize display density and notification alerts</p>
                </div>
              </div>
              <div className="panel-body">
                <div style={{ marginBottom: 18 }}>
                  <span className="form-label">Interface Density</span>
                  <div className="density-cards">
                    <button
                      type="button"
                      className={`density-card ${preferences.density === 'comfortable' ? 'active' : ''}`}
                      onClick={() => {
                        updatePreferences({ density: 'comfortable' });
                        toast.success('Switched to Comfortable layout density.');
                      }}
                    >
                      <div className="font-semibold" style={{ fontSize: 13 }}>
                        Comfortable
                      </div>
                      <div className="person-cell-sub">Spacious enterprise rhythm</div>
                    </button>
                    <button
                      type="button"
                      className={`density-card ${preferences.density === 'compact' ? 'active' : ''}`}
                      onClick={() => {
                        updatePreferences({ density: 'compact' });
                        toast.success('Switched to Compact layout density.');
                      }}
                    >
                      <div className="font-semibold" style={{ fontSize: 13 }}>
                        Compact
                      </div>
                      <div className="person-cell-sub">Tighter vertical spacing</div>
                    </button>
                  </div>
                </div>

                <div>
                  <div className="settings-pref-row">
                    <div>
                      <div className="settings-pref-title">Email Operations Alerts</div>
                      <div className="settings-pref-desc">
                        Receive notifications on project assignments and status transitions.
                      </div>
                    </div>
                    <ToggleSwitch
                      id="pref-email"
                      checked={preferences.emailAlerts}
                      onChange={(val) => updatePreferences({ emailAlerts: val })}
                    />
                  </div>
                  <div className="settings-pref-row">
                    <div>
                      <div className="settings-pref-title">Leave Request Digest</div>
                      <div className="settings-pref-desc">
                        Highlight pending leave requests inside workspace notification bell.
                      </div>
                    </div>
                    <ToggleSwitch
                      id="pref-leave"
                      checked={preferences.leaveDigest}
                      onChange={(val) => updatePreferences({ leaveDigest: val })}
                    />
                  </div>
                  <div className="settings-pref-row">
                    <div>
                      <div className="settings-pref-title">Task Deadline Reminders</div>
                      <div className="settings-pref-desc">
                        Surface overdue and upcoming task warnings on dashboard cards.
                      </div>
                    </div>
                    <ToggleSwitch
                      id="pref-task"
                      checked={preferences.taskReminders}
                      onChange={(val) => updatePreferences({ taskReminders: val })}
                    />
                  </div>
                  <div className="settings-pref-row">
                    <div>
                      <div className="settings-pref-title">Weekly Analytics Summary</div>
                      <div className="settings-pref-desc">
                        Simulate weekly CSV KPI digest scheduling (demo toggle).
                      </div>
                    </div>
                    <ToggleSwitch
                      id="pref-weekly"
                      checked={preferences.weeklySummary}
                      onChange={(val) => updatePreferences({ weeklySummary: val })}
                    />
                  </div>
                </div>
              </div>
            </>
          )}

          {tab === 'data' && (
            <>
              <div className="panel-header">
                <div>
                  <h3 className="panel-title">LocalStorage Data Management</h3>
                  <p className="panel-subtitle">
                    Export a complete JSON snapshot or reset all demo collections to factory state
                  </p>
                </div>
              </div>
              <div className="panel-body flex-col gap-4">
                <div className="meta-grid">
                  <div className="panel panel-padded">
                    <span className="meta-label">Roles</span>
                    <div className="stat-card-value" style={{ marginTop: 4 }}>{roles.length}</div>
                  </div>
                  <div className="panel panel-padded">
                    <span className="meta-label">Employees</span>
                    <div className="stat-card-value" style={{ marginTop: 4 }}>{employees.length}</div>
                  </div>
                  <div className="panel panel-padded">
                    <span className="meta-label">Projects / Tasks</span>
                    <div className="stat-card-value" style={{ marginTop: 4 }}>
                      {projects.length} / {tasks.length}
                    </div>
                  </div>
                  <div className="panel panel-padded">
                    <span className="meta-label">Assignments / Leaves</span>
                    <div className="stat-card-value" style={{ marginTop: 4 }}>
                      {assignments.length} / {leaves.length}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3 flex-wrap">
                  <button type="button" className="btn btn-secondary" onClick={handleBackup}>
                    <Download size={16} />
                    Export Workspace Backup (JSON)
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger-outline"
                    onClick={() => setResetConfirmOpen(true)}
                  >
                    <RotateCcw size={16} />
                    Reset Demo Data
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      <ConfirmDialog
        isOpen={resetConfirmOpen}
        onClose={() => setResetConfirmOpen(false)}
        onConfirm={handleResetDemo}
        tone="danger"
        title="Reset All Demo Data?"
        message="This will restore roles, employees, projects, assignments, tasks, leaves, and notifications back to the original static JSON dataset."
        confirmLabel="Yes, Reset Workspace"
      />
    </div>
  );
}
