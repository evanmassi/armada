import { dirname } from 'node:path';

export function findUsualProjectsFolder(projectFolders: string[]): string | undefined {
  const projectCounts = new Map<string, number>();
  for (const folder of projectFolders) {
    const parent = dirname(folder);
    projectCounts.set(parent, (projectCounts.get(parent) ?? 0) + 1);
  }
  let usual: string | undefined;
  for (const [parent, count] of projectCounts) {
    if (usual === undefined || count > projectCounts.get(usual)!) usual = parent;
  }
  return usual;
}
