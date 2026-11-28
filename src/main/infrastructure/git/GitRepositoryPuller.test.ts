import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FileLogger } from '@main/infrastructure/logging/FileLogger';
import { GitRepositoryPuller } from './GitRepositoryPuller';

const ISOLATED_GIT_CONFIG = ['GIT_CONFIG_GLOBAL', 'GIT_CONFIG_NOSYSTEM'] as const;

const git = (cwd: string, ...args: string[]): string =>
  execFileSync('git', ['-c', 'user.name=Armada Test', '-c', 'user.email=test@armada.invalid', '-c', 'init.defaultBranch=main', ...args], {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });

describe('GitRepositoryPuller', { timeout: 30_000 }, () => {
  let root: string;
  let here: string;
  let elsewhere: string;
  let puller: GitRepositoryPuller;
  let configBefore: Partial<Record<(typeof ISOLATED_GIT_CONFIG)[number], string>>;

  const commitIn = (clone: string, fileName: string): void => {
    writeFileSync(join(clone, fileName), fileName);
    git(clone, 'add', fileName);
    git(clone, 'commit', '-m', fileName);
  };

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'armada-pull-'));
    configBefore = Object.fromEntries(ISOLATED_GIT_CONFIG.map((key) => [key, process.env[key]]));
    writeFileSync(join(root, 'empty.gitconfig'), '');
    process.env['GIT_CONFIG_GLOBAL'] = join(root, 'empty.gitconfig');
    process.env['GIT_CONFIG_NOSYSTEM'] = '1';
    git(root, 'init', '--bare', 'remote.git');
    git(root, 'clone', 'remote.git', 'here');
    here = join(root, 'here');
    commitIn(here, 'first.txt');
    git(here, 'push', 'origin', 'HEAD');
    git(root, 'clone', 'remote.git', 'elsewhere');
    elsewhere = join(root, 'elsewhere');
    puller = new GitRepositoryPuller({ logger: new FileLogger({ filePath: join(root, 'armada.log') }) });
  });

  afterEach(() => {
    for (const key of ISOLATED_GIT_CONFIG) {
      if (configBefore[key] === undefined) delete process.env[key];
      else process.env[key] = configBefore[key];
    }
    rmSync(root, { recursive: true, force: true });
  });

  it('offers to pull only the root of a repository', async () => {
    mkdirSync(join(here, 'inner'));
    expect(await puller.canPull(here)).toBe(true);
    expect(await puller.canPull(root)).toBe(false);
    expect(await puller.canPull(join(here, 'inner'))).toBe(false);
    await expect(puller.pull(join(here, 'inner'))).rejects.toThrow('inner is not a git repository.');
  });

  it('pulls the commits made on another computer', async () => {
    commitIn(elsewhere, 'second.txt');
    commitIn(elsewhere, 'third.txt');
    git(elsewhere, 'push');
    expect(await puller.pull(here)).toEqual({ kind: 'pulled', commitCount: 2 });
    expect(await puller.pull(here)).toEqual({ kind: 'pulled', commitCount: 0 });
  });

  it('leaves uncommitted changes alone', async () => {
    commitIn(elsewhere, 'second.txt');
    git(elsewhere, 'push');
    writeFileSync(join(here, 'first.txt'), 'edited here');
    expect(await puller.pull(here)).toEqual({ kind: 'localChanges' });
    expect(git(here, 'rev-list', '--count', 'HEAD').trim()).toBe('1');
  });

  it('stops when both computers committed', async () => {
    commitIn(elsewhere, 'second.txt');
    git(elsewhere, 'push');
    commitIn(here, 'local.txt');
    expect(await puller.pull(here)).toEqual({ kind: 'diverged' });
  });

  it('explains a detached checkout and a branch with no remote', async () => {
    git(here, 'checkout', '--detach');
    await expect(puller.pull(here)).rejects.toThrow('here is not on a branch, so there is nothing to pull into.');
    git(here, 'checkout', '-b', 'local-only');
    await expect(puller.pull(here)).rejects.toThrow("here's current branch has no remote branch to pull from.");
  });
});
