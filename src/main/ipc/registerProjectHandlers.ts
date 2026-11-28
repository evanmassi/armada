import { dialog, ipcMain, type BrowserWindow } from 'electron';
import { IPC_CHANNELS } from '@shared/ipcChannels';
import {
  cloneRepositoryRequestSchema,
  folderRequestSchema,
  gitHubRepositorySchema,
  type CloneDestination,
} from '@shared/projects/projectSchemas';
import type { ServiceContainer } from '@main/infrastructure/di/ServiceContainer';
import { findUsualProjectsFolder } from '@main/infrastructure/folders/usualProjectsFolder';
import { requireGit } from '@main/infrastructure/git/gitCommand';

const pickFolder = async (mainWindow: BrowserWindow, title: string, defaultPath?: string): Promise<string | undefined> => {
  const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, { title, defaultPath, properties: ['openDirectory', 'createDirectory'] });
  return canceled ? undefined : filePaths[0];
};

export function registerProjectHandlers(
  { folderOpener, conversationCatalogService, gitRepositoryCloner, gitRepositoryPuller }: ServiceContainer,
  mainWindow: BrowserWindow,
): void {
  ipcMain.handle(IPC_CHANNELS.projectsPickFolder, () => pickFolder(mainWindow, 'Start a session in a folder'));
  ipcMain.handle(IPC_CHANNELS.projectsPickCloneDestination, async (_event, payload: unknown): Promise<CloneDestination | undefined> => {
    const repository = gitHubRepositorySchema.parse(payload);
    requireGit();
    const projects = await conversationCatalogService.listProjects().catch(() => []);
    const usualFolder = findUsualProjectsFolder(projects.map((project) => project.cwd));
    const parentFolder = await pickFolder(mainWindow, `Clone ${repository.owner}/${repository.name} into…`, usualFolder);
    if (!parentFolder) return undefined;
    return { parentFolder, existingClone: await gitRepositoryCloner.findExistingClone(repository, parentFolder) };
  });
  ipcMain.handle(IPC_CHANNELS.projectsCloneRepository, (_event, payload: unknown) => {
    const { repository, parentFolder } = cloneRepositoryRequestSchema.parse(payload);
    return gitRepositoryCloner.clone(repository, parentFolder);
  });
  ipcMain.handle(IPC_CHANNELS.projectsCanPull, (_event, payload: unknown) => gitRepositoryPuller.canPull(folderRequestSchema.parse(payload).cwd));
  ipcMain.handle(IPC_CHANNELS.projectsPull, (_event, payload: unknown) => gitRepositoryPuller.pull(folderRequestSchema.parse(payload).cwd));
  ipcMain.handle(IPC_CHANNELS.projectsReveal, (_event, payload: unknown) =>
    folderOpener.revealInFileManager(folderRequestSchema.parse(payload).cwd),
  );
  ipcMain.handle(IPC_CHANNELS.projectsOpenInEditor, (_event, payload: unknown) =>
    folderOpener.openInEditor(folderRequestSchema.parse(payload).cwd),
  );
}
