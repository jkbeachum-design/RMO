import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizePhoneE164,
  formatPhoneDisplay,
  maskPhoneE164
} from '../frontend/src/lib/phone.ts';

describe('normalizePhoneE164', () => {
  it('accepts common US formats', () => {
    assert.equal(normalizePhoneE164('(916) 555-1212'), '+19165551212');
    assert.equal(normalizePhoneE164('9165551212'), '+19165551212');
    assert.equal(normalizePhoneE164('+19165551212'), '+19165551212');
    assert.equal(normalizePhoneE164('1-916-555-1212'), '+19165551212');
  });

  it('rejects invalid numbers', () => {
    assert.equal(normalizePhoneE164(''), null);
    assert.equal(normalizePhoneE164('123'), null);
    assert.equal(normalizePhoneE164('0165551212'), null);
  });

  it('formats and masks', () => {
    assert.equal(formatPhoneDisplay('+19165551212'), '(916) 555-1212');
    assert.match(maskPhoneE164('+19165551212'), /1212$/);
  });
});
