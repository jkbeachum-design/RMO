import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  cadenceStepDays,
  listCadenceDueDates,
  mergeReminderSettings
} from '../frontend/src/lib/reportReminderSchedule.ts';

describe('report cadence (configurable, calendar only)', () => {
  it('weekly / biweekly / monthly step sizes', () => {
    assert.equal(cadenceStepDays('weekly'), 7);
    assert.equal(cadenceStepDays('biweekly'), 14);
    assert.equal(cadenceStepDays('monthly'), 28);
    // Legacy per_job maps to biweekly step (product no longer offers it)
    assert.equal(cadenceStepDays('per_job'), 14);
  });

  it('legacy per_job merge falls back to biweekly', () => {
    const merged = mergeReminderSettings({
      reminder_enabled: true,
      report_cadence: 'per_job',
      report_due_weekday: 5,
      report_anchor_date: '2026-10-22'
    });
    assert.equal(merged.report_cadence, 'biweekly');
  });

  it('weekly lists dues from anchor', () => {
    const dates = listCadenceDueDates('2026-12-04', 'weekly', '2026-12-25', 30);
    assert.ok(dates.includes('2026-12-04'));
    assert.ok(dates.includes('2026-12-11'));
    assert.ok(dates.includes('2026-12-18'));
    assert.ok(dates.includes('2026-12-25'));
  });
});
