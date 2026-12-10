import { z } from 'zod';

/** Invite codes: letters, digits and dashes, matched regardless of case. */
export const inviteCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9-]{4,32}$/, 'Codes are 4 to 32 letters, digits or dashes.');

/** Body of POST /v1/admin/invites. Without a code, the API makes one up. */
export const createInviteRequestSchema = z.object({
  code: inviteCodeSchema.optional(),
  note: z.string().trim().max(200).optional(),
  maxUses: z.number().int().min(1).max(1000).default(1),
  expiresAt: z.iso.datetime({ offset: true }).optional(),
});
export type CreateInviteRequest = z.input<typeof createInviteRequestSchema>;

export const INVITE_STATUSES = ['active', 'used_up', 'expired', 'revoked'] as const;
export type InviteStatus = (typeof INVITE_STATUSES)[number];

export const inviteSchema = z.object({
  id: z.string(),
  code: z.string(),
  note: z.string().nullable(),
  maxUses: z.number().int(),
  usedCount: z.number().int(),
  expiresAt: z.string().nullable(),
  revokedAt: z.string().nullable(),
  status: z.enum(INVITE_STATUSES),
  /** Username of the admin who made it; null once that account is deleted. */
  createdBy: z.string().nullable(),
  createdAt: z.string(),
});
export type Invite = z.infer<typeof inviteSchema>;

/** Response of GET /v1/admin/invites, newest first. */
export const inviteListResponseSchema = z.object({ invites: z.array(inviteSchema) });
export type InviteListResponse = z.infer<typeof inviteListResponseSchema>;

/** Query of GET /v1/admin/users: part of a username or email. */
export const adminUserSearchSchema = z.object({ q: z.string().trim().min(2).max(100) });

/** An account as admins see it in search, with its Riot ID if it has one. */
export const adminUserSchema = z.object({
  id: z.string(),
  username: z.string(),
  email: z.string(),
  riotAccount: z
    .object({
      riotId: z.string(),
      platform: z.string(),
      verified: z.boolean(),
      verificationMethod: z.enum(['ICON', 'ADMIN', 'RSO']).nullable(),
    })
    .nullable(),
});
export type AdminUser = z.infer<typeof adminUserSchema>;

/** Response of GET /v1/admin/users: at most 20 matches, by username. */
export const adminUserListResponseSchema = z.object({ users: z.array(adminUserSchema) });
export type AdminUserListResponse = z.infer<typeof adminUserListResponseSchema>;
