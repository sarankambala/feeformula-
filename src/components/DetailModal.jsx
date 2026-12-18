import React, { useState } from 'react';
import {
  AlertTriangle,
  Check,
  Code2,
  Copy,
  FileText,
  GitBranch,
  ListChecks,
  X,
} from 'lucide-react';
import FormulaRulePills, { formatReadableLines, humanizeConditionText } from './FormulaRulePills';
import VisualFormulaTree from './VisualFormulaTree';

export default function DetailModal({ record, fieldCatalog, onClose }) {
  const [activeTab, setActiveTab] = useState('breakdown');
  const [copied, setCopied] = useState(false);

  if (!record) return null;

  const handleCopy = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback
    }
  };

  const formattedPlainText =
    record.conditions && record.conditions.length > 0
      ? record.conditions
          .map((b) => {
            if (b.type === 'FORMULA') {
              return formatReadableLines(b.result)
                .map((l) => `${'  '.repeat(l.indent)}${l.keyword ? `${l.keyword} ` : ''}${l.text}`)
                .join('\n');
            }
            if (b.type === 'ELSE') {
              const body = formatReadableLines(b.result)
                .map((l) => `${'  '.repeat(l.indent + 1)}${l.keyword ? `${l.keyword} ` : ''}${l.text}`)
                .join('\n');
              return `ELSE\n${body}`;
            }
            const body = formatReadableLines(b.result)
              .map((l) => `${'  '.repeat(l.indent + 1)}${l.keyword ? `${l.keyword} ` : ''}${l.text}`)
              .join('\n');
            return `${b.type} ${humanizeConditionText(b.condition)}\n  THEN\n${body}`;
          })
          .join('\n\n')
      : record.readableFormula;

  const rawJsonString =
    typeof record.rawLogic === 'string'
      ? record.rawLogic
      : JSON.stringify(record.rawLogic, null, 2);

  const variableDetails = record.fieldsUsed.map((label) => {
    const meta = fieldCatalog?.[label];
    return {
      label,
      field: meta?.field || null,
      listValues: meta?.listValues || [],
    };
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 bg-slate-50/80 px-6 py-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded bg-slate-200 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700">
                Sl.No #{record.slno}
              </span>
              <span className="rounded bg-indigo-50 px-2 py-0.5 font-mono text-xs font-semibold text-indigo-700 ring-1 ring-indigo-200">
                {record.formulaCode || 'No FormulaCode'}
              </span>
              <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-600 ring-1 ring-slate-200">
                {record.orgCode ? `OrgCode: ${record.orgCode}` : 'OrgCode: N/A'}
              </span>
              {record.parseError && (
                <span className="inline-flex items-center gap-1 rounded bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700 ring-1 ring-amber-200">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Partial / Malformed Source JSON
                </span>
              )}
            </div>
            <h2 className="mt-2 text-lg font-bold text-slate-900">
              {record.payHeadDesc || 'Unnamed Pay Head'}
              {record.payHeadId && (
                <span className="ml-2 text-sm font-normal text-slate-500">
                  (PayHeadID: {record.payHeadId})
                </span>
              )}
            </h2>
            <p className="mt-0.5 text-sm font-medium text-slate-600">{record.ulb}</p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-slate-200 bg-white px-6">
          <button
            type="button"
            onClick={() => setActiveTab('breakdown')}
            className={`flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-medium transition-colors ${
              activeTab === 'breakdown'
                ? 'border-indigo-600 text-indigo-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <ListChecks className="h-4 w-4" />
            Readable Breakdown
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('structure')}
            className={`flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-medium transition-colors ${
              activeTab === 'structure'
                ? 'border-indigo-600 text-indigo-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <GitBranch className="h-4 w-4" />
            Formula Structure
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('copyable')}
            className={`flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-medium transition-colors ${
              activeTab === 'copyable'
                ? 'border-indigo-600 text-indigo-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <FileText className="h-4 w-4" />
            Copyable Formula
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('raw')}
            className={`flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-medium transition-colors ${
              activeTab === 'raw'
                ? 'border-indigo-600 text-indigo-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Code2 className="h-4 w-4" />
            Raw JSON
          </button>
        </div>

        {/* Tab Body */}
        <div className="custom-scrollbar flex-1 overflow-y-auto p-6">
          {activeTab === 'breakdown' && (
            <div className="space-y-6">
              {/* Metadata Summary Cards (matching live APDPMS header fields) */}
              <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 sm:grid-cols-3">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Payment Head
                  </div>
                  <div className="mt-1 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800">
                    {record.payHeadDesc || '—'}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Formula Code
                  </div>
                  <div className="mt-1 rounded-md border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs font-semibold text-indigo-700">
                    {record.formulaCode || '—'}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    ULB / Authority
                  </div>
                  <div className="mt-1 truncate rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800" title={record.ulb}>
                    {record.ulb}{record.orgCode ? ` (${record.orgCode})` : ''}
                  </div>
                </div>
              </div>

              {/* Clear Human-Readable Formula */}
              <div>
                <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  How This Fee Is Calculated ({record.conditions?.length || 0}{' '}
                  {record.conditions?.length === 1 ? 'Rule' : 'Branches'})
                </h3>
                <FormulaRulePills
                  conditions={record.conditions}
                  readableFormula={record.readableFormula}
                  parseError={record.parseError}
                  maxBranches={0}
                />
              </div>

              {/* Input Variables & Decoded Values */}
              <div>
                <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Input Variables &amp; Coded Values ({variableDetails.length})
                </h3>
                {variableDetails.length === 0 ? (
                  <p className="text-sm text-slate-500">No input variables detected.</p>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {variableDetails.map((v, idx) => (
                      <div
                        key={idx}
                        className="rounded-lg border border-slate-200 bg-white p-3.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-slate-900">
                            {v.label}
                          </span>
                          {v.field && (
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-500">
                              {v.field}
                            </span>
                          )}
                        </div>
                        {v.listValues.length > 0 ? (
                          <div className="mt-2.5 flex max-h-40 flex-wrap gap-1.5 overflow-y-auto border-t border-slate-100 pt-2.5">
                            {v.listValues.map((lv) => (
                              <span
                                key={lv.value}
                                title={`Code: ${lv.value}`}
                                className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-medium text-slate-700"
                              >
                                {lv.title}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <p className="mt-1.5 text-xs text-slate-400">
                            Numeric / Continuous input
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'structure' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-sm text-slate-600">
                  Nested rule-builder tree matching the live APDPMS configuration layout.
                </p>
              </div>
              {record.rawLogic?.logic ? (
                <VisualFormulaTree rawLogic={record.rawLogic} fieldCatalog={fieldCatalog} />
              ) : (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
                  Visual tree unavailable for this entry ({record.readableFormula}).
                </div>
              )}
            </div>
          )}

          {activeTab === 'copyable' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-sm text-slate-600">
                  Plain-text human-readable formula ready to copy into documentation or spreadsheets.
                </p>
                <button
                  type="button"
                  onClick={() => handleCopy(formattedPlainText)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      Copied!
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy Formula
                    </>
                  )}
                </button>
              </div>
              <pre className="overflow-x-auto whitespace-pre-wrap rounded-lg border border-slate-200 bg-slate-50 p-4 font-mono text-xs leading-relaxed text-slate-800">
                {formattedPlainText}
              </pre>
            </div>
          )}

          {activeTab === 'raw' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-sm text-slate-600">
                  Original <code className="rounded bg-slate-100 px-1 py-0.5 text-xs">FormulaExpression</code> JSONLogic payload.
                </p>
                <button
                  type="button"
                  onClick={() => handleCopy(rawJsonString)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      Copied!
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy JSON
                    </>
                  )}
                </button>
              </div>
              <pre className="max-h-[55vh] overflow-auto rounded-lg border border-slate-200 bg-slate-900 p-4 font-mono text-xs leading-relaxed text-slate-100">
                {rawJsonString}
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
