import { execFile } from 'node:child_process';
import { stat } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';
import type { GitHubRepository } from '@shared/projects/projectSchemas';
import { resolveOnPath } from '@main/infrastructure/launchChecks';
import type { FileLogger } from '@main/infrastructure/logging/FileLogger';

const GIT_EXECUTABLE = process.platform === 'win32' ? 'git.exe' : 'git';
const CLONE_TIMEOUT_MS = 10 * 60_000;
const REMOTE_LOOKUP_TIMEOUT_MS = 10_000;

interface GitRepositoryClonerDeps {
  logger: FileLogger;
}

interface GitRun {
  stdout: string;
  stderr: string;
  isSuccess: boolean;
  isTimedOut: boolean;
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
  if (/terminal prompts disabled|could not read username|authentication failed/i.test(run.stderr)) return `Cloning ${label} needs a GitHub sign-in, and none was given.`;
  if (/already exists and is not an empty directory/i.test(run.stderr)) return `${target} already has something else in it. Pick another folder.`;
  const lastLine = run.stderr.trim().split(/\r?\n/).at(-1)?.replace(/^fatal:\s*/, '');
  return `Could not clone ${label}${lastLine ? `: ${lastLine}` : '.'}`;
};

export class GitRepositoryCloner {
  constructor(private deps: GitRepositoryClonerDeps) {}

  requireGit(): string {
    const git = resolveOnPath(GIT_EXECUTABLE);
    if (!git) throw new Error('Git is not installed. Install it from git-scm.com, then try again.');
    return git;
  }

  async findExistingClone(repository: GitHubRepository, parentFolder: string): Promise<string | undefined> {
    const target = join(parentFolder, repository.name);
    return (await this.isCloneOf(this.requireGit(), target, repository)) ? target : undefined;
  }

  async clone(repository: GitHubRepository, parentFolder: string): Promise<string> {
    const git = this.requireGit();
    const parent = isAbsolute(parentFolder) ? await stat(parentFolder).catch(() => undefined) : undefined;
    if (!parent?.isDirectory()) throw new Error(`Folder not found: ${parentFolder}`);
    const target = join(parentFolder, repository.name);
    const run = await this.run(git, ['clone', '--', cloneUrlOf(repository), target], CLONE_TIMEOUT_MS);
    if (!run.isSuccess) {
      this.deps.logger.error('repository.cloneFailed', { target, stderr: run.stderr, isTimedOut: run.isTimedOut });
      throw new Error(cloneFailureMessage(repository, target, run));
    }
    this.deps.logger.info('repository.cloned', { target });
    return target;
  }

  private async isCloneOf(git: string, target: string, repository: GitHubRepository): Promise<boolean> {
    const gitDir = await stat(join(target, '.git')).catch(() => undefined);
    if (!gitDir) return false;
    const run = await this.run(git, ['-C', target, 'remote', 'get-url', 'origin'], REMOTE_LOOKUP_TIMEOUT_MS);
    return run.isSuccess && normalizeRemote(run.stdout) === normalizeRemote(cloneUrlOf(repository));
  }

  private run(git: string, args: string[], timeout: number): Promise<GitRun> {
    return new Promise((resolve) => {
      // PITFALL: without GIT_TERMINAL_PROMPT=0 a missing sign-in waits forever on a username prompt no one can see; Git Credential Manager's own sign-in window still opens.
      execFile(git, args, { timeout, windowsHide: true, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } }, (error, stdout, stderr) =>
        resolve({ stdout, stderr, isSuccess: !error, isTimedOut: error?.killed === true }),
      );
    });
  }
}
