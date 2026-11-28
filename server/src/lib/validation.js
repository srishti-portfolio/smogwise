import { z } from 'zod';
import { badRequest } from './errors.js';

/* ---------- primitives ---------- */

export const usernameSchema = z
  .string()
  .trim()
  .min(3, 'Username must be at least 3 characters.')
  .max(30, 'Username must be at most 30 characters.')
  .regex(/^[A-Za-z0-9_.-]+$/, 'Use letters, numbers, dots, dashes or underscores.');

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, 'Email is too long.')
  .email('Enter a valid email address.');

export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters.')
  .max(128, 'Password must be at most 128 characters.')
  .regex(/[A-Za-z]/, 'Password must contain a letter.')
  .regex(/\d/, 'Password must contain a number.')
  .regex(/[^A-Za-z0-9]/, 'Password must contain a special character (e.g. ! @ # $).');

const anyPassword = z.string().min(1, 'Password is required.').max(128);

const latitude = z.coerce.number().min(-90).max(90);
const longitude = z.coerce.number().min(-180).max(180);

export const coordsSchema = z.object({ lat: latitude, lon: longitude });
const optionalCoords = { lat: latitude.optional(), lon: longitude.optional() };

export const uuidSchema = z.string().uuid('Invalid id.');

function isRealDate(value) {
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export const isoDaySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD.')
  .refine(isRealDate, { message: 'Not a real calendar date.' });

/* ---------- auth ---------- */

export const signupSchema = z.object({
  username: usernameSchema,
  email: emailSchema,
  password: passwordSchema,
  acceptPrivacy: z.literal(true, { error: 'Please accept the privacy policy to create an account.' }),
});

export const loginSchema = z.object({ email: emailSchema, password: anyPassword });

/* ---------- profile ---------- */

export const SENSITIVE_GROUPS = ['children', 'elderly', 'respiratory', 'pregnant'];
export const COMMUTE_MODES = ['walk', 'cycle', 'transit', 'two_wheeler', 'car', 'remote'];
export const COOKING_FUELS = ['lpg', 'electric', 'biomass'];

export const lifestyleSchema = z
  .object({
    sensitive: z
      .array(z.enum(SENSITIVE_GROUPS))
      .max(SENSITIVE_GROUPS.length)
      .transform((list) => [...new Set(list)])
      .default([]),
    commute: z.enum(COMMUTE_MODES).optional(),
    cooking: z.enum(COOKING_FUELS).optional(),
    hasPurifier: z.boolean().optional(),
  })
  .strict();

// ~300 KB of base64 is plenty for a 256px JPEG avatar resized in the browser.
export const avatarSchema = z
  .string()
  .max(400_000, 'Image is too large. Please use a smaller picture.')
  .regex(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/, 'Unsupported image format.');

export const profileUpdateSchema = z
  .object({
    username: usernameSchema.optional(),
    email: emailSchema.optional(),
    avatar: avatarSchema.nullable().optional(),
    lifestyle: lifestyleSchema.optional(),
    // Required only when the email changes (re-authentication for sensitive edits).
    currentPassword: anyPassword.optional(),
  })
  .strict()
  .refine(
    ({ currentPassword: _ignored, ...fields }) => Object.keys(fields).length > 0,
    { message: 'Nothing to update.' },
  );

export const passwordChangeSchema = z
  .object({ currentPassword: anyPassword, newPassword: passwordSchema })
  .refine((v) => v.currentPassword !== v.newPassword, {
    message: 'New password must differ from the current one.',
    path: ['newPassword'],
  });

export const deleteAccountSchema = z.object({ password: anyPassword });

/* ---------- air & assistant ---------- */

export const placeSearchSchema = z.object({ query: z.string().trim().min(2).max(80) });
export const planSchema = coordsSchema.extend({ mode: z.enum(['indoor', 'outdoor']) });
export const optionalCoordsSchema = z.object(optionalCoords);

/* ---------- chats ---------- */

export const chatCreateSchema = z.object({ title: z.string().trim().min(1).max(80).optional() });
export const chatRenameSchema = z.object({ title: z.string().trim().min(1).max(80) });
export const messageSchema = z.object({
  content: z.string().trim().min(1, 'Message cannot be empty.').max(2000, 'Message is too long.'),
  ...optionalCoords,
});

/* ---------- contributions ---------- */

const contributionItem = z.object({
  label: z.string().trim().min(2, 'Too short.').max(120, 'Too long.'),
  source: z.enum(['ai', 'custom']),
  impact: z.string().trim().max(300).nullish(),
});

export const contributionsPutSchema = z.object({
  items: z
    .array(contributionItem)
    .max(20, 'At most 20 actions per day.')
    .transform((items) => {
      const seen = new Set();
      return items.filter(({ label }) => {
        const key = label.toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    }),
});

const MAX_RANGE_DAYS = 62;
export const contributionRangeSchema = z
  .object({ from: isoDaySchema, to: isoDaySchema })
  .refine((v) => v.from <= v.to, { message: '`from` must be on or before `to`.', path: ['from'] })
  .refine((v) => (Date.parse(v.to) - Date.parse(v.from)) / 86_400_000 <= MAX_RANGE_DAYS, {
    message: `Range may span at most ${MAX_RANGE_DAYS} days.`,
    path: ['to'],
  });

/** Parse or throw a 400 with field-level details the client can show inline. */
export function parse(schema, data) {
  const result = schema.safeParse(data);
  if (result.success) return result.data;
  const details = result.error.issues.map((issue) => ({
    field: issue.path.join('.') || null,
    message: issue.message,
  }));
  throw badRequest(details[0]?.message ?? 'Invalid request.', details);
}
