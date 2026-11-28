import { useCallback, useMemo } from 'react';
import { folderName } from '@shared/projects/folderName';
import { useWorkspaceQuery } from '@renderer/domains/workspace';
import { findParentHints, projectLabel, type ProjectName } from '../model/projectParentHints';
import { useProjectsQuery } from './useProjectsQuery';

const NO_ALIASES: Record<string, string> = {};

export function useProjectNameParts(): (cwd: string) => ProjectName {
  const workspace = useWorkspaceQuery().data;
  const { data: projects } = useProjectsQuery();
  const aliases = workspace?.sidebar.projectAliases ?? NO_ALIASES;
  const parentHints = useMemo(() => {
    const tileCwds = workspace?.boards.flatMap((board) => board.tiles.flatMap((tile) => (tile.cwd ? [tile.cwd] : []))) ?? [];
    return findParentHints([...(projects ?? []).map((project) => project.cwd), ...tileCwds], aliases);
  }, [projects, workspace?.boards, aliases]);
  return useCallback((cwd) => ({ name: aliases[cwd] ?? folderName(cwd), parentHint: parentHints.get(cwd) }), [aliases, parentHints]);
}

export function useProjectNames(): (cwd: string) => string {
  const namePartsOf = useProjectNameParts();
  return (cwd) => projectLabel(namePartsOf(cwd));
}
