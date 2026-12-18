import { z } from "zod";

export const studioToken = z.string().regex(/^[a-f0-9]{64}$/);
export const studioTeam = z.object({
  members: z.array(z.object({id:z.uuid(), email:z.string().nullable(), role:z.enum(["owner","member"])})),
  invitations: z.array(z.object({id:z.uuid(), email:z.string(), expires_at:z.string()})),
});
export type StudioTeamData = z.infer<typeof studioTeam>;

export const studioTeamCommand = z.discriminatedUnion("action",[
  z.object({action:z.literal("invite"), email:z.email().trim().max(254)}).strict(),
  z.object({action:z.literal("deactivate"), member:z.uuid()}).strict(),
]);

export const studioAccessCommand = z.discriminatedUnion("action",[
  z.object({action:z.literal("activate")}).strict(),
  z.object({action:z.literal("support"), reason:z.string().trim().min(5).max(300)}).strict(),
]);
