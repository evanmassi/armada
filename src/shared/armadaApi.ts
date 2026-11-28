import type { ChangeClaudeSettingRequest, ClaudeSettingValues } from './claudeSettings/claudeSettingSchemas';
import type { Project } from './conversations/conversationTypes';
import type {
  DiagramRef,
  DiagramSummary,
  SaveDiagramRequest,
  TileDiagramsChangedEvent,
  TileDiagramsRequest,
} from './diagrams/diagramSchemas';
import type { ClaudeIntegrationStatus, DiagramFolderTrust } from './integration/integrationTypes';
import type { OpenLinkRequest, OpenWebLinkRequest } from './links/linkSchemas';
import type { CloneDestination, CloneRepositoryRequest, FolderRequest, GitHubRepository, PullResult } from './projects/projectSchemas';
import type {
  ClaudeHookEvent,
  OpenSessionRequest,
  SessionStatus,
  TerminalExitEvent,
  TerminalOutputEvent,
  TerminalRef,
  TerminalResizeRequest,
  TerminalWriteRequest,
} from './sessions/sessionSchemas';
import type { AppUpdateStatus } from './updates/updateTypes';
import type { ClaudeUsage } from './usage/usageSchemas';
import type { Workspace } from './workspace/workspaceSchemas';

export type Unsubscribe = () => void;

export interface ArmadaApi {
  conversations: {
    listProjects(): Promise<Project[]>;
  };
  projects: {
    pickFolder(): Promise<string | undefined>;
    reveal(request: FolderRequest): Promise<void>;
    openInEditor(request: FolderRequest): Promise<void>;
    pickCloneDestination(repository: GitHubRepository): Promise<CloneDestination | undefined>;
    cloneRepository(request: CloneRepositoryRequest): Promise<string>;
    canPull(request: FolderRequest): Promise<boolean>;
    pull(request: FolderRequest): Promise<PullResult>;
  };
  links: {
    open(request: OpenLinkRequest): Promise<void>;
    openWeb(request: OpenWebLinkRequest): Promise<void>;
  };
  files: {
    getDroppedPath(file: File): string;
    saveClipboardImage(): Promise<string | undefined>;
  };
  workspace: {
    load(): Promise<Workspace>;
    save(workspace: Workspace): Promise<void>;
  };
  sessions: {
    open(request: OpenSessionRequest): Promise<TerminalRef>;
    write(request: TerminalWriteRequest): void;
    resize(request: TerminalResizeRequest): void;
    close(request: TerminalRef): void;
    onOutput(listener: (event: TerminalOutputEvent) => void): Unsubscribe;
    onExit(listener: (event: TerminalExitEvent) => void): Unsubscribe;
    onClaudeHookEvent(listener: (event: ClaudeHookEvent) => void): Unsubscribe;
    onStatus(listener: (status: SessionStatus) => void): Unsubscribe;
  };
  integration: {
    check(): Promise<ClaudeIntegrationStatus>;
    repair(): Promise<ClaudeIntegrationStatus>;
    checkDiagramFolderTrust(): Promise<DiagramFolderTrust>;
    onDiagramFolderTrustChanged(listener: (trust: DiagramFolderTrust) => void): Unsubscribe;
  };
  claudeSettings: {
    read(): Promise<ClaudeSettingValues>;
    change(request: ChangeClaudeSettingRequest): Promise<ClaudeSettingValues>;
  };
  diagrams: {
    list(request: TileDiagramsRequest): Promise<DiagramSummary[]>;
    read(ref: DiagramRef): Promise<string>;
    save(request: SaveDiagramRequest): Promise<string | undefined>;
    onChanged(listener: (event: TileDiagramsChangedEvent) => void): Unsubscribe;
  };
  usage: {
    read(): Promise<ClaudeUsage | undefined>;
    onChanged(listener: (usage: ClaudeUsage) => void): Unsubscribe;
  };
  updates: {
    read(): Promise<AppUpdateStatus>;
    install(): Promise<void>;
    onChanged(listener: (status: AppUpdateStatus) => void): Unsubscribe;
  };
}
