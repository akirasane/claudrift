// Kept zod-free so the sandboxed preload can bundle it.
export const IpcChannels = {
  sessionStart: 'session:start',
  sessionSend: 'session:send',
  sessionInterrupt: 'session:interrupt',
  sessionClose: 'session:close',
  sessionSetModel: 'session:setModel',
  sessionSetPermissionMode: 'session:setPermissionMode',
  sessionPermissionReply: 'session:permissionReply',
  sessionEvent: 'session:event',
  pickDirectory: 'dialog:pickDirectory',
  exportMarkdown: 'export:markdown',
  historySearch: 'history:search',
  historyListProjects: 'history:listProjects',
  historyList: 'history:list',
  historyLoad: 'history:load',
  historyDelete: 'history:delete',
  historyRename: 'history:rename',
  historySummarize: 'history:summarize',
  historyContextInfo: 'history:contextInfo',
  historySaveSummary: 'history:saveSummary',
  appInfo: 'app:info',
  appRelaunchElevated: 'app:relaunchElevated',
  sessionSupportedModels: 'session:supportedModels',
  configRead: 'config:read',
  configWrite: 'config:write',
  configBackups: 'config:backups',
  configRestore: 'config:restore',
  configReadBackup: 'config:readBackup',
  configWatchProject: 'config:watchProject',
  settingsResolve: 'settings:resolve',
  mcpList: 'mcp:list',
  mcpAdd: 'mcp:add',
  mcpRemove: 'mcp:remove',
  mcpUpdate: 'mcp:update',
  mcpTest: 'mcp:test',
  ptyListShells: 'pty:listShells',
  ptyOpen: 'pty:open',
  /** Fire-and-forget (ipcRenderer.send / ipcMain.on). */
  ptyWrite: 'pty:write',
  /** Fire-and-forget (ipcRenderer.send / ipcMain.on). */
  ptyResize: 'pty:resize',
  ptyClose: 'pty:close',
  /** main -> renderer events */
  ptyData: 'pty:data',
  ptyExit: 'pty:exit',
  fsChanged: 'fs:changed',
  // ---- P3 ----
  sessionStopTask: 'session:stopTask',
  sessionContextUsage: 'session:contextUsage',
  sessionRewind: 'session:rewind',
  itemsList: 'items:list',
  itemsCreate: 'items:create',
  itemsRename: 'items:rename',
  itemsDelete: 'items:delete',
  // ---- P4 ----
  appAuthStatus: 'app:authStatus',
  /** Fire-and-forget (ipcRenderer.send / ipcMain.on). */
  appSetActiveSession: 'app:setActiveSession',
  /** main -> renderer */
  appFocusSession: 'app:focusSession',
  prefsGet: 'prefs:get',
  prefsSet: 'prefs:set',
  /** main -> renderer */
  prefsChanged: 'prefs:changed',
  usageSummary: 'usage:summary',
  gitStatus: 'git:status',
  gitDiff: 'git:diff',
  gitLog: 'git:log',
  filesSearch: 'files:search',
  filesStack: 'files:stack',
  pluginsList: 'plugins:list',
  pluginsBrowse: 'plugins:browse',
  pluginsMutate: 'plugins:mutate',
  // ---- P4 WP14 ----
  /** Fire-and-forget (ipcRenderer.send / ipcMain.on). */
  autoResumeReport: 'autoresume:report',
  // ---- auto-update ----
  /** main -> renderer */
  updateState: 'update:state',
  updateCheck: 'update:check',
  updateInstall: 'update:install',
  updateGetState: 'update:getState',
  // ---- status bar: usage limits + caveman badge ----
  /** main -> renderer */
  limitsState: 'limits:state',
  limitsGet: 'limits:get',
  /** main -> renderer */
  cavemanState: 'caveman:state',
  cavemanGet: 'caveman:get',
  // ---- remote control ----
  /** main -> renderer */
  remoteState: 'remote:state',
  remoteGet: 'remote:get',
  remoteStart: 'remote:start',
  remoteStop: 'remote:stop',
  remoteTrust: 'remote:trust',
  // ---- Claude CLI / SDK versions ----
  claudeCliStatus: 'claudecli:status',
  claudeCliUpdate: 'claudecli:update',
  // ---- scheduled tasks ----
  scheduleList: 'schedule:list',
  scheduleSave: 'schedule:save',
  scheduleDelete: 'schedule:delete',
  scheduleEnable: 'schedule:enable',
  scheduleRun: 'schedule:run',
  /** main -> renderer */
  scheduleState: 'schedule:state'
} as const
