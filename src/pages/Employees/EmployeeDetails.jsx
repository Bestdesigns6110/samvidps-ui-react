import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Briefcase,
  Calendar,
  CalendarClock,
  CheckSquare,
  Download,
  FileText,
  Mail,
  MapPin,
  Phone,
  Power,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { useToast } from '../../context/ToastContext';
import {
  downloadEmployeeResume,
  getEmployeeById,
  getEmployeeResumeDownloadUrl,
  updateEmployeeStatusApi,
} from '../../services/employeeApi';
import { DEFAULT_LEAVE_QUOTA } from '../../utils/constants';
import { formatDate, isOverdue } from '../../utils/formatters';
import { Avatar } from '../../components/Common/Avatar';
import { StatusBadge } from '../../components/Common/StatusBadge';
import { ProgressBar } from '../../components/Common/ProgressBar';
import { EmptyState } from '../../components/Common/EmptyState';
import { LoadingSkeleton } from '../../components/Common/LoadingSkeleton';
import { ConfirmDialog } from '../../components/Modals/ConfirmDialog';
import './Employees.css';

export function EmployeeDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const {
    employees,
    roles,
    projects,
    assignments,
    tasks,
    leaves,
    upsertEmployee,
    logActivity,
    getProjectProgress,
  } = useData();
  const { toast } = useToast();

  const [apiEmployee, setApiEmployee] = useState(null);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState('');
  const [notFound, setNotFound] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [downloadingResume, setDownloadingResume] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function fetchDetails() {
      setLoading(true);
      setApiError('');
      setNotFound(false);
      try {
        const data = await getEmployeeById(id, { signal: controller.signal });
        if (!active) return;
        setApiEmployee(data);
        upsertEmployee(data);
      } catch (err) {
        if (!active || err?.name === 'AbortError') return;
        if (err?.status === 404) {
          setNotFound(true);
          setApiEmployee(null);
        } else {
          setApiError(err?.message || 'Failed to load employee details from the server.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    fetchDetails();

    return () => {
      active = false;
      controller.abort();
    };
  }, [id, refreshKey, upsertEmployee]);

  const reloadEmployee = useCallback(() => {
    setRefreshKey((k) => k + 1);
  }, []);

  const cachedEmployee = useMemo(() => employees.find((e) => e.id === id) || null, [employees, id]);
  const employee = notFound ? null : apiEmployee || cachedEmployee;

  const roleObj = useMemo(
    () => roles.find((r) => r.id === employee?.roleId),
    [roles, employee]
  );

  const assignedProjects = useMemo(() => {
    if (!employee) return [];
    if (Array.isArray(employee.assignedProjects)) return employee.assignedProjects;
    const projIds = new Set(
      assignments
        .filter(
          (a) =>
            a.status !== 'Inactive' &&
            (a.employeeId === employee.id || a.supervisorId === employee.id)
        )
        .map((a) => a.projectId)
    );
    return projects.filter((p) => projIds.has(p.id));
  }, [employee, assignments, projects]);

  const assignedTasks = useMemo(() => {
    if (!employee) return [];
    if (Array.isArray(employee.assignedTasks)) return employee.assignedTasks;
    return tasks.filter((t) => t.assignedTo === employee.id && t.isActive !== false);
  }, [employee, tasks]);

  const leaveHistory = useMemo(() => {
    if (!employee) return [];
    if (Array.isArray(employee.leaveHistory)) return employee.leaveHistory;
    return leaves.filter((l) => l.employeeId === employee.id);
  }, [employee, leaves]);

  if (loading && !employee) {
    return (
      <div className="flex-col gap-5 animate-fade">
        <Link to="/employees" className="back-link">
          <ArrowLeft size={14} />
          Back to Employee Directory
        </Link>
        <div className="panel panel-padded">
          <LoadingSkeleton variant="table" count={5} />
        </div>
      </div>
    );
  }

  if (!employee) {
    return (
      <div className="flex-col gap-5 animate-fade">
        <Link to="/employees" className="back-link">
          <ArrowLeft size={14} />
          Back to Employee Directory
        </Link>
        {apiError && (
          <div className="emp-api-banner" role="alert">
            <div className="emp-api-banner-text">
              <AlertCircle size={16} />
              <span>{apiError}</span>
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={reloadEmployee}>
              <RefreshCw size={14} />
              Retry
            </button>
          </div>
        )}
        <div className="panel panel-padded">
          <EmptyState
            title={apiError ? 'Could not load employee' : 'Employee not found'}
            description={
              apiError
                ? 'Verify that the backend API is running and try again.'
                : `No employee record matches ID "${id}".`
            }
            action={
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => navigate('/employees')}
              >
                Back to Directory
              </button>
            }
          />
        </div>
      </div>
    );
  }

  const handleToggle = async () => {
    const nextStatus = employee.status === 'Active' ? 'Inactive' : 'Active';
    setToggling(true);
    try {
      const updated = await updateEmployeeStatusApi(employee.id, nextStatus);
      setApiEmployee((prev) => ({ ...prev, ...updated }));
      upsertEmployee(updated);
      logActivity({
        actorId: currentUser?.id,
        category: 'employee',
        title: `Marked ${employee.fullName} (${employee.id}) ${nextStatus}`,
        description: `Account status switched to ${nextStatus}`,
      });
      toast.success(`${employee.fullName} marked as ${nextStatus}.`);
      setConfirmOpen(false);
    } catch (err) {
      toast.error(err?.message || 'Failed to update employee status.');
    } finally {
      setToggling(false);
    }
  };

  const resumeDownloadUrl = getEmployeeResumeDownloadUrl(employee);

  const handleResumeDownload = async (e) => {
    e.preventDefault();
    if (!resumeDownloadUrl || downloadingResume) return;
    setDownloadingResume(true);
    try {
      const { blob, filename } = await downloadEmployeeResume(employee);
      const objectUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => window.URL.revokeObjectURL(objectUrl), 1000);
    } catch (err) {
      toast.error(err?.message || 'Failed to download resume.');
    } finally {
      setDownloadingResume(false);
    }
  };

  const heroRoleText =
    [employee.designation || employee.jobTitle, employee.department].filter(Boolean).join(' • ') ||
    '—';

  return (
    <div className="flex-col gap-5 animate-fade">
      <Link to="/employees" className="back-link">
        <ArrowLeft size={14} />
        Back to Employee Directory
      </Link>

      {apiError && (
        <div className="emp-api-banner" role="alert">
          <div className="emp-api-banner-text">
            <AlertCircle size={16} />
            <span>{apiError}</span>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={reloadEmployee}>
            <RefreshCw size={14} />
            Retry
          </button>
        </div>
      )}

      {/* Hero Profile Header */}
      <div className="detail-hero">
        <div className="detail-hero-main">
          <Avatar name={employee.fullName} src={employee.profileImage} size="xl" />
          <div className="detail-hero-info">
            <div className="detail-hero-title">
              <h2>{employee.fullName}</h2>
              <span className="mono-id">{employee.id}</span>
              <StatusBadge status={employee.status} />
            </div>
            <div className="detail-hero-meta">
              <span className="detail-hero-meta-item">
                <Briefcase size={15} />
                {heroRoleText}
              </span>
              <span className="detail-hero-meta-item">
                <MapPin size={15} />
                {employee.location || 'India'}
              </span>
              <span className="detail-hero-meta-item">
                <Calendar size={15} />
                Joined {formatDate(employee.joiningDate)}
              </span>
            </div>
          </div>
        </div>

        <div className="page-header-actions">
          <button
            type="button"
            className={`btn ${employee.status === 'Active' ? 'btn-danger-outline' : 'btn-success-outline'}`}
            disabled={employee.id === currentUser?.id}
            onClick={() => setConfirmOpen(true)}
          >
            <Power size={16} />
            {employee.status === 'Active' ? 'Deactivate Account' : 'Activate Account'}
          </button>
        </div>
      </div>

      {/* Personal & Professional Information */}
      <div className="emp-section-grid">
        <div className="panel">
          <div className="panel-header">
            <h3 className="panel-title">Personal Information</h3>
          </div>
          <div className="panel-body">
            <div className="meta-grid">
              <div className="meta-item">
                <span className="meta-label">Full Name</span>
                <span className="meta-value">{employee.fullName}</span>
              </div>
              <div className="meta-item">
                <span className="meta-label">Email Address</span>
                <span className="meta-value flex items-center gap-2">
                  <Mail size={13} className="text-muted" />
                  {employee.email}
                </span>
              </div>
              <div className="meta-item">
                <span className="meta-label">Mobile Number</span>
                <span className="meta-value flex items-center gap-2">
                  <Phone size={13} className="text-muted" />
                  {employee.mobile}
                </span>
              </div>
              <div className="meta-item">
                <span className="meta-label">Base Location</span>
                <span className="meta-value">{employee.location || 'Bengaluru, IN'}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="panel">
          <div className="panel-header">
            <h3 className="panel-title">Professional Information</h3>
          </div>
          <div className="panel-body">
            <div className="meta-grid">
              <div className="meta-item">
                <span className="meta-label">Employee ID</span>
                <span className="meta-value">
                  <span className="mono-id">{employee.id}</span>
                </span>
              </div>
              {/* <div className="meta-item">
                <span className="meta-label">Designation</span>
                <span className="meta-value">{employee.designation || employee.jobTitle || '—'}</span>
              </div> */}
              <div className="meta-item">
                <span className="meta-label">Department</span>
                <span className="meta-value">{employee.department}</span>
              </div>
              <div className="meta-item">
                <span className="meta-label">Assigned Role</span>
                <span className="meta-value">
                  <StatusBadge status={roleObj?.name || employee.roleType} tone="navy" showDot={false} />
                </span>
              </div>
              <div className="meta-item">
                <span className="meta-label">Joining Date</span>
                <span className="meta-value">{formatDate(employee.joiningDate)}</span>
              </div>
              <div className="meta-item">
                <span className="meta-label">Account Status</span>
                <span className="meta-value">
                  <StatusBadge status={employee.status} />
                </span>
              </div>
              <div className="meta-item">
                <span className="meta-label">Qualification</span>
                <span className="meta-value">{employee.qualification || '—'}</span>
              </div>
              <div className="meta-item">
                <span className="meta-label">Experience</span>
                <span className="meta-value">{employee.experience || '—'}</span>
              </div>
              <div className="meta-item">
                <span className="meta-label">Reporting Lead / Manager</span>
                <span className="meta-value">
                  {employee.reportingManagerId
                    ? employees.find((e) => e.id === employee.reportingManagerId)?.fullName ||
                    employee.reportingManagerId
                    : 'Top Level (CEO)'}
                </span>
              </div>
              <div className="meta-item">
                <span className="meta-label">CV / Resume</span>
                {resumeDownloadUrl ? (
                  <a
                    href={resumeDownloadUrl}
                    download={employee.resumeName || undefined}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-secondary btn-sm"
                    style={{
                      width: 'fit-content',
                      pointerEvents: downloadingResume ? 'none' : undefined,
                      opacity: downloadingResume ? 0.65 : undefined,
                    }}
                    aria-disabled={downloadingResume}
                    onClick={handleResumeDownload}
                  >
                    <FileText size={14} />
                    {downloadingResume ? 'Downloading...' : employee.resumeName || 'Download Resume'}
                    <Download size={13} />
                  </a>
                ) : (
                  <span className="meta-value text-muted">Not uploaded</span>
                )}
              </div>
            </div>
            {(employee.skills || []).length > 0 && (
              <div style={{ marginTop: 18 }}>
                <span className="meta-label" style={{ display: 'block', marginBottom: 8 }}>
                  Skills &amp; Competencies
                </span>
                <div className="skill-tags">
                  {employee.skills.map((sk) => (
                    <span key={sk} className="skill-tag">
                      {sk}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Leave Balance Overview */}
      <div className="panel">
        <div className="panel-header">
          <h3 className="panel-title">Annual Leave Balances</h3>
        </div>
        <div className="panel-body">
          <div className="emp-leave-summary">
            {Object.entries(DEFAULT_LEAVE_QUOTA).map(([type, quota]) => {
              const rem = employee.leaveBalance?.[type] ?? quota;
              return (
                <div key={type} className="balance-card">
                  <div className="balance-card-head">
                    <span className="balance-card-type">{type}</span>
                    <CalendarClock size={16} className="text-primary" />
                  </div>
                  <div className="balance-card-figures">
                    <span className="balance-remaining">{rem}</span>
                    <span className="balance-total">/ {quota} days remaining</span>
                  </div>
                  <ProgressBar value={(rem / quota) * 100} size="sm" showLabel={false} />
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Assigned Projects */}
      <div className="panel">
        <div className="panel-header">
          <h3 className="panel-title">Assigned Projects ({assignedProjects.length})</h3>
        </div>
        {assignedProjects.length === 0 ? (
          <EmptyState
            icon={Briefcase}
            title="No assigned projects"
            description="Assign this member via the Project Assignments module."
          />
        ) : (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Project ID</th>
                  <th>Project Name</th>
                  <th>Client</th>
                  <th>Deadline</th>
                  <th>Progress</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {assignedProjects.map((proj) => (
                  <tr
                    key={proj.id}
                    style={{ cursor: 'pointer' }}
                    onClick={() => navigate(`/projects/${proj.id}`)}
                  >
                    <td>
                      <span className="mono-id">{proj.id}</span>
                    </td>
                    <td className="font-semibold">{proj.name}</td>
                    <td>{proj.clientName}</td>
                    <td>{formatDate(proj.endDate)}</td>
                    <td style={{ minWidth: 140 }}>
                      <ProgressBar value={proj.progress ?? getProjectProgress(proj.id)} size="sm" />
                    </td>
                    <td>
                      <StatusBadge status={proj.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Assigned Tasks & Leave History */}
      <div className="emp-section-grid">
        <div className="panel">
          <div className="panel-header">
            <h3 className="panel-title">Assigned Tasks ({assignedTasks.length})</h3>
          </div>
          {assignedTasks.length === 0 ? (
            <EmptyState
              icon={CheckSquare}
              title="No tasks assigned"
              description="No active task items are linked to this profile."
            />
          ) : (
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Task</th>
                    <th>Due Date</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {assignedTasks.map((t) => (
                    <tr key={t.id} className={isOverdue(t.dueDate, t.status) ? 'row-overdue' : undefined}>
                      <td>
                        <div className="font-semibold">{t.title}</div>
                        <span className="mono-id">{t.id}</span>
                      </td>
                      <td>{formatDate(t.dueDate)}</td>
                      <td>
                        <StatusBadge status={t.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="panel">
          <div className="panel-header">
            <h3 className="panel-title">Leave History ({leaveHistory.length})</h3>
          </div>
          {leaveHistory.length === 0 ? (
            <EmptyState
              icon={CalendarClock}
              title="No leave records"
              description="This employee has not submitted any leave applications."
            />
          ) : (
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Leave Type</th>
                    <th>Period</th>
                    <th>Days</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {leaveHistory.map((l) => (
                    <tr key={l.id}>
                      <td>
                        <div className="font-semibold">{l.leaveType}</div>
                        <span className="mono-id">{l.id}</span>
                      </td>
                      <td>
                        {formatDate(l.fromDate)} – {formatDate(l.toDate)}
                      </td>
                      <td className="tabular-nums">{l.days}</td>
                      <td>
                        <StatusBadge status={l.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        isOpen={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={handleToggle}
        loading={toggling}
        tone={employee.status === 'Active' ? 'danger' : 'success'}
        title={employee.status === 'Active' ? 'Deactivate Account?' : 'Activate Account?'}
        message={`Mark ${employee.fullName} (${employee.id}) as ${employee.status === 'Active' ? 'Inactive' : 'Active'
          }?`}
        confirmLabel={employee.status === 'Active' ? 'Deactivate' : 'Activate'}
      />
    </div>
  );
}
