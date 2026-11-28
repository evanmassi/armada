import { execFile } from 'node:child_process';
import { stat } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';
import { resolveOnPath } from '@main/infrastructure/launchChecks';

const GIT_EXECUTABLE = process.platform === 'win32' ? 'git.exe' : 'git';
const REMOTE_LOOKUP_TIMEOUT_MS = 10_000;
const REPOSITORY_OVERRIDES = new Set(['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_COMMON_DIR']);
const GIT_ERROR_LINE = /^(?:fatal|error):\s*/;

export const SIGN_IN_FAILURE = /terminal prompts disabled|could not read username|authentication failed/i;

export interface GitRun {
  stdout: string;
  stderr: string;
  isSuccess: boolean;
  isTimedOut: boolean;
}

export const findGit = (): string | undefined => resolveOnPath(GIT_EXECUTABLE);

export function requireGit(): string {
  const git = findGit();
  if (!git) throw new Error('Git is not installed. Install it from git-scm.com, then try again.');
  return git;
}

export const gitErrorLine = (stderr: string): string | undefined => {
  const lines = stderr
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== '');
  const errorLine = lines.findLast((line) => GIT_ERROR_LINE.test(line)) ?? lines.at(-1);
  return errorLine?.replace(GIT_ERROR_LINE, '');
};

export const isRepositoryRoot = async (folder: string): Promise<boolean> =>
  isAbsolute(folder) && (await stat(join(folder, '.git')).catch(() => undefined)) !== undefined;

const gitEnvironment = (): NodeJS.ProcessEnv => ({
  ...Object.fromEntries(Object.entries(process.env).filter(([key]) => !REPOSITORY_OVERRIDES.has(key))),
  GIT_TERMINAL_PROMPT: '0',
});

export const runGit = (git: string, args: string[], timeout: number): Promise<GitRun> =>
  new Promise((resolve) => {
    // PITFALL: without GIT_TERMINAL_PROMPT=0 a missing sign-in waits forever on a username prompt no one can see; Git Credential Manager's own sign-in window still opens.
    execFile(git, args, { timeout, windowsHide: true, env: gitEnvironment() }, (error, stdout, stderr) =>
      resolve({ stdout, stderr, isSuccess: !error, isTimedOut: error?.killed === true }),
    );
  });

export const originUrlOf = async (git: string, folder: string): Promise<string | undefined> => {
  const run = await runGit(git, ['-C', folder, 'remote', 'get-url', 'origin'], REMOTE_LOOKUP_TIMEOUT_MS);
  return run.isSuccess ? run.stdout.trim() : undefined;
};
