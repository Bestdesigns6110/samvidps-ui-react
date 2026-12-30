import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Award,
  SquarePen,
  Eye,
  FileSpreadsheet,
  FolderPlus,
  Image as ImageIcon,
  Plus,
  RefreshCw,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { useToast } from '../../context/ToastContext';
import {
  createBidRequestApi,
  listBidRequests,
  updateBidRequestApi,
} from '../../services/bidRequestApi';
import { COUNTRIES } from '../../utils/constants';
import { formatDate } from '../../utils/formatters';
import { StatCard } from '../../components/Cards/StatCard';
import { DataTable } from '../../components/Tables/DataTable';
import { SearchBar } from '../../components/Tables/SearchBar';
import { FilterDropdown } from '../../components/Tables/FilterDropdown';
import { Pagination } from '../../components/Tables/Pagination';
import { StatusBadge } from '../../components/Common/StatusBadge';
import { LoadingSkeleton } from '../../components/Common/LoadingSkeleton';
import { ConfirmDialog } from '../../components/Modals/ConfirmDialog';
import { Modal } from '../../components/Modals/Modal';
import {
  DatePicker,
  FileUpload,
  FormInput,
  FormSelect,
  FormTextarea,
  SearchableSelect,
} from '../../components/Forms/FormControls';
import './BidRequests.css';

const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024;

const CURRENCY_OPTIONS = ['USD', 'INR', 'EUR', 'GBP', 'AED', 'CAD', 'AUD', 'SGD'];
const UNIT_OPTIONS = ['Man Hours', 'Tonnage', 'Lumpsum'];
const AWARDED_OPTIONS = [
  { value: 'yes', label: 'Yes' },
  { value: 'no', label: 'No' },
];

const EMPTY_FORM = {
  quotation_number: '',
  target_submission_date: '',
  prospect_name: '',
  country: '',
  currency: 'USD',
  units: 'Man Hours',
  total_units: '',
  rate: '',
  amount: '',
  scope: '',
  project_image_name: '',
  project_image_preview: '',
  project_image_file: null,
  remove_project_image: false,
};

function computeAmount(totalUnits, rate) {
  const qty = Number(String(totalUnits ?? '').replace(/,/g, '').trim());
  const unitRate = Number(String(rate ?? '').replace(/,/g, '').trim());
  if (!Number.isFinite(qty) || !Number.isFinite(unitRate)) return null;
  if (String(totalUnits ?? '').trim() === '' || String(rate ?? '').trim() === '') return null;
  const result = qty * unitRate;
  return Number.isInteger(result) ? String(result) : result.toFixed(2);
}

function getNextQuotationNumber(existingRows = []) {
  const year = String(new Date().getFullYear()).slice(-2);
  const pattern = new RegExp(`^Q${year}(\\d+)$`, 'i');
  let maxSeq = 299;
  existingRows.forEach((row) => {
    const match = String(row?.quotation_number || '').trim().match(pattern);
    if (match) {
      const seq = Number.parseInt(match[1], 10);
      if (Number.isFinite(seq) && seq > maxSeq) maxSeq = seq;
    }
  });
  return `Q${year}${maxSeq + 1}`;
}

export function BidRequests() {
  const { currentUser } = useAuth();
  const { logActivity } = useData();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [rows, setRows] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [apiStats, setApiStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [awardedFilter, setAwardedFilter] = useState('');
  const [currencyFilter, setCurrencyFilter] = useState('');
  const [sortConfig, setSortConfig] = useState({ key: 'id', direction: 'desc' });
  const [page, setPage] = useState(1);
  const pageSize = 7;

  const [modalOpen, setModalOpen] = useState(false);
  const [editingBid, setEditingBid] = useState(null);
  const [viewingBid, setViewingBid] = useState(null);
  const [awardDialogBid, setAwardDialogBid] = useState(null);
  const [togglingAward, setTogglingAward] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [modalError, setModalError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const formCountryOptions = useMemo(() => {
    const list = [...COUNTRIES];
    const current = String(form.country || '').trim();
    if (current && !list.some((c) => c.toLowerCase() === current.toLowerCase())) {
      list.push(current);
      list.sort((a, b) => a.localeCompare(b));
    }
    return list;
  }, [form.country]);

  const hasProjectForBid = useCallback(
    (bid) => String(bid?.project_created ?? '').trim().toLowerCase() === 'yes',
    []
  );

  const handleCreateProjectFromBid = useCallback(
    (bid, fallbackPayload = {}) => {
      if (!bid?.id) return;
      navigate('/projects', {
        state: {
          createProjectFromBid: {
            id: bid.id,
            quotation_number: bid.quotation_number,
            prospect_name: bid.prospect_name || fallbackPayload.prospect_name,
            currency: bid.currency || fallbackPayload.currency,
            amount: bid.amount || fallbackPayload.amount,
            scope: bid.scope || fallbackPayload.scope,
            units: bid.units || fallbackPayload.units,
            total_units: bid.total_units || fallbackPayload.total_units,
          },
        },
      });
    },
    [navigate]
  );

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function fetchBids() {
      setLoading(true);
      setApiError('');
      try {
        const result = await listBidRequests(
          {
            search: debouncedSearch,
            awarded: awardedFilter,
            currency: currencyFilter,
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
        setApiError(err?.message || 'Failed to load bid requests from the server.');
      } finally {
        if (active) setLoading(false);
      }
    }

    fetchBids();

    return () => {
      active = false;
      controller.abort();
    };
  }, [
    debouncedSearch,
    awardedFilter,
    currencyFilter,
    sortConfig.key,
    sortConfig.direction,
    page,
    pageSize,
    refreshKey,
  ]);

  const reloadBids = useCallback(() => {
    setRefreshKey((k) => k + 1);
  }, []);

  const stats = useMemo(() => {
    const total = apiStats ? (apiStats.total ?? totalCount) : totalCount;
    const awarded = apiStats
      ? (apiStats.awarded ?? 0)
      : rows.filter((r) => String(r.awarded).toLowerCase() === 'yes').length;
    const notAwarded = apiStats
      ? (apiStats.notAwarded ?? apiStats.not_awarded ?? Math.max(0, total - awarded))
      : rows.filter((r) => String(r.awarded).toLowerCase() !== 'yes').length;
    const winRate = total > 0 ? `${Math.round((awarded / total) * 100)}%` : '0%';
    return { total, awarded, notAwarded, winRate };
  }, [apiStats, rows, totalCount]);

  // Sort client-side as well in case the backend ignores sortBy/sortOrder, and slice safely if unpaginated
  const displayedRows = useMemo(() => {
    const dir = sortConfig.direction === 'asc' ? 1 : -1;
    const sorted = [...rows].sort((a, b) => {
      const av = a?.[sortConfig.key] ?? '';
      const bv = b?.[sortConfig.key] ?? '';
      if (sortConfig.key === 'id' || sortConfig.key === 'amount') {
        const an = Number(String(av).replace(/,/g, ''));
        const bn = Number(String(bv).replace(/,/g, ''));
        if (Number.isFinite(an) && Number.isFinite(bn)) return (an - bn) * dir;
      }
      return String(av).localeCompare(String(bv), undefined, { numeric: true }) * dir;
    });
    if (sorted.length > pageSize) {
      const start = (page - 1) * pageSize;
      return sorted.slice(start, start + pageSize);
    }
    return sorted;
  }, [rows, sortConfig.key, sortConfig.direction, page, pageSize]);

  const handleSort = (key) => {
    setSortConfig((prev) => ({
      key,
      direction: prev.key === key && prev.direction === 'asc' ? 'desc' : 'asc',
    }));
    setPage(1);
  };

  // Refresh next quotation number against ALL records (not just the current page) when Add modal opens
  useEffect(() => {
    if (!modalOpen || editingBid) return undefined;

    const controller = new AbortController();
    let active = true;

    async function fetchNextQuotationNumber() {
      try {
        const result = await listBidRequests({ page: 1, pageSize: 1000 }, { signal: controller.signal });
        if (!active) return;
        const nextNum = getNextQuotationNumber(result.items);
        setForm((prev) => ({ ...prev, quotation_number: nextNum }));
      } catch (err) {
        if (!active || err?.name === 'AbortError') return;
      }
    }

    fetchNextQuotationNumber();

    return () => {
      active = false;
      controller.abort();
    };
  }, [modalOpen, editingBid]);

  const openCreateModal = () => {
    setEditingBid(null);
    setForm({
      ...EMPTY_FORM,
      quotation_number: getNextQuotationNumber(rows),
    });
    setErrors({});
    setModalError('');
    setModalOpen(true);
  };

  const openEditModal = (bid) => {
    setEditingBid(bid);
    setForm({
      quotation_number: bid.quotation_number || '',
      target_submission_date: bid.target_submission_date
        ? String(bid.target_submission_date).split('T')[0]
        : '',
      prospect_name: bid.prospect_name || '',
      country: bid.country || '',
      currency: bid.currency || 'USD',
      units: bid.units || '',
      total_units: bid.total_units || '',
      rate: bid.rate || '',
      amount: bid.amount || '',
      scope: bid.scope || '',
      project_image_name: bid.project_image_name || '',
      project_image_preview: bid.project_image_url || '',
      project_image_file: null,
      remove_project_image: false,
    });
    setErrors({});
    setModalError('');
    setModalOpen(true);
  };

  const handleTotalUnitsChange = (value) => {
    const calculated = computeAmount(value, form.rate);
    setForm((prev) => ({
      ...prev,
      total_units: value,
      ...(calculated !== null ? { amount: calculated } : {}),
    }));
  };

  const handleRateChange = (value) => {
    const calculated = computeAmount(form.total_units, value);
    setForm((prev) => ({
      ...prev,
      rate: value,
      ...(calculated !== null ? { amount: calculated } : {}),
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const nextErrors = {};
    if (!form.target_submission_date) {
      nextErrors.target_submission_date = 'Target submission date is required.';
    }
    if (!form.prospect_name.trim()) nextErrors.prospect_name = 'Prospect name is required.';
    if (!form.country.trim()) nextErrors.country = 'Country is required.';
    if (!form.currency.trim()) nextErrors.currency = 'Currency is required.';
    if (!form.units.trim()) nextErrors.units = 'Units is required.';
    if (!String(form.total_units).trim()) nextErrors.total_units = 'Total units is required.';
    if (!String(form.rate).trim()) nextErrors.rate = 'Rate is required.';
    if (!String(form.amount).trim()) nextErrors.amount = 'Amount is required.';

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setModalError('');

    // quotation_number is auto-generated by the backend on create (e.g. Q27300)
    // awarded status is managed separately via the Award action button in the table
    const payload = {
      target_submission_date: form.target_submission_date,
      prospect_name: form.prospect_name.trim(),
      country: form.country.trim(),
      currency: form.currency.trim(),
      units: form.units.trim(),
      total_units: String(form.total_units).trim(),
      rate: String(form.rate).trim(),
      amount: String(form.amount).trim(),
      scope: form.scope.trim() || null,
      ...(editingBid ? {} : { awarded: 'no' }),
    };

    const removeImage = Boolean(editingBid && form.remove_project_image && editingBid.project_image);

    setSubmitting(true);
    try {
      let savedBid;
      if (editingBid) {
        savedBid = await updateBidRequestApi(editingBid.id, payload, {
          imageFile: form.project_image_file,
          removeImage,
        });
        const qNum = savedBid.quotation_number || editingBid.quotation_number;
        logActivity({
          actorId: currentUser?.id,
          category: 'bid_request',
          title: `Updated bid request ${qNum}`,
          description: `${savedBid.prospect_name || payload.prospect_name} • ${savedBid.currency || payload.currency} ${savedBid.amount || payload.amount}`,
        });
        toast.success(`Updated bid request ${qNum}.`);
      } else {
        savedBid = await createBidRequestApi(payload, {
          imageFile: form.project_image_file,
        });
        const qNum = savedBid.quotation_number || '';
        logActivity({
          actorId: currentUser?.id,
          category: 'bid_request',
          title: `Created bid request${qNum ? ` ${qNum}` : ''}`,
          description: `${savedBid.prospect_name || payload.prospect_name} • ${savedBid.currency || payload.currency} ${savedBid.amount || payload.amount}`,
        });
        toast.success(`Added bid request${qNum ? ` ${qNum}` : ''}.`);
      }
      setModalOpen(false);
      reloadBids();
    } catch (err) {
      const msg = err?.message || 'Failed to save bid request.';
      setModalError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleAwardConfirm = async () => {
    if (!awardDialogBid || togglingAward) return;
    const isCurrentlyAwarded = awardDialogBid.awarded === 'yes';
    const nextAwarded = isCurrentlyAwarded ? 'no' : 'yes';
    setTogglingAward(true);
    try {
      const updated = await updateBidRequestApi(awardDialogBid.id, { awarded: nextAwarded });
      logActivity({
        actorId: currentUser?.id,
        category: 'bid_request',
        title:
          nextAwarded === 'yes'
            ? `Awarded bid request ${awardDialogBid.quotation_number}`
            : `Reverted awarded status for ${awardDialogBid.quotation_number}`,
        description: `${awardDialogBid.prospect_name} • Awarded: ${nextAwarded}`,
      });
      toast.success(
        nextAwarded === 'yes'
          ? `Bid request ${awardDialogBid.quotation_number} marked as Awarded.`
          : `Bid request ${awardDialogBid.quotation_number} marked as Not Awarded.`
      );
      const targetBid = updated?.id ? updated : { ...awardDialogBid, awarded: nextAwarded };
      setAwardDialogBid(null);
      reloadBids();

      if (nextAwarded === 'yes' && !hasProjectForBid(targetBid)) {
        handleCreateProjectFromBid(targetBid);
      }
    } catch (err) {
      toast.error(err?.message || 'Failed to update awarded status.');
    } finally {
      setTogglingAward(false);
    }
  };

  const columns = [
    {
      key: 'quotation_number',
      label: 'Quotation #',
      sortable: true,
      render: (row) => <span className="mono-id">{row.quotation_number}</span>,
    },
    {
      key: 'prospect_name',
      label: 'Prospect',
      sortable: true,
      render: (row) => (
        <div
          className="bid-prospect-cell"
          style={{ cursor: 'pointer' }}
          onClick={() => setViewingBid(row)}
        >
          {row.project_image_url ? (
            <img src={row.project_image_url} alt={row.prospect_name} className="bid-thumb" />
          ) : (
            <span className="bid-thumb-placeholder" aria-hidden="true">
              <ImageIcon size={16} />
            </span>
          )}
          <div className="person-cell-info">
            <span className="person-cell-name">{row.prospect_name}</span>
            <span className="person-cell-sub">{row.country || '—'}</span>
          </div>
        </div>
      ),
    },
    {
      key: 'target_submission_date',
      label: 'Submission Date',
      sortable: true,
      render: (row) => formatDate(row.target_submission_date),
    },
    {
      key: 'units',
      label: 'Units / Total',
      render: (row) => (
        <div className="person-cell-info">
          <span className="font-semibold tabular-nums">{row.total_units || '—'}</span>
          <span className="person-cell-sub">{row.units || '—'}</span>
        </div>
      ),
    },
    {
      key: 'rate',
      label: 'Rate',
      render: (row) => (
        <span className="tabular-nums">
          {row.currency ? `${row.currency} ` : ''}
          {row.rate || '—'}
        </span>
      ),
    },
    {
      key: 'amount',
      label: 'Amount',
      sortable: true,
      render: (row) => (
        <span className="bid-amount-text tabular-nums">
          {row.currency ? `${row.currency} ` : ''}
          {row.amount || '—'}
        </span>
      ),
    },
    {
      key: 'scope',
      label: 'Scope',
      render: (row) =>
        row.scope ? (
          <div className="bid-scope-preview" title={row.scope}>
            {row.scope}
          </div>
        ) : (
          <span className="text-muted">—</span>
        ),
    },
    {
      key: 'awarded',
      label: 'Awarded',
      sortable: true,
      render: (row) => (
        <StatusBadge
          status={row.awarded === 'yes' ? 'Yes' : 'No'}
          tone={row.awarded === 'yes' ? 'success' : 'neutral'}
        />
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (row) => {
        const canCreateProject = row.awarded === 'yes' && !hasProjectForBid(row);
        return (
          <div className="table-actions">
            {canCreateProject && (
              <button
                type="button"
                className="btn btn-primary btn-sm bid-create-project-btn"
                title="Create project from this awarded bid"
                onClick={() => handleCreateProjectFromBid(row)}
              >
                <FolderPlus size={12} />
                Create Project
              </button>
            )}
            <button
              type="button"
              className={`action-btn ${row.awarded === 'yes' ? 'danger' : 'success'}`}
              title={row.awarded === 'yes' ? 'Remove awarded status' : 'Mark as awarded'}
              onClick={() => setAwardDialogBid(row)}
            >
              <Award size={16} />
            </button>
            <button
              type="button"
              className="action-btn primary"
              title="View bid details"
              onClick={() => setViewingBid(row)}
            >
              <Eye size={16} />
            </button>
            <button
              type="button"
              className="action-btn primary"
              title="Edit bid request"
              onClick={() => openEditModal(row)}
            >
              <SquarePen size={16} />
            </button>
          </div>
        );
      },
    },
  ];

  return (
    <div className="flex-col gap-5 animate-fade">
      <div className="page-header">
        <div className="page-header-left">
          <h1 className="page-title">Bid Requests</h1>
          <p className="page-subtitle">
            Create, track, and update client quotation bids, submission dates, and award status.
          </p>
        </div>
        <div className="page-header-actions">
          <button type="button" className="btn btn-primary" onClick={openCreateModal}>
            <Plus size={16} />
            Add Bid Request
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid-kpi-4">
        <StatCard label="Total Bids" value={stats.total} icon={FileSpreadsheet} tone="blue" hint="All quotations" />
        <StatCard label="Awarded (Yes)" value={stats.awarded} icon={Award} tone="green" hint="Won opportunities" />
        <StatCard label="Not Awarded (No)" value={stats.notAwarded} icon={XCircle} tone="amber" hint="Not yet awarded" />
        <StatCard label="Win Rate" value={stats.winRate} icon={TrendingUp} tone="navy" hint="Awarded ratio" />
      </div>

      {apiError && (
        <div className="bid-api-banner" role="alert">
          <div className="bid-api-banner-text">
            <AlertCircle size={16} />
            <span>{apiError}</span>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={reloadBids}>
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
              placeholder="Search quotation #, prospect, country..."
            />
            <FilterDropdown
              value={awardedFilter}
              onChange={(val) => {
                setAwardedFilter(val);
                setPage(1);
              }}
              options={AWARDED_OPTIONS}
              allLabel="All Award Status"
            />
            <FilterDropdown
              value={currencyFilter}
              onChange={(val) => {
                setCurrencyFilter(val);
                setPage(1);
              }}
              options={CURRENCY_OPTIONS}
              allLabel="All Currencies"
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
            emptyTitle={apiError ? 'Could not load bid requests' : 'No bid requests found'}
            emptyDescription={
              apiError
                ? 'Verify that the backend API is running and retry.'
                : 'Adjust your filters or add a new bid request.'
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

      {/* Add / Edit Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => {
          if (!submitting) {
            setModalOpen(false);
            setModalError('');
          }
        }}
        title={
          editingBid
            ? `Edit Bid Request — ${editingBid.quotation_number}`
            : 'Add New Bid Request'
        }
        subtitle={
          editingBid
            ? 'Update quotation pricing, scope, project image, and award status.'
            : 'Enter quotation details to record a new bid request.'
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
              form="bid-request-form"
              className="btn btn-primary"
              disabled={submitting}
            >
              {submitting
                ? editingBid
                  ? 'Saving...'
                  : 'Creating...'
                : editingBid
                  ? 'Update Changes'
                  : 'Create Bid Request'}
            </button>
          </>
        }
      >
        <form id="bid-request-form" onSubmit={handleSubmit} className="flex-col gap-4">
          {modalError && (
            <div className="bid-modal-error" role="alert">
              {modalError}
            </div>
          )}

          <div className="form-grid">
            <FormInput
              label="Quotation Number"
              name="quotation_number"
              value={form.quotation_number}
              readOnly
              disabled
            />
            <DatePicker
              label="Target Submission Date"
              name="target_submission_date"
              value={form.target_submission_date}
              onChange={(e) => setForm({ ...form, target_submission_date: e.target.value })}
              error={errors.target_submission_date}
              required
            />
            <FormInput
              label="Prospect Name"
              name="prospect_name"
              value={form.prospect_name}
              onChange={(e) => setForm({ ...form, prospect_name: e.target.value })}
              placeholder="e.g. Apex Global Holdings"
              error={errors.prospect_name}
              required
              fullWidth
            />
            <SearchableSelect
              label="Country"
              name="country"
              value={form.country}
              onChange={(e) => {
                setForm({ ...form, country: e.target.value });
                if (errors.country) setErrors((prev) => ({ ...prev, country: '' }));
              }}
              options={formCountryOptions}
              placeholder="Select a country"
              searchPlaceholder="Search countries..."
              emptyText="No matching countries found"
              error={errors.country}
              required
            />
            <FormSelect
              label="Currency"
              name="currency"
              value={form.currency}
              onChange={(e) => setForm({ ...form, currency: e.target.value })}
              options={CURRENCY_OPTIONS}
              error={errors.currency}
              required
            />
            <FormSelect
              label="Units"
              name="units"
              value={form.units}
              onChange={(e) => setForm({ ...form, units: e.target.value })}
              placeholder="Select unit"
              options={
                form.units && !UNIT_OPTIONS.includes(form.units)
                  ? [...UNIT_OPTIONS, form.units]
                  : UNIT_OPTIONS
              }
              error={errors.units}
              required
            />
            <FormInput
              label="Total Units"
              name="total_units"
              value={form.total_units}
              onChange={(e) => handleTotalUnitsChange(e.target.value)}
              placeholder="e.g. 1200"
              maxLength={100}
              error={errors.total_units}
              required
            />
            <FormInput
              label="Rate"
              name="rate"
              value={form.rate}
              onChange={(e) => handleRateChange(e.target.value)}
              placeholder="e.g. 45"
              maxLength={100}
              error={errors.rate}
              required
            />
            <FormInput
              label="Amount"
              name="amount"
              value={form.amount}
              onChange={(e) => setForm({ ...form, amount: e.target.value })}
              placeholder="Auto-calculated or enter manually"
              maxLength={100}
              error={errors.amount}
              hint="Auto-calculated when Total Units and Rate are numeric"
              required
            />
            <FormTextarea
              label="Scope (Optional)"
              name="scope"
              value={form.scope}
              onChange={(e) => setForm({ ...form, scope: e.target.value })}
              placeholder="Outline project deliverables, exclusions, or key bid notes..."
              rows={3}
              fullWidth
            />
          </div>

          <div className="bid-image-upload-row">
            {form.project_image_preview ? (
              <img
                src={form.project_image_preview}
                alt="Project preview"
                className="bid-image-preview"
              />
            ) : (
              <div className="bid-image-preview-empty" aria-hidden="true">
                <ImageIcon size={22} />
              </div>
            )}
            <div style={{ flex: 1, minWidth: 220 }}>
              <FileUpload
                label="Project Image (Optional)"
                accept=".png,.jpg,.jpeg,.webp"
                hint="PNG, JPG or WEBP up to 5 MB"
                fileName={form.project_image_name}
                readAsDataUrl
                onFileSelect={({ name, dataUrl, file }) => {
                  if (file && file.size > MAX_IMAGE_SIZE_BYTES) {
                    setModalError('Project image must be 5 MB or smaller.');
                    return;
                  }
                  setModalError('');
                  setForm((prev) => ({
                    ...prev,
                    project_image_name: name,
                    project_image_preview: dataUrl || '',
                    project_image_file: file || null,
                    remove_project_image: false,
                  }));
                }}
                onClear={() =>
                  setForm((prev) => ({
                    ...prev,
                    project_image_name: '',
                    project_image_preview: '',
                    project_image_file: null,
                    remove_project_image: Boolean(editingBid?.project_image),
                  }))
                }
              />
            </div>
          </div>
        </form>
      </Modal>

      {/* View Details Modal */}
      <Modal
        isOpen={Boolean(viewingBid)}
        onClose={() => setViewingBid(null)}
        title={viewingBid ? `Bid Request — ${viewingBid.quotation_number}` : ''}
        subtitle={viewingBid?.prospect_name || ''}
        size="md"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setViewingBid(null)}>
              Close
            </button>
            {viewingBid && viewingBid.awarded === 'yes' && !hasProjectForBid(viewingBid) && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  const bid = viewingBid;
                  setViewingBid(null);
                  handleCreateProjectFromBid(bid);
                }}
              >
                <FolderPlus size={15} />
                Create Project
              </button>
            )}
            {viewingBid && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  const bid = viewingBid;
                  setViewingBid(null);
                  openEditModal(bid);
                }}
              >
                <SquarePen size={15} />
                Edit Bid Request
              </button>
            )}
          </>
        }
      >
        {viewingBid && (
          <div className="flex-col gap-4">
            {viewingBid.project_image_url && (
              <img
                src={viewingBid.project_image_url}
                alt={viewingBid.prospect_name}
                className="bid-view-image"
              />
            )}
            <div className="meta-grid">
              <div className="meta-item">
                <span className="meta-label">Quotation Number</span>
                <span className="meta-value">
                  <span className="mono-id">{viewingBid.quotation_number}</span>
                </span>
              </div>
              <div className="meta-item">
                <span className="meta-label">Awarded</span>
                <span className="meta-value">
                  <StatusBadge
                    status={viewingBid.awarded === 'yes' ? 'Yes' : 'No'}
                    tone={viewingBid.awarded === 'yes' ? 'success' : 'neutral'}
                  />
                </span>
              </div>
              <div className="meta-item">
                <span className="meta-label">Target Submission Date</span>
                <span className="meta-value">{formatDate(viewingBid.target_submission_date)}</span>
              </div>
              <div className="meta-item">
                <span className="meta-label">Country</span>
                <span className="meta-value">{viewingBid.country || '—'}</span>
              </div>
              <div className="meta-item">
                <span className="meta-label">Units</span>
                <span className="meta-value">{viewingBid.units || '—'}</span>
              </div>
              <div className="meta-item">
                <span className="meta-label">Total Units</span>
                <span className="meta-value tabular-nums">{viewingBid.total_units || '—'}</span>
              </div>
              <div className="meta-item">
                <span className="meta-label">Rate</span>
                <span className="meta-value tabular-nums">
                  {viewingBid.currency} {viewingBid.rate || '—'}
                </span>
              </div>
              <div className="meta-item">
                <span className="meta-label">Amount</span>
                <span className="meta-value font-semibold tabular-nums">
                  {viewingBid.currency} {viewingBid.amount || '—'}
                </span>
              </div>
            </div>
            <div className="meta-item">
              <span className="meta-label">Scope</span>
              <span className="meta-value" style={{ whiteSpace: 'pre-wrap' }}>
                {viewingBid.scope || '—'}
              </span>
            </div>
          </div>
        )}
      </Modal>

      {/* Mark as Awarded / Not Awarded Confirmation */}
      <ConfirmDialog
        isOpen={Boolean(awardDialogBid)}
        onClose={() => {
          if (!togglingAward) setAwardDialogBid(null);
        }}
        onConfirm={handleToggleAwardConfirm}
        loading={togglingAward}
        tone={awardDialogBid?.awarded === 'yes' ? 'danger' : 'success'}
        title={
          awardDialogBid?.awarded === 'yes'
            ? 'Remove Awarded Status?'
            : 'Mark Bid Request as Awarded?'
        }
        message={
          awardDialogBid
            ? awardDialogBid.awarded === 'yes'
              ? `Mark "${awardDialogBid.quotation_number}" (${awardDialogBid.prospect_name}) as Not Awarded (no)?`
              : `Mark "${awardDialogBid.quotation_number}" (${awardDialogBid.prospect_name}) as Awarded (yes)?`
            : ''
        }
        confirmLabel={
          awardDialogBid?.awarded === 'yes' ? 'Mark Not Awarded' : 'Mark Awarded'
        }
      />
    </div>
  );
}
