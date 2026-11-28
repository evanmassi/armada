import { type ReactNode, useCallback, useMemo, useRef, useState } from 'react';
import type { Conversation, Project } from '@shared/conversations/conversationTypes';
import { clampSidebarWidth, DEFAULT_SIDEBAR_WIDTH_PX } from '@shared/workspace/workspaceSchemas';
import { useBoardSelectionStore } from '@renderer/app/stores/boardSelectionStore';
import { notifyError } from '@renderer/app/stores/notificationStore';
import { selectActivityBySession, useSessionActivityStore } from '@renderer/app/stores/sessionActivityStore';
import armadaIcon from '@renderer/assets/armada-icon.png';
import { usePinnedDiagramCounts } from '@renderer/domains/diagrams';
import { useWorkspaceQuery } from '@renderer/domains/workspace';
import { armadaClient } from '@renderer/infrastructure/ipc/armadaClient';
import { ActionMenu } from '@renderer/shared/ui/components/ActionMenu';
import type { ActionMenuEntry, ActionMenuItem } from '@renderer/shared/ui/components/ActionMenuList';
import { DragSplitter } from '@renderer/shared/ui/components/DragSplitter';
import type { DropPlacement } from '@renderer/shared/utils/dragGhost';
import { getErrorMessage } from '@renderer/shared/utils/getErrorMessage';
import { usePinnedSessions } from '../../../hooks/usePinnedSessions';
import { useProjectNameParts } from '../../../hooks/useProjectNames';
import { useProjectsQuery } from '../../../hooks/useProjectsQuery';
import { useSidebarEditor } from '../../../hooks/useSidebarEditor';
import { filterProjects, findPinnedConversations, isRecentlyActive } from '../../../model/conversationSearch';
import { projectLabel } from '../../../model/projectParentHints';
import { arrangeSidebar, byMostRecentProject, type SidebarSection } from '../../../model/sidebarLayout';
import { CloneRepositoryDialog } from './CloneRepositoryDialog';
import { ConversationProjectSection } from './ConversationProjectSection';
import { ConversationRow } from './ConversationRow';
import { SidebarGroupHeader } from './SidebarGroupHeader';

const DEFAULT_GROUP_NAME = 'Group';

interface ConversationSidebarPanelProps {
  headerControls: ReactNode;
  footer: ReactNode;
  onOpenConversation(conversation: Conversation, keepOnCurrentBoard: boolean): void;
  onOpenProjectBoard(project: Project): void;
  onStartSession(cwd: string, keepOnCurrentBoard: boolean): void;
  onOpenDiagramGallery(cwd: string): void;
}

export function ConversationSidebarPanel({ headerControls, footer, onOpenConversation, onOpenProjectBoard, onStartSession, onOpenDiagramGallery }: ConversationSidebarPanelProps) {
  const { data: projects = [], isPending, isError, error } = useProjectsQuery();
  const workspace = useWorkspaceQuery().data;
  const sidebar = workspace?.sidebar;
  const { pinnedSessionIds, isPinned, togglePin } = usePinnedSessions();
  const namePartsOf = useProjectNameParts();
  const pinnedDiagramCounts = usePinnedDiagramCounts();
  const nameOf = useCallback((cwd: string): string => projectLabel(namePartsOf(cwd)), [namePartsOf]);
  const editor = useSidebarEditor();
  const byTileId = useSessionActivityStore((state) => state.byTileId);
  const activeBoardId = useBoardSelectionStore((state) => state.activeBoardId);
  const [query, setQuery] = useState('');
  const [draftWidth, setDraftWidth] = useState<number>();
  const [isArchivedOpen, setIsArchivedOpen] = useState(false);
  const [isOtherOpen, setIsOtherOpen] = useState(true);
  const [isCloneDialogOpen, setIsCloneDialogOpen] = useState(false);
  const openedAt = useRef(new Date());
  const widthAtDragStart = useRef(0);
  const liveWidth = useRef<number>(undefined);

  const activityBySession = useMemo(() => selectActivityBySession(byTileId), [byTileId]);
  const activeBoardSessionIds = useMemo(
    () =>
      new Set(
        workspace?.boards.find((board) => board.id === activeBoardId)?.tiles.flatMap((tile) => (tile.kind === 'claude' ? [tile.sessionId] : [])),
      ),
    [workspace, activeBoardId],
  );
  const visibleProjects = useMemo(() => filterProjects(projects, query, nameOf), [projects, query, nameOf]);
  const pinnedConversations = useMemo(() => findPinnedConversations(projects, pinnedSessionIds), [projects, pinnedSessionIds]);
  const sections = useMemo(() => (sidebar ? arrangeSidebar(visibleProjects, sidebar) : []), [visibleProjects, sidebar]);
  const isSearching = query.trim().length > 0;
  const width = draftWidth ?? sidebar?.width ?? DEFAULT_SIDEBAR_WIDTH_PX;

  // PITFALL: the persisted order comes from every project, not the search-filtered ones, or a move while searching would drop the hidden ones.
  const otherOrder = useMemo(
    () => (sidebar ? (arrangeSidebar(projects, sidebar).find((section) => section.kind === 'other')?.projects.map((project) => project.cwd) ?? []) : []),
    [projects, sidebar],
  );
  const projectByCwd = new Map(projects.map((project) => [project.cwd, project]));

  const startSessionInPickedFolder = async (): Promise<void> => {
    const cwd = await armadaClient.projects.pickFolder();
    if (cwd) onStartSession(cwd, true);
  };

  const sidebarMenuEntries: ActionMenuEntry[] = [
    { label: 'Sort', emphasis: 'A-Z', onSelect: () => editor.sortProjects((a, b) => nameOf(a).localeCompare(nameOf(b), undefined, { sensitivity: 'base' }), otherOrder) },
    {
      label: 'Sort',
      emphasis: 'by recent',
      onSelect: () =>
        editor.sortProjects((a, b) => {
          const left = projectByCwd.get(a);
          const right = projectByCwd.get(b);
          return left && right ? byMostRecentProject(left, right) : 0;
        }, otherOrder),
    },
    'divider',
    { label: 'Clone', emphasis: 'a GitHub repo', onSelect: () => setIsCloneDialogOpen(true) },
  ];

  const createGroup = (): void => editor.createGroup(`${DEFAULT_GROUP_NAME} ${(sidebar?.groups.length ?? 0) + 1}`);

  const groups = sidebar?.groups ?? [];

  const placeProject = (draggedCwd: string, section: SidebarSection, anchorCwd: string, placement: DropPlacement): void => {
    const groupId = section.group?.id;
    if (section.kind === 'archived') {
      editor.setProjectArchived(draggedCwd, true);
      return;
    }
    const order = section.projects.map((project) => project.cwd).filter((cwd) => cwd !== draggedCwd);
    const anchorIndex = order.indexOf(anchorCwd);
    const beforeCwd = placement === 'before' ? anchorCwd : order[anchorIndex + 1];
    editor.moveProject(draggedCwd, { groupId, beforeCwd }, otherOrder);
  };

  const nudgeProject = (section: SidebarSection, cwd: string, step: -1 | 1): void => {
    const order = section.projects.map((project) => project.cwd);
    const index = order.indexOf(cwd);
    const neighbor = order[index + step];
    if (neighbor === undefined || section.kind === 'archived') return;
    placeProject(cwd, section, neighbor, step === -1 ? 'before' : 'after');
  };

  const placeGroup = (draggedGroupId: string, anchorGroupId: string, placement: DropPlacement): void => {
    const order = groups.map((group) => group.id).filter((id) => id !== draggedGroupId);
    const anchorIndex = order.indexOf(anchorGroupId);
    editor.moveGroup(draggedGroupId, placement === 'before' ? anchorGroupId : order[anchorIndex + 1]);
  };

  const moveTargetsFor = (section: SidebarSection, cwd: string): ActionMenuItem[] => [
    ...groups
      .filter((group) => group.id !== section.group?.id)
      .map((group) => ({ label: group.name, onSelect: () => editor.moveProject(cwd, { groupId: group.id }, otherOrder) })),
    ...(section.kind === 'other' ? [] : [{ label: 'Other', onSelect: () => editor.moveProject(cwd, { groupId: undefined }, otherOrder) }]),
  ];

  const renderSection = (section: SidebarSection) => {
    const isArchivedSection = section.kind === 'archived';
    const isCollapsed = section.group ? section.group.isCollapsed : isArchivedSection ? !isArchivedOpen : !isOtherOpen;
    const toggleCollapsed = (): void => {
      if (section.group) editor.toggleGroupCollapsed(section.group.id);
      else if (isArchivedSection) setIsArchivedOpen((value) => !value);
      else setIsOtherOpen((value) => !value);
    };
    const groupId = section.group?.id;
    return (
      <section key={section.key} className="sidebar-group">
        {section.kind !== 'other' || sections.length > 1 ? (
          <SidebarGroupHeader
            name={section.group?.name ?? (isArchivedSection ? 'Archived' : 'Other')}
            projectCount={section.projects.length}
            isCollapsed={isCollapsed}
            groupId={groupId}
            projectDropLabel={isArchivedSection ? 'Archive here' : undefined}
            onToggleCollapsed={toggleCollapsed}
            onRename={section.group ? (name) => editor.renameGroup(section.group!.id, name) : undefined}
            onRemove={section.group ? () => editor.removeGroup(section.group!.id) : undefined}
            onDropProject={isArchivedSection ? (cwd) => editor.setProjectArchived(cwd, true) : (cwd) => editor.moveProject(cwd, { groupId }, otherOrder)}
            onDropGroup={groupId ? (draggedGroupId, placement) => placeGroup(draggedGroupId, groupId, placement) : undefined}
          />
        ) : null}
        {!isCollapsed &&
          section.projects.map((project) => (
            <ConversationProjectSection
              key={project.cwd}
              project={project}
              {...namePartsOf(project.cwd)}
              isArchived={isArchivedSection}
              isExpanded={sidebar?.projectExpansion[project.cwd] ?? (!isArchivedSection && isRecentlyActive(project, openedAt.current))}
              isForcedOpen={isSearching}
              hasBoard={workspace?.boards.some((board) => board.projectCwd === project.cwd) ?? false}
              activityBySession={activityBySession}
              activeBoardSessionIds={activeBoardSessionIds}
              archivedSessionIds={sidebar?.archivedSessionIds ?? []}
              moveTargets={moveTargetsFor(section, project.cwd)}
              isPinned={isPinned}
              onOpenConversation={onOpenConversation}
              onOpenProjectBoard={onOpenProjectBoard}
              onStartSession={onStartSession}
              onTogglePin={togglePin}
              onSetConversationArchived={editor.setConversationArchived}
              onRename={editor.setProjectAlias}
              onSetArchived={editor.setProjectArchived}
              onToggleExpanded={editor.setProjectExpanded}
              onDropProject={(draggedCwd, placement) => placeProject(draggedCwd, section, project.cwd, placement)}
              onNudge={(step) => nudgeProject(section, project.cwd, step)}
              pinnedDiagramCount={pinnedDiagramCounts.get(project.cwd) ?? 0}
              onOpenDiagramGallery={onOpenDiagramGallery}
            />
          ))}
      </section>
    );
  };

  return (
    <aside className="flex shrink-0 border-r border-edge bg-ink" style={{ width }}>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="relative z-10 flex items-center gap-1 border-b border-edge bg-panel/80 px-3 py-2 backdrop-blur">
          <img src={armadaIcon} alt="" className="h-4 w-4" />
          <strong className="readout armada-wordmark flex-1">Armada</strong>
          <button type="button" className="readout hud-button shrink-0 whitespace-nowrap text-muted" onClick={() => startSessionInPickedFolder().catch(notifyError)} data-tooltip="Start a session in a folder">
            + folder
          </button>
          <button type="button" className="readout hud-button ml-1.5 shrink-0 whitespace-nowrap text-muted" onClick={createGroup} data-tooltip="New group">
            + group
          </button>
          {headerControls}
          <ActionMenu label="Sidebar options" entries={sidebarMenuEntries} />
        </header>
        <CloneRepositoryDialog isOpen={isCloneDialogOpen} onClose={() => setIsCloneDialogOpen(false)} onCloned={(cwd) => onStartSession(cwd, true)} />
        <input
          type="search"
          className="mx-2 my-2 border-b border-edge-strong bg-transparent px-1 py-1 text-fg placeholder:text-muted focus:border-accent focus:outline-none"
          placeholder="Search sessions"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          aria-label="Search sessions"
        />
        <div className="min-h-0 flex-1 overflow-y-auto">
          {isPending && <p className="px-3 py-2 text-muted">Reading sessions…</p>}
          {isError && <p className="px-3 py-2 text-danger">{getErrorMessage(error)}</p>}
          {!isSearching && pinnedConversations.length > 0 && (
            <section className="sidebar-group border-b border-edge pb-1">
              <h2 className="readout rule-label px-3 py-1.5 text-[12px] text-fg">Pinned</h2>
              {pinnedConversations.map((conversation) => (
                <ConversationRow
                  key={conversation.sessionId}
                  conversation={conversation}
                  activity={activityBySession.get(conversation.sessionId)}
                  isPinned
                  isArchived={sidebar?.archivedSessionIds.includes(conversation.sessionId) ?? false}
                  isOnActiveBoard={activeBoardSessionIds.has(conversation.sessionId)}
                  onOpen={onOpenConversation}
                  onTogglePin={togglePin}
                  onSetArchived={editor.setConversationArchived}
                />
              ))}
            </section>
          )}
          {sections.map(renderSection)}
          {isSearching && visibleProjects.length === 0 && <p className="px-3 py-2 text-muted">No matches.</p>}
        </div>
        {footer}
      </div>
      <DragSplitter
        orientation="vertical"
        onDragStart={() => {
          widthAtDragStart.current = width;
        }}
        onDragMove={(deltaPx) => {
          liveWidth.current = clampSidebarWidth(widthAtDragStart.current + deltaPx);
          setDraftWidth(liveWidth.current);
        }}
        onDragEnd={() => {
          if (liveWidth.current !== undefined) editor.setWidth(liveWidth.current);
          liveWidth.current = undefined;
          setDraftWidth(undefined);
        }}
      />
    </aside>
  );
}
