import bcrypt from 'bcryptjs';
import { z } from 'zod';
import type { EventCategory, PrismaClient } from '../../generated/prisma/client.js';

/** Default bcrypt cost, matching the BCRYPT_SALT_ROUNDS default in the app config. */
const DEFAULT_SALT_ROUNDS = 12;
const MIN_ADMIN_PASSWORD_LENGTH = 12;
const DAY_MS = 24 * 60 * 60 * 1000;

// Seeding is the only way to create an admin. Users cannot register as one.

const adminInputSchema = z.object({
  email: z
    .string({ error: 'ADMIN_EMAIL is required' })
    .trim()
    .toLowerCase()
    .min(1, 'ADMIN_EMAIL is required')
    .pipe(z.email('ADMIN_EMAIL must be a valid email address')),
  password: z
    .string({ error: 'ADMIN_PASSWORD is required' })
    .min(1, 'ADMIN_PASSWORD is required')
    .min(
      MIN_ADMIN_PASSWORD_LENGTH,
      `ADMIN_PASSWORD must be at least ${MIN_ADMIN_PASSWORD_LENGTH} characters`,
    ),
  saltRounds: z
    .number({ error: 'Salt rounds must be a whole number from 4 to 15' })
    .int('Salt rounds must be a whole number from 4 to 15')
    .min(4, 'Salt rounds must be a whole number from 4 to 15')
    .max(15, 'Salt rounds must be a whole number from 4 to 15')
    .default(DEFAULT_SALT_ROUNDS),
});

export interface AdminSeedInput {
  email: string | undefined;
  password: string | undefined;
  saltRounds?: number | undefined;
}

export interface AdminSeedResult {
  id: string;
  email: string;
  /** False when the user already existed. */
  created: boolean;
}

/**
 * Creates the admin user, or makes sure the existing user with that email is
 * an ADMIN. Safe to run any number of times. An existing user's password is
 * never changed. Error messages name the setting but never contain the password.
 */
export async function seedAdmin(
  prisma: PrismaClient,
  input: AdminSeedInput,
): Promise<AdminSeedResult> {
  const parsed = adminInputSchema.safeParse(input);
  if (!parsed.success) {
    const problems = [...new Set(parsed.error.issues.map((issue) => issue.message))];
    throw new Error(`Cannot seed the admin user: ${problems.join('; ')}`);
  }
  const { email, password, saltRounds } = parsed.data;

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    if (existing.role !== 'ADMIN') {
      await prisma.user.update({ where: { id: existing.id }, data: { role: 'ADMIN' } });
    }
    return { id: existing.id, email, created: false };
  }

  const passwordHash = await bcrypt.hash(password, saltRounds);
  const admin = await prisma.user.create({
    data: { name: 'Admin', email, passwordHash, role: 'ADMIN' },
  });
  return { id: admin.id, email, created: true };
}

interface DemoEvent {
  code: string;
  name: string;
  venue: string;
  category: EventCategory;
  /** How many days after "now" the event starts. */
  startsInDays: number;
  ticketPricePaise: number;
  seatsAvailable: number;
}

/** Fictional events for local development and screenshots. Prices are in paise. */
const DEMO_EVENTS: readonly DemoEvent[] = [
  {
    code: 'DEMO-CON-001',
    name: 'Neon Nights Live',
    venue: 'Jio World Garden, Mumbai',
    category: 'CONCERT',
    startsInDays: 14,
    ticketPricePaise: 250_000,
    seatsAvailable: 500,
  },
  {
    code: 'DEMO-CON-002',
    name: 'Acoustic Evenings',
    venue: 'Phoenix Courtyard, Bengaluru',
    category: 'CONCERT',
    startsInDays: 28,
    ticketPricePaise: 150_000,
    seatsAvailable: 180,
  },
  {
    code: 'DEMO-CNF-001',
    name: 'TechConnect Summit',
    venue: 'International Convention Centre, Hyderabad',
    category: 'CONFERENCE',
    startsInDays: 35,
    ticketPricePaise: 499_900,
    seatsAvailable: 300,
  },
  {
    code: 'DEMO-SPT-001',
    name: 'City League Cricket Final',
    venue: 'Marina Stadium, Chennai',
    category: 'SPORTS',
    startsInDays: 21,
    ticketPricePaise: 120_000,
    seatsAvailable: 2_000,
  },
  {
    // Sold out on purpose, so the UI can show a disabled Book button.
    code: 'DEMO-SPT-002',
    name: 'Derby Day Football Clash',
    venue: 'Salt Lake Arena, Kolkata',
    category: 'SPORTS',
    startsInDays: 10,
    ticketPricePaise: 80_000,
    seatsAvailable: 0,
  },
  {
    code: 'DEMO-THR-001',
    name: 'The Last Monsoon',
    venue: 'Riverside Theatre, Pune',
    category: 'THEATRE',
    startsInDays: 7,
    ticketPricePaise: 60_000,
    seatsAvailable: 120,
  },
];

/**
 * Upserts the demo events by code, with start dates relative to `now`.
 * Existing events are left exactly as they are, so re-running the seed never
 * resets seats or prices that changed since. `created` counts new rows only.
 */
export async function seedDemoEvents(
  prisma: PrismaClient,
  now: Date = new Date(),
): Promise<{ created: number }> {
  const existing = await prisma.event.findMany({
    where: { code: { in: DEMO_EVENTS.map((event) => event.code) } },
    select: { code: true },
  });
  const existingCodes = new Set(existing.map((event) => event.code));

  for (const { startsInDays, ...event } of DEMO_EVENTS) {
    await prisma.event.upsert({
      where: { code: event.code },
      update: {},
      create: { ...event, startsAt: new Date(now.getTime() + startsInDays * DAY_MS) },
    });
  }

  return { created: DEMO_EVENTS.length - existingCodes.size };
}

/** Reads the seed settings from environment values, then seeds everything. */
export async function runSeed(
  prisma: PrismaClient,
  env: Record<string, string | undefined>,
): Promise<void> {
  const saltRounds = env.BCRYPT_SALT_ROUNDS ? Number(env.BCRYPT_SALT_ROUNDS) : undefined;

  await seedAdmin(prisma, {
    email: env.ADMIN_EMAIL,
    password: env.ADMIN_PASSWORD,
    saltRounds,
  });
  await seedDemoEvents(prisma);
}
