import React from 'react';

/**
 * Clean up technical codes like "Residential (001)", "RCC (000)", "Ground Floor (1)" -> "Residential", "RCC", "Ground Floor"
 * and convert comparison operators into plain English.
 */
export function humanizeConditionText(text) {
  if (!text) return '';
  return text
    .replace(/\s*\(([A-Z0-9]{1,6})\)/g, '')
    .replace(/\s*=\s*/g, ' is ')
    .replace(/\s*≠\s*/g, ' is not ')
    .replace(/\s+NOT IN\s+/g, ' is not one of ')
    .replace(/\s+IN\s+/g, ' is one of ');
}

/**
 * Format a potentially nested formula string (including `SUM over slabs (IF ... | ELSE IF ...)`
 * and nested `THEN IF ...`) into clean, indented pseudocode lines.
 */
export function formatReadableLines(rawText) {
  if (!rawText) return [];
  const text = humanizeConditionText(rawText.trim());
  const lines = [];

  function processExpr(expr, indent) {
    const trimmed = expr.trim();
    if (!trimmed) return;

    // Handle "SUM over <collection> (...)"
    const sumMatch = trimmed.match(/^SUM over ([^\s(]+)\s*\(([\s\S]*)\)$/);
    if (sumMatch) {
      lines.push({ indent, keyword: 'SUM OVER', text: `${sumMatch[1]}:` });
      processExpr(sumMatch[2], indent + 1);
      return;
    }

    // Split top-level branches separated by " | " (outside parentheses)
    const branches = splitTopLevelPipe(trimmed);
    if (branches.length > 1) {
      for (const b of branches) {
        processBranch(b.trim(), indent);
      }
      return;
    }

    processBranch(trimmed, indent);
  }

  function processBranch(branch, indent) {
    if (branch.startsWith('ELSE IF ')) {
      const rest = branch.slice('ELSE IF '.length);
      const thenIdx = findTopLevelThen(rest);
      if (thenIdx !== -1) {
        const cond = rest.slice(0, thenIdx).trim();
        const res = rest.slice(thenIdx + ' THEN '.length).trim();
        lines.push({ indent, keyword: 'ELSE IF', text: cond });
        processResult(res, indent + 1);
        return;
      }
    } else if (branch.startsWith('IF ')) {
      const rest = branch.slice('IF '.length);
      const thenIdx = findTopLevelThen(rest);
      if (thenIdx !== -1) {
        const cond = rest.slice(0, thenIdx).trim();
        const res = rest.slice(thenIdx + ' THEN '.length).trim();
        lines.push({ indent, keyword: 'IF', text: cond });
        processResult(res, indent + 1);
        return;
      }
    } else if (branch.startsWith('ELSE ')) {
      const res = branch.slice('ELSE '.length).trim();
      lines.push({ indent, keyword: 'ELSE', text: '' });
      processResult(res, indent + 1, true);
      return;
    }

    lines.push({ indent, keyword: null, text: branch });
  }

  function processResult(res, indent, isElseBody = false) {
    if (res.startsWith('IF ') || res.startsWith('SUM over ')) {
      processExpr(res, indent);
    } else if (isElseBody) {
      lines.push({ indent, keyword: null, text: res, isResult: true });
    } else {
      lines.push({ indent, keyword: 'THEN', text: res, isResult: true });
    }
  }

  processExpr(text, 0);
  return lines;
}

function splitTopLevelPipe(str) {
  const parts = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch === '(' || ch === '[') depth++;
    else if (ch === ')' || ch === ']') depth = Math.max(0, depth - 1);
    else if (depth === 0 && str.slice(i, i + 3) === ' | ') {
      parts.push(str.slice(start, i));
      start = i + 3;
      i += 2;
    }
  }
  parts.push(str.slice(start));
  return parts;
}

function findTopLevelThen(str) {
  let depth = 0;
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch === '(' || ch === '[') depth++;
    else if (ch === ')' || ch === ']') depth = Math.max(0, depth - 1);
    else if (depth === 0 && str.slice(i, i + 6) === ' THEN ') {
      return i;
    }
  }
  return -1;
}

function getKeywordClass(keyword) {
  switch (keyword) {
    case 'IF':
    case 'ELSE IF':
      return 'font-bold text-blue-700';
    case 'THEN':
      return 'font-bold text-emerald-700';
    case 'ELSE':
      return 'font-bold text-slate-600';
    case 'SUM OVER':
      return 'font-bold text-purple-700';
    default:
      return '';
  }
}

/**
 * Renders fee calculation rules in a clean, indented code-style pseudocode block
 * so IF / ELSE IF / THEN / ELSE and SUM OVER blocks are immediately scannable.
 */
export default function FormulaRulePills({
  conditions,
  readableFormula,
  parseError,
  maxBranches = 4,
  onViewMore,
}) {
  if (!conditions || conditions.length === 0) {
    return (
      <pre
        className={`whitespace-pre-wrap rounded-lg border px-3 py-2 font-mono text-xs leading-relaxed ${
          parseError
            ? 'border-amber-200 bg-amber-50/70 text-amber-800'
            : 'border-slate-200 bg-slate-50 text-slate-700'
        }`}
      >
        {readableFormula}
      </pre>
    );
  }

  // If it's a single FORMULA (e.g. SUM over slabs (...)), expand into structured lines
  if (conditions.length === 1 && conditions[0].type === 'FORMULA') {
    const allLines = formatReadableLines(conditions[0].result);
    const maxLines = maxBranches ? maxBranches * 3 : 0;
    const visibleLines = maxLines && allLines.length > maxLines ? allLines.slice(0, maxLines) : allLines;
    const remainingLines = allLines.length - visibleLines.length;

    return (
      <div className="rounded-lg border border-slate-200 bg-slate-50/80 px-3.5 py-2.5 font-mono text-[12.5px] leading-relaxed">
        <div className="space-y-0.5">
          {visibleLines.map((line, idx) => (
            <div key={idx} style={{ paddingLeft: `${line.indent * 16}px` }}>
              {line.keyword && (
                <span className={`${getKeywordClass(line.keyword)} mr-1.5`}>
                  {line.keyword}
                </span>
              )}
              <span className={line.isResult ? 'font-semibold text-slate-900' : 'text-slate-800'}>
                {line.text}
              </span>
            </div>
          ))}
        </div>
        {remainingLines > 0 && (
          <div className="mt-2 border-t border-slate-200/70 pt-1.5 font-sans text-xs font-medium text-indigo-600">
            {onViewMore ? (
              <button
                type="button"
                onClick={onViewMore}
                className="cursor-pointer font-medium text-indigo-600 hover:text-indigo-800 hover:underline"
              >
                + {remainingLines} more lines (click to view full formula)
              </button>
            ) : (
              <span>+ {remainingLines} more lines (click View for full formula)</span>
            )}
          </div>
        )}
      </div>
    );
  }

  const visible = maxBranches ? conditions.slice(0, maxBranches) : conditions;
  const remaining = conditions.length - visible.length;

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50/80 px-3.5 py-2.5 font-mono text-[12.5px] leading-relaxed">
      <div className="space-y-2">
        {visible.map((branch, idx) => {
          if (branch.type === 'ELSE') {
            const resLines = formatReadableLines(branch.result);
            return (
              <div key={idx} className={idx > 0 ? 'border-t border-slate-200/70 pt-1.5' : ''}>
                <span className="font-bold text-slate-600">ELSE</span>
                <div className="pl-4 space-y-0.5">
                  {resLines.map((line, lIdx) => (
                    <div key={lIdx} style={{ paddingLeft: `${line.indent * 16}px` }}>
                      {line.keyword && (
                        <span className={`${getKeywordClass(line.keyword)} mr-1.5`}>
                          {line.keyword}
                        </span>
                      )}
                      <span className="font-semibold text-emerald-800">{line.text}</span>
                    </div>
                  ))}
                </div>
              </div>
            );
          }

          const condText = humanizeConditionText(branch.condition);
          const resLines = formatReadableLines(branch.result);

          return (
            <div key={idx} className={idx > 0 ? 'border-t border-slate-200/70 pt-1.5' : ''}>
              <div>
                <span className="font-bold text-blue-700">{branch.type} </span>
                <span className="text-slate-800">{condText}</span>
              </div>
              <div className="pl-4 space-y-0.5">
                {resLines.length === 1 && !resLines[0].keyword ? (
                  <div>
                    <span className="font-bold text-emerald-700">THEN </span>
                    <span className="font-semibold text-slate-900">{resLines[0].text}</span>
                  </div>
                ) : (
                  resLines.map((line, lIdx) => (
                    <div key={lIdx} style={{ paddingLeft: `${line.indent * 16}px` }}>
                      {line.keyword && (
                        <span className={`${getKeywordClass(line.keyword)} mr-1.5`}>
                          {line.keyword}
                        </span>
                      )}
                      <span className={line.isResult ? 'font-semibold text-slate-900' : 'text-slate-800'}>
                        {line.text}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          );
        })}
      </div>

      {remaining > 0 && (
        <div className="mt-2 border-t border-slate-200/70 pt-1.5 font-sans text-xs font-medium text-indigo-600">
          {onViewMore ? (
            <button
              type="button"
              onClick={onViewMore}
              className="cursor-pointer font-medium text-indigo-600 hover:text-indigo-800 hover:underline"
            >
              + {remaining} more {remaining === 1 ? 'branch' : 'branches'} (click to view full formula)
            </button>
          ) : (
            <span>
              + {remaining} more {remaining === 1 ? 'branch' : 'branches'} (click View for full formula)
            </span>
          )}
        </div>
      )}
    </div>
  );
}
