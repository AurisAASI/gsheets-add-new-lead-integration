import assert from 'node:assert/strict';
import {describe, it} from 'node:test';
import {describeIntegrationHealth} from '../src/triggers/health.ts';
import {
  findHourlyTriggerByUid,
  isChangeTriggerForSpreadsheet,
  isQuotaErrorMessage,
  listChangeTriggersForSpreadsheet,
  shouldDeleteHourlyTrigger,
  TriggerSnapshot,
} from '../src/triggers/triggerScope.ts';
import {
  QUIET_MAX_WAIT_MS,
  QUIET_WAIT_MS,
} from '../src/sync/quietPeriod.ts';

const changeA: TriggerSnapshot = {
  handlerName: 'onChangeHandler',
  uniqueId: 'chg-a',
  sourceId: 'sheet-a',
  eventType: 'ON_CHANGE',
};

const changeB: TriggerSnapshot = {
  handlerName: 'onChangeHandler',
  uniqueId: 'chg-b',
  sourceId: 'sheet-b',
  eventType: 'ON_CHANGE',
};

const hourlyA: TriggerSnapshot = {
  handlerName: 'onHourlySweep',
  uniqueId: 'hr-a',
  sourceId: null,
  eventType: 'CLOCK',
};

const hourlyB: TriggerSnapshot = {
  handlerName: 'onHourlySweep',
  uniqueId: 'hr-b',
  sourceId: null,
  eventType: 'CLOCK',
};

describe('triggerScope', () => {
  it('matches onChange only for the same spreadsheet', () => {
    assert.equal(isChangeTriggerForSpreadsheet(changeA, 'sheet-a'), true);
    assert.equal(isChangeTriggerForSpreadsheet(changeA, 'sheet-b'), false);
    assert.equal(isChangeTriggerForSpreadsheet(hourlyA, 'sheet-a'), false);
  });

  it('lists only the current spreadsheet change triggers', () => {
    const listed = listChangeTriggersForSpreadsheet(
        [changeA, changeB, hourlyA],
        'sheet-a',
    );
    assert.deepEqual(listed.map((item) => item.uniqueId), ['chg-a']);
  });

  it('deletes hourly trigger only by stored UID', () => {
    assert.equal(shouldDeleteHourlyTrigger(hourlyA, 'hr-a'), true);
    assert.equal(shouldDeleteHourlyTrigger(hourlyB, 'hr-a'), false);
    assert.equal(shouldDeleteHourlyTrigger(hourlyA, null), false);
    assert.equal(shouldDeleteHourlyTrigger(changeA, 'chg-a'), false);
  });

  it('finds hourly trigger by stored UID', () => {
    const found = findHourlyTriggerByUid([hourlyA, hourlyB], 'hr-b');
    assert.equal(found?.uniqueId, 'hr-b');
    assert.equal(findHourlyTriggerByUid([hourlyA], null), null);
  });

  it('detects quota errors', () => {
    assert.equal(
        isQuotaErrorMessage(
            'This add-on has created too many time-based triggers',
        ),
        true,
    );
    assert.equal(isQuotaErrorMessage('Authorization required'), false);
  });
});

describe('health', () => {
  it('shows inactive when disabled', () => {
    const view = describeIntegrationHealth({
      enabled: false,
      changePresent: false,
      hourlyPresent: false,
      repairedNow: false,
      armError: '',
    });
    assert.equal(view.kind, 'inactive');
  });

  it('shows armed when both triggers exist', () => {
    const view = describeIntegrationHealth({
      enabled: true,
      changePresent: true,
      hourlyPresent: true,
      repairedNow: false,
      armError: '',
    });
    assert.equal(view.kind, 'armed');
    assert.equal(view.topLabel, 'Ativa e armada');
  });

  it('shows repaired after self-heal', () => {
    const view = describeIntegrationHealth({
      enabled: true,
      changePresent: true,
      hourlyPresent: true,
      repairedNow: true,
      armError: '',
    });
    assert.equal(view.kind, 'repaired');
  });

  it('shows arm failure when triggers are missing', () => {
    const view = describeIntegrationHealth({
      enabled: true,
      changePresent: false,
      hourlyPresent: false,
      repairedNow: false,
      armError: 'Cota de gatilhos atingida',
    });
    assert.equal(view.kind, 'arm_failed');
  });
});

describe('quietPeriod limits', () => {
  it('fits the Workspace add-on 30s runtime budget', () => {
    assert.equal(QUIET_WAIT_MS, 3000);
    assert.equal(QUIET_MAX_WAIT_MS, 8000);
  });
});
