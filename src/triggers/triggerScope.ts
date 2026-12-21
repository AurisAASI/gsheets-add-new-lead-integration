import {CHANGE_HANDLER_NAME, HOURLY_HANDLER_NAME} from '../types';

export interface TriggerSnapshot {
  handlerName: string;
  uniqueId: string;
  sourceId: string | null;
  eventType: string;
}

export function isChangeTriggerForSpreadsheet(
    trigger: TriggerSnapshot,
    spreadsheetId: string,
): boolean {
  return trigger.handlerName === CHANGE_HANDLER_NAME &&
    trigger.sourceId === spreadsheetId;
}

export function isHourlyHandler(trigger: TriggerSnapshot): boolean {
  return trigger.handlerName === HOURLY_HANDLER_NAME;
}

/**
 * Hourly add-on triggers do not expose the spreadsheet ID.
 * Only the UID stored for THIS document may be deleted.
 */
export function shouldDeleteHourlyTrigger(
    trigger: TriggerSnapshot,
    storedHourlyUid: string | null,
): boolean {
  if (!storedHourlyUid) {
    return false;
  }
  return isHourlyHandler(trigger) && trigger.uniqueId === storedHourlyUid;
}

export function findHourlyTriggerByUid(
    triggers: TriggerSnapshot[],
    storedHourlyUid: string | null,
): TriggerSnapshot | null {
  if (!storedHourlyUid) {
    return null;
  }
  return triggers.find((trigger) =>
    shouldDeleteHourlyTrigger(trigger, storedHourlyUid),
  ) || null;
}

export function listChangeTriggersForSpreadsheet(
    triggers: TriggerSnapshot[],
    spreadsheetId: string,
): TriggerSnapshot[] {
  return triggers.filter((trigger) =>
    isChangeTriggerForSpreadsheet(trigger, spreadsheetId),
  );
}

export function isQuotaErrorMessage(message: string): boolean {
  const normalized = message.toLowerCase();
  return normalized.includes('too many') ||
    normalized.includes('quota') ||
    normalized.includes('limite') ||
    normalized.includes('muitos acionadores') ||
    normalized.includes('too many time-based');
}
