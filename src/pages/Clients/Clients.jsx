import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Building2,
  Edit3,
  Eye,
  Globe,
  Mail,
  Phone,
  Plus,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { useToast } from '../../context/ToastContext';
import { createClientApi, listClients, updateClientApi } from '../../services/clientApi';
import { COUNTRIES, COUNTRY_DIAL_CODES } from '../../utils/constants';
import { isValidEmail, isValidPhone } from '../../utils/validators';
import { StatCard } from '../../components/Cards/StatCard';
import { DataTable } from '../../components/Tables/DataTable';
import { SearchBar } from '../../components/Tables/SearchBar';
import { FilterDropdown } from '../../components/Tables/FilterDropdown';
import { Pagination } from '../../components/Tables/Pagination';
import { Avatar } from '../../components/Common/Avatar';
import { LoadingSkeleton } from '../../components/Common/LoadingSkeleton';
import { Modal } from '../../components/Modals/Modal';
import { FormInput, FormTextarea, SearchableSelect } from '../../components/Forms/FormControls';
import './Clients.css';

const EMPTY_FORM = {
  client_name: '',
  dialCode: '+91',
  contact_number: '',
  email: '',
  address: '',
  country: '',
  remarks: '',
};

const UNIQUE_DIAL_CODES = Array.from(
  new Map(COUNTRY_DIAL_CODES.map((item) => [item.code, item])).values()
);

function parsePhoneWithDialCode(rawPhone = '') {
  const trimmed = String(rawPhone || '').trim();
  if (!trimmed) return { dialCode: '+91', localNumber: '' };
  if (trimmed.startsWith('+')) {
    const sorted = [...UNIQUE_DIAL_CODES].sort((a, b) => b.code.length - a.code.length);
    const match = sorted.find(
      (item) => trimmed === item.code || trimmed.startsWith(`${item.code} `) || trimmed.startsWith(`${item.code}-`)
    );
    if (match) {
      return {
        dialCode: match.code,
        localNumber: trimmed.slice(match.code.length).replace(/^[\s-]+/, '').trim(),
      };
    }
  }
  return { dialCode: '+91', localNumber: trimmed };
}

export function Clients() {
  const { currentUser } = useAuth();
  const { logActivity } = useData();
  const { toast } = useToast();

  const [rows, setRows] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [apiStats, setApiStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [countryFilter, setCountryFilter] = useState('');
  const [sortConfig, setSortConfig] = useState({ key: 'client_name', direction: 'asc' });
  const [page, setPage] = useState(1);
  const pageSize = 7;

  const [modalOpen, setModalOpen] = useState(false);
  const [editingClient, setEditingClient] = useState(null);
  const [viewingClient, setViewingClient] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [modalError, setModalError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function fetchClients() {
      setLoading(true);
      setApiError('');
      try {
        const result = await listClients(
          {
            search: debouncedSearch,
            country: countryFilter,
            sortBy: sortConfig.key,
            sortOrder: sortConfig.direction,
            page,
            pageSize,
          },
          { signal: controller.signal }
        );
        if (!active) return;
        setRows(result.items);
        setTotalCount(result.total);
        setApiStats(result.stats);
      } catch (err) {
        if (!active || err?.name === 'AbortError') return;
        setApiError(err?.message || 'Failed to load clients from the server.');
      } finally {
        if (active) setLoading(false);
      }
    }

    fetchClients();

    return () => {
      active = false;
      controller.abort();
    };
  }, [
    debouncedSearch,
    countryFilter,
    sortConfig.key,
    sortConfig.direction,
    page,
    pageSize,
    refreshKey,
  ]);

  const reloadClients = useCallback(() => {
    setRefreshKey((k) => k + 1);
  }, []);

  const countryOptions = useMemo(() => {
    const set = new Set(rows.map((r) => String(r.country || '').trim()).filter(Boolean));
    if (countryFilter) set.add(countryFilter);
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [rows, countryFilter]);

  const formCountryOptions = useMemo(() => {
    const list = [...COUNTRIES];
    const current = String(form.country || '').trim();
    if (current && !list.some((c) => c.toLowerCase() === current.toLowerCase())) {
      list.push(current);
      list.sort((a, b) => a.localeCompare(b));
    }
    return list;
  }, [form.country]);

  const stats = useMemo(() => {
    if (apiStats) {
      return {
        total: apiStats.total ?? totalCount,
        countries: apiStats.countries ?? countryOptions.length,
        withEmail: apiStats.withEmail ?? apiStats.with_email ?? rows.filter((r) => r.email).length,
        withContact:
          apiStats.withContact ??
          apiStats.with_contact ??
          rows.filter((r) => r.contact_number).length,
      };
    }
    return {
      total: totalCount,
      countries: countryOptions.length,
      withEmail: rows.filter((r) => Boolean(r.email)).length,
      withContact: rows.filter((r) => Boolean(r.contact_number)).length,
    };
  }, [apiStats, rows, totalCount, countryOptions.length]);

  // If the backend ignores pagination and returns all items, slice client-side safely
  const displayedRows = useMemo(() => {
    if (rows.length > pageSize) {
      const start = (page - 1) * pageSize;
      return rows.slice(start, start + pageSize);
    }
    return rows;
  }, [rows, page, pageSize]);

  const handleSort = (key) => {
    setSortConfig((prev) => ({
      key,
      direction: prev.key === key && prev.direction === 'asc' ? 'desc' : 'asc',
    }));
    setPage(1);
  };

  const openCreateModal = () => {
    setEditingClient(null);
    setForm(EMPTY_FORM);
    setErrors({});
    setModalError('');
    setModalOpen(true);
  };

  const openEditModal = (client) => {
    const parsedPhone = parsePhoneWithDialCode(client.contact_number);
    setEditingClient(client);
    setForm({
      client_name: client.client_name || '',
      dialCode: parsedPhone.dialCode,
      contact_number: parsedPhone.localNumber,
      email: client.email || '',
      address: client.address || '',
      country: client.country || '',
      remarks: client.remarks || '',
    });
    setErrors({});
    setModalError('');
    setModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const localNumber = form.contact_number.trim();
    const fullContactNumber = localNumber
      ? localNumber.startsWith('+')
        ? localNumber
        : `${form.dialCode} ${localNumber}`
      : '';

    const nextErrors = {};
    if (!form.client_name.trim()) nextErrors.client_name = 'Client name is required.';
    if (!localNumber || !isValidPhone(fullContactNumber)) {
      nextErrors.contact_number = 'Enter a valid contact number.';
    }
    if (!isValidEmail(form.email)) nextErrors.email = 'Enter a valid email address.';
    if (!form.country.trim()) nextErrors.country = 'Country is required.';

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setModalError('');

    const payload = {
      client_name: form.client_name.trim(),
      contact_number: fullContactNumber,
      email: form.email.trim(),
      address: form.address.trim() || null,
      country: form.country.trim(),
      remarks: form.remarks.trim() || null,
    };

    setSubmitting(true);
    try {
      if (editingClient) {
        const updated = await updateClientApi(editingClient.id, payload);
        logActivity({
          actorId: currentUser?.id,
          category: 'client',
          title: `Updated client ${updated.client_name || payload.client_name}`,
          description: `${updated.country || payload.country} • ${updated.email || payload.email}`,
        });
        toast.success(`Updated client ${updated.client_name || payload.client_name}.`);
      } else {
        const created = await createClientApi(payload);
        logActivity({
          actorId: currentUser?.id,
          category: 'client',
          title: `Added client ${created.client_name || payload.client_name}`,
          description: `${created.country || payload.country} • ${created.email || payload.email}`,
        });
        toast.success(`Added client ${created.client_name || payload.client_name}.`);
      }
      setModalOpen(false);
      reloadClients();
    } catch (err) {
      const msg = err?.message || 'Failed to save client record.';
      setModalError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const columns = [
    {
      key: 'client_name',
      label: 'Client Name',
      sortable: true,
      render: (row) => (
        <div
          className="person-cell"
          style={{ cursor: 'pointer' }}
          onClick={() => setViewingClient(row)}
        >
          <Avatar name={row.client_name} size="sm" />
          <div className="person-cell-info">
            <span className="person-cell-name">{row.client_name}</span>
            <span className="person-cell-sub">{row.email || '—'}</span>
          </div>
        </div>
      ),
    },
    {
      key: 'contact_number',
      label: 'Contact Number',
      sortable: true,
      render: (row) => row.contact_number || '—',
    },
    {
      key: 'country',
      label: 'Country',
      sortable: true,
      render: (row) => row.country || '—',
    },
    {
      key: 'address',
      label: 'Address',
      render: (row) =>
        row.address ? (
          <div className="client-text-preview" title={row.address}>
            {row.address}
          </div>
        ) : (
          <span className="text-muted">—</span>
        ),
    },
    {
      key: 'remarks',
      label: 'Remarks',
      render: (row) =>
        row.remarks ? (
          <div className="client-text-preview" title={row.remarks}>
            {row.remarks}
          </div>
        ) : (
          <span className="text-muted">—</span>
        ),
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (row) => (
        <div className="table-actions">
          <button
            type="button"
            className="action-btn primary"
            title="View client details"
            onClick={() => setViewingClient(row)}
          >
            <Eye size={16} />
          </button>
          <button
            type="button"
            className="action-btn primary"
            title="Edit client"
            onClick={() => openEditModal(row)}
          >
            <Edit3 size={16} />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="flex-col gap-5 animate-fade">
      <div className="page-header">
        <div className="page-header-left">
          <h1 className="page-title">Clients</h1>
          <p className="page-subtitle">
            Maintain client contact records, locations, and account remarks across projects.
          </p>
        </div>
        <div className="page-header-actions">
          <button type="button" className="btn btn-primary" onClick={openCreateModal}>
            <Plus size={16} />
            Add Client
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid-kpi-4">
        <StatCard label="Total Clients" value={stats.total} icon={Building2} tone="blue" hint="All client accounts" />
        <StatCard label="Countries" value={stats.countries} icon={Globe} tone="green" hint="Active regions" />
        <StatCard label="With Email" value={stats.withEmail} icon={Mail} tone="purple" hint="Email on file" />
        <StatCard label="With Contact" value={stats.withContact} icon={Phone} tone="navy" hint="Phone on file" />
      </div>

      {apiError && (
        <div className="client-api-banner" role="alert">
          <div className="client-api-banner-text">
            <AlertCircle size={16} />
            <span>{apiError}</span>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={reloadClients}>
            <RefreshCw size={14} />
            Retry
          </button>
        </div>
      )}

      {/* Table Panel */}
      <div className="panel">
        <div className="module-toolbar">
          <div className="toolbar-filters">
            <SearchBar
              value={search}
              onChange={(val) => {
                setSearch(val);
                setPage(1);
              }}
              placeholder="Search client name, email, phone, country..."
            />
            <FilterDropdown
              value={countryFilter}
              onChange={(val) => {
                setCountryFilter(val);
                setPage(1);
              }}
              options={countryOptions}
              allLabel="All Countries"
            />
          </div>
          <span className="text-muted" style={{ fontSize: 12 }}>
            {totalCount} record(s)
          </span>
        </div>

        {loading ? (
          <div className="panel-body">
            <LoadingSkeleton variant="table" count={pageSize} />
          </div>
        ) : (
          <DataTable
            columns={columns}
            data={displayedRows}
            sortConfig={sortConfig}
            onSort={handleSort}
            emptyTitle={apiError ? 'Could not load clients' : 'No clients found'}
            emptyDescription={
              apiError
                ? 'Verify that the backend API is running and retry.'
                : 'Adjust your filters or add a new client.'
            }
          />
        )}

        <Pagination
          currentPage={page}
          totalItems={totalCount}
          pageSize={pageSize}
          onPageChange={setPage}
        />
      </div>

      {/* Add / Edit Client Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => {
          if (!submitting) {
            setModalOpen(false);
            setModalError('');
          }
        }}
        title={editingClient ? `Edit Client — ${editingClient.client_name}` : 'Add New Client'}
        subtitle={
          editingClient
            ? 'Update client contact details, address, and remarks.'
            : 'Enter client details to create a new record.'
        }
        size="lg"
        footer={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                setModalOpen(false);
                setModalError('');
              }}
              disabled={submitting}
            >
              Cancel
            </button>
            <button
              type="submit"
              form="client-form"
              className="btn btn-primary"
              disabled={submitting}
            >
              {submitting
                ? editingClient
                  ? 'Saving...'
                  : 'Creating...'
                : editingClient
                  ? 'Update Changes'
                  : 'Create Client'}
            </button>
          </>
        }
      >
        <form id="client-form" onSubmit={handleSubmit} className="flex-col gap-4">
          {modalError && (
            <div className="client-modal-error" role="alert">
              {modalError}
            </div>
          )}

          <div className="form-grid">
            <FormInput
              label="Client Name"
              name="client_name"
              value={form.client_name}
              onChange={(e) => setForm({ ...form, client_name: e.target.value })}
              placeholder="e.g. Apex Global Holdings"
              error={errors.client_name}
              required
            />
            <div className="form-group">
              <label className="form-label" htmlFor="contact_number">
                Contact Number <span className="form-required">*</span>
              </label>
              <div className="client-phone-group">
                <select
                  name="dialCode"
                  className="form-control client-dial-select"
                  value={form.dialCode}
                  onChange={(e) => {
                    setForm({ ...form, dialCode: e.target.value });
                    if (errors.contact_number) {
                      setErrors((prev) => ({ ...prev, contact_number: '' }));
                    }
                  }}
                  aria-label="Country dial code"
                >
                  {UNIQUE_DIAL_CODES.map((item) => (
                    <option key={item.code} value={item.code}>
                      {item.code}
                    </option>
                  ))}
                </select>
                <input
                  id="contact_number"
                  name="contact_number"
                  type="tel"
                  className={`form-control ${errors.contact_number ? 'has-error' : ''}`}
                  value={form.contact_number}
                  onChange={(e) => {
                    setForm({ ...form, contact_number: e.target.value });
                    if (errors.contact_number) {
                      setErrors((prev) => ({ ...prev, contact_number: '' }));
                    }
                  }}
                  placeholder="98765 43210"
                  required
                />
              </div>
              {errors.contact_number && (
                <span className="form-error">{errors.contact_number}</span>
              )}
            </div>
            <FormInput
              label="Email"
              name="email"
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              placeholder="contact@client.com"
              error={errors.email}
              required
            />
            <SearchableSelect
              label="Country"
              name="country"
              value={form.country}
              onChange={(e) => {
                const nextCountry = e.target.value;
                const matched = COUNTRY_DIAL_CODES.find(
                  (item) => item.country.toLowerCase() === String(nextCountry || '').toLowerCase()
                );
                setForm((prev) => ({
                  ...prev,
                  country: nextCountry,
                  ...(matched ? { dialCode: matched.code } : {}),
                }));
                if (errors.country) setErrors((prev) => ({ ...prev, country: '' }));
              }}
              options={formCountryOptions}
              placeholder="Select a country"
              searchPlaceholder="Search countries..."
              emptyText="No matching countries found"
              error={errors.country}
              required
            />
            <FormTextarea
              label="Address"
              name="address"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              placeholder="Street, city, state / postal code..."
              rows={2}
              fullWidth
            />
            <FormTextarea
              label="Remarks"
              name="remarks"
              value={form.remarks}
              onChange={(e) => setForm({ ...form, remarks: e.target.value })}
              placeholder="Any additional notes or client preferences..."
              rows={3}
              fullWidth
            />
          </div>
        </form>
      </Modal>

      {/* View Client Modal */}
      <Modal
        isOpen={Boolean(viewingClient)}
        onClose={() => setViewingClient(null)}
        title={viewingClient ? viewingClient.client_name : ''}
        subtitle={viewingClient?.country || ''}
        size="md"
        footer={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setViewingClient(null)}
            >
              Close
            </button>
            {viewingClient && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  const client = viewingClient;
                  setViewingClient(null);
                  openEditModal(client);
                }}
              >
                <Edit3 size={15} />
                Edit Client
              </button>
            )}
          </>
        }
      >
        {viewingClient && (
          <div className="flex-col gap-4">
            <div className="meta-grid">
              <div className="meta-item">
                <span className="meta-label">Client Name</span>
                <span className="meta-value">{viewingClient.client_name}</span>
              </div>
              <div className="meta-item">
                <span className="meta-label">Country</span>
                <span className="meta-value">{viewingClient.country || '—'}</span>
              </div>
              <div className="meta-item">
                <span className="meta-label">Contact Number</span>
                <span className="meta-value">{viewingClient.contact_number || '—'}</span>
              </div>
              <div className="meta-item">
                <span className="meta-label">Email</span>
                <span className="meta-value">{viewingClient.email || '—'}</span>
              </div>
            </div>
            <div className="meta-item">
              <span className="meta-label">Address</span>
              <span className="meta-value" style={{ whiteSpace: 'pre-wrap' }}>
                {viewingClient.address || '—'}
              </span>
            </div>
            <div className="meta-item">
              <span className="meta-label">Remarks</span>
              <span className="meta-value" style={{ whiteSpace: 'pre-wrap' }}>
                {viewingClient.remarks || '—'}
              </span>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
