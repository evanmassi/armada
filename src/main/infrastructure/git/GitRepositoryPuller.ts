import { folderName } from '@shared/projects/folderName';
import type { PullResult } from '@shared/projects/projectSchemas';
import type { FileLogger } from '@main/infrastructure/logging/FileLogger';
import { gitErrorLine, isRepositoryRoot, requireGit, runGit, SIGN_IN_FAILURE, type GitRun } from './gitCommand';

const PULL_TIMEOUT_MS = 5 * 60_000;
const LOOKUP_TIMEOUT_MS = 10_000;
const LOCAL_CHANGES_IN_THE_WAY = /would be overwritten by merge|untracked working tree files would be overwritten/i;
const NOT_FAST_FORWARD = /not possible to fast-forward|diverg/i;

interface GitRepositoryPullerDeps {
  logger: FileLogger;
}

const pullFailureMessage = (cwd: string, run: GitRun, timeout: number): string => {
  const name = folderName(cwd);
  if (run.isTimedOut) return timeout >= 60_000 ? `Pulling ${name} took longer than ${timeout / 60_000} minutes and was stopped.` : `Git did not answer for ${name} in time.`;
  if (SIGN_IN_FAILURE.test(run.stderr)) return `Pulling ${name} needs a sign-in to its remote, and none was given.`;
  if (/not currently on a branch/i.test(run.stderr)) return `${name} is not on a branch, so there is nothing to pull into.`;
  if (/no tracking information/i.test(run.stderr)) return `${name}'s current branch has no remote branch to pull from.`;
  const reason = gitErrorLine(run.stderr);
  return `Could not pull ${name}${reason ? `: ${reason}` : '.'}`;
};

export class GitRepositoryPuller {
  private pullingFolders = new Set<string>();

  constructor(private deps: GitRepositoryPullerDeps) {}

  canPull(cwd: string): Promise<boolean> {
    return isRepositoryRoot(cwd);
  }

  async pull(cwd: string): Promise<PullResult> {
    const git = requireGit();
    if (!(await isRepositoryRoot(cwd))) throw new Error(`${folderName(cwd)} is not a git repository.`);
    if (this.pullingFolders.has(cwd)) throw new Error(`${folderName(cwd)} is already being pulled.`);
    this.pullingFolders.add(cwd);
    try {
      return await this.pullRepository(git, cwd);
    } finally {
      this.pullingFolders.delete(cwd);
    }
  }

  private async pullRepository(git: string, cwd: string): Promise<PullResult> {
    const changes = await runGit(git, ['-C', cwd, 'status', '--porcelain', '--untracked-files=no'], LOOKUP_TIMEOUT_MS);
    if (!changes.isSuccess) this.fail(cwd, changes, LOOKUP_TIMEOUT_MS);
    if (changes.stdout.trim() !== '') return { kind: 'localChanges' };
    const before = await this.headOf(git, cwd);
    const run = await runGit(git, ['-C', cwd, 'pull', '--ff-only', '--no-stat'], PULL_TIMEOUT_MS);
    if (!run.isSuccess) {
      if (LOCAL_CHANGES_IN_THE_WAY.test(run.stderr)) return { kind: 'localChanges' };
      if (NOT_FAST_FORWARD.test(run.stderr)) return { kind: 'diverged' };
      this.fail(cwd, run, PULL_TIMEOUT_MS);
    }
    const after = await this.headOf(git, cwd);
    const commitCount = before === after ? 0 : await this.countCommits(git, cwd, before ? `${before}..${after}` : `${after}`);
    this.deps.logger.info('repository.pulled', { cwd, commitCount });
    return { kind: 'pulled', commitCount };
  }

  private fail(cwd: string, run: GitRun, timeout: number): never {
    this.deps.logger.error('repository.pullFailed', { cwd, stderr: run.stderr, isTimedOut: run.isTimedOut });
    throw new Error(pullFailureMessage(cwd, run, timeout));
  }

  private async headOf(git: string, cwd: string): Promise<string | undefined> {
    const run = await runGit(git, ['-C', cwd, 'rev-parse', 'HEAD'], LOOKUP_TIMEOUT_MS);
    return run.isSuccess ? run.stdout.trim() : undefined;
  }

  private async countCommits(git: string, cwd: string, range: string): Promise<number> {
    const run = await runGit(git, ['-C', cwd, 'rev-list', '--count', range], LOOKUP_TIMEOUT_MS);
    return run.isSuccess ? Number(run.stdout.trim()) : 0;
  }
}
