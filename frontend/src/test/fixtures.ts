export const TOKEN_KEY = 'marquee.token';

export const USER = {
  id: 'fef71b65-f956-4526-9f93-21659e42d99c',
  name: 'Asha Rao',
  email: 'asha@example.com',
  role: 'USER' as const,
};

export const ADMIN = { ...USER, name: 'Ravi Admin', role: 'ADMIN' as const };
