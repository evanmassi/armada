import { describe, expect, it } from 'vitest';
import { parseGitHubRepositoryLink } from './gitHubRepositoryLink';

const ARMADA = { owner: 'evan', name: 'armada' };

describe('parseGitHubRepositoryLink', () => {
  it.each([
    'https://github.com/evan/armada',
    'https://github.com/evan/armada/',
    'https://github.com/evan/armada.git',
    'http://www.github.com/evan/armada',
    'github.com/evan/armada',
    'https://github.com/evan/armada/tree/main/src',
    'https://github.com/evan/armada/blob/main/README.md#setup',
    'https://github.com/evan/armada?tab=readme',
    'git@github.com:evan/armada.git',
    '  https://github.com/evan/armada\n',
  ])('reads %s as evan/armada', (link) => {
    expect(parseGitHubRepositoryLink(link)).toEqual(ARMADA);
  });

  it('keeps dots that are part of the name', () => {
    expect(parseGitHubRepositoryLink('https://github.com/evan/evan.github.io')).toEqual({ owner: 'evan', name: 'evan.github.io' });
  });

  it.each([
    'https://github.com/evan',
    'https://github.com/settings/profile',
    'https://github.com/orgs/acme/repositories',
    'https://gitlab.com/evan/armada',
    'https://github.com.evil.example/evan/armada',
    'see https://github.com/evan/armada for details',
    'https://github.com/evan/..',
    'C:\\dev\\armada',
    '',
  ])('ignores %s', (text) => {
    expect(parseGitHubRepositoryLink(text)).toBeUndefined();
  });
});
