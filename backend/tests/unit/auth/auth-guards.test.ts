import type { Request, Response } from 'express';
import { describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '../../../src/generated/prisma/client.js';
import { createAuthController } from '../../../src/modules/auth/auth.controller.js';
import type { AuthService } from '../../../src/modules/auth/auth.service.js';
import {
  DuplicateEmailError,
  createUserRepository,
} from '../../../src/modules/auth/user.repository.js';
import { AppError } from '../../../src/shared/errors/app-error.js';

describe('auth controller: me', () => {
  it('answers 401 and never calls the service when authenticate did not set req.user', async () => {
    const service = { getCurrentUser: vi.fn() } as unknown as AuthService;
    const controller = createAuthController(service);
    const next = vi.fn();

    // A route wired without authenticate: the handler must fail closed.
    await expect(
      Promise.resolve(controller.me({} as Request, {} as Response, next)),
    ).rejects.toMatchObject({ statusCode: 401 });
    expect(service.getCurrentUser).not.toHaveBeenCalled();
  });

  it('throws an AppError, so the central handler formats it', async () => {
    const controller = createAuthController({} as AuthService);

    await expect(
      Promise.resolve(controller.me({} as Request, {} as Response, vi.fn())),
    ).rejects.toBeInstanceOf(AppError);
  });
});

describe('user repository: create', () => {
  const newUser = { name: 'Asha Rao', email: 'asha@example.com', passwordHash: 'x' };

  function repositoryFailingWith(error: unknown) {
    const prisma = {
      user: { create: vi.fn().mockRejectedValue(error) },
    } as unknown as PrismaClient;
    return createUserRepository(prisma);
  }

  it('lets an unexpected database error through instead of reporting a duplicate', async () => {
    const failure = new Error('connection lost');

    await expect(repositoryFailingWith(failure).create(newUser)).rejects.toBe(failure);
  });

  it('turns the P2002 error into DuplicateEmailError', async () => {
    await expect(repositoryFailingWith({ code: 'P2002' }).create(newUser)).rejects.toBeInstanceOf(
      DuplicateEmailError,
    );
  });

  it('turns the driver-adapter shape (P2010 with SQLSTATE 23505) into DuplicateEmailError', async () => {
    const adapterError = {
      code: 'P2010',
      meta: { driverAdapterError: { cause: { code: '23505' } } },
    };

    await expect(repositoryFailingWith(adapterError).create(newUser)).rejects.toBeInstanceOf(
      DuplicateEmailError,
    );
  });

  it('does not treat another constraint failure as a duplicate email', async () => {
    const checkViolation = {
      code: 'P2010',
      meta: { driverAdapterError: { cause: { code: '23514' } } },
    };

    await expect(repositoryFailingWith(checkViolation).create(newUser)).rejects.toBe(
      checkViolation,
    );
  });
});
