import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  FilterX,
  Loader2,
  Save,
  Search,
} from 'lucide-react';
import FormulaRulePills from './components/FormulaRulePills';
import DetailModal from './components/DetailModal';
import SearchableSelect from './components/SearchableSelect';
import { exportFilteredData } from './utils/excelLoader';

const REVIEWS_STORAGE_KEY = 'apdpms_formula_reviews_v1';

const REVIEW_STATUS_OPTIONS = [
  { value: 'Pending Review', label: 'Pending Review', style: 'bg-slate-100 text-slate-700 border-slate-200' },
  { value: 'Verified', label: 'Verified', style: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  { value: 'Clarification Needed', label: 'Clarification Needed', style: 'bg-amber-50 text-amber-800 border-amber-200' },
  { value: 'Issue Found', label: 'Issue Found', style: 'bg-red-50 text-red-700 border-red-200' },
];

function getStatusStyle(status) {
  return (
    REVIEW_STATUS_OPTIONS.find((o) => o.value === status)?.style ||
    REVIEW_STATUS_OPTIONS[0].style
  );
}

export default function App() {
  const [records, setRecords] = useState([]);
  const [fieldCatalog, setFieldCatalog] = useState({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);

  // Filters (multi-select arrays)
  const [selectedUlbs, setSelectedUlbs] = useState([]);
  const [selectedPayHeads, setSelectedPayHeads] = useState([]);
  const [selectedStatuses, setSelectedStatuses] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');

  // Persisted Review Status & Remarks per row
  const [reviews, setReviews] = useState(() => {
    try {
      const saved = localStorage.getItem(REVIEWS_STORAGE_KEY);
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  // Pagination, Modal & Download menu
  const [pageSize, setPageSize] = useState(25);
  const [currentPage, setCurrentPage] = useState(1);
  const [activeRecord, setActiveRecord] = useState(null);
  const [downloadOpen, setDownloadOpen] = useState(false);
  const [dirtyRows, setDirtyRows] = useState({});
  const [savingRowKey, setSavingRowKey] = useState(null);
  const [savedRowKey, setSavedRowKey] = useState(null);
  const [syncMode, setSyncMode] = useState('unknown'); // 'unknown' | 'synced' | 'local-only'

  const downloadMenuRef = useRef(null);

  useEffect(() => {
    try {
      localStorage.setItem(REVIEWS_STORAGE_KEY, JSON.stringify(reviews));
    } catch {
      // Ignore storage quota errors
    }
  }, [reviews]);

  useEffect(() => {
    let cancelled = false;
    async function loadInitial() {
      try {
        setLoading(true);
        const [formulaRes, reviewsRes] = await Promise.all([
          fetch('/data/formulas.json'),
          fetch('/api/reviews').catch(() => null),
        ]);
        if (!formulaRes.ok) throw new Error(`HTTP ${formulaRes.status} loading formulas.json`);
        const json = await formulaRes.json();
        if (cancelled) return;
        if (Array.isArray(json)) {
          setRecords(json);
          setFieldCatalog({});
        } else {
          setRecords(json.records || []);
          setFieldCatalog(json.fieldCatalog || {});
        }

        if (reviewsRes && reviewsRes.ok) {
          const revJson = await reviewsRes.json();
          if (!cancelled) {
            if (revJson?.synced && revJson.reviews) {
              setReviews((prev) => ({ ...prev, ...revJson.reviews }));
              setSyncMode('synced');
            } else {
              setSyncMode('local-only');
            }
          }
        }
      } catch (err) {
        if (!cancelled) setLoadError(err.message || 'Failed to load formula data');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    loadInitial();
    return () => {
      cancelled = true;
    };
  }, []);

  // Close download dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(e) {
      if (downloadMenuRef.current && !downloadMenuRef.current.contains(e.target)) {
        setDownloadOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // ULB options formatted for SearchableSelect (no counts)
  const ulbSelectOptions = useMemo(() => {
    const map = new Map();
    for (const r of records) {
      if (!r.ulb) continue;
      if (!map.has(r.ulb)) {
        map.set(r.ulb, { name: r.ulb, orgCode: r.orgCode });
      } else if (!map.get(r.ulb).orgCode && r.orgCode) {
        map.get(r.ulb).orgCode = r.orgCode;
      }
    }
    return Array.from(map.values())
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((u) => ({
        value: u.name,
        label: u.name,
        sublabel: u.orgCode ? `OrgCode: ${u.orgCode}` : 'No OrgCode',
      }));
  }, [records]);

  // Pay Head options scoped to selected ULBs if any, with no counts
  const payHeadSelectOptions = useMemo(() => {
    const set = new Set();
    const ulbSet = selectedUlbs.length > 0 ? new Set(selectedUlbs) : null;
    for (const r of records) {
      if (ulbSet && !ulbSet.has(r.ulb)) continue;
      if (r.payHeadDesc) set.add(r.payHeadDesc);
    }
    return Array.from(set)
      .sort((a, b) => a.localeCompare(b))
      .map((name) => ({
        value: name,
        label: name,
      }));
  }, [records, selectedUlbs]);

  // Review Status options with live counts (scoped to current ULB / Pay Head / Search filters)
  const reviewStatusFilterOptions = useMemo(() => {
    const counts = {
      'Pending Review': 0,
      Verified: 0,
      'Clarification Needed': 0,
      'Issue Found': 0,
    };
    const q = searchQuery.trim().toLowerCase();
    const ulbSet = selectedUlbs.length > 0 ? new Set(selectedUlbs) : null;
    const payHeadSet = selectedPayHeads.length > 0 ? new Set(selectedPayHeads) : null;

    for (const r of records) {
      if (ulbSet && !ulbSet.has(r.ulb)) continue;
      if (payHeadSet && !payHeadSet.has(r.payHeadDesc)) continue;
      const key = `${r.slno}_${r.formulaCode}`;
      const rev = reviews[key];
      const currentStatus = rev?.status || 'Pending Review';
      if (q) {
        const hay = [
          r.slno,
          r.formulaCode,
          r.payHeadDesc,
          r.payHeadId,
          r.ulb,
          r.orgCode || '',
          r.readableFormula,
          ...(r.fieldsUsed || []),
          currentStatus,
          rev?.remarks || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) continue;
      }
      counts[currentStatus] = (counts[currentStatus] || 0) + 1;
    }

    return REVIEW_STATUS_OPTIONS.map((opt) => ({
      value: opt.value,
      label: opt.label,
      count: counts[opt.value] || 0,
    }));
  }, [records, selectedUlbs, selectedPayHeads, searchQuery, reviews]);

  // Filtered records
  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const ulbSet = selectedUlbs.length > 0 ? new Set(selectedUlbs) : null;
    const payHeadSet = selectedPayHeads.length > 0 ? new Set(selectedPayHeads) : null;
    const statusSet = selectedStatuses.length > 0 ? new Set(selectedStatuses) : null;

    return records.filter((r) => {
      if (ulbSet && !ulbSet.has(r.ulb)) return false;
      if (payHeadSet && !payHeadSet.has(r.payHeadDesc)) return false;

      const key = `${r.slno}_${r.formulaCode}`;
      const rev = reviews[key];
      const currentStatus = rev?.status || 'Pending Review';
      if (statusSet && !statusSet.has(currentStatus)) return false;

      if (q) {
        const hay = [
          r.slno,
          r.formulaCode,
          r.payHeadDesc,
          r.payHeadId,
          r.ulb,
          r.orgCode || '',
          r.readableFormula,
          ...(r.fieldsUsed || []),
          currentStatus,
          rev?.remarks || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [records, selectedUlbs, selectedPayHeads, selectedStatuses, searchQuery, reviews]);

  // Reset to page 1 when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [selectedUlbs, selectedPayHeads, selectedStatuses, searchQuery, pageSize]);

  const totalPages = Math.max(1, Math.ceil(filteredRecords.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedRecords = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredRecords.slice(start, start + pageSize);
  }, [filteredRecords, safePage, pageSize]);

  const hasActiveFilters =
    selectedUlbs.length > 0 ||
    selectedPayHeads.length > 0 ||
    selectedStatuses.length > 0 ||
    searchQuery.trim() !== '';

  const clearFilters = () => {
    setSelectedUlbs([]);
    setSelectedPayHeads([]);
    setSelectedStatuses([]);
    setSearchQuery('');
  };

  const saveRowReview = async (record) => {
    const key = `${record.slno}_${record.formulaCode}`;
    const entry = reviews[key] || {
      status: 'Pending Review',
      remarks: '',
    };
    try {
      setSavingRowKey(key);
      const res = await fetch('/api/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reviews: { [key]: entry } }),
      });
      const data = await res.json();
      if (res.ok && data.synced) {
        setReviews((prev) => ({ ...prev, ...(data.reviews || {}) }));
        setSyncMode('synced');
      } else {
        setSyncMode('local-only');
      }
      setDirtyRows((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
      setSavedRowKey(key);
      setTimeout(() => {
        setSavedRowKey((curr) => (curr === key ? null : curr));
      }, 2500);
    } catch {
      setSyncMode('local-only');
    } finally {
      setSavingRowKey(null);
    }
  };

  const updateReview = (record, field, value) => {
    const key = `${record.slno}_${record.formulaCode}`;
    const updatedEntry = {
      status: reviews[key]?.status || 'Pending Review',
      remarks: reviews[key]?.remarks || '',
      [field]: value,
    };

    setReviews((prev) => ({
      ...prev,
      [key]: updatedEntry,
    }));
    setDirtyRows((prev) => ({ ...prev, [key]: true }));
  };

  const handleDownload = (format) => {
    setDownloadOpen(false);
    exportFilteredData(filteredRecords, format, reviews);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Clean Top Header */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <div>
            <h1 className="text-lg font-bold tracking-tight text-slate-900 sm:text-xl">
              APDPMS Fee Structure Directory
            </h1>
          </div>

          {/* Download Dropdown */}
          <div className="flex items-center gap-3">
            {syncMode === 'local-only' && (
              <span
                title="Connect Upstash Redis / Vercel KV in Vercel Storage to sync across all browsers"
                className="hidden text-xs font-medium text-amber-600 sm:inline"
              >
                Local mode (connect Vercel KV for cross-browser sync)
              </span>
            )}
            <div className="relative" ref={downloadMenuRef}>
              <button
                type="button"
                onClick={() => setDownloadOpen((o) => !o)}
                disabled={loading || filteredRecords.length === 0}
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-2xs transition-colors hover:bg-indigo-700 disabled:opacity-50 sm:text-sm"
              >
                <Download className="h-4 w-4" />
                <span>Download</span>
                <ChevronDown className="h-4 w-4 opacity-80" />
              </button>

              {downloadOpen && (
                <div className="absolute right-0 z-30 mt-2 w-56 overflow-hidden rounded-xl border border-slate-200 bg-white py-1.5 shadow-lg">
                  <div className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Export ({filteredRecords.length.toLocaleString()} rows)
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDownload('xlsx')}
                    className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-sm text-slate-700 hover:bg-indigo-50 hover:text-indigo-700"
                  >
                    <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
                    <div>
                      <div className="font-medium">Excel (.xlsx)</div>
                      <div className="text-[11px] text-slate-400">Modern Excel workbook</div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownload('xls')}
                    className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-sm text-slate-700 hover:bg-indigo-50 hover:text-indigo-700"
                  >
                    <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
                    <div>
                      <div className="font-medium">Excel (.xls)</div>
                      <div className="text-[11px] text-slate-400">Legacy Excel 97-2003</div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownload('csv')}
                    className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-sm text-slate-700 hover:bg-indigo-50 hover:text-indigo-700"
                  >
                    <FileText className="h-4 w-4 text-indigo-600" />
                    <div>
                      <div className="font-medium">CSV (.csv)</div>
                      <div className="text-[11px] text-slate-400">Comma-separated values</div>
                    </div>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6">
        {loadError && (
          <div className="mb-4 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{loadError}</span>
          </div>
        )}

        {loading ? (
          <div className="flex h-64 flex-col items-center justify-center gap-3 text-slate-500">
            <Loader2 className="h-7 w-7 animate-spin text-indigo-600" />
            <p className="text-sm font-medium">Loading fee information...</p>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Search & Multi-Select Filter Bar */}
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
              <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
                <div className="relative md:col-span-4">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search by ULB, Pay Head, Formula Code, or keyword..."
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-800 placeholder-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>

                <div className="md:col-span-3">
                  <SearchableSelect
                    value={selectedUlbs}
                    onChange={setSelectedUlbs}
                    options={ulbSelectOptions}
                    allLabel="Select ULB (All)"
                    selectedLabelSuffix="ULBs selected"
                    searchPlaceholder="Filter by ULB name or OrgCode..."
                  />
                </div>

                <div className="md:col-span-2">
                  <SearchableSelect
                    value={selectedPayHeads}
                    onChange={setSelectedPayHeads}
                    options={payHeadSelectOptions}
                    allLabel="Select Pay Head (All)"
                    selectedLabelSuffix="Pay Heads selected"
                    searchPlaceholder="Filter by Pay Head..."
                  />
                </div>

                <div className="md:col-span-2">
                  <SearchableSelect
                    value={selectedStatuses}
                    onChange={setSelectedStatuses}
                    options={reviewStatusFilterOptions}
                    allLabel="Review Status (All)"
                    selectedLabelSuffix="Statuses selected"
                    searchPlaceholder="Filter by Review Status..."
                  />
                </div>

                <div className="flex items-center justify-end md:col-span-1">
                  {hasActiveFilters ? (
                    <button
                      type="button"
                      onClick={clearFilters}
                      className="inline-flex w-full items-center justify-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      <FilterX className="h-3.5 w-3.5" />
                      Clear
                    </button>
                  ) : (
                    <span className="whitespace-nowrap text-xs font-medium text-slate-500">
                      {filteredRecords.length.toLocaleString()} Records
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Clean Fee Information Table */}
            {paginatedRecords.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center">
                <p className="text-sm font-medium text-slate-700">
                  No fee entries match your search or filter.
                </p>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                  >
                    <FilterX className="h-3.5 w-3.5" />
                    Reset Filters
                  </button>
                )}
              </div>
            ) : (
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs">
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                        <th className="w-16 whitespace-nowrap px-4 py-3">Sl.No</th>
                        {selectedUlbs.length !== 1 && <th className="w-48 px-4 py-3">ULB</th>}
                        <th className="w-56 px-4 py-3">Pay Head &amp; Code</th>
                        <th className="min-w-[340px] px-4 py-3">Fee Calculation</th>
                        <th className="w-44 whitespace-nowrap px-4 py-3">Review Status</th>
                        <th className="w-56 px-4 py-3">Remarks</th>
                        <th className="w-28 whitespace-nowrap px-4 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/80">
                      {paginatedRecords.map((r, idx) => {
                        const rowKey = `${r.slno}_${r.formulaCode}`;
                        const review = reviews[rowKey] || {
                          status: 'Pending Review',
                          remarks: '',
                        };

                        return (
                          <tr
                            key={`${rowKey}-${idx}`}
                            className="transition-colors hover:bg-slate-50/70"
                          >
                            <td className="whitespace-nowrap px-4 py-4 align-top text-xs font-medium text-slate-500">
                              {r.slno}
                            </td>
                            {selectedUlbs.length !== 1 && (
                              <td className="px-4 py-4 align-top">
                                <div className="font-semibold text-slate-800">{r.ulb}</div>
                                <div className="mt-0.5 text-xs text-slate-500">
                                  {r.orgCode ? `OrgCode: ${r.orgCode}` : 'No OrgCode'}
                                </div>
                              </td>
                            )}
                            <td className="px-4 py-4 align-top">
                              <div className="font-semibold text-slate-900">{r.payHeadDesc}</div>
                              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-600">
                                  {r.formulaCode || '—'}
                                </span>
                                {r.parseError && (
                                  <span
                                    title="Source JSON was truncated or malformed"
                                    className="inline-flex items-center gap-0.5 rounded bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-700"
                                  >
                                    <AlertTriangle className="h-3 w-3" />
                                    Partial
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-4 py-4 align-top">
                              <FormulaRulePills
                                conditions={r.conditions}
                                readableFormula={r.readableFormula}
                                parseError={r.parseError}
                                maxBranches={4}
                                onViewMore={() => setActiveRecord(r)}
                              />
                            </td>
                            <td
                              className="px-4 py-4 align-top"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <select
                                value={review.status}
                                onChange={(e) => updateReview(r, 'status', e.target.value)}
                                className={`w-full rounded-lg border px-2.5 py-1.5 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500/20 ${getStatusStyle(
                                  review.status
                                )}`}
                              >
                                {REVIEW_STATUS_OPTIONS.map((opt) => (
                                  <option
                                    key={opt.value}
                                    value={opt.value}
                                    className="bg-white text-slate-800"
                                  >
                                    {opt.label}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td
                              className="px-4 py-4 align-top"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {review.status === 'Clarification Needed' ||
                              review.status === 'Issue Found' ? (
                                <div
                                  className={`rounded-lg border border-slate-200 bg-slate-50/70 transition-all focus-within:border-indigo-400 focus-within:bg-white focus-within:ring-2 focus-within:ring-indigo-500/15 ${
                                    review.status === 'Issue Found'
                                      ? 'border-l-2 border-l-red-500'
                                      : 'border-l-2 border-l-amber-400'
                                  }`}
                                >
                                  <textarea
                                    rows={2}
                                    value={review.remarks}
                                    onChange={(e) => updateReview(r, 'remarks', e.target.value)}
                                    placeholder={
                                      review.status === 'Issue Found'
                                        ? 'Specify issue details...'
                                        : 'Specify clarification required...'
                                    }
                                    className="block w-full resize-none bg-transparent px-2.5 py-2 text-xs leading-relaxed text-slate-800 placeholder-slate-400 focus:outline-none"
                                  />
                                  {review.remarks.trim() && (
                                    <div className="border-t border-slate-200/60 px-2.5 py-1 text-[10px] font-medium text-emerald-600">
                                      Saved
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <span className="inline-block py-1.5 text-xs text-slate-400">
                                  {review.status === 'Verified' ? 'Verified · No remarks' : 'Not required'}
                                </span>
                              )}
                            </td>
                            <td className="whitespace-nowrap px-4 py-4 text-right align-top">
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    saveRowReview(r);
                                  }}
                                  disabled={savingRowKey === rowKey}
                                  className={`inline-flex items-center gap-1 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                                    dirtyRows[rowKey]
                                      ? 'border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700'
                                      : savedRowKey === rowKey
                                        ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                        : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'
                                  }`}
                                >
                                  {savingRowKey === rowKey ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : savedRowKey === rowKey ? (
                                    <Check className="h-3.5 w-3.5" />
                                  ) : (
                                    <Save className="h-3.5 w-3.5" />
                                  )}
                                  {savingRowKey === rowKey
                                    ? 'Saving'
                                    : savedRowKey === rowKey
                                      ? 'Saved'
                                      : 'Save'}
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setActiveRecord(r);
                                  }}
                                  className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-indigo-600 hover:border-indigo-300 hover:bg-indigo-50"
                                >
                                  <Eye className="h-3.5 w-3.5" />
                                  View
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Pagination */}
            {filteredRecords.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600">
                <div className="flex items-center gap-2">
                  <span>Rows per page:</span>
                  <select
                    value={pageSize}
                    onChange={(e) => setPageSize(Number(e.target.value))}
                    className="rounded border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none"
                  >
                    <option value={25}>25</option>
                    <option value={50}>50</option>
                    <option value={100}>100</option>
                  </select>
                  <span className="ml-2 tabular-nums">
                    Showing{' '}
                    <strong className="text-slate-900">
                      {((safePage - 1) * pageSize + 1).toLocaleString()}
                    </strong>
                    –
                    <strong className="text-slate-900">
                      {Math.min(safePage * pageSize, filteredRecords.length).toLocaleString()}
                    </strong>{' '}
                    of{' '}
                    <strong className="text-slate-900">
                      {filteredRecords.length.toLocaleString()}
                    </strong>
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Prev
                  </button>
                  <span className="px-2 font-medium tabular-nums text-slate-700">
                    Page {safePage} of {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                  >
                    Next
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Detail Modal */}
      {activeRecord && (
        <DetailModal
          record={activeRecord}
          fieldCatalog={fieldCatalog}
          onClose={() => setActiveRecord(null)}
        />
      )}
    </div>
  );
}
