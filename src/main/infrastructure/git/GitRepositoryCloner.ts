import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { stat } from 'node:fs/promises';
import { join } from 'node:path';
import type { GitHubRepository } from '@shared/projects/projectSchemas';
import { resolveOnPath } from '@main/infrastructure/launchChecks';
import type { FileLogger } from '@main/infrastructure/logging/FileLogger';

const GIT_EXECUTABLE = process.platform === 'win32' ? 'git.exe' : 'git';

interface GitRepositoryClonerDeps {
  logger: FileLogger;
}

interface GitRun {
  stdout: string;
  stderr: string;
  isSuccess: boolean;
}

const cloneUrlOf = ({ owner, name }: GitHubRepository): string => `https://github.com/${owner}/${name}.git`;

const normalizeRemote = (remote: string): string =>
  remote.trim().toLowerCase().replace(/\/$/, '').replace(/\.git$/, '').replace(/^git@github\.com:/, 'https://github.com/');

const cloneFailureMessage = (repository: GitHubRepository, target: string, stderr: string): string => {
  const label = `${repository.owner}/${repository.name}`;
  if (/repository .*not found/i.test(stderr)) return `${label} was not found on GitHub, or this GitHub account has no access to it.`;
  if (/terminal prompts disabled|could not read username|authentication failed/i.test(stderr)) return `Cloning ${label} needs a GitHub sign-in, and none was given.`;
  if (/already exists and is not an empty directory/i.test(stderr)) return `${target} already has something else in it. Pick another folder.`;
  const lastLine = stderr.trim().split(/\r?\n/).at(-1)?.replace(/^fatal:\s*/, '');
  return `Could not clone ${label}${lastLine ? `: ${lastLine}` : '.'}`;
};

export class GitRepositoryCloner {
  constructor(private deps: GitRepositoryClonerDeps) {}

  isClonedIn(repository: GitHubRepository, parentFolder: string): Promise<boolean> {
    return this.isCloneOf(this.requireGit(), join(parentFolder, repository.name), repository);
  }

  async clone(repository: GitHubRepository, parentFolder: string): Promise<string> {
    const git = this.requireGit();
    const parent = await stat(parentFolder).catch(() => undefined);
    if (!parent?.isDirectory()) throw new Error(`Folder not found: ${parentFolder}`);
    const target = join(parentFolder, repository.name);
    if (await this.isCloneOf(git, target, repository)) {
      this.deps.logger.info('repository.alreadyCloned', { target });
      return target;
    }
    const run = await this.run(git, ['clone', '--', cloneUrlOf(repository), target]);
    if (!run.isSuccess) {
      this.deps.logger.error('repository.cloneFailed', { target, stderr: run.stderr });
      throw new Error(cloneFailureMessage(repository, target, run.stderr));
    }
    this.deps.logger.info('repository.cloned', { target });
    return target;
  }

  private requireGit(): string {
    const git = resolveOnPath(GIT_EXECUTABLE);
    if (!git) throw new Error('Git is not installed. Install it from git-scm.com, then try again.');
    return git;
  }

  private async isCloneOf(git: string, target: string, repository: GitHubRepository): Promise<boolean> {
    if (!existsSync(join(target, '.git'))) return false;
    const run = await this.run(git, ['-C', target, 'remote', 'get-url', 'origin']);
    return run.isSuccess && normalizeRemote(run.stdout) === normalizeRemote(cloneUrlOf(repository));
  }

  private run(git: string, args: string[]): Promise<GitRun> {
    return new Promise((resolve) => {
      // PITFALL: without GIT_TERMINAL_PROMPT=0 a missing sign-in waits forever on a username prompt no one can see.
      execFile(git, args, { windowsHide: true, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } }, (error, stdout, stderr) =>
        resolve({ stdout, stderr, isSuccess: !error }),
      );
    });
  }
}
