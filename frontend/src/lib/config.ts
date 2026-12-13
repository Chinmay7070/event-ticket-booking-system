/** The local backend is the default, so development works without an .env file. */
export const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000';
