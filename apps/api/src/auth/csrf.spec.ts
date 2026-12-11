import { validateCsrf } from './csrf';

describe('validateCsrf', () => {
  it('accepts a header that matches the session token', () => {
    expect(validateCsrf({ header: 'abc', cookie: 'abc', expected: 'abc' })).toBe(true);
    expect(validateCsrf({ header: 'abc', cookie: undefined, expected: 'abc' })).toBe(true);
  });

  it('rejects a missing, mismatched, or double-submit mismatch', () => {
    expect(validateCsrf({ header: undefined, cookie: 'abc', expected: 'abc' })).toBe(false);
    expect(validateCsrf({ header: 'nope', cookie: 'nope', expected: 'abc' })).toBe(false);
    expect(validateCsrf({ header: 'abc', cookie: 'other', expected: 'abc' })).toBe(false);
  });
});
