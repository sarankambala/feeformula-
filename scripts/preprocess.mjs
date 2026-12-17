import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import XLSX from 'xlsx';
import { extractFieldMetadata, parseFormulaRow } from '../src/utils/formulaParser.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const inputPath = path.join(rootDir, 'Data', 'FEE FORMULA 17_12_26 N G.xlsx');
const outputDir = path.join(rootDir, 'public', 'data');
const outputPath = path.join(outputDir, 'formulas.json');

const SHEET_NAME = 'FEE FORMULA 17_12_26';

function run() {
  if (!fs.existsSync(inputPath)) {
    console.error(`Input file not found: ${inputPath}`);
    process.exit(1);
  }

  console.log(`Reading ${inputPath}...`);
  const workbook = XLSX.readFile(inputPath);
  const sheet = workbook.Sheets[SHEET_NAME] || workbook.Sheets[workbook.SheetNames[0]];
  if (!sheet) {
    console.error(`Sheet "${SHEET_NAME}" not found.`);
    process.exit(1);
  }

  const rawRows = XLSX.utils.sheet_to_json(sheet, { defval: null });

  // Filter to valid data rows (must have non-numeric ULB name and valid PayHeadDesc)
  const validRows = rawRows.filter((r) => {
    const name = r.NAME !== null && r.NAME !== undefined ? String(r.NAME).trim() : '';
    if (!name || /^\d+$/.test(name)) return false;
    return r.Slno !== null || r.PayHeadDesc !== null;
  });

  // Pass 1: Build global field catalog from all valid FormulaData JSONs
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
        // Ignore truncated/malformed FormulaData in pass 1
      }
    }
  }

  // Pass 2: Parse all rows
  const records = validRows.map((row) => parseFormulaRow(row, globalCatalog));

  const ulbs = new Set(records.map((r) => r.ulb).filter(Boolean));
  const payHeads = new Set(records.map((r) => r.payHeadDesc).filter(Boolean));
  const errorRows = records.filter((r) => r.parseError);

  // Build fieldCatalog keyed by readable label for modal lookup without duplicating listValues per row
  const fieldCatalog = {};
  for (const meta of Object.values(globalCatalog.fieldMeta)) {
    const key = meta.label || meta.field;
    fieldCatalog[key] = meta;
  }

  fs.mkdirSync(outputDir, { recursive: true });
  fs.writeFileSync(outputPath, JSON.stringify({ records, fieldCatalog }));

  const sizeMB = (fs.statSync(outputPath).size / (1024 * 1024)).toFixed(2);
  console.log(`Generated ${outputPath} (${sizeMB} MB)`);
  console.log(`Records: ${records.length}`);
  console.log(`Unique ULBs: ${ulbs.size}`);
  console.log(`Unique Pay Heads: ${payHeads.size}`);
  console.log(`Rows with parseError: ${errorRows.length}`);
  if (errorRows.length > 0) {
    console.log(
      'Sample parseError Slno:',
      errorRows.slice(0, 15).map((r) => r.slno)
    );
  }
}

run();
