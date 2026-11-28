import { folderName } from '@shared/projects/folderName';

export interface ProjectName {
  name: string;
  parentHint?: string;
}

export const projectLabel = ({ name, parentHint }: ProjectName): string => (parentHint ? `${name} · ${parentHint}` : name);

const parentFolderName = (cwd: string): string | undefined => cwd.split(/[\\/]/).filter(Boolean).at(-2);

export function findParentHints(cwds: string[], aliases: Record<string, string>): Map<string, string> {
  const knownCwds = [...new Set(cwds)];
  const displayedName = (cwd: string): string => (aliases[cwd] ?? folderName(cwd)).toLowerCase();
  const nameCounts = new Map<string, number>();
  for (const cwd of knownCwds) nameCounts.set(displayedName(cwd), (nameCounts.get(displayedName(cwd)) ?? 0) + 1);
  const hints = new Map<string, string>();
  for (const cwd of knownCwds) {
    const parent = parentFolderName(cwd);
    if (aliases[cwd] === undefined && parent && nameCounts.get(displayedName(cwd))! > 1) hints.set(cwd, parent);
  }
  return hints;
}
