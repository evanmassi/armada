import { stat } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';
import type { GitHubRepository } from '@shared/projects/projectSchemas';
import type { FileLogger } from '@main/infrastructure/logging/FileLogger';
import { gitErrorLine, isRepositoryRoot, originUrlOf, requireGit, runGit, SIGN_IN_FAILURE, type GitRun } from './gitCommand';

const CLONE_TIMEOUT_MS = 10 * 60_000;

interface GitRepositoryClonerDeps {
  logger: FileLogger;
}

const cloneUrlOf = ({ owner, name }: GitHubRepository): string => `https://github.com/${owner}/${name}.git`;

const normalizeRemote = (remote: string): string =>
  remote
    .trim()
    .toLowerCase()
    .replace(/\/$/, '')
    .replace(/\.git$/, '')
    .replace(/^(?:ssh:\/\/)?git@github\.com[:/]/, 'https://github.com/')
    .replace(/^https:\/\/[^@/]+@github\.com\//, 'https://github.com/');

const cloneFailureMessage = (repository: GitHubRepository, target: string, run: GitRun): string => {
  const label = `${repository.owner}/${repository.name}`;
  if (run.isTimedOut) return `Cloning ${label} took longer than ${CLONE_TIMEOUT_MS / 60_000} minutes and was stopped.`;
  if (/repository .*not found/i.test(run.stderr)) return `${label} was not found on GitHub, or this GitHub account has no access to it.`;
  if (SIGN_IN_FAILURE.test(run.stderr)) return `Cloning ${label} needs a GitHub sign-in, and none was given.`;
  if (/already exists and is not an empty directory/i.test(run.stderr)) return `${target} already has something else in it. Pick another folder.`;
  const reason = gitErrorLine(run.stderr);
  return `Could not clone ${label}${reason ? `: ${reason}` : '.'}`;
};

export class GitRepositoryCloner {
  constructor(private deps: GitRepositoryClonerDeps) {}

  async findExistingClone(repository: GitHubRepository, parentFolder: string): Promise<string | undefined> {
    const target = join(parentFolder, repository.name);
    return (await this.isCloneOf(requireGit(), target, repository)) ? target : undefined;
  }

  async clone(repository: GitHubRepository, parentFolder: string): Promise<string> {
    const git = requireGit();
    const parent = isAbsolute(parentFolder) ? await stat(parentFolder).catch(() => undefined) : undefined;
    if (!parent?.isDirectory()) throw new Error(`Folder not found: ${parentFolder}`);
    const target = join(parentFolder, repository.name);
    const run = await runGit(git, ['clone', '--', cloneUrlOf(repository), target], CLONE_TIMEOUT_MS);
    if (!run.isSuccess) {
      this.deps.logger.error('repository.cloneFailed', { target, stderr: run.stderr, isTimedOut: run.isTimedOut });
      throw new Error(cloneFailureMessage(repository, target, run));
    }
    this.deps.logger.info('repository.cloned', { target });
    return target;
  }

  private async isCloneOf(git: string, target: string, repository: GitHubRepository): Promise<boolean> {
    if (!(await isRepositoryRoot(target))) return false;
    const origin = await originUrlOf(git, target);
    return origin !== undefined && normalizeRemote(origin) === normalizeRemote(cloneUrlOf(repository));
  }
}
