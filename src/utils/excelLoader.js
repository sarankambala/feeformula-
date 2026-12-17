import * as XLSX from 'xlsx';
import { extractFieldMetadata, parseFormulaRow } from './formulaParser';

/**
 * Parse an uploaded .xlsx or .csv File in the browser using SheetJS
 * and return { records, fieldCatalog }.
 */
export async function parseUploadedFile(file) {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const preferredSheet = 'FEE FORMULA 17_12_26';
  const sheetName = workbook.SheetNames.includes(preferredSheet)
    ? preferredSheet
    : workbook.SheetNames[0];
  const sheet = workbook.Sheets[sheetName];
  if (!sheet) {
    throw new Error('No readable worksheet found in the uploaded file.');
  }

  const rawRows = XLSX.utils.sheet_to_json(sheet, { defval: null });
  const validRows = rawRows.filter(
    (r) => r.Slno !== null || r.NAME !== null || r.PayHeadDesc !== null || r.ulb !== null
  );

  if (validRows.length === 0) {
    throw new Error('The uploaded file contains no recognizable formula rows.');
  }

  // Check if it's an already-cleaned CSV exported from this app
  const sample = validRows[0];
  if (sample.readableFormula !== undefined && sample.FormulaExpression === undefined) {
    const records = validRows.map((r, idx) => ({
      slno: String(r.slno ?? r.Slno ?? idx + 1),
      ulb: String(r.ulb ?? r.NAME ?? ''),
      orgCode: r.orgCode ? String(r.orgCode) : null,
      payHeadId: String(r.payHeadId ?? r.PayHeadID ?? ''),
      payHeadDesc: String(r.payHeadDesc ?? r.PayHeadDesc ?? ''),
      formulaCode: String(r.formulaCode ?? r.FormulaCode ?? ''),
      readableFormula: String(r.readableFormula ?? ''),
      conditions: [
        {
          type: 'FORMULA',
          condition: null,
          result: String(r.readableFormula ?? ''),
        },
      ],
      fieldsUsed: r.fieldsUsed
        ? String(r.fieldsUsed)
            .split(';')
            .map((s) => s.trim())
            .filter(Boolean)
        : [],
      rawLogic: null,
      parseError: r.parseError === true || r.parseError === 'true',
    }));
    return { records, fieldCatalog: {} };
  }

  // Raw APDPMS Excel / CSV: Two-pass parse
  const globalCatalog = {
    fieldLabels: {},
    valueMaps: {},
    fieldMeta: {},
  };

  for (const row of validRows) {
    if (row.FormulaData && typeof row.FormulaData === 'string') {
      try {
        const parsed = JSON.parse(row.FormulaData);
        const meta = extractFieldMetadata(parsed);
        Object.assign(globalCatalog.fieldLabels, meta.fieldLabels);
        for (const [k, v] of Object.entries(meta.valueMaps)) {
          globalCatalog.valueMaps[k] = { ...(globalCatalog.valueMaps[k] || {}), ...v };
        }
        Object.assign(globalCatalog.fieldMeta, meta.fieldMeta);
      } catch {
        // Ignore truncated FormulaData
      }
    }
  }

  const records = validRows.map((row) => parseFormulaRow(row, globalCatalog));

  const fieldCatalog = {};
  for (const meta of Object.values(globalCatalog.fieldMeta)) {
    const key = meta.label || meta.field;
    fieldCatalog[key] = meta;
  }

  return { records, fieldCatalog };
}

/**
 * Build clean export rows from filtered formula records, including Review Status & Remarks.
 */
function buildExportRows(records, reviews = {}) {
  return records.map((r) => {
    const key = `${r.slno}_${r.formulaCode}`;
    const rev = reviews[key] || {};
    return {
      Slno: r.slno,
      ULB: r.ulb,
      OrgCode: r.orgCode || '',
      PayHeadID: r.payHeadId,
      PayHeadDesc: r.payHeadDesc,
      FormulaCode: r.formulaCode,
      ReadableFormula: r.readableFormula,
      InputFields: (r.fieldsUsed || []).join('; '),
      ReviewStatus: rev.status || 'Pending Review',
      Remarks: rev.remarks || '',
      ParseError: r.parseError ? 'Yes' : 'No',
    };
  });
}

/**
 * Export filtered formula records as CSV, XLSX, or XLS.
 */
export function exportFilteredData(
  records,
  format = 'csv',
  reviews = {},
  baseName = 'apdpms-fee-formulas'
) {
  const rows = buildExportRows(records, reviews);
  const worksheet = XLSX.utils.json_to_sheet(rows);

  if (format === 'csv') {
    const csv = XLSX.utils.sheet_to_csv(worksheet);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `${baseName}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    return;
  }

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Fee Formulas');
  const bookType = format === 'xls' ? 'biff8' : 'xlsx';
  const ext = format === 'xls' ? 'xls' : 'xlsx';
  XLSX.writeFile(workbook, `${baseName}.${ext}`, { bookType });
}

export function exportFilteredCSV(records, filename = 'apdpms-fee-formulas.csv') {
  const baseName = filename.replace(/\.csv$/i, '');
  exportFilteredData(records, 'csv', baseName);
}
