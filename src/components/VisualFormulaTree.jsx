import React from 'react';

/**
 * Build a quick lookup map from raw field name (e.g., SancPropPlotUse) -> { label, valueMap }
 * using the global fieldCatalog (keyed by label).
 */
function buildFieldLookup(fieldCatalog = {}) {
  const byField = {};
  for (const meta of Object.values(fieldCatalog)) {
    if (!meta || !meta.field) continue;
    const valueMap = {};
    for (const lv of meta.listValues || []) {
      valueMap[String(lv.value)] = String(lv.title);
    }
    byField[meta.field] = {
      label: meta.label || meta.field,
      valueMap,
    };
  }
  return byField;
}

function normalizeVar(raw) {
  if (typeof raw !== 'string') return String(raw);
  return raw.startsWith('current.') ? raw.slice('current.'.length) : raw;
}

function getVarName(node) {
  if (node && typeof node === 'object' && !Array.isArray(node) && typeof node.var === 'string') {
    return normalizeVar(node.var);
  }
  return null;
}

function resolveFieldLabel(varName, byField) {
  if (varName === 'constone') return 'Constant (1)';
  if (varName === 'accumulator') return 'Running Total';
  return byField[varName]?.label || varName;
}

function resolveValueText(val, fieldName, byField) {
  if (val === null || val === undefined) return 'null';
  const str = String(val);
  if (fieldName && byField[fieldName]?.valueMap?.[str] !== undefined) {
    return byField[fieldName].valueMap[str];
  }
  return str;
}

function GroupHeader({ activeOp, isElse = false, extraLabel = null }) {
  const ops = ['IF', 'MODULUS', 'SUBTRACT', 'DIVIDE', 'MULTIPLY', 'ADD', 'AND', 'OR'];
  if (isElse) {
    return (
      <div className="mb-2 flex items-center gap-2 border-b border-slate-200 pb-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-200 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
          <span className="h-2 w-2 rounded-full bg-slate-600" />
          ELSE
        </span>
        <span className="text-xs text-slate-500">Fallback when above conditions do not match</span>
      </div>
    );
  }

  return (
    <div className="mb-2.5 flex flex-wrap items-center gap-3 border-b border-slate-200 pb-2">
      {ops.map((op) => {
        const isActive = op === activeOp;
        return (
          <span
            key={op}
            className={`inline-flex items-center gap-1.5 text-[11px] ${
              isActive ? 'font-bold text-indigo-700' : 'text-slate-400'
            }`}
          >
            <span
              className={`flex h-3.5 w-3.5 items-center justify-center rounded-full border ${
                isActive ? 'border-indigo-600 bg-indigo-50' : 'border-slate-300 bg-white'
              }`}
            >
              {isActive && <span className="h-2 w-2 rounded-full bg-indigo-600" />}
            </span>
            {op}
          </span>
        );
      })}
      {extraLabel && (
        <span className="ml-auto rounded bg-purple-50 px-2 py-0.5 text-[11px] font-semibold text-purple-700 ring-1 ring-purple-200">
          {extraLabel}
        </span>
      )}
    </div>
  );
}

function StatementRow({ left, op, right, isResult = false }) {
  return (
    <div
      className={`grid grid-cols-1 gap-2 rounded-lg border p-2 sm:grid-cols-12 ${
        isResult
          ? 'border-emerald-200 bg-emerald-50/50'
          : 'border-slate-200 bg-white'
      }`}
    >
      <div className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-800 sm:col-span-5">
        {left}
      </div>
      <div className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-xs font-semibold text-indigo-700 sm:col-span-2 sm:text-center">
        {op}
      </div>
      <div className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 sm:col-span-5">
        {right}
      </div>
    </div>
  );
}

function formatSimpleExpr(node, byField) {
  if (node === null || node === undefined) return 'null';
  if (typeof node === 'number' || typeof node === 'string' || typeof node === 'boolean') {
    return String(node);
  }
  if (typeof node !== 'object') return String(node);
  if (node.var) {
    return resolveFieldLabel(normalizeVar(node.var), byField);
  }
  const op = Object.keys(node)[0];
  const args = node[op];
  if (!Array.isArray(args)) return `${op}(${formatSimpleExpr(args, byField)})`;
  const filtered = op === '*' ? args.filter((a) => getVarName(a) !== 'constone') : args;
  const sym = op === '*' ? ' × ' : op === '/' ? ' ÷ ' : ` ${op} `;
  return filtered.map((a) => formatSimpleExpr(a, byField)).join(sym);
}

function TreeNode({ node, byField, isResult = false }) {
  if (node === null || node === undefined) return null;

  if (typeof node !== 'object' || Array.isArray(node)) {
    return (
      <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 px-3 py-2 text-xs font-semibold text-emerald-900">
        Value: {String(node)}
      </div>
    );
  }

  const op = Object.keys(node)[0];
  const args = node[op];

  // REDUCE (FLOOR WISE / SLAB WISE)
  if (op === 'reduce' && Array.isArray(args) && args.length >= 2) {
    const colVar = getVarName(args[0]) || 'items';
    const accLabel =
      colVar === 'floors'
        ? 'Accumulator: FLOOR WISE'
        : colVar === 'slabs'
          ? 'Accumulator: SLAB WISE'
          : `Accumulator: ${colVar.toUpperCase()}`;

    let bodyNode = args[1];
    if (
      bodyNode &&
      typeof bodyNode === 'object' &&
      Array.isArray(bodyNode['+']) &&
      bodyNode['+'].length === 2 &&
      bodyNode['+'][0]?.var === 'accumulator'
    ) {
      bodyNode = bodyNode['+'][1];
    }

    return (
      <div className="rounded-xl border border-purple-200 bg-purple-50/30 p-3">
        <div className="mb-2.5 flex items-center justify-between">
          <span className="rounded-md bg-purple-100 px-2.5 py-1 text-xs font-bold text-purple-800">
            {accLabel}
          </span>
          <span className="text-[11px] text-slate-500">
            Sums result across each {colVar.replace(/s$/, '')}
          </span>
        </div>
        <TreeNode node={bodyNode} byField={byField} isResult={isResult} />
      </div>
    );
  }

  // IF / ELSE IF / ELSE
  if (op === 'if' && Array.isArray(args)) {
    if (args.length === 1) {
      return <TreeNode node={args[0]} byField={byField} isResult={isResult} />;
    }
    const pairs = [];
    let elseNode = null;
    for (let i = 0; i < args.length; i += 2) {
      if (i + 1 < args.length) {
        pairs.push({ cond: args[i], res: args[i + 1] });
      } else {
        elseNode = args[i];
      }
    }

    return (
      <div className="space-y-3">
        {pairs.map((pair, idx) => (
          <div
            key={idx}
            className="rounded-xl border border-slate-200 bg-slate-50/70 p-3"
          >
            <GroupHeader activeOp="IF" extraLabel={idx === 0 ? 'IF' : `ELSE IF #${idx + 1}`} />
            <div className="space-y-2.5 border-l-2 border-indigo-200 pl-3">
              <TreeNode node={pair.cond} byField={byField} />
              <div className="pt-1">
                <div className="mb-1 text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                  Then Calculate:
                </div>
                <TreeNode node={pair.res} byField={byField} isResult={true} />
              </div>
            </div>
          </div>
        ))}

        {elseNode !== null && (
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
            <GroupHeader isElse />
            <div className="border-l-2 border-slate-300 pl-3">
              <TreeNode node={elseNode} byField={byField} isResult={true} />
            </div>
          </div>
        )}
      </div>
    );
  }

  // AND / OR group
  if ((op === 'and' || op === 'or') && Array.isArray(args)) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white/80 p-3">
        <GroupHeader activeOp={op.toUpperCase()} />
        <div className="space-y-2 border-l-2 border-slate-200 pl-3">
          {args.map((child, i) => (
            <TreeNode key={i} node={child} byField={byField} />
          ))}
        </div>
      </div>
    );
  }

  // NOT (!)
  if (op === '!') {
    const inner = Array.isArray(args) ? args[0] : args;
    if (inner && typeof inner === 'object' && Array.isArray(inner.in)) {
      const [lhs, rhs] = inner.in;
      const fieldName = getVarName(lhs);
      const leftLabel = fieldName ? resolveFieldLabel(fieldName, byField) : formatSimpleExpr(lhs, byField);
      const rightLabel = Array.isArray(rhs)
        ? rhs.map((v) => resolveValueText(v, fieldName, byField)).join(', ')
        : formatSimpleExpr(rhs, byField);
      return <StatementRow left={leftLabel} op="NOT IN" right={rightLabel} />;
    }
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-3">
        <div className="mb-2 text-xs font-bold text-amber-800">NOT</div>
        <TreeNode node={inner} byField={byField} />
      </div>
    );
  }

  // IN
  if (op === 'in' && Array.isArray(args) && args.length >= 2) {
    const [lhs, rhs] = args;
    const fieldName = getVarName(lhs);
    const leftLabel = fieldName ? resolveFieldLabel(fieldName, byField) : formatSimpleExpr(lhs, byField);
    const rightLabel = Array.isArray(rhs)
      ? rhs.map((v) => resolveValueText(v, fieldName, byField)).join(', ')
      : formatSimpleExpr(rhs, byField);
    return <StatementRow left={leftLabel} op="IN" right={rightLabel} />;
  }

  // Comparisons (==, !=, <=, >=, <, >)
  if (['==', '===', '!=', '!==', '<=', '>=', '<', '>'].includes(op) && Array.isArray(args)) {
    if ((op === '<=' || op === '<') && args.length === 3) {
      const [minVal, midNode, maxVal] = args;
      const midField = getVarName(midNode);
      const midLabel = midField ? resolveFieldLabel(midField, byField) : formatSimpleExpr(midNode, byField);
      return (
        <StatementRow
          left={midLabel}
          op={op === '<=' ? 'Between' : `${op} ... ${op}`}
          right={`${formatSimpleExpr(minVal, byField)} and ${formatSimpleExpr(maxVal, byField)}`}
        />
      );
    }

    const [lhs, rhs] = args;
    const lhsField = getVarName(lhs);
    const rhsField = getVarName(rhs);
    const leftLabel = lhsField
      ? resolveFieldLabel(lhsField, byField)
      : rhsField && (typeof lhs === 'string' || typeof lhs === 'number')
        ? resolveValueText(lhs, rhsField, byField)
        : formatSimpleExpr(lhs, byField);
    const rightLabel = rhsField
      ? resolveFieldLabel(rhsField, byField)
      : lhsField && (typeof rhs === 'string' || typeof rhs === 'number')
        ? resolveValueText(rhs, lhsField, byField)
        : formatSimpleExpr(rhs, byField);

    return <StatementRow left={leftLabel} op={op} right={rightLabel} />;
  }

  // Arithmetic (*, /, +, -, %)
  if (['*', '/', '+', '-', '%'].includes(op) && Array.isArray(args)) {
    const opNames = {
      '*': 'multiply',
      '/': 'divide',
      '+': 'add',
      '-': 'subtract',
      '%': 'modulus',
    };
    const opGroupNames = {
      '*': 'MULTIPLY',
      '/': 'DIVIDE',
      '+': 'ADD',
      '-': 'SUBTRACT',
      '%': 'MODULUS',
    };

    // Clean 2-operand multiplication (e.g. Constant (1) * 3000 or BUA * 50)
    if (args.length === 2 && typeof args[0] === 'object' && typeof args[1] !== 'object') {
      return (
        <StatementRow
          left={formatSimpleExpr(args[0], byField)}
          op={opNames[op]}
          right={String(args[1])}
          isResult={isResult}
        />
      );
    }

    // Strip constone if there are nested operations
    const filtered = op === '*' ? args.filter((a) => getVarName(a) !== 'constone') : args;
    if (filtered.length === 1) {
      return <TreeNode node={filtered[0]} byField={byField} isResult={isResult} />;
    }
    if (filtered.length === 2 && (typeof filtered[0] !== 'object' || filtered[0]?.var) && (typeof filtered[1] !== 'object' || filtered[1]?.var)) {
      return (
        <StatementRow
          left={formatSimpleExpr(filtered[0], byField)}
          op={opNames[op]}
          right={formatSimpleExpr(filtered[1], byField)}
          isResult={isResult}
        />
      );
    }

    return (
      <div className="rounded-xl border border-emerald-200 bg-emerald-50/30 p-3">
        <GroupHeader activeOp={opGroupNames[op]} />
        <div className="space-y-2 border-l-2 border-emerald-200 pl-3">
          {filtered.map((child, i) => (
            <TreeNode key={i} node={child} byField={byField} isResult={isResult} />
          ))}
        </div>
      </div>
    );
  }

  // Var fallback
  if (op === 'var') {
    const label = resolveFieldLabel(normalizeVar(args), byField);
    return (
      <StatementRow left={label} op="value" right="Input from form/plan" isResult={isResult} />
    );
  }

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-700">
      {JSON.stringify(node)}
    </div>
  );
}

export default function VisualFormulaTree({ rawLogic, fieldCatalog }) {
  const logicNode = rawLogic?.logic ?? rawLogic;
  if (!logicNode || typeof logicNode !== 'object') {
    return null;
  }

  const byField = buildFieldLookup(fieldCatalog);
  return <TreeNode node={logicNode} byField={byField} />;
}
