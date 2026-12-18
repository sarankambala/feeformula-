/**
 * Paste this into your Google Sheet: Extensions -> Apps Script
 * Sheet: https://docs.google.com/spreadsheets/d/1CJ-vi3nYbFz5YaMUPwynjQzjC71a245Rjne_OcG8bpI/edit
 *
 * Deploy -> New deployment -> Web app:
 *   - Execute as: Me
 *   - Who has access: Anyone
 * Copy the Web App URL and add it as GOOGLE_APPS_SCRIPT_URL in Vercel Environment Variables.
 */

const SHEET_NAME = 'FEE FORMULA 17_12_26';

function getOrCreateColumns(sheet) {
  const lastCol = Math.max(sheet.getLastColumn(), 1);
  const headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map((h) => String(h).trim());

  let slnoCol = headers.indexOf('Slno') + 1;
  let formulaCodeCol = headers.indexOf('FormulaCode') + 1;
  let statusCol = headers.indexOf('Status') + 1;
  let remarksCol = headers.indexOf('Remarks') + 1;

  if (statusCol === 0) {
    statusCol = lastCol + 1;
    sheet.getRange(1, statusCol).setValue('Status');
  }
  if (remarksCol === 0) {
    remarksCol = Math.max(lastCol + 1, statusCol) + (statusCol > lastCol ? 1 : 0);
    if (remarksCol === statusCol) remarksCol = statusCol + 1;
    sheet.getRange(1, remarksCol).setValue('Remarks');
  }

  return { slnoCol, formulaCodeCol, statusCol, remarksCol };
}

function doGet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_NAME) || ss.getSheets()[0];
  const { slnoCol, formulaCodeCol, statusCol, remarksCol } = getOrCreateColumns(sheet);

  const lastRow = sheet.getLastRow();
  const reviews = {};
  if (lastRow > 1) {
    const maxCol = Math.max(slnoCol, formulaCodeCol, statusCol, remarksCol);
    const values = sheet.getRange(2, 1, lastRow - 1, maxCol).getValues();
    for (const row of values) {
      const slno = String(row[slnoCol - 1] || '').trim();
      const code = String(row[formulaCodeCol - 1] || '').trim();
      const status = String(row[statusCol - 1] || '').trim();
      const remarks = String(row[remarksCol - 1] || '').trim();
      if (slno && (status || remarks)) {
        reviews[`${slno}_${code}`] = {
          status: status || 'Pending Review',
          remarks,
        };
      }
    }
  }

  return ContentService.createTextOutput(
    JSON.stringify({ synced: true, reviews })
  ).setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_NAME) || ss.getSheets()[0];
  const { slnoCol, formulaCodeCol, statusCol, remarksCol } = getOrCreateColumns(sheet);

  const payload = JSON.parse(e.postData.contents || '{}');
  const incoming = payload.reviews || {};

  const lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    const slnos = sheet.getRange(2, slnoCol, lastRow - 1, 1).getValues();
    const codes = sheet.getRange(2, formulaCodeCol, lastRow - 1, 1).getValues();

    const rowMap = {};
    for (let i = 0; i < slnos.length; i++) {
      const key = `${String(slnos[i][0]).trim()}_${String(codes[i][0]).trim()}`;
      rowMap[key] = i + 2;
    }

    for (const [key, entry] of Object.entries(incoming)) {
      const rowNum = rowMap[key];
      if (rowNum) {
        sheet.getRange(rowNum, statusCol).setValue(entry.status || 'Pending Review');
        sheet.getRange(rowNum, remarksCol).setValue(entry.remarks || '');
      }
    }
  }

  return ContentService.createTextOutput(
    JSON.stringify({ synced: true, reviews: incoming })
  ).setMimeType(ContentService.MimeType.JSON);
}
