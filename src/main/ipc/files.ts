import { ipcMain } from 'electron'
import { FileSearchSchema, GitStatusSchema, IpcChannels } from '../../shared/ipc'
import type { FileSearchService } from '../services/file-search'
import { detectStack } from '../services/project-stack'
import type { Disposer } from './dispose'
import { removeHandlers } from './dispose'

export function registerFilesIpc(files: Pick<FileSearchService, 'search'>): Disposer {
  ipcMain.handle(IpcChannels.filesSearch, (_e, raw: unknown) => files.search(FileSearchSchema.parse(raw)))
  return removeHandlers(IpcChannels.filesSearch)
}

/** No deps, so it is always registered (unlike search). GitStatusSchema = { cwd: absolute path }. */
export function registerStackIpc(): Disposer {
  ipcMain.handle(IpcChannels.filesStack, (_e, raw: unknown) => detectStack(GitStatusSchema.parse(raw).cwd))
  return removeHandlers(IpcChannels.filesStack)
}
