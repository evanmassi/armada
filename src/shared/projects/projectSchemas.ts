import { z } from 'zod';

export const folderRequestSchema = z.object({
  cwd: z.string().min(1),
});

export type FolderRequest = z.infer<typeof folderRequestSchema>;

export const gitHubRepositorySchema = z.object({
  owner: z.string().regex(/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/),
  name: z.string().regex(/^(?!\.{1,2}$|\.git$)[A-Za-z0-9._-]{1,100}$/i),
});

export type GitHubRepository = z.infer<typeof gitHubRepositorySchema>;

export const cloneRepositoryRequestSchema = z.object({
  repository: gitHubRepositorySchema,
  parentFolder: z.string().min(1),
});

export type CloneRepositoryRequest = z.infer<typeof cloneRepositoryRequestSchema>;

export type PullResult = { kind: 'pulled'; commitCount: number } | { kind: 'localChanges' } | { kind: 'diverged' };

export interface CloneDestination {
  parentFolder: string;
  existingClone?: string;
}
