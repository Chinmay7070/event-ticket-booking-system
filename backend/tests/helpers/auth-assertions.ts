import { expect } from 'vitest';

interface ResponseLike {
  text: string;
  headers: Record<string, unknown>;
}

/**
 * Asserts that nothing secret came back: no password hash field, no password
 * field, and nothing that looks like a bcrypt hash, in the body or headers.
 * Use it on every auth response, including errors.
 */
export function expectNoPasswordLeak(response: ResponseLike, plainPassword?: string): void {
  const everything = `${response.text}\n${JSON.stringify(response.headers)}`;

  expect(everything).not.toMatch(/passwordhash/i);
  expect(everything).not.toMatch(/"password"/i);
  expect(everything).not.toMatch(/\$2[aby]\$\d{2}\$/);
  if (plainPassword) {
    expect(everything).not.toContain(plainPassword);
  }
}
