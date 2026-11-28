import { useMemo } from 'react';
import { folderName } from '@shared/projects/folderName';
import { useWorkspaceQuery } from '@renderer/domains/workspace';
import { findParentHints } from '../model/projectParentHints';
import { useProjectsQuery } from './useProjectsQuery';

export interface ProjectName {
  name: string;
  parentHint?: string;
}

const NO_ALIASES: Record<string, string> = {};

export function useProjectNameParts(): (cwd: string) => ProjectName {
  const workspace = useWorkspaceQuery().data;
  const { data: projects } = useProjectsQuery();
  const aliases = workspace?.sidebar.projectAliases ?? NO_ALIASES;
  const parentHints = useMemo(() => {
    const tileCwds = workspace?.boards.flatMap((board) => board.tiles.flatMap((tile) => (tile.cwd ? [tile.cwd] : []))) ?? [];
    return findParentHints([...(projects ?? []).map((project) => project.cwd), ...tileCwds], aliases);
  }, [projects, workspace?.boards, aliases]);
  return (cwd) => ({ name: aliases[cwd] ?? folderName(cwd), parentHint: parentHints.get(cwd) });
}

export function useProjectNames(): (cwd: string) => string {
  const namePartsOf = useProjectNameParts();
  return (cwd) => {
    const { name, parentHint } = namePartsOf(cwd);
    return parentHint ? `${name} · ${parentHint}` : name;
  };
}
