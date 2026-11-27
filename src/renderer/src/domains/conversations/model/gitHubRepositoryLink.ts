import { gitHubRepositorySchema, type GitHubRepository } from '@shared/projects/projectSchemas';

const WEB_LINK = /^(?:https?:\/\/)?(?:www\.)?github\.com\/([^/?#\s]+)\/([^/?#\s]+?)(?:\.git)?(?:[/?#]\S*)?$/i;
const SSH_LINK = /^git@github\.com:([^/\s]+)\/([^/\s]+?)(?:\.git)?\/?$/i;

const GITHUB_PAGES_THAT_ARE_NOT_OWNERS = new Set([
  'apps',
  'collections',
  'enterprise',
  'explore',
  'features',
  'issues',
  'login',
  'marketplace',
  'notifications',
  'orgs',
  'pulls',
  'search',
  'settings',
  'sponsors',
  'topics',
  'users',
]);

export function parseGitHubRepositoryLink(text: string): GitHubRepository | undefined {
  const trimmed = text.trim();
  const [, owner, name] = WEB_LINK.exec(trimmed) ?? SSH_LINK.exec(trimmed) ?? [];
  if (!owner || !name || GITHUB_PAGES_THAT_ARE_NOT_OWNERS.has(owner.toLowerCase())) return undefined;
  const parsed = gitHubRepositorySchema.safeParse({ owner, name });
  return parsed.success ? parsed.data : undefined;
}
