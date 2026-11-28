import { contextBridge, ipcRenderer, webUtils, type IpcRendererEvent } from 'electron';
import type { ArmadaApi, Unsubscribe } from '@shared/armadaApi';
import { IPC_CHANNELS } from '@shared/ipcChannels';

function subscribe<TEvent>(channel: string, listener: (event: TEvent) => void): Unsubscribe {
  const handler = (_event: IpcRendererEvent, payload: TEvent): void => listener(payload);
  ipcRenderer.on(channel, handler);
  return () => ipcRenderer.off(channel, handler);
}

const armadaApi: ArmadaApi = {
  conversations: {
    listProjects: () => ipcRenderer.invoke(IPC_CHANNELS.conversationsListProjects),
  },
  projects: {
    pickFolder: () => ipcRenderer.invoke(IPC_CHANNELS.projectsPickFolder),
    reveal: (request) => ipcRenderer.invoke(IPC_CHANNELS.projectsReveal, request),
    openInEditor: (request) => ipcRenderer.invoke(IPC_CHANNELS.projectsOpenInEditor, request),
    pickCloneDestination: (repository) => ipcRenderer.invoke(IPC_CHANNELS.projectsPickCloneDestination, repository),
    cloneRepository: (request) => ipcRenderer.invoke(IPC_CHANNELS.projectsCloneRepository, request),
    canPull: (request) => ipcRenderer.invoke(IPC_CHANNELS.projectsCanPull, request),
    pull: (request) => ipcRenderer.invoke(IPC_CHANNELS.projectsPull, request),
  },
  links: {
    open: (request) => ipcRenderer.invoke(IPC_CHANNELS.linksOpen, request),
    openWeb: (request) => ipcRenderer.invoke(IPC_CHANNELS.linksOpenWeb, request),
  },
  files: {
    getDroppedPath: (file) => webUtils.getPathForFile(file),
    saveClipboardImage: () => ipcRenderer.invoke(IPC_CHANNELS.filesSaveClipboardImage),
  },
  workspace: {
    load: () => ipcRenderer.invoke(IPC_CHANNELS.workspaceLoad),
    save: (workspace) => ipcRenderer.invoke(IPC_CHANNELS.workspaceSave, workspace),
  },
  sessions: {
    open: (request) => ipcRenderer.invoke(IPC_CHANNELS.sessionsOpen, request),
    write: (request) => ipcRenderer.send(IPC_CHANNELS.sessionsWrite, request),
    resize: (request) => ipcRenderer.send(IPC_CHANNELS.sessionsResize, request),
    close: (request) => ipcRenderer.send(IPC_CHANNELS.sessionsClose, request),
    onOutput: (listener) => subscribe(IPC_CHANNELS.sessionsOutput, listener),
    onExit: (listener) => subscribe(IPC_CHANNELS.sessionsExit, listener),
    onClaudeHookEvent: (listener) => subscribe(IPC_CHANNELS.sessionsClaudeHook, listener),
    onStatus: (listener) => subscribe(IPC_CHANNELS.sessionsStatus, listener),
  },
  integration: {
    check: () => ipcRenderer.invoke(IPC_CHANNELS.integrationCheck),
    repair: () => ipcRenderer.invoke(IPC_CHANNELS.integrationRepair),
    checkDiagramFolderTrust: () => ipcRenderer.invoke(IPC_CHANNELS.integrationCheckDiagramFolderTrust),
    onDiagramFolderTrustChanged: (listener) => subscribe(IPC_CHANNELS.integrationDiagramFolderTrustChanged, listener),
  },
  claudeSettings: {
    read: () => ipcRenderer.invoke(IPC_CHANNELS.claudeSettingsRead),
    change: (request) => ipcRenderer.invoke(IPC_CHANNELS.claudeSettingsChange, request),
  },
  diagrams: {
    list: (request) => ipcRenderer.invoke(IPC_CHANNELS.diagramsList, request),
    read: (ref) => ipcRenderer.invoke(IPC_CHANNELS.diagramsRead, ref),
    save: (request) => ipcRenderer.invoke(IPC_CHANNELS.diagramsSave, request),
    onChanged: (listener) => subscribe(IPC_CHANNELS.diagramsChanged, listener),
  },
  usage: {
    read: () => ipcRenderer.invoke(IPC_CHANNELS.usageRead),
    onChanged: (listener) => subscribe(IPC_CHANNELS.usageChanged, listener),
  },
  updates: {
    read: () => ipcRenderer.invoke(IPC_CHANNELS.updatesRead),
    install: () => ipcRenderer.invoke(IPC_CHANNELS.updatesInstall),
    onChanged: (listener) => subscribe(IPC_CHANNELS.updatesChanged, listener),
  },
};

contextBridge.exposeInMainWorld('armada', armadaApi);
