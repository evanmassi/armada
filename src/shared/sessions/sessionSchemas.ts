import { z } from 'zod';

const terminalSizeSchema = z.object({
  cols: z.number().int().positive(),
  rows: z.number().int().positive(),
});

const claudeLaunchSchema = z.object({
  kind: z.literal('claude'),
  sessionId: z.string().uuid(),
  cwd: z.string().min(1),
});

const shellLaunchSchema = z.object({
  kind: z.literal('shell'),
  cwd: z.string().min(1),
});

export const terminalRefSchema = z.object({
  terminalId: z.string().uuid(),
});

export const openSessionRequestSchema = z.discriminatedUnion('kind', [
  claudeLaunchSchema.merge(terminalSizeSchema).extend({ tileId: z.string().uuid() }),
  shellLaunchSchema.merge(terminalSizeSchema),
]);

export const terminalWriteRequestSchema = terminalRefSchema.extend({
  data: z.string(),
});

export const terminalResizeRequestSchema = terminalRefSchema.merge(terminalSizeSchema);

const CLAUDE_HOOK_EVENT_KINDS = ['sessionStarted', 'promptSubmitted', 'turnEnded', 'permissionRequested'] as const;

const SESSION_START_SOURCES = ['startup', 'resume', 'clear', 'compact', 'fork'] as const;

export const claudeHookEventSchema = terminalRefSchema.extend({
  sessionId: z.string().uuid(),
  kind: z.enum(CLAUDE_HOOK_EVENT_KINDS),
  source: z.enum(SESSION_START_SOURCES).optional(),
  backgroundTasks: z.array(z.string().max(200)).max(50).optional(),
});

export const sessionStatusSchema = terminalRefSchema.extend({
  sessionId: z.string().uuid(),
  modelName: z.string().optional(),
  effortLevel: z.string().optional(),
  contextWindow: z.object({ remainingPercentage: z.number(), size: z.number().positive() }).optional(),
  linesAdded: z.number().optional(),
  linesRemoved: z.number().optional(),
  durationMs: z.number().optional(),
  cwd: z.string().optional(),
  gitBranch: z.string().optional(),
  reportedAt: z.number(),
});

export type SessionLaunch = z.infer<typeof claudeLaunchSchema> | z.infer<typeof shellLaunchSchema>;
export type TerminalRef = z.infer<typeof terminalRefSchema>;
export type OpenSessionRequest = z.infer<typeof openSessionRequestSchema>;
export type TerminalWriteRequest = z.infer<typeof terminalWriteRequestSchema>;
export type TerminalResizeRequest = z.infer<typeof terminalResizeRequestSchema>;
export type ClaudeHookEvent = z.infer<typeof claudeHookEventSchema>;
export type ClaudeHookEventKind = ClaudeHookEvent['kind'];
export type SessionStatus = z.infer<typeof sessionStatusSchema>;

export interface TerminalOutputEvent {
  terminalId: string;
  data: string;
}

export interface TerminalExitEvent {
  terminalId: string;
  exitCode: number;
}
