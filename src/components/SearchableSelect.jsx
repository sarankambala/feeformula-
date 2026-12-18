import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search, X } from 'lucide-react';

/**
 * Clean, bounded searchable multi-select dropdown with checkboxes.
 * Expects `value` to be an array of selected option values (string[]).
 */
export default function SearchableSelect({
  value = [],
  onChange,
  options,
  allLabel,
  selectedLabelSuffix = 'selected',
  searchPlaceholder = 'Type to search...',
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    function handleOutside(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    if (open && inputRef.current) {
      inputRef.current.focus();
    }
    if (!open) {
      setQuery('');
    }
  }, [open]);

  const selectedSet = useMemo(() => new Set(value), [value]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        (o.sublabel && o.sublabel.toLowerCase().includes(q))
    );
  }, [options, query]);

  const toggleOption = (optValue) => {
    if (selectedSet.has(optValue)) {
      onChange(value.filter((v) => v !== optValue));
    } else {
      onChange([...value, optValue]);
    }
  };

  const buttonText = useMemo(() => {
    if (value.length === 0) return allLabel;
    if (value.length === 1) {
      const found = options.find((o) => o.value === value[0]);
      return found ? found.label : value[0];
    }
    return `${value.length} ${selectedLabelSuffix}`;
  }, [value, options, allLabel, selectedLabelSuffix]);

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="flex w-full items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-left text-sm transition-colors hover:bg-white focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
      >
        <span
          className={`truncate ${
            value.length > 0 ? 'font-medium text-slate-900' : 'text-slate-500'
          }`}
        >
          {buttonText}
        </span>
        <div className="flex shrink-0 items-center gap-1">
          {value.length > 0 && (
            <span
              role="button"
              tabIndex={-1}
              onClick={(e) => {
                e.stopPropagation();
                onChange([]);
              }}
              className="rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
              title="Clear selection"
            >
              <X className="h-3.5 w-3.5" />
            </span>
          )}
          <ChevronDown className="h-4 w-4 text-slate-400" />
        </div>
      </button>

      {open && (
        <div className="absolute left-0 z-40 mt-1.5 w-full min-w-[270px] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
          {/* Search bar inside dropdown */}
          <div className="border-b border-slate-100 p-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={searchPlaceholder}
                className="w-full rounded-md border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-2.5 text-xs text-slate-800 placeholder-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          {/* Quick Actions */}
          <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/60 px-3 py-1.5 text-[11px]">
            <button
              type="button"
              onClick={() => onChange([])}
              className={`font-medium ${
                value.length === 0 ? 'text-indigo-600' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              All (Clear)
            </button>
            {filtered.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  const merged = new Set(value);
                  filtered.forEach((o) => merged.add(o.value));
                  onChange(Array.from(merged));
                }}
                className="font-medium text-indigo-600 hover:text-indigo-700"
              >
                Select All{query.trim() ? ' Shown' : ''}
              </button>
            )}
          </div>

          {/* Checkbox Options */}
          <div className="custom-scrollbar max-h-64 overflow-y-auto p-1">
            {filtered.length === 0 ? (
              <p className="px-3 py-4 text-center text-xs text-slate-400">
                No matches found
              </p>
            ) : (
              filtered.map((opt) => {
                const isSelected = selectedSet.has(opt.value);
                return (
                  <button
                    key={opt.value}
                    type="button"
                    title={opt.label}
                    onClick={() => toggleOption(opt.value)}
                    className={`flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs transition-colors ${
                      isSelected
                        ? 'bg-indigo-50/70 font-medium text-indigo-900'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                        isSelected
                          ? 'border-indigo-600 bg-indigo-600 text-white'
                          : 'border-slate-300 bg-white'
                      }`}
                    >
                      {isSelected && <Check className="h-3 w-3 stroke-[3]" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate">{opt.label}</div>
                      {opt.sublabel && (
                        <div className="mt-0.5 truncate text-[11px] text-slate-400">
                          {opt.sublabel}
                        </div>
                      )}
                    </div>
                    {opt.count !== undefined && (
                      <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium tabular-nums text-slate-600">
                        {opt.count.toLocaleString()}
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
