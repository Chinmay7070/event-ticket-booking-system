/**
 * The token lives in localStorage so a reload keeps the user signed in. Any
 * script on the page could read it, which is why the app loads no third-party
 * scripts and the token expires after an hour.
 */
const KEY = 'marquee.token';

export const readToken = () => window.localStorage.getItem(KEY);
export const writeToken = (token: string) => window.localStorage.setItem(KEY, token);
export const clearToken = () => window.localStorage.removeItem(KEY);
