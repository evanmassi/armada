import { describe, expect, it } from 'vitest';
import { findParentHints } from './projectParentHints';

const DEV_OVERLOAD = 'C:\\dev\\overload';
const DESKTOP_OVERLOAD = 'C:\\Users\\evan\\Desktop\\overload';
const ARMADA = 'C:\\dev\\armada';

describe('findParentHints', () => {
  it('names the parent folder of every project that shares its name', () => {
    expect(findParentHints([DEV_OVERLOAD, DESKTOP_OVERLOAD, ARMADA], {})).toEqual(
      new Map([
        [DEV_OVERLOAD, 'dev'],
        [DESKTOP_OVERLOAD, 'Desktop'],
      ]),
    );
  });

  it('treats names that differ only in case as the same', () => {
    expect(findParentHints([DEV_OVERLOAD, 'D:\\work\\Overload'], {}).size).toBe(2);
  });

  it('leaves a renamed project alone and drops the clash it resolves', () => {
    expect(findParentHints([DEV_OVERLOAD, DESKTOP_OVERLOAD], { [DESKTOP_OVERLOAD]: 'overload laptop copy' }).size).toBe(0);
  });

  it('still hints a project whose folder name matches another project renamed to it', () => {
    expect(findParentHints([DEV_OVERLOAD, ARMADA], { [ARMADA]: 'overload' })).toEqual(new Map([[DEV_OVERLOAD, 'dev']]));
  });

  it('counts a project seen twice once', () => {
    expect(findParentHints([DEV_OVERLOAD, DEV_OVERLOAD], {}).size).toBe(0);
  });
});
