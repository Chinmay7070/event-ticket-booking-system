import { AppError } from '../../shared/errors/app-error.js';

/**
 * The 401 and 409 answers the auth module can give. Each message is written
 * once here, so the places that raise them cannot drift apart. Messages are
 * deliberately vague about the reason: they never say whether it was the
 * email or the password, or why a token failed.
 */

/** A wrong email and a wrong password get exactly this, so neither can be told apart. */
export const invalidCredentials = () =>
  AppError.unauthorized('Invalid email or password', { code: 'INVALID_CREDENTIALS' });

/** Expired, forged, malformed, or valid but for an account that no longer exists. */
export const invalidToken = () =>
  AppError.unauthorized('Invalid or expired token', { code: 'INVALID_TOKEN' });

export const emailTaken = () =>
  AppError.conflict('An account with this email already exists', { code: 'EMAIL_TAKEN' });
