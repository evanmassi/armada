import { describe, expect, it } from 'vitest';
import { gitErrorLine } from './gitCommand';

describe('gitErrorLine', () => {
  it('finds the error line when git adds advice after it', () => {
    const stderr = [
      'ssh: Could not resolve hostname github.com: No such host is known.',
      'fatal: Could not read from remote repository.',
      '',
      'Please make sure you have the correct access rights',
      'and the repository exists.',
    ].join('\n');
    expect(gitErrorLine(stderr)).toBe('Could not read from remote repository.');
  });

  it('falls back to the last line when git names no error', () => {
    expect(gitErrorLine('warning: something odd\r\nhint: try again\r\n')).toBe('hint: try again');
  });

  it('has nothing to say about empty output', () => {
    expect(gitErrorLine('  \n')).toBeUndefined();
  });
});
