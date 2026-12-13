import { describe, expect, it } from 'vitest';
import { loginSchema, registerSchema } from '../../../src/modules/auth/auth.schemas.js';

// Fake credentials that exist only in this test file.
const valid = { name: 'Asha Rao', email: 'asha@example.com', password: 'pass-word-123' };

/** The field paths that failed validation, e.g. ['email', 'password']. */
function failedFields(schema: typeof registerSchema | typeof loginSchema, input: unknown) {
  const result = schema.safeParse(input);
  if (result.success) {
    throw new Error('Expected validation to fail');
  }
  return [...new Set(result.error.issues.map((issue) => issue.path.join('.')))];
}

describe('registerSchema', () => {
  it('accepts valid input', () => {
    expect(registerSchema.parse(valid)).toEqual(valid);
  });

  it('trims the name and trims and lower-cases the email', () => {
    const result = registerSchema.parse({
      ...valid,
      name: '  Asha Rao  ',
      email: '  Asha.Rao@Example.COM ',
    });

    expect(result.name).toBe('Asha Rao');
    expect(result.email).toBe('asha.rao@example.com');
  });

  it('strips unknown fields, including role', () => {
    const result = registerSchema.parse({
      ...valid,
      role: 'ADMIN',
      id: 'abc',
      passwordHash: 'x',
    });

    expect(result).toEqual(valid);
  });

  it('does not change the password: spaces are part of it', () => {
    const result = registerSchema.parse({ ...valid, password: '  spaced out  ' });

    expect(result.password).toBe('  spaced out  ');
  });

  describe('name', () => {
    it.each([
      ['missing', undefined],
      ['not a string', 42],
      ['empty', ''],
      ['1 character', 'A'],
      ['1 character after trimming', '  A  '],
      ['81 characters', 'a'.repeat(81)],
    ])('rejects a name that is %s', (_label, name) => {
      expect(failedFields(registerSchema, { ...valid, name })).toEqual(['name']);
    });

    it('accepts 2 and 80 characters', () => {
      expect(registerSchema.safeParse({ ...valid, name: 'Al' }).success).toBe(true);
      expect(registerSchema.safeParse({ ...valid, name: 'a'.repeat(80) }).success).toBe(true);
    });
  });

  describe('email', () => {
    it.each([
      ['missing', undefined],
      ['not a string', 42],
      ['empty', ''],
      ['blank', '   '],
      ['without @', 'asha.example.com'],
      ['without a domain', 'asha@'],
      ['without a local part', '@example.com'],
      ['with spaces inside', 'as ha@example.com'],
      ['longer than 254 characters', `${'a'.repeat(243)}@example.com`],
    ])('rejects an email that is %s', (_label, email) => {
      expect(failedFields(registerSchema, { ...valid, email })).toEqual(['email']);
    });

    it('accepts an email of exactly 254 characters', () => {
      const email = `${'a'.repeat(242)}@example.com`;

      expect(email).toHaveLength(254);
      expect(registerSchema.safeParse({ ...valid, email }).success).toBe(true);
    });
  });

  describe('password', () => {
    it.each([
      ['missing', undefined],
      ['not a string', 12345678],
      ['7 characters', '1234567'],
      ['73 bytes', 'a'.repeat(73)],
      // 37 two-byte characters: only 37 characters, but 74 bytes.
      ['74 bytes made of 37 characters', 'é'.repeat(37)],
    ])('rejects a password that is %s', (_label, password) => {
      expect(failedFields(registerSchema, { ...valid, password })).toEqual(['password']);
    });

    it('accepts 8 characters and exactly 72 bytes', () => {
      expect(registerSchema.safeParse({ ...valid, password: '12345678' }).success).toBe(true);
      expect(registerSchema.safeParse({ ...valid, password: 'a'.repeat(72) }).success).toBe(true);
      expect(registerSchema.safeParse({ ...valid, password: 'é'.repeat(36) }).success).toBe(true);
    });

    it('explains the byte limit in the error message', () => {
      const result = registerSchema.safeParse({ ...valid, password: 'a'.repeat(73) });

      expect(result.error?.issues[0]?.message).toMatch(/72 bytes/);
    });
  });

  it('reports every invalid field at once', () => {
    expect(failedFields(registerSchema, { name: 'A', email: 'nope', password: 'short' })).toEqual([
      'name',
      'email',
      'password',
    ]);
  });

  it('rejects a body that is not an object', () => {
    expect(registerSchema.safeParse(undefined).success).toBe(false);
    expect(registerSchema.safeParse('text').success).toBe(false);
    expect(registerSchema.safeParse(null).success).toBe(false);
  });
});

describe('loginSchema', () => {
  const credentials = { email: 'asha@example.com', password: 'pass-word-123' };

  it('accepts valid input and strips unknown fields', () => {
    expect(loginSchema.parse({ ...credentials, role: 'ADMIN', remember: true })).toEqual(
      credentials,
    );
  });

  it('normalises the email the same way as registration', () => {
    const result = loginSchema.parse({ ...credentials, email: '  ASHA@Example.com ' });

    expect(result.email).toBe('asha@example.com');
  });

  it.each([
    ['missing', undefined],
    ['not a string', {}],
    ['not an email', 'asha'],
    ['longer than 254 characters', `${'a'.repeat(243)}@example.com`],
  ])('rejects an email that is %s', (_label, email) => {
    expect(failedFields(loginSchema, { ...credentials, email })).toEqual(['email']);
  });

  it.each([
    ['missing', undefined],
    ['not a string', 123],
    ['empty', ''],
    ['more than 72 bytes, which no account can have', 'a'.repeat(73)],
  ])('rejects a password that is %s', (_label, password) => {
    expect(failedFields(loginSchema, { ...credentials, password })).toEqual(['password']);
  });

  it('does not enforce the registration minimum, so a short wrong password is a 401, not a 400', () => {
    expect(loginSchema.safeParse({ ...credentials, password: 'abc' }).success).toBe(true);
  });

  it('does not trim the password', () => {
    expect(loginSchema.parse({ ...credentials, password: ' pw ' }).password).toBe(' pw ');
  });
});

describe('registerSchema and NUL characters', () => {
  it('rejects a name that Postgres could not store', () => {
    expect(failedFields(registerSchema, { ...valid, name: 'As\u0000ha' })).toEqual(['name']);
  });
});
