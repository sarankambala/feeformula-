import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  FilterX,
  Loader2,
  Search,
} from 'lucide-react';
import FormulaRulePills from './components/FormulaRulePills';
import DetailModal from './components/DetailModal';
import SearchableSelect from './components/SearchableSelect';
import { exportFilteredData } from './utils/excelLoader';

export default function App() {
  const [records, setRecords] = useState([]);
  const [fieldCatalog, setFieldCatalog] = useState({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);

  // Filters (multi-select arrays)
  const [selectedUlbs, setSelectedUlbs] = useState([]);
  const [selectedPayHeads, setSelectedPayHeads] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');

  // Pagination, Modal & Download menu
  const [pageSize, setPageSize] = useState(25);
  const [currentPage, setCurrentPage] = useState(1);
  const [activeRecord, setActiveRecord] = useState(null);
  const [downloadOpen, setDownloadOpen] = useState(false);

  const downloadMenuRef = useRef(null);

  useEffect(() => {
    let cancelled = false;

    async function loadFormulas() {
      try {
        setLoading(true);
        const formulaRes = await fetch('/data/formulas.json');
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
      } catch (err) {
        if (!cancelled) setLoadError(err.message || 'Failed to load formula data');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadFormulas();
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

  // Filtered records
  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const ulbSet = selectedUlbs.length > 0 ? new Set(selectedUlbs) : null;
    const payHeadSet = selectedPayHeads.length > 0 ? new Set(selectedPayHeads) : null;

    return records.filter((r) => {
      if (ulbSet && !ulbSet.has(r.ulb)) return false;
      if (payHeadSet && !payHeadSet.has(r.payHeadDesc)) return false;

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
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [records, selectedUlbs, selectedPayHeads, searchQuery]);

  // Reset to page 1 when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [selectedUlbs, selectedPayHeads, searchQuery, pageSize]);

  const totalPages = Math.max(1, Math.ceil(filteredRecords.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedRecords = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredRecords.slice(start, start + pageSize);
  }, [filteredRecords, safePage, pageSize]);

  const hasActiveFilters =
    selectedUlbs.length > 0 ||
    selectedPayHeads.length > 0 ||
    searchQuery.trim() !== '';

  const clearFilters = () => {
    setSelectedUlbs([]);
    setSelectedPayHeads([]);
    setSearchQuery('');
  };

  const handleDownload = (format) => {
    setDownloadOpen(false);
    exportFilteredData(filteredRecords, format);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Clean Top Header */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <div>
            <h1 className="text-lg font-bold tracking-tight text-slate-900 sm:text-xl">
              APDPMS Fee Structure Directory
            </h1>
          </div>

          {/* Download Dropdown */}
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
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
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
                <div className="relative md:col-span-5">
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

                <div className="md:col-span-3">
                  <SearchableSelect
                    value={selectedPayHeads}
                    onChange={setSelectedPayHeads}
                    options={payHeadSelectOptions}
                    allLabel="Select Pay Head (All)"
                    selectedLabelSuffix="Pay Heads selected"
                    searchPlaceholder="Filter by Pay Head..."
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
                        {selectedUlbs.length !== 1 && (
                          <th className="w-56 px-4 py-3">ULB</th>
                        )}
                        <th className="w-64 px-4 py-3">Pay Head &amp; Code</th>
                        <th className="min-w-[420px] px-4 py-3">Fee Calculation</th>
                        <th className="w-24 whitespace-nowrap px-4 py-3 text-right">Details</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/80">
                      {paginatedRecords.map((r, idx) => (
                        <tr
                          key={`${r.slno}_${r.formulaCode}-${idx}`}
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
                          <td className="whitespace-nowrap px-4 py-4 text-right align-top">
                            <button
                              type="button"
                              onClick={() => setActiveRecord(r)}
                              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-indigo-600 shadow-2xs transition-colors hover:border-indigo-300 hover:bg-indigo-50"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              View
                            </button>
                          </td>
                        </tr>
                      ))}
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
