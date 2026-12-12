import { describe, expect, it } from 'vitest';
import {
  isCheckViolation,
  isForeignKeyViolation,
  isUniqueViolation,
  sqlStateOf,
} from '../../src/shared/database/db-errors.js';

/** The shape Prisma 7 gives errors that come through the pg driver adapter. */
function driverAdapterError(sqlState: string) {
  return {
    code: 'P2010',
    meta: { driverAdapterError: { cause: { code: sqlState } } },
  };
}

describe('sqlStateOf', () => {
  it('reads the SQLSTATE from the driver adapter shape (P2010)', () => {
    expect(sqlStateOf(driverAdapterError('23505'))).toBe('23505');
  });

  it('maps the clean Prisma code P2002 to the unique violation SQLSTATE', () => {
    expect(sqlStateOf({ code: 'P2002' })).toBe('23505');
  });

  it('maps the clean Prisma code P2003 to the foreign key violation SQLSTATE', () => {
    expect(sqlStateOf({ code: 'P2003' })).toBe('23503');
  });

  it('prefers the driver SQLSTATE over the Prisma code', () => {
    const error = { code: 'P2002', meta: { driverAdapterError: { cause: { code: '23514' } } } };

    expect(sqlStateOf(error)).toBe('23514');
  });

  it.each([
    ['null', null],
    ['undefined', undefined],
    ['a string', 'P2002'],
    ['a number', 23505],
    ['an empty object', {}],
    ['an unrelated Prisma code', { code: 'P2025' }],
    ['a non-string driver code', { meta: { driverAdapterError: { cause: { code: 23505 } } } }],
    ['a null meta', { code: 'P2010', meta: null }],
  ])('returns undefined for %s', (_label, error) => {
    expect(sqlStateOf(error)).toBeUndefined();
  });
});

describe('isUniqueViolation', () => {
  it('recognises P2002', () => {
    expect(isUniqueViolation({ code: 'P2002' })).toBe(true);
  });

  it('recognises 23505 inside a P2010 driver adapter error', () => {
    expect(isUniqueViolation(driverAdapterError('23505'))).toBe(true);
  });

  it('rejects the other constraint violations and unrelated errors', () => {
    expect(isUniqueViolation({ code: 'P2003' })).toBe(false);
    expect(isUniqueViolation(driverAdapterError('23514'))).toBe(false);
    expect(isUniqueViolation(new Error('boom'))).toBe(false);
  });
});

describe('isForeignKeyViolation', () => {
  it('recognises P2003', () => {
    expect(isForeignKeyViolation({ code: 'P2003' })).toBe(true);
  });

  it('recognises 23503 inside a P2010 driver adapter error', () => {
    expect(isForeignKeyViolation(driverAdapterError('23503'))).toBe(true);
  });

  it('rejects the other constraint violations and unrelated errors', () => {
    expect(isForeignKeyViolation({ code: 'P2002' })).toBe(false);
    expect(isForeignKeyViolation(driverAdapterError('23505'))).toBe(false);
    expect(isForeignKeyViolation(undefined)).toBe(false);
  });
});

describe('isCheckViolation', () => {
  it('recognises 23514 inside a P2010 driver adapter error', () => {
    expect(isCheckViolation(driverAdapterError('23514'))).toBe(true);
  });

  it('has no clean Prisma code, so P2002 and P2003 are not check violations', () => {
    expect(isCheckViolation({ code: 'P2002' })).toBe(false);
    expect(isCheckViolation({ code: 'P2003' })).toBe(false);
  });

  it('rejects the other constraint violations and unrelated errors', () => {
    expect(isCheckViolation(driverAdapterError('23505'))).toBe(false);
    expect(isCheckViolation(null)).toBe(false);
  });
});
