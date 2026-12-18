/**
 * Fast Google Apps Script for:
 * https://docs.google.com/spreadsheets/d/1CJ-vi3nYbFz5YaMUPwynjQzjC71a245Rjne_OcG8bpI/edit
 *
 * Uses CacheService + batch range reads/writes so GET and POST complete quickly.
 */

const SHEET_NAME = 'FEE FORMULA 17_12_26';
const REVIEWS_CACHE_KEY = 'apdpms_reviews_cache_v1';
const CACHE_TTL_SECONDS = 21600; // 6 hours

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
    remarksCol = statusCol + 1;
    sheet.getRange(1, remarksCol).setValue('Remarks');
  }

  return { slnoCol, formulaCodeCol, statusCol, remarksCol };
}

function readReviewsFromSheet(sheet) {
  const { slnoCol, formulaCodeCol, statusCol, remarksCol } = getOrCreateColumns(sheet);
  const lastRow = sheet.getLastRow();
  const reviews = {};

  if (lastRow > 1) {
    const numRows = lastRow - 1;
    const slnos = sheet.getRange(2, slnoCol, numRows, 1).getValues();
    const codes = sheet.getRange(2, formulaCodeCol, numRows, 1).getValues();
    const statuses = sheet.getRange(2, statusCol, numRows, 1).getValues();
    const remarksList = sheet.getRange(2, remarksCol, numRows, 1).getValues();

    for (let i = 0; i < numRows; i++) {
      const status = String(statuses[i][0] || '').trim();
      const remarks = String(remarksList[i][0] || '').trim();
      if (status || remarks) {
        const slno = String(slnos[i][0] || '').trim();
        const code = String(codes[i][0] || '').trim();
        if (slno) {
          reviews[`${slno}_${code}`] = {
            status: status || 'Pending Review',
            remarks,
          };
        }
      }
    }
  }
  return reviews;
}

function doGet() {
  const cache = CacheService.getScriptCache();
  const cached = cache.get(REVIEWS_CACHE_KEY);
  if (cached) {
    return ContentService.createTextOutput(cached).setMimeType(ContentService.MimeType.JSON);
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_NAME) || ss.getSheets()[0];
  const reviews = readReviewsFromSheet(sheet);

  const payload = JSON.stringify({ synced: true, reviews });
  try {
    if (payload.length < 95000) {
      cache.put(REVIEWS_CACHE_KEY, payload, CACHE_TTL_SECONDS);
    }
  } catch (err) {
    // Ignore cache size limits
  }

  return ContentService.createTextOutput(payload).setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_NAME) || ss.getSheets()[0];
  const { slnoCol, formulaCodeCol, statusCol, remarksCol } = getOrCreateColumns(sheet);

  const payload = JSON.parse(e.postData.contents || '{}');
  const incoming = payload.reviews || {};

  const lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    const numRows = lastRow - 1;
    const slnos = sheet.getRange(2, slnoCol, numRows, 1).getValues();
    const codes = sheet.getRange(2, formulaCodeCol, numRows, 1).getValues();

    const rowMap = {};
    for (let i = 0; i < numRows; i++) {
      rowMap[`${String(slnos[i][0]).trim()}_${String(codes[i][0]).trim()}`] = i + 2;
    }

    const adjacent = remarksCol === statusCol + 1;
    for (const [key, entry] of Object.entries(incoming)) {
      const rowNum = rowMap[key];
      if (rowNum) {
        const sVal = entry.status || 'Pending Review';
        const rVal = entry.remarks || '';
        if (adjacent) {
          sheet.getRange(rowNum, statusCol, 1, 2).setValues([[sVal, rVal]]);
        } else {
          sheet.getRange(rowNum, statusCol).setValue(sVal);
          sheet.getRange(rowNum, remarksCol).setValue(rVal);
        }
      }
    }
  }

  // Update cache immediately so next GET is instant
  const cache = CacheService.getScriptCache();
  try {
    const cached = cache.get(REVIEWS_CACHE_KEY);
    const existing = cached ? JSON.parse(cached).reviews || {} : readReviewsFromSheet(sheet);
    const merged = Object.assign({}, existing, incoming);
    const out = JSON.stringify({ synced: true, reviews: merged });
    if (out.length < 95000) {
      cache.put(REVIEWS_CACHE_KEY, out, CACHE_TTL_SECONDS);
    } else {
      cache.remove(REVIEWS_CACHE_KEY);
    }
  } catch (err) {
    cache.remove(REVIEWS_CACHE_KEY);
  }

  return ContentService.createTextOutput(
    JSON.stringify({ synced: true, reviews: incoming })
  ).setMimeType(ContentService.MimeType.JSON);
}
