import { z } from 'zod';
import { DIRECTIONS } from './domain';

/**
 * A number field that arrives from a form as '' | string | number.
 * Empty means "not provided" — entry/SL/target are optional by design because
 * a research-only view has no trade parameters.
 */
const optionalNumber = z
  .union([z.string(), z.number(), z.null(), z.undefined()])
  .transform((v) => {
    if (v === null || v === undefined) return null;
    if (typeof v === 'number') return Number.isFinite(v) ? v : null;
    const trimmed = v.trim();
    if (trimmed === '') return null;
    const n = Number(trimmed);
    return Number.isFinite(n) ? n : NaN;
  })
  .refine((v) => v === null || !Number.isNaN(v), { message: 'Must be a number' })
  .refine((v) => v === null || v > 0, { message: 'Must be greater than zero' });

export const viewVersionSchema = z
  .object({
    direction: z.enum(DIRECTIONS, { required_error: 'Direction is required' }),
    timeframeId: z.string().min(1, 'Timeframe is required'),
    conviction: z
      .union([z.string(), z.number(), z.null(), z.undefined()])
      .transform((v) => {
        if (v === null || v === undefined || v === '') return null;
        const n = Number(v);
        return Number.isFinite(n) ? n : null;
      })
      .refine((v) => v !== null, { message: 'Conviction is required' })
      .refine((v) => v === null || (v >= 1 && v <= 5), { message: 'Conviction must be 1–5' }),
    entry: optionalNumber,
    stopLoss: optionalNumber,
    stopLossType: z.enum(['TOUCH', 'CLOSING']).optional().default('TOUCH'),
    stopLossTimeframeId: z.string().optional().nullable(),
    target: optionalNumber,
    thesis: z
      .string()
      .trim()
      .min(10, 'Thesis must be at least 10 characters — this is the record of your reasoning')
      .max(5000, 'Thesis is limited to 5000 characters'),
    notes: z.string().trim().max(5000).optional().nullable(),
    setupTagIds: z.array(z.string()).default([]),
    marketRegimeId: z.string().optional().nullable(),
  })
  .superRefine((val, ctx) => {
    const { direction, entry, stopLoss, target } = val;
    if (entry == null) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['entry'], message: 'Entry price is required' });
    if (stopLoss == null) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['stopLoss'], message: 'Stop loss is required' });
    if (target == null) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['target'], message: 'Target is required' });
    if (entry == null) {
      return;
    }
    if (direction === 'BULLISH') {
      if (stopLoss != null && stopLoss >= entry) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['stopLoss'],
          message: 'For a bullish view the stop is normally below entry',
        });
      }
      if (target != null && target <= entry) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['target'],
          message: 'For a bullish view the target is normally above entry',
        });
      }
    }
    if (direction === 'BEARISH') {
      if (stopLoss != null && stopLoss <= entry) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['stopLoss'],
          message: 'For a bearish view the stop is normally above entry',
        });
      }
      if (target != null && target >= entry) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['target'],
          message: 'For a bearish view the target is normally below entry',
        });
      }
    }
  });

export type ViewVersionInput = z.input<typeof viewVersionSchema>;
export type ViewVersionValues = z.output<typeof viewVersionSchema>;

export const createViewSchema = z.object({
  instrumentId: z.string().min(1, 'Instrument is required'),
  discussionId: z.string().optional().nullable(),
  newDiscussionTitle: z.string().trim().max(200).optional().nullable(),
  discussionDate: z.string().optional().nullable(),
  analystId: z.string().min(1, 'Analyst is required'),
});

export const discussionSchema = z.object({
  instrumentId: z.string().min(1, 'Instrument is required'),
  title: z.string().trim().min(3, 'Title is required').max(200),
  discussionDate: z.string().min(1, 'Date is required'),
  notes: z.string().trim().max(5000).optional().nullable(),
  createdById: z.string().min(1, 'Analyst is required'),
});

export const outcomeSchema = z.object({
  viewId: z.string().min(1),
  status: z.string().min(1, 'Status is required'),
  resultR: z
    .union([z.string(), z.number(), z.null(), z.undefined()])
    .transform((v) => {
      if (v === null || v === undefined || v === '') return null;
      const n = Number(v);
      return Number.isFinite(n) ? n : null;
    }),
  outcomeDate: z.string().min(1, 'Date is required'),
  notes: z.string().trim().max(2000).optional().nullable(),
});

export const commentSchema = z.object({
  text: z.string().trim().min(1, 'Comment cannot be empty').max(2000),
  userId: z.string().min(1),
  discussionId: z.string().optional().nullable(),
  viewId: z.string().optional().nullable(),
});

// -------------------------------------------------------------- admin schemas

export const userSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(2, 'Name is required').max(120),
  email: z.string().trim().email('Valid email required'),
  role: z.string().trim().min(1).default('ANALYST'),
  title: z.string().trim().max(120).optional().nullable(),
  status: z.enum(['ACTIVE', 'INACTIVE']).default('ACTIVE'),
  teamIds: z.array(z.string()).default([]),
});

export const teamSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(2, 'Name is required').max(120),
  description: z.string().trim().max(500).optional().nullable(),
  status: z.enum(['ACTIVE', 'INACTIVE']).default('ACTIVE'),
});

export const instrumentSchema = z.object({
  id: z.string().optional(),
  ticker: z
    .string()
    .trim()
    .min(1, 'Ticker is required')
    .max(30)
    .regex(/^[A-Za-z0-9._&-]+$/, 'Ticker may contain letters, numbers, dot, dash, underscore')
    .transform((v) => v.toUpperCase()),
  name: z.string().trim().min(2, 'Name is required').max(160),
  assetTypeId: z.string().min(1, 'Asset type is required'),
  exchange: z.string().trim().max(60).optional().nullable(),
  market: z.string().trim().max(60).optional().nullable(),
  currency: z.string().trim().min(1).max(6).default('INR'),
  sector: z.string().trim().max(80).optional().nullable(),
  country: z.string().trim().max(80).optional().nullable(),
  aliases: z.string().trim().max(400).optional().nullable(),
  yahooTicker: z.string().trim().max(30).optional().nullable(),
  status: z.enum(['ACTIVE', 'INACTIVE']).default('ACTIVE'),
});

export const referenceSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(1, 'Name is required').max(80),
  code: z.string().trim().max(40).optional().nullable(),
  category: z.string().trim().max(60).optional().nullable(),
  sortOrder: z.coerce.number().int().min(0).default(0),
  status: z.enum(['ACTIVE', 'INACTIVE']).default('ACTIVE'),
});

// ------------------------------------------------------------ upload guards

export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024; // 8 MB

export const ALLOWED_IMAGE_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
] as const;

export const ALLOWED_IMAGE_EXT: Record<string, string> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

export function validateUpload(file: { type: string; size: number }) {
  if (!(ALLOWED_IMAGE_TYPES as readonly string[]).includes(file.type)) {
    return { ok: false as const, error: 'Only PNG, JPEG, WebP or GIF images can be attached' };
  }
  if (file.size <= 0) return { ok: false as const, error: 'File is empty' };
  if (file.size > MAX_UPLOAD_BYTES) {
    return { ok: false as const, error: `Image must be smaller than ${MAX_UPLOAD_BYTES / 1024 / 1024} MB` };
  }
  return { ok: true as const };
}
