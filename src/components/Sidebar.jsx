import React, { useMemo, useState } from 'react';
import { Building2, Search, X } from 'lucide-react';

export default function Sidebar({
  ulbList,
  totalCount,
  selectedUlb,
  onSelectUlb,
  isOpen,
  onClose,
}) {
  const [ulbSearch, setUlbSearch] = useState('');

  const filteredUlbs = useMemo(() => {
    const q = ulbSearch.trim().toLowerCase();
    if (!q) return ulbList;
    return ulbList.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        (u.orgCode && u.orgCode.toLowerCase().includes(q))
    );
  }, [ulbList, ulbSearch]);

  return (
    <>
      {/* Mobile backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 backdrop-blur-[1px] lg:hidden"
          onClick={onClose}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-72 shrink-0 flex-col border-r border-slate-200 bg-white transition-transform duration-200 lg:static lg:translate-x-0 ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
            <Building2 className="h-4 w-4 text-indigo-600" />
            <span>ULB Directory</span>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
              {ulbList.length}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 lg:hidden"
            aria-label="Close sidebar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Search ULBs */}
        <div className="border-b border-slate-200 p-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={ulbSearch}
              onChange={(e) => setUlbSearch(e.target.value)}
              placeholder="Filter ULB or OrgCode..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-7 text-sm text-slate-800 placeholder-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
            {ulbSearch && (
              <button
                type="button"
                onClick={() => setUlbSearch('')}
                className="absolute right-2 top-2 text-slate-400 hover:text-slate-600"
                aria-label="Clear ULB filter"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        {/* ULB List */}
        <div className="custom-scrollbar flex-1 overflow-y-auto p-2">
          <button
            type="button"
            onClick={() => {
              onSelectUlb(null);
              onClose();
            }}
            className={`mb-1 flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm transition-colors ${
              selectedUlb === null
                ? 'bg-indigo-50 font-semibold text-indigo-700 ring-1 ring-indigo-200'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            <span>All ULBs</span>
            <span
              className={`rounded-full px-2 py-0.5 text-xs font-medium tabular-nums ${
                selectedUlb === null
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {totalCount.toLocaleString()}
            </span>
          </button>

          <div className="my-1.5 border-t border-slate-100" />

          {filteredUlbs.length === 0 ? (
            <p className="px-3 py-6 text-center text-xs text-slate-400">
              No ULB matching &ldquo;{ulbSearch}&rdquo;
            </p>
          ) : (
            <div className="space-y-0.5">
              {filteredUlbs.map((u) => {
                const isSelected = selectedUlb === u.name;
                return (
                  <button
                    key={u.name}
                    type="button"
                    onClick={() => {
                      onSelectUlb(u.name);
                      onClose();
                    }}
                    title={`${u.name}${u.orgCode ? ` (OrgCode: ${u.orgCode})` : ''}`}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors ${
                      isSelected
                        ? 'bg-indigo-50 font-semibold text-indigo-700 ring-1 ring-indigo-200'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium">{u.name}</div>
                      <div className="mt-0.5 flex items-center gap-1.5">
                        <span
                          className={`inline-block rounded px-1.5 py-0.2 font-mono text-[10px] ${
                            u.orgCode
                              ? isSelected
                                ? 'bg-indigo-100 text-indigo-700'
                                : 'bg-slate-100 text-slate-500'
                              : 'bg-amber-50 text-amber-600'
                          }`}
                        >
                          {u.orgCode ? `Org: ${u.orgCode}` : 'No OrgCode'}
                        </span>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium tabular-nums ${
                        isSelected
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {u.count}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
