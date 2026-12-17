import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  FileSpreadsheet,
  FilterX,
  Loader2,
  Search,
  Upload,
} from 'lucide-react';
import FormulaRulePills from './components/FormulaRulePills';
import DetailModal from './components/DetailModal';
import { exportFilteredCSV, parseUploadedFile } from './utils/excelLoader';

export default function App() {
  const [records, setRecords] = useState([]);
  const [fieldCatalog, setFieldCatalog] = useState({});
  const [loadError, setLoadError] = useState(null);
  const [sourceLabel, setSourceLabel] = useState('');
  const [uploading, setUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  // Filters
  const [selectedUlb, setSelectedUlb] = useState('');
  const [selectedPayHead, setSelectedPayHead] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // Pagination & Modal
  const [pageSize, setPageSize] = useState(25);
  const [currentPage, setCurrentPage] = useState(1);
  const [activeRecord, setActiveRecord] = useState(null);

  const fileInputRef = useRef(null);

  // ULB options sorted alphabetically for easy dropdown selection
  const ulbOptions = useMemo(() => {
    const map = new Map();
    for (const r of records) {
      if (!r.ulb) continue;
      const existing = map.get(r.ulb);
      if (existing) {
        existing.count += 1;
        if (!existing.orgCode && r.orgCode) existing.orgCode = r.orgCode;
      } else {
        map.set(r.ulb, { name: r.ulb, orgCode: r.orgCode, count: 1 });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [records]);

  // Pay Head options sorted alphabetically
  const payHeadOptions = useMemo(() => {
    const set = new Set();
    for (const r of records) {
      if (r.payHeadDesc) set.add(r.payHeadDesc);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [records]);

  // Filtered records
  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records.filter((r) => {
      if (selectedUlb && r.ulb !== selectedUlb) return false;
      if (selectedPayHead && r.payHeadDesc !== selectedPayHead) return false;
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
  }, [records, selectedUlb, selectedPayHead, searchQuery]);

  // Reset to page 1 when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [selectedUlb, selectedPayHead, searchQuery, pageSize]);

  const totalPages = Math.max(1, Math.ceil(filteredRecords.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedRecords = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredRecords.slice(start, start + pageSize);
  }, [filteredRecords, safePage, pageSize]);

  const hasActiveFilters =
    selectedUlb !== '' || selectedPayHead !== '' || searchQuery.trim() !== '';

  const clearFilters = () => {
    setSelectedUlb('');
    setSelectedPayHead('');
    setSearchQuery('');
  };

  const processFile = async (file) => {
    if (!file) return;
    try {
      setUploading(true);
      setLoadError(null);
      const parsed = await parseUploadedFile(file);
      setRecords(parsed.records);
      setFieldCatalog(parsed.fieldCatalog);
      setSourceLabel(file.name);
      clearFilters();
    } catch (err) {
      setLoadError(err.message || 'Failed to parse uploaded file');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    processFile(file);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    processFile(file);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Clean Top Header */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <div>
            <h1 className="text-lg font-bold tracking-tight text-slate-900 sm:text-xl">
              APDPMS Fee Formula Explorer
            </h1>
            <p className="text-xs text-slate-500">
              {records.length > 0 ? (
                <span>
                  File: <span className="font-medium text-slate-700">{sourceLabel}</span> ·{' '}
                  {records.length.toLocaleString()} entries · {ulbOptions.length} ULBs ·{' '}
                  {payHeadOptions.length} Pay Heads
                </span>
              ) : (
                <span>Upload an APDPMS fee formula Excel (.xlsx) or CSV file to view</span>
              )}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFileUpload}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 sm:text-sm"
            >
              {uploading ? (
                <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
              ) : (
                <Upload className="h-4 w-4 text-indigo-600" />
              )}
              <span>{records.length > 0 ? 'Upload New File' : 'Upload Excel / CSV'}</span>
            </button>
            {records.length > 0 && (
              <button
                type="button"
                onClick={() => exportFilteredCSV(filteredRecords)}
                disabled={filteredRecords.length === 0}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 sm:text-sm"
              >
                <Download className="h-4 w-4" />
                <span>Export CSV</span>
              </button>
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

        {records.length === 0 ? (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => !uploading && fileInputRef.current?.click()}
            className={`mx-auto mt-10 flex max-w-xl cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-14 text-center transition-colors ${
              isDragging
                ? 'border-indigo-500 bg-indigo-50/60'
                : 'border-slate-300 bg-white hover:border-indigo-400 hover:bg-slate-50/60'
            }`}
          >
            {uploading ? (
              <>
                <Loader2 className="h-10 w-10 animate-spin text-indigo-600" />
                <p className="mt-4 text-base font-semibold text-slate-900">
                  Parsing fee formulas...
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Converting JSONLogic rules into readable format
                </p>
              </>
            ) : (
              <>
                <div className="rounded-full bg-indigo-50 p-3.5 text-indigo-600">
                  <FileSpreadsheet className="h-8 w-8" />
                </div>
                <h2 className="mt-4 text-base font-bold text-slate-900">
                  Upload Fee Formula Excel or CSV
                </h2>
                <p className="mt-1.5 max-w-md text-sm text-slate-500">
                  Drag and drop your <code className="rounded bg-slate-100 px-1 py-0.5 text-xs">.xlsx</code> or{' '}
                  <code className="rounded bg-slate-100 px-1 py-0.5 text-xs">.csv</code> file here, or click to browse.
                </p>
                <span className="mt-5 inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-2xs hover:bg-indigo-700">
                  <Upload className="h-4 w-4" />
                  Select File
                </span>
                <p className="mt-4 text-xs text-slate-400">
                  Processed locally in your browser — no data is sent to any server.
                </p>
              </>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {/* Simple Search & Filter Bar */}
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
              <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
                <div className="relative md:col-span-5">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search ULB, Pay Head, Formula Code, or keyword..."
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-800 placeholder-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>

                <div className="md:col-span-3">
                  <select
                    value={selectedUlb}
                    onChange={(e) => setSelectedUlb(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  >
                    <option value="">All ULBs ({ulbOptions.length})</option>
                    {ulbOptions.map((u) => (
                      <option key={u.name} value={u.name}>
                        {u.name}
                        {u.orgCode ? ` (${u.orgCode})` : ''} — {u.count}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-3">
                  <select
                    value={selectedPayHead}
                    onChange={(e) => setSelectedPayHead(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  >
                    <option value="">All Pay Heads ({payHeadOptions.length})</option>
                    {payHeadOptions.map((ph) => (
                      <option key={ph} value={ph}>
                        {ph}
                      </option>
                    ))}
                  </select>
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
                    <span className="text-xs font-medium text-slate-400">
                      {filteredRecords.length.toLocaleString()} rows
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
                        {!selectedUlb && <th className="w-56 px-4 py-3">ULB</th>}
                        <th className="w-64 px-4 py-3">Pay Head &amp; Code</th>
                        <th className="min-w-[400px] px-4 py-3">Fee Calculation</th>
                        <th className="w-24 whitespace-nowrap px-4 py-3 text-right">Details</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/80">
                      {paginatedRecords.map((r, idx) => (
                        <tr
                          key={`${r.slno}-${r.formulaCode}-${idx}`}
                          onClick={() => setActiveRecord(r)}
                          className="cursor-pointer transition-colors hover:bg-slate-50"
                        >
                          <td className="whitespace-nowrap px-4 py-4 align-top text-xs font-medium text-slate-500">
                            {r.slno}
                          </td>
                          {!selectedUlb && (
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
                            />
                          </td>
                          <td className="whitespace-nowrap px-4 py-4 text-right align-top">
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
