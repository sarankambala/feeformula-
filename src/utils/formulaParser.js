/**
 * Shared JSONLogic -> Human-Readable Formula Parser
 * Used by both the Node preprocessing script and browser Excel/CSV upload.
 */

const IGNORED_VARS = new Set(['constone', 'accumulator']);

/**
 * Extract fieldLabels and valueMaps from a parsed FormulaData object.
 */
export function extractFieldMetadata(formulaData) {
  const fieldLabels = {};
  const valueMaps = {};
  const fieldMeta = {};

  if (!formulaData || !Array.isArray(formulaData.fields)) {
    return { fieldLabels, valueMaps, fieldMeta };
  }

  for (const f of formulaData.fields) {
    if (!f || typeof f !== 'object') continue;
    const fieldName = f.field || f.name;
    if (!fieldName) continue;

    if (f.label) {
      fieldLabels[fieldName] = f.label;
    }

    const listValues = f.fieldSettings?.listValues;
    if (Array.isArray(listValues) && listValues.length > 0) {
      const map = {};
      for (const item of listValues) {
        if (item && item.value !== undefined && item.title !== undefined) {
          map[String(item.value)] = String(item.title);
        }
      }
      valueMaps[fieldName] = map;
      fieldMeta[fieldName] = {
        field: fieldName,
        label: f.label || fieldName,
        type: f.type || 'select',
        listValues: listValues.map((lv) => ({
          value: String(lv.value),
          title: String(lv.title),
        })),
      };
    } else {
      fieldMeta[fieldName] = {
        field: fieldName,
        label: f.label || fieldName,
        type: f.type || 'text',
        listValues: [],
      };
    }
  }

  return { fieldLabels, valueMaps, fieldMeta };
}

function normalizeVarName(rawName) {
  if (typeof rawName !== 'string') return String(rawName);
  return rawName.startsWith('current.') ? rawName.slice('current.'.length) : rawName;
}

function isConstOneNode(node) {
  return (
    node &&
    typeof node === 'object' &&
    !Array.isArray(node) &&
    node.var === 'constone'
  );
}

function getVarNameFromNode(node) {
  if (node && typeof node === 'object' && !Array.isArray(node) && typeof node.var === 'string') {
    return normalizeVarName(node.var);
  }
  return null;
}

function formatCodeValue(val, fieldName, valueMaps) {
  if (val === null || val === undefined) return 'null';
  const strVal = String(val);
  if (fieldName && valueMaps[fieldName] && valueMaps[fieldName][strVal] !== undefined) {
    return `${valueMaps[fieldName][strVal]} (${strVal})`;
  }
  if (typeof val === 'string') {
    return strVal;
  }
  return String(val);
}

/**
 * Recursively convert a JSONLogic AST node into a human-readable string.
 */
export function formatLogicNode(node, ctx, parentOp = null) {
  if (node === null || node === undefined) return 'null';
  if (typeof node === 'number' || typeof node === 'boolean') return String(node);
  if (typeof node === 'string') return node;

  if (Array.isArray(node)) {
    return `[${node.map((item) => formatLogicNode(item, ctx)).join(', ')}]`;
  }

  if (typeof node !== 'object') return String(node);

  const keys = Object.keys(node);
  if (keys.length === 0) return '';

  const op = keys[0];
  const args = node[op];

  // Variable reference
  if (op === 'var') {
    const raw = typeof args === 'string' ? args : Array.isArray(args) ? args[0] : String(args);
    if (raw === 'constone') return 'Constant (1)';
    if (raw === 'accumulator') return 'Running Total';
    const cleanName = normalizeVarName(raw);
    if (!IGNORED_VARS.has(cleanName) && cleanName !== 'floors') {
      ctx.usedFields.add(cleanName);
    }
    return ctx.fieldLabels[cleanName] || cleanName;
  }

  // IF / ELSE IF / ELSE
  if (op === 'if' && Array.isArray(args)) {
    const branches = extractIfBranches(node, ctx);
    return branches
      .map((b) => {
        if (b.type === 'ELSE') return `ELSE ${b.result}`;
        return `${b.type} ${b.condition} THEN ${b.result}`;
      })
      .join(' | ');
  }

  // Logical AND / OR
  if (op === 'and' || op === 'or') {
    const joiner = op === 'and' ? ' AND ' : ' OR ';
    const items = Array.isArray(args) ? args : [args];
    const formatted = items.map((item) => {
      const s = formatLogicNode(item, ctx, op);
      // Wrap nested opposite logical op in parentheses
      if (item && typeof item === 'object' && (item.or || item.and) && !item[op]) {
        return `(${s})`;
      }
      return s;
    });
    return formatted.join(joiner);
  }

  // Logical NOT
  if (op === '!') {
    const target = Array.isArray(args) ? args[0] : args;
    if (target && typeof target === 'object' && target.in && Array.isArray(target.in)) {
      const [lhs, rhs] = target.in;
      const lhsStr = formatLogicNode(lhs, ctx, '!');
      const fieldName = getVarNameFromNode(lhs);
      const rhsStr = Array.isArray(rhs)
        ? `[${rhs.map((v) => formatCodeValue(v, fieldName, ctx.valueMaps)).join(', ')}]`
        : formatLogicNode(rhs, ctx, '!');
      return `${lhsStr} NOT IN ${rhsStr}`;
    }
    return `NOT (${formatLogicNode(target, ctx, '!')})`;
  }

  // IN operator
  if (op === 'in' && Array.isArray(args) && args.length >= 2) {
    const [lhs, rhs] = args;
    const lhsStr = formatLogicNode(lhs, ctx, 'in');
    const fieldName = getVarNameFromNode(lhs);
    let rhsStr;
    if (Array.isArray(rhs)) {
      rhsStr = `[${rhs.map((v) => formatCodeValue(v, fieldName, ctx.valueMaps)).join(', ')}]`;
    } else {
      rhsStr = formatLogicNode(rhs, ctx, 'in');
    }
    return `${lhsStr} IN ${rhsStr}`;
  }

  // Comparison operators
  const cmpMap = {
    '==': '=',
    '===': '=',
    '!=': '≠',
    '!==': '≠',
    '<=': '≤',
    '>=': '≥',
    '<': '<',
    '>': '>',
  };

  if (cmpMap[op] && Array.isArray(args) && args.length >= 2) {
    // Handle JSONLogic 3-argument Between: {"<=": [min, var, max]} or {"<": [min, var, max]}
    if ((op === '<=' || op === '<') && args.length === 3) {
      const [minVal, midNode, maxVal] = args;
      const midStr = formatLogicNode(midNode, ctx, op);
      const minStr = formatLogicNode(minVal, ctx, op);
      const maxStr = formatLogicNode(maxVal, ctx, op);
      if (op === '<=') {
        return `${midStr} Between ${minStr} and ${maxStr}`;
      }
      return `${minStr} < ${midStr} < ${maxStr}`;
    }

    const [lhs, rhs] = args;
    const lhsField = getVarNameFromNode(lhs);
    const rhsField = getVarNameFromNode(rhs);

    const lhsStr =
      rhsField && (typeof lhs === 'string' || typeof lhs === 'number')
        ? formatCodeValue(lhs, rhsField, ctx.valueMaps)
        : formatLogicNode(lhs, ctx, op);

    const rhsStr =
      lhsField && (typeof rhs === 'string' || typeof rhs === 'number')
        ? formatCodeValue(rhs, lhsField, ctx.valueMaps)
        : formatLogicNode(rhs, ctx, op);

    return `${lhsStr} ${cmpMap[op]} ${rhsStr}`;
  }

  // Arithmetic operators
  if (op === '*' && Array.isArray(args)) {
    const filtered = args.filter((item) => !isConstOneNode(item));
    if (filtered.length === 0) return '1';
    if (filtered.length === 1) return formatLogicNode(filtered[0], ctx, parentOp);

    const parts = filtered.map((item) => {
      const s = formatLogicNode(item, ctx, '*');
      if (item && typeof item === 'object' && (item['+'] || item['-'] || item.if)) {
        return `(${s})`;
      }
      return s;
    });
    return parts.join(' × ');
  }

  if (op === '/' && Array.isArray(args)) {
    const parts = args.map((item) => {
      const s = formatLogicNode(item, ctx, '/');
      if (item && typeof item === 'object' && (item['+'] || item['-'] || item['*'] || item.if)) {
        return `(${s})`;
      }
      return s;
    });
    return parts.join(' ÷ ');
  }

  if ((op === '+' || op === '-' || op === '%') && Array.isArray(args)) {
    const symbol = op === '+' ? ' + ' : op === '-' ? ' - ' : ' % ';
    const parts = args.map((item) => {
      const s = formatLogicNode(item, ctx, op);
      if (item && typeof item === 'object' && item.if) {
        return `(${s})`;
      }
      return s;
    });
    return parts.join(symbol);
  }

  // Reduce (e.g., summing across floors)
  if (op === 'reduce' && Array.isArray(args) && args.length >= 2) {
    const [collection, reducer] = args;
    const colName = formatLogicNode(collection, ctx, 'reduce');
    // Unwrap {"+": [{"var": "accumulator"}, body]} if present
    let bodyNode = reducer;
    if (
      reducer &&
      typeof reducer === 'object' &&
      Array.isArray(reducer['+']) &&
      reducer['+'].length === 2 &&
      reducer['+'][0]?.var === 'accumulator'
    ) {
      bodyNode = reducer['+'][1];
    }
    const bodyStr = formatLogicNode(bodyNode, ctx, 'reduce');
    return `SUM over ${colName} (${bodyStr})`;
  }

  // Fallback for any other operator
  if (Array.isArray(args)) {
    return `${op}(${args.map((a) => formatLogicNode(a, ctx)).join(', ')})`;
  }
  return `${op}(${formatLogicNode(args, ctx)})`;
}

/**
 * Extract structured IF / ELSE IF / ELSE branches from a top-level `if` node.
 */
export function extractIfBranches(node, ctx, isElseIf = false) {
  if (!node || typeof node !== 'object' || !Array.isArray(node.if)) {
    return [];
  }
  const args = node.if;
  if (args.length === 0) return [];

  // A 1-element `if` array is not an ELSE branch; unwrap the single expression
  if (args.length === 1) {
    const onlyNode = args[0];
    if (onlyNode && typeof onlyNode === 'object' && Array.isArray(onlyNode.if)) {
      return extractIfBranches(onlyNode, ctx, isElseIf);
    }
    return [
      {
        type: 'FORMULA',
        condition: null,
        result: formatLogicNode(onlyNode, ctx, 'if'),
      },
    ];
  }

  const branches = [];

  for (let i = 0; i < args.length; i += 2) {
    if (i + 1 < args.length) {
      const condStr = formatLogicNode(args[i], ctx, 'if');
      const resStr = formatLogicNode(args[i + 1], ctx, 'if');
      branches.push({
        type: branches.length === 0 && !isElseIf ? 'IF' : 'ELSE IF',
        condition: condStr,
        result: resStr,
      });
    } else {
      // Trailing else branch
      const elseNode = args[i];
      if (elseNode && typeof elseNode === 'object' && Array.isArray(elseNode.if)) {
        branches.push(...extractIfBranches(elseNode, ctx, true));
      } else {
        branches.push({
          type: 'ELSE',
          condition: null,
          result: formatLogicNode(elseNode, ctx, 'if'),
        });
      }
    }
  }

  return branches;
}

/**
 * Parse a single row from the Excel/CSV dataset into a clean record.
 */
export function parseFormulaRow(rawRow, globalCatalog = { fieldLabels: {}, valueMaps: {}, fieldMeta: {} }) {
  const slno = rawRow.Slno !== undefined && rawRow.Slno !== null ? String(rawRow.Slno).trim() : '';
  const payHeadDesc = rawRow.PayHeadDesc ? String(rawRow.PayHeadDesc).trim() : '';
  const payHeadId = rawRow.PayHeadID !== undefined && rawRow.PayHeadID !== null ? String(rawRow.PayHeadID).trim() : '';
  const ulb = rawRow.NAME ? String(rawRow.NAME).trim() : '';
  const orgCode =
    rawRow.OrgCode !== undefined && rawRow.OrgCode !== null && String(rawRow.OrgCode).trim() !== ''
      ? String(rawRow.OrgCode).trim()
      : null;
  const formulaCode =
    rawRow.FormulaCode !== undefined && rawRow.FormulaCode !== null ? String(rawRow.FormulaCode).trim() : '';

  let parseError = false;
  let exprObj = null;
  let dataObj = null;

  if (rawRow.FormulaExpression && typeof rawRow.FormulaExpression === 'string') {
    try {
      exprObj = JSON.parse(rawRow.FormulaExpression);
    } catch {
      parseError = true;
    }
  } else if (rawRow.FormulaExpression && typeof rawRow.FormulaExpression === 'object') {
    exprObj = rawRow.FormulaExpression;
  } else {
    parseError = true;
  }

  if (rawRow.FormulaData && typeof rawRow.FormulaData === 'string') {
    try {
      dataObj = JSON.parse(rawRow.FormulaData);
    } catch {
      parseError = true;
    }
  } else if (rawRow.FormulaData && typeof rawRow.FormulaData === 'object') {
    dataObj = rawRow.FormulaData;
  }

  const localMeta = extractFieldMetadata(dataObj);
  const fieldLabels = { ...globalCatalog.fieldLabels, ...localMeta.fieldLabels };
  const valueMaps = { ...globalCatalog.valueMaps, ...localMeta.valueMaps };
  const fieldMeta = { ...globalCatalog.fieldMeta, ...localMeta.fieldMeta };

  const ctx = {
    fieldLabels,
    valueMaps,
    usedFields: new Set(),
  };

  let readableFormula = '';
  let conditions = [];
  let rawLogic = null;

  if (exprObj && exprObj.logic !== undefined) {
    rawLogic = exprObj.logic;
    if (rawLogic && typeof rawLogic === 'object' && Array.isArray(rawLogic.if)) {
      conditions = extractIfBranches(rawLogic, ctx);
      readableFormula = conditions
        .map((b) => (b.type === 'ELSE' ? `ELSE ${b.result}` : `${b.type} ${b.condition} THEN ${b.result}`))
        .join(' | ');
    } else {
      readableFormula = formatLogicNode(rawLogic, ctx);
      conditions = [
        {
          type: 'FORMULA',
          condition: null,
          result: readableFormula,
        },
      ];
    }
  } else {
    parseError = true;
    readableFormula =
      typeof rawRow.FormulaExpression === 'string'
        ? `Unable to parse formula (${rawRow.FormulaExpression.slice(0, 60)})`
        : 'Missing or invalid formula expression';
    conditions = [];
  }

  const fieldsUsedRaw = Array.from(ctx.usedFields);
  const fieldsUsed = fieldsUsedRaw.map((f) => fieldLabels[f] || f);

  return {
    slno,
    ulb,
    orgCode,
    payHeadId,
    payHeadDesc,
    formulaCode,
    readableFormula,
    conditions,
    fieldsUsed,
    rawLogic: exprObj || rawRow.FormulaExpression || null,
    parseError,
  };
}
