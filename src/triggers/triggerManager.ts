import {
  getArmState,
  getConfig,
  isConfigComplete,
  readUserHourlyUid,
  saveArmStateSafe,
  saveUserHourlyUid,
} from '../config/settings';
import {logInfo, logWarn} from '../logging/logger';
import {
  CHANGE_HANDLER_NAME,
  HOURLY_HANDLER_NAME,
} from '../types';
import {
  findHourlyTriggerByUid,
  isQuotaErrorMessage,
  listChangeTriggersForSpreadsheet,
  TriggerSnapshot,
} from './triggerScope';

export interface TriggerOpResult {
  ok: boolean;
  created: boolean;
  error: string;
}

export interface SpreadsheetTriggerHealth {
  changePresent: boolean;
  hourlyPresent: boolean;
  changeUid: string;
  hourlyUid: string;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function snapshotTrigger(
    trigger: GoogleAppsScript.Script.Trigger,
): TriggerSnapshot {
  let sourceId: string | null = null;
  try {
    sourceId = trigger.getTriggerSourceId();
  } catch {
    sourceId = null;
  }
  return {
    handlerName: trigger.getHandlerFunction(),
    uniqueId: trigger.getUniqueId(),
    sourceId,
    eventType: String(trigger.getEventType()),
  };
}

function listProjectTriggersSafe(): GoogleAppsScript.Script.Trigger[] {
  try {
    return ScriptApp.getProjectTriggers();
  } catch (error) {
    logWarn('trigger', `Falha ao listar gatilhos do projeto | ${errorMessage(error)}`);
    return [];
  }
}

function listUserTriggersSafe(
    spreadsheet: GoogleAppsScript.Spreadsheet.Spreadsheet,
): GoogleAppsScript.Script.Trigger[] {
  try {
    return ScriptApp.getUserTriggers(spreadsheet);
  } catch (error) {
    logWarn(
        'trigger',
        `Falha ao listar gatilhos da planilha | ${errorMessage(error)}`,
    );
    return [];
  }
}

function deleteTriggerSafe(trigger: GoogleAppsScript.Script.Trigger): void {
  ScriptApp.deleteTrigger(trigger);
}

function storedHourlyUid(
    spreadsheet: GoogleAppsScript.Spreadsheet.Spreadsheet,
): string {
  try {
    const fromDoc = getArmState().hourlyTriggerUid;
    if (fromDoc) {
      return fromDoc;
    }
  } catch {
    // DocumentProperties may be unavailable in some trigger contexts.
  }
  return readUserHourlyUid(spreadsheet.getId());
}

function persistHourlyUid(
    spreadsheet: GoogleAppsScript.Spreadsheet.Spreadsheet,
    uid: string,
): void {
  saveArmStateSafe({
    spreadsheetId: spreadsheet.getId(),
    hourlyTriggerUid: uid,
  });
  saveUserHourlyUid(spreadsheet.getId(), uid);
}

function persistChangeUid(
    spreadsheet: GoogleAppsScript.Spreadsheet.Spreadsheet,
    uid: string,
): void {
  saveArmStateSafe({
    spreadsheetId: spreadsheet.getId(),
    changeTriggerUid: uid,
  });
}

function findChangeTriggers(
    spreadsheet: GoogleAppsScript.Spreadsheet.Spreadsheet,
): GoogleAppsScript.Script.Trigger[] {
  const spreadsheetId = spreadsheet.getId();
  const userTriggers = listUserTriggersSafe(spreadsheet);
  const fromUser = userTriggers.filter((trigger) =>
    trigger.getHandlerFunction() === CHANGE_HANDLER_NAME,
  );
  if (fromUser.length > 0) {
    return fromUser;
  }
  return listProjectTriggersSafe().filter((trigger) => {
    const snap = snapshotTrigger(trigger);
    return listChangeTriggersForSpreadsheet([snap], spreadsheetId).length > 0;
  });
}

function findHourlyTriggers(
    spreadsheet: GoogleAppsScript.Spreadsheet.Spreadsheet,
): GoogleAppsScript.Script.Trigger[] {
  const userHourly = listUserTriggersSafe(spreadsheet).filter((trigger) =>
    trigger.getHandlerFunction() === HOURLY_HANDLER_NAME,
  );
  if (userHourly.length > 0) {
    return userHourly;
  }

  const uid = storedHourlyUid(spreadsheet);
  if (!uid) {
    return [];
  }
  return listProjectTriggersSafe().filter((trigger) => {
    const snap = snapshotTrigger(trigger);
    return Boolean(findHourlyTriggerByUid([snap], uid));
  });
}

export function inspectSpreadsheetTriggers(
    spreadsheet: GoogleAppsScript.Spreadsheet.Spreadsheet,
): SpreadsheetTriggerHealth {
  const change = findChangeTriggers(spreadsheet);
  const hourly = findHourlyTriggers(spreadsheet);
  return {
    changePresent: change.length > 0,
    hourlyPresent: hourly.length > 0,
    changeUid: change[0] ? change[0].getUniqueId() : '',
    hourlyUid: hourly[0] ? hourly[0].getUniqueId() : '',
  };
}

function quotaAwareFailure(error: unknown, action: string): TriggerOpResult {
  const message = errorMessage(error);
  const quota = isQuotaErrorMessage(message);
  const detail = quota ?
    `Cota de gatilhos atingida ao ${action}. Cada conta pode armar cerca de 10 planilhas neste add-on.` :
    `Falha ao ${action} | ${message}`;
  logWarn('trigger', detail);
  return {ok: false, created: false, error: detail};
}

/**
 * Creates the installable onChange trigger for THIS spreadsheet only.
 */
export function setupChangeTrigger(
    spreadsheet?: GoogleAppsScript.Spreadsheet.Spreadsheet,
): boolean {
  return setupChangeTriggerDetailed(spreadsheet).ok;
}

export function setupChangeTriggerDetailed(
    spreadsheet?: GoogleAppsScript.Spreadsheet.Spreadsheet,
): TriggerOpResult {
  try {
    const ss = spreadsheet || SpreadsheetApp.getActiveSpreadsheet();
    if (!ss) {
      const error = 'Falha ao criar trigger onChange | planilha ativa indisponível';
      logWarn('trigger', error);
      return {ok: false, created: false, error};
    }

    const existing = findChangeTriggers(ss);
    if (existing.length > 0) {
      persistChangeUid(ss, existing[0].getUniqueId());
      logInfo(
          'trigger',
          `Trigger onChange já presente | planilha=${ss.getId()}`,
      );
      return {ok: true, created: false, error: ''};
    }
    const created = ScriptApp.newTrigger(CHANGE_HANDLER_NAME)
        .forSpreadsheet(ss)
        .onChange()
        .create();
    persistChangeUid(ss, created.getUniqueId());
    logInfo(
        'trigger',
        `Trigger onChange criado | planilha=${ss.getId()}`,
    );
    return {ok: true, created: true, error: ''};
  } catch (error) {
    return quotaAwareFailure(error, 'criar trigger onChange');
  }
}

/**
 * Hourly safety-net sweep for THIS spreadsheet only (add-on min interval: 1h).
 */
export function setupHourlySweepTrigger(
    spreadsheet?: GoogleAppsScript.Spreadsheet.Spreadsheet,
): boolean {
  return setupHourlySweepTriggerDetailed(spreadsheet).ok;
}

export function setupHourlySweepTriggerDetailed(
    spreadsheet?: GoogleAppsScript.Spreadsheet.Spreadsheet,
): TriggerOpResult {
  try {
    const ss = spreadsheet || SpreadsheetApp.getActiveSpreadsheet();
    if (!ss) {
      const error = 'Falha ao criar trigger horário | planilha ativa indisponível';
      logWarn('trigger', error);
      return {ok: false, created: false, error};
    }

    const existing = findHourlyTriggers(ss);
    if (existing.length > 0) {
      persistHourlyUid(ss, existing[0].getUniqueId());
      logInfo(
          'trigger',
          `Trigger horário já presente | planilha=${ss.getId()}`,
      );
      return {ok: true, created: false, error: ''};
    }
    const created = ScriptApp.newTrigger(HOURLY_HANDLER_NAME)
        .timeBased()
        .everyHours(1)
        .create();
    persistHourlyUid(ss, created.getUniqueId());
    logInfo(
        'trigger',
        `Trigger horário criado | planilha=${ss.getId()}`,
    );
    return {ok: true, created: true, error: ''};
  } catch (error) {
    const result = quotaAwareFailure(error, 'criar trigger horário');
    // Document already has its single allowed clock trigger: keep it.
    if (isQuotaErrorMessage(errorMessage(error))) {
      const ss = spreadsheet || SpreadsheetApp.getActiveSpreadsheet();
      if (ss) {
        const fromUser = listUserTriggersSafe(ss).filter((trigger) =>
          trigger.getHandlerFunction() === HOURLY_HANDLER_NAME,
        );
        if (fromUser.length > 0) {
          persistHourlyUid(ss, fromUser[0].getUniqueId());
          return {ok: true, created: false, error: ''};
        }
        // Legacy: old code kept a single hourly trigger for the whole project.
        const legacyHourly = listProjectTriggersSafe().filter((trigger) =>
          trigger.getHandlerFunction() === HOURLY_HANDLER_NAME,
        );
        if (legacyHourly.length === 1) {
          persistHourlyUid(ss, legacyHourly[0].getUniqueId());
          return {ok: true, created: false, error: ''};
        }
      }
    }
    return result;
  }
}

export function removeChangeTrigger(
    spreadsheet?: GoogleAppsScript.Spreadsheet.Spreadsheet,
): void {
  const ss = spreadsheet || SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) {
    logWarn('trigger', 'Não foi possível remover onChange | planilha indisponível');
    return;
  }
  const existing = findChangeTriggers(ss);
  existing.forEach((trigger) => deleteTriggerSafe(trigger));
  persistChangeUid(ss, '');
  logInfo(
      'trigger',
      `Triggers onChange removidos | planilha=${ss.getId()} | quantidade=${existing.length}`,
  );
}

export function removeHourlySweepTrigger(
    spreadsheet?: GoogleAppsScript.Spreadsheet.Spreadsheet,
): void {
  const ss = spreadsheet || SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) {
    logWarn('trigger', 'Não foi possível remover horário | planilha indisponível');
    return;
  }
  const existing = findHourlyTriggers(ss);
  existing.forEach((trigger) => deleteTriggerSafe(trigger));
  persistHourlyUid(ss, '');
  logInfo(
      'trigger',
      `Triggers horários removidos | planilha=${ss.getId()} | quantidade=${existing.length}`,
  );
}

export function removeAllIntegrationTriggers(
    spreadsheet?: GoogleAppsScript.Spreadsheet.Spreadsheet,
): void {
  removeChangeTrigger(spreadsheet);
  removeHourlySweepTrigger(spreadsheet);
}

export interface EnsureArmedResult {
  ok: boolean;
  repaired: boolean;
  changePresent: boolean;
  hourlyPresent: boolean;
  error: string;
}

/**
 * Recreate missing triggers for THIS spreadsheet only.
 * Does not delete triggers that belong to other spreadsheets.
 */
export function ensureIntegrationArmed(
    spreadsheet?: GoogleAppsScript.Spreadsheet.Spreadsheet,
): EnsureArmedResult {
  const ss = spreadsheet || SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) {
    return {
      ok: false,
      repaired: false,
      changePresent: false,
      hourlyPresent: false,
      error: 'Planilha indisponível para rearmar o monitoramento.',
    };
  }

  try {
    const config = getConfig();
    if (!config.enabled || !isConfigComplete(config)) {
      return {
        ok: false,
        repaired: false,
        changePresent: false,
        hourlyPresent: false,
        error: '',
      };
    }
  } catch (error) {
    return {
      ok: false,
      repaired: false,
      changePresent: false,
      hourlyPresent: false,
      error: errorMessage(error),
    };
  }

  const before = inspectSpreadsheetTriggers(ss);
  let repaired = false;
  let error = '';

  if (!before.changePresent) {
    const created = setupChangeTriggerDetailed(ss);
    if (!created.ok) {
      error = created.error;
    } else {
      repaired = true;
    }
  } else if (before.changeUid) {
    persistChangeUid(ss, before.changeUid);
  }

  if (!before.hourlyPresent) {
    const created = setupHourlySweepTriggerDetailed(ss);
    if (!created.ok) {
      error = error || created.error;
    } else {
      repaired = true;
    }
  } else if (before.hourlyUid) {
    persistHourlyUid(ss, before.hourlyUid);
  }

  const after = inspectSpreadsheetTriggers(ss);
  const ok = after.changePresent && after.hourlyPresent;
  if (ok) {
    saveArmStateSafe({
      spreadsheetId: ss.getId(),
      lastArmedAt: new Date().toISOString(),
      lastTriggerError: '',
    });
  } else if (error) {
    saveArmStateSafe({lastTriggerError: error});
  }

  logInfo(
      'trigger',
      `ensureArmed | planilha=${ss.getId()} | ok=${ok} | repaired=${repaired} | ` +
      `onChange=${after.changePresent} | hourly=${after.hourlyPresent}`,
  );

  return {
    ok,
    repaired,
    changePresent: after.changePresent,
    hourlyPresent: after.hourlyPresent,
    error: ok ? '' : (error || 'Não foi possível rearmar os gatilhos desta planilha.'),
  };
}

/**
 * Create onChange + hourly sweep for THIS spreadsheet.
 * Returns false if onChange fails (hourly failure alone is non-fatal but logged).
 */
export function setupAllIntegrationTriggers(
    spreadsheet?: GoogleAppsScript.Spreadsheet.Spreadsheet,
): boolean {
  const ss = spreadsheet || SpreadsheetApp.getActiveSpreadsheet() || undefined;
  const change = setupChangeTriggerDetailed(ss);
  const hourly = setupHourlySweepTriggerDetailed(ss);
  if (!hourly.ok) {
    logWarn('trigger', 'onChange ok, mas passe horário não foi criado');
  }
  if (change.ok && ss) {
    saveArmStateSafe({
      spreadsheetId: ss.getId(),
      lastArmedAt: new Date().toISOString(),
      lastTriggerError: hourly.ok ? '' : hourly.error,
    });
  } else if (!change.ok) {
    saveArmStateSafe({lastTriggerError: change.error});
  }
  return change.ok;
}

export function ensureAuthorization(): boolean {
  const authInfo = ScriptApp.getAuthorizationInfo(ScriptApp.AuthMode.FULL);

  if (authInfo.getAuthorizationStatus() !== ScriptApp.AuthorizationStatus.REQUIRED) {
    return true;
  }

  logWarn('trigger', 'Reautorização necessária — execução interrompida');
  return false;
}
