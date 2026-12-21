/**
 * Resolve the spreadsheet for UI actions and triggers.
 * Never uses openById: the add-on is limited to spreadsheets.currentonly.
 */
export function resolveSpreadsheet(
    e?: {source?: GoogleAppsScript.Spreadsheet.Spreadsheet},
): GoogleAppsScript.Spreadsheet.Spreadsheet | null {
  if (e && e.source) {
    return e.source;
  }
  try {
    const active = SpreadsheetApp.getActiveSpreadsheet();
    if (active) {
      return active;
    }
  } catch {
    // Time-driven add-on triggers may not expose an "active" UI spreadsheet.
  }
  try {
    const current = SpreadsheetApp.getActive();
    if (current) {
      return current;
    }
  } catch {
    return null;
  }
  return null;
}
