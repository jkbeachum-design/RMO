import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  EMPTY_REPORT_PROBLEMS,
  isReportableJobStatus,
  jobHasTouch,
  normalizeReportProblems,
  problemsHaveAny
} from '../frontend/src/lib/biweeklyReport.ts';

describe('biweekly report helpers', () => {
  it('requires a one-line note or a photo per job', () => {
    assert.equal(jobHasTouch({ touchNote: '', hasPhoto: false }), false);
    assert.equal(jobHasTouch({ touchNote: '  ', hasPhoto: false }), false);
    assert.equal(jobHasTouch({ touchNote: 'Site walk 12/20', hasPhoto: false }), true);
    assert.equal(jobHasTouch({ touchNote: '', hasPhoto: true }), true);
  });

  it('includes active and newly signed jobs, excludes completed', () => {
    assert.equal(isReportableJobStatus('ACTIVE'), true);
    assert.equal(isReportableJobStatus('ON_HOLD'), true);
    assert.equal(isReportableJobStatus(null), true);
    assert.equal(isReportableJobStatus('COMPLETED'), false);
    assert.equal(isReportableJobStatus('CLOSED'), false);
  });

  it('normalizes problem flags', () => {
    const p = normalizeReportProblems({
      complaints: true,
      injuries: 1,
      details: '  failed final  '
    });
    assert.equal(p.complaints, true);
    assert.equal(p.injuries, true);
    assert.equal(p.nonpayment, false);
    assert.equal(p.failed_inspections, false);
    assert.equal(p.details, 'failed final');
    assert.equal(problemsHaveAny(p), true);
    assert.equal(problemsHaveAny(EMPTY_REPORT_PROBLEMS), false);
  });
});
