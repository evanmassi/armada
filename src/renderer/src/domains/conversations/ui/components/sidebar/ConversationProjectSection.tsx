import { useState, type CSSProperties, type DragEvent, type KeyboardEvent } from 'react';
import type { Conversation, Project } from '@shared/conversations/conversationTypes';
import { QUIET_CLICK_PROPS, ROW_ORIGIN_CLICK_PROPS } from '@renderer/app/clickFeedback';
import type { ActivityState } from '@renderer/app/stores/sessionActivityStore';
import { ActionMenu } from '@renderer/shared/ui/components/ActionMenu';
import type { ActionMenuEntry, ActionMenuItem } from '@renderer/shared/ui/components/ActionMenuList';
import { CollapseToggleButton } from '@renderer/shared/ui/components/CollapseToggleButton';
import { InlineRenameInput } from '@renderer/shared/ui/components/InlineRenameInput';
import { COMMAND_KEY_LABEL, FILE_MANAGER_NAME, isCommandKeyHeld } from '@renderer/shared/utils/commandKey';
import { applyDragGhost, placementFromPointer, PLACEMENT_LINE_CLASS, type DropPlacement } from '@renderer/shared/utils/dragGhost';
import { useFolderActions } from '../../../hooks/useFolderActions';
import { useProjectCanPullQuery } from '../../../hooks/useProjectCanPullQuery';
import { useProjectPull } from '../../../hooks/useProjectPull';
import { useProjectAccents, useProjectColors } from '../../../hooks/useProjectColors';
import { keepRecentConversations, splitArchivedConversations } from '../../../model/conversationSearch';
import { projectLabel } from '../../../model/projectParentHints';
import { PROJECT_DRAG_MIME } from '../../../model/sidebarDragTypes';
import { selectIsSidebarDragging, useSidebarDragStore } from '../../../stores/sidebarDragStore';
import { ConversationRow } from './ConversationRow';
import { ProjectColorSelector } from './ProjectColorSelector';

interface ConversationProjectSectionProps {
  project: Project;
  name: string;
  parentHint?: string;
  isArchived: boolean;
  isExpanded: boolean;
  isForcedOpen: boolean;
  hasBoard: boolean;
  activityBySession: Map<string, ActivityState>;
  activeBoardSessionIds: ReadonlySet<string>;
  archivedSessionIds: string[];
  moveTargets: ActionMenuItem[];
  isPinned(sessionId: string): boolean;
  onOpenConversation(conversation: Conversation, keepOnCurrentBoard: boolean): void;
  onOpenProjectBoard(project: Project): void;
  onStartSession(cwd: string, keepOnCurrentBoard: boolean): void;
  onTogglePin(sessionId: string): void;
  onSetConversationArchived(sessionId: string, isArchived: boolean): void;
  onRename(cwd: string, alias: string | undefined): void;
  onSetArchived(cwd: string, isArchived: boolean): void;
  onToggleExpanded(cwd: string, isExpanded: boolean): void;
  onDropProject(draggedCwd: string, placement: DropPlacement): void;
  onNudge(step: -1 | 1): void;
  pinnedDiagramCount: number;
  onOpenDiagramGallery(cwd: string): void;
}

export function ConversationProjectSection({
  project,
  name,
  parentHint,
  isArchived,
  isExpanded,
  isForcedOpen,
  hasBoard,
  activityBySession,
  activeBoardSessionIds,
  archivedSessionIds,
  moveTargets,
  isPinned,
  onOpenConversation,
  onOpenProjectBoard,
  onStartSession,
  onTogglePin,
  onSetConversationArchived,
  onRename,
  onSetArchived,
  onToggleExpanded,
  onDropProject,
  onNudge,
  pinnedDiagramCount,
  onOpenDiagramGallery,
}: ConversationProjectSectionProps) {
  const [isRenaming, setIsRenaming] = useState(false);
  const [isShowingArchived, setIsShowingArchived] = useState(false);
  const [isShowingOlder, setIsShowingOlder] = useState(false);
  const [dropPlacement, setDropPlacement] = useState<DropPlacement>();
  const { colorOf, setColor } = useProjectColors();
  const accentFor = useProjectAccents();
  const { revealInFileManager, openInEditor } = useFolderActions();
  const { data: canPull = false } = useProjectCanPullQuery(project.cwd);
  const pullProject = useProjectPull((cwd) => onStartSession(cwd, false));
  const isAnyDragging = useSidebarDragStore(selectIsSidebarDragging);
  const isBeingDragged = useSidebarDragStore((state) => state.draggingCwd === project.cwd);
  const { beginProjectDrag, endDrag } = useSidebarDragStore.getState();
  const isOpen = !isAnyDragging && (isForcedOpen || isExpanded);
  const { active, archived } = splitArchivedConversations(project, archivedSessionIds);
  const recent = keepRecentConversations(active, (sessionId) => activityBySession.has(sessionId) || activeBoardSessionIds.has(sessionId));
  const olderCount = isForcedOpen ? 0 : active.length - recent.length;
  const shown = olderCount === 0 || isShowingOlder ? active : recent;

  const handleDragStart = (event: DragEvent<HTMLElement>): void => {
    event.dataTransfer.setData(PROJECT_DRAG_MIME, project.cwd);
    event.dataTransfer.effectAllowed = 'move';
    applyDragGhost(event, projectLabel({ name, parentHint }), accentFor(project.cwd));
    // PITFALL: collapsing or dimming the source inside dragstart makes Chromium cancel the drag; defer one tick.
    window.setTimeout(() => beginProjectDrag(project.cwd));
  };

  const handleDragOver = (event: DragEvent<HTMLElement>): void => {
    if (!event.dataTransfer.types.includes(PROJECT_DRAG_MIME) || isBeingDragged) return;
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = 'move';
    const placement = placementFromPointer(event);
    if (placement !== dropPlacement) setDropPlacement(placement);
  };

  const handleDrop = (event: DragEvent<HTMLElement>): void => {
    event.preventDefault();
    event.stopPropagation();
    const placement = dropPlacement ?? placementFromPointer(event);
    setDropPlacement(undefined);
    const draggedCwd = event.dataTransfer.getData(PROJECT_DRAG_MIME);
    if (draggedCwd && draggedCwd !== project.cwd) onDropProject(draggedCwd, placement);
  };

  const handleNameKeyDown = (event: KeyboardEvent<HTMLButtonElement>): void => {
    if (event.key === 'F2') setIsRenaming(true);
    if (!isCommandKeyHeld(event.nativeEvent)) return;
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      onNudge(event.key === 'ArrowUp' ? -1 : 1);
    }
  };

  const menuEntries: ActionMenuEntry[] = [
    { label: hasBoard ? 'Go to' : 'Open as', emphasis: 'Board', onSelect: () => onOpenProjectBoard(project) },
    { label: 'Open in', emphasis: FILE_MANAGER_NAME, onSelect: () => revealInFileManager(project.cwd) },
    { label: 'Open in', emphasis: 'VS Code', onSelect: () => openInEditor(project.cwd) },
    ...(canPull ? ['divider' as const, { label: 'Pull', emphasis: 'latest changes', onSelect: () => void pullProject(project.cwd, projectLabel({ name, parentHint })) }] : []),
    ...(pinnedDiagramCount > 0
      ? ['divider' as const, { label: 'View', emphasis: `pinned diagrams · ${pinnedDiagramCount}`, onSelect: () => onOpenDiagramGallery(project.cwd) }]
      : []),
    ...(moveTargets.length > 0 ? ['divider' as const, { label: 'Move to', items: moveTargets }] : []),
    'divider',
    { label: 'Rename', onSelect: () => setIsRenaming(true) },
    { label: isArchived ? 'Restore' : 'Archive', onSelect: () => onSetArchived(project.cwd, !isArchived) },
  ];

  const renderRow = (conversation: Conversation, isConversationArchived: boolean) => (
    <ConversationRow
      key={conversation.sessionId}
      conversation={conversation}
      activity={activityBySession.get(conversation.sessionId)}
      isPinned={isPinned(conversation.sessionId)}
      isArchived={isConversationArchived}
      isOnActiveBoard={activeBoardSessionIds.has(conversation.sessionId)}
      onOpen={onOpenConversation}
      onTogglePin={onTogglePin}
      onSetArchived={onSetConversationArchived}
    />
  );

  return (
    <section
      className={`transition-opacity ${dropPlacement ? PLACEMENT_LINE_CLASS[dropPlacement] : ''} ${isBeingDragged ? 'opacity-40' : ''}`}
      style={{ '--project-accent': accentFor(project.cwd) } as CSSProperties}
      onDragOver={handleDragOver}
      onDragLeave={() => setDropPlacement(undefined)}
      onDrop={handleDrop}
    >
      <header
        className="project-header flex cursor-grab items-center gap-1 px-2 py-1 active:cursor-grabbing"
        draggable
        onDragStart={handleDragStart}
        onDragEnd={endDrag}
      >
        <CollapseToggleButton isCollapsed={!isOpen} target="project" isClickOrigin onToggle={() => onToggleExpanded(project.cwd, !isOpen)} />
        <ProjectColorSelector color={colorOf(project.cwd)} onChange={(color) => setColor(project.cwd, color)} />
        {isRenaming ? (
          <InlineRenameInput
            initialValue={name}
            label="Project name"
            onCommit={(alias) => {
              onRename(project.cwd, alias);
              setIsRenaming(false);
            }}
            onCancel={() => setIsRenaming(false)}
          />
        ) : (
          <button
            type="button"
            className="flex min-w-0 flex-1 items-center gap-2 text-left hover:text-white"
            onClick={() => onToggleExpanded(project.cwd, !isOpen)}
            onKeyDown={handleNameKeyDown}
            aria-expanded={isOpen}
            {...ROW_ORIGIN_CLICK_PROPS}
            data-tooltip={`${project.cwd}\nF2 renames. ${COMMAND_KEY_LABEL}+Up/Down moves.`}
          >
            <span className="truncate font-ui text-[15px] font-semibold tracking-wide">{name}</span>
            {parentHint && <span className="shrink-0 text-[12px] text-muted">{parentHint}</span>}
            <span className="shrink-0 text-muted" aria-hidden="true">·</span>
            <span className="readout shrink-0 text-[12px] text-fg">{active.length}</span>
          </button>
        )}
        <button
          type="button"
          className="hud-glyph px-1.5 text-muted"
          data-glyph="+"
          onClick={(event) => onStartSession(project.cwd, event.shiftKey)}
          data-tooltip="New session in this project"
          aria-label="New session in this project"
        >
          +
        </button>
        <ActionMenu label={`${projectLabel({ name, parentHint })} actions`} entries={menuEntries} />
      </header>
      {isOpen && (
        <div className="project-conversations flex flex-col pb-1">
          {shown.map((conversation) => renderRow(conversation, false))}
          {olderCount > 0 && (
            <button
              type="button"
              className="px-4 py-0.5 text-left text-[11px] text-muted hover:text-fg"
              onClick={() => setIsShowingOlder((value) => !value)}
              aria-expanded={isShowingOlder}
              {...QUIET_CLICK_PROPS}
            >
              {isShowingOlder ? 'show fewer' : `show ${olderCount} more`}
            </button>
          )}
          {archived.length > 0 && (
            <button
              type="button"
              className="px-4 py-0.5 text-left text-[11px] text-muted hover:text-fg"
              onClick={() => setIsShowingArchived((value) => !value)}
              aria-expanded={isShowingArchived}
              {...QUIET_CLICK_PROPS}
            >
              {isShowingArchived ? 'hide' : 'show'} {archived.length} archived
            </button>
          )}
          {isShowingArchived && archived.map((conversation) => renderRow(conversation, true))}
        </div>
      )}
    </section>
  );
}
