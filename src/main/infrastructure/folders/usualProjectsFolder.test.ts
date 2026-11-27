import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { findUsualProjectsFolder } from './usualProjectsFolder';

const DEV = join('C:', 'dev');
const HOME = join('C:', 'Users', 'evan');

describe('findUsualProjectsFolder', () => {
  it('picks the folder that holds the most projects', () => {
    expect(findUsualProjectsFolder([join(HOME, 'notes'), join(DEV, 'armada'), join(DEV, 'lab-tools'), join(HOME, 'scratch'), join(DEV, 'plots')])).toBe(DEV);
  });

  it('keeps the first one seen on a tie', () => {
    expect(findUsualProjectsFolder([join(HOME, 'notes'), join(DEV, 'armada')])).toBe(HOME);
  });

  it('has nothing to suggest without projects', () => {
    expect(findUsualProjectsFolder([])).toBeUndefined();
  });
});
