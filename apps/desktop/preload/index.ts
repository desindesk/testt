import { contextBridge, ipcRenderer } from 'electron';
import type {
  AuthorizeCloudProviderInput,
  ChooseProjectFolderInput,
  ConnectCloudSourceInput,
  AddSourceToProjectInput,
  ConnectSourceInput,
  CreateProjectInFolderInput,
  CreativeWorkDesktopApi,
  ExternalStorageProvider,
  PrepareFileActionInput,
  SaveLocalDraftAndEnqueueInput,
  ProveDesktopIdentityInput,
  StartDesktopAuthInput,
  UpdateSourceMetadataInput
} from '@cwos/desktop-contracts';

/**
 * Restricted preload bridge running inside Electron `sandbox: true`.
 * - Imports ONLY compile-time TypeScript types from `@cwos/desktop-contracts` (zero runtime require outside `electron`).
 * - Exposes ONLY narrow allowlisted methods under `window.creativeWorkDesktop`.
 * - NEVER exposes `ipcRenderer`, generic `invoke`, Node modules, raw filesystem paths, or credentials.
 */
const CHANNELS = {
  SELECT_SOURCE_FOLDER: 'cwos:source:select-folder',
  SELECT_SOURCE_FILES: 'cwos:source:select-files',
  CONNECT_SOURCE: 'cwos:source:connect',
  AUTHORIZE_CLOUD_PROVIDER: 'cwos:source:authorize-cloud',
  CONNECT_CLOUD_SOURCE: 'cwos:source:connect-cloud',
  REVOKE_CLOUD_PROVIDER: 'cwos:source:revoke-cloud',
  DISCONNECT_SOURCE: 'cwos:source:disconnect',
  RECONNECT_SOURCE: 'cwos:source:reconnect',
  FORGET_SOURCE: 'cwos:source:forget',
  REMOVE_INCLUSION: 'cwos:source:remove-inclusion',
  RESTORE_INCLUSION: 'cwos:source:restore-inclusion',
  SHARE_SOURCES: 'cwos:source:share',
  GET_WINDOWS_ACCESS: 'cwos:source:get-windows-access',
  SET_WINDOWS_ACCESS: 'cwos:source:set-windows-access',
  READ_LAST_SEEN: 'cwos:seen:read',
  SAVE_LAST_SEEN: 'cwos:seen:save',
  LIST_LAST_SEEN: 'cwos:seen:list',
  FORGET_LAST_SEEN: 'cwos:seen:forget',
  SET_SOURCE_VISIBILITY: 'cwos:source:set-visibility',
  LOCATE_SOURCE: 'cwos:source:locate',
  LIST_SOURCE_ENTRIES: 'cwos:source:list-entries',
  LIST_SOURCE_CONNECTIONS: 'cwos:source:list-connections',
  UPDATE_SOURCE_METADATA: 'cwos:source:update-metadata',
  SHOW_IN_FOLDER: 'cwos:source:show-in-folder',
  DISCARD_SOURCE_METADATA: 'cwos:source:discard-metadata',
  GET_SOURCE_STATUS: 'cwos:source:get-status',
  OPEN_VERIFIED_SOURCE: 'cwos:source:open-verified',
  READ_SOURCE_FOR_ATTACHMENT: 'cwos:source:read-for-attachment',
  PREVIEW_SOURCE: 'cwos:source:preview',
  OBSERVE_SOURCE: 'cwos:source:observe',
  PREPARE_FILE_ACTION: 'cwos:file-op:prepare',
  EXECUTE_FILE_ACTION: 'cwos:file-op:execute',
  CANCEL_FILE_ACTION: 'cwos:file-op:cancel',
  GET_PHYSICAL_OP_STATE: 'cwos:file-op:get-state',
  ADD_SOURCE_TO_PROJECT: 'cwos:source:add-to-project',
  SET_FILE_CLIPBOARD: 'cwos:file-op:set-clipboard',
  CLEAR_FILE_CLIPBOARD: 'cwos:file-op:clear-clipboard',
  GET_LOCAL_SYNC_STATUS: 'cwos:sync:get-status',
  GET_OFFLINE_LEASE_STATE: 'cwos:auth:get-offline-lease',
  START_DESKTOP_AUTH: 'cwos:auth:start',
  CANCEL_DESKTOP_AUTH: 'cwos:auth:cancel',
  PROVE_DESKTOP_IDENTITY: 'cwos:auth:prove',
  GET_DESKTOP_AUTH_STATE: 'cwos:auth:get-state',
  SIGN_OUT_DESKTOP: 'cwos:auth:sign-out',
  SAVE_LOCAL_DRAFT_AND_ENQUEUE: 'cwos:local:save-draft-and-enqueue',
  LIST_LOCAL_RECORDS: 'cwos:local:list-records',
  LOCK_LOCAL_SESSION: 'cwos:auth:lock-session',
  GET_QUARANTINED_SUMMARY: 'cwos:local:get-quarantined-summary',
  RETRY_QUARANTINED_OP: 'cwos:local:retry-quarantined-op',
  DISCARD_QUARANTINED_OP: 'cwos:local:discard-quarantined-op',
  LIST_LOCAL_CONFLICTS: 'cwos:local:list-conflicts',
  LIST_LOCAL_HIERARCHY: 'cwos:local:list-hierarchy',
  LIST_LOCAL_BOARDS_AND_PINS: 'cwos:local:list-boards-and-pins',
  RUN_SYNC_NOW: 'cwos:sync:run-now',
  GET_STORAGE_OVERVIEW: 'cwos:storage:overview',
  CHOOSE_PROJECT_FOLDER: 'cwos:storage:choose-folder',
  CONNECT_STORAGE: 'cwos:storage:connect',
  SIGN_IN_TO_CLOUD: 'cwos:storage:sign-in',
  LIST_CLOUD_FOLDERS: 'cwos:storage:cloud-folders',
  CONNECT_CLOUD_FOLDER: 'cwos:storage:connect-cloud-folder',
  RECHECK_STORAGE: 'cwos:storage:recheck',
  DISCONNECT_STORAGE: 'cwos:storage:disconnect',
  CREATE_PROJECT_IN_FOLDER: 'cwos:storage:create-project',
  OPEN_PROJECT_LOCATION: 'cwos:storage:open-project-location',
  CONSUME_PENDING_CWOS_PACKAGE: 'cwos:export:consume-pending-package'
} as const;

/** Electron wraps a refused command as "Error invoking remote method 'x': DomainError: reason"; people only need the reason. */
const invoke = (channel: string, ...args: unknown[]) =>
  ipcRenderer.invoke(channel, ...args).catch((cause: unknown) => {
    throw new Error(String(cause instanceof Error ? cause.message : cause).replace(/^Error invoking remote method '[^']+': (\w+: )?/, ''));
  });

const desktopApi: CreativeWorkDesktopApi = {
  officeConnection: (input) => invoke('cwos:office-connection', input),
  selectSourceFolder: (contextId: string, locationId?: string) =>
    invoke(CHANNELS.SELECT_SOURCE_FOLDER, { contextId, ...(locationId ? { locationId } : {}) }),
  selectSourceFiles: (contextId: string) =>
    invoke(CHANNELS.SELECT_SOURCE_FILES, { contextId }),
  connectSource: (input: ConnectSourceInput) =>
    invoke(CHANNELS.CONNECT_SOURCE, input),
  addToProject: (input: AddSourceToProjectInput) =>
    invoke(CHANNELS.ADD_SOURCE_TO_PROJECT, input),
  authorizeCloudProvider: (input: AuthorizeCloudProviderInput) =>
    invoke(CHANNELS.AUTHORIZE_CLOUD_PROVIDER, input),
  connectCloudSource: (input: ConnectCloudSourceInput) =>
    invoke(CHANNELS.CONNECT_CLOUD_SOURCE, input),
  revokeCloudProvider: (input: { connectionId: string }) =>
    invoke(CHANNELS.REVOKE_CLOUD_PROVIDER, input),
  disconnectSource: (input: { connectionId: string; confirmDisconnect: boolean }) =>
    invoke(CHANNELS.DISCONNECT_SOURCE, input),
  reconnectSource: (input: { connectionId: string; selectionToken?: string }) =>
    invoke(CHANNELS.RECONNECT_SOURCE, input),
  forgetSource: (input: { connectionId: string }) => invoke(CHANNELS.FORGET_SOURCE, input),
  removeInclusion: (input: { inclusionId: string; contextId: string }) =>
    invoke(CHANNELS.REMOVE_INCLUSION, input),
  restoreInclusion: (input: { inclusionId: string; contextId: string }) =>
    invoke(CHANNELS.RESTORE_INCLUSION, input),
  shareSources: () => invoke(CHANNELS.SHARE_SOURCES),
  getWindowsAccess: () => invoke(CHANNELS.GET_WINDOWS_ACCESS),
  setWindowsAccess: (input) => invoke(CHANNELS.SET_WINDOWS_ACCESS, input),
  readLastSeen: (input) => invoke(CHANNELS.READ_LAST_SEEN, input),
  saveLastSeen: (input) => invoke(CHANNELS.SAVE_LAST_SEEN, input),
  listLastSeen: () => invoke(CHANNELS.LIST_LAST_SEEN),
  forgetLastSeen: (input) => invoke(CHANNELS.FORGET_LAST_SEEN, input),
  setSourceVisibility: (input: { inclusionId: string; contextId: string; hiddenFromSection: boolean }) =>
    invoke(CHANNELS.SET_SOURCE_VISIBILITY, input),
  locateSource: (input: { sourceIdentityId: string; selectionToken: string; confirmUseAsReplacement?: boolean }) =>
    invoke(CHANNELS.LOCATE_SOURCE, input),
  listSourceEntries: (input: {
    contextId: string;
    sectionScope: 'work_space' | 'project_documents' | 'organisation_library' | 'project_library' | 'personal_workspace';
    includeHidden?: boolean;
    offset?: number;
    limit?: number;
  }) => invoke(CHANNELS.LIST_SOURCE_ENTRIES, input),
  listSourceConnections: (input: {
    contextId: string;
    sectionScope: 'work_space' | 'project_documents' | 'organisation_library' | 'project_library' | 'personal_workspace';
  }) => invoke(CHANNELS.LIST_SOURCE_CONNECTIONS, input),
  updateSourceMetadata: (input: UpdateSourceMetadataInput) =>
    invoke(CHANNELS.UPDATE_SOURCE_METADATA, input),
  showInFolder: (input: { sourceIdentityId: string; contextId: string }) =>
    invoke(CHANNELS.SHOW_IN_FOLDER, input),
  discardSourceMetadata: (input: { inclusionId: string; contextId: string }) =>
    invoke(CHANNELS.DISCARD_SOURCE_METADATA, input),
  getSourceStatus: (connectionId: string) =>
    invoke(CHANNELS.GET_SOURCE_STATUS, { connectionId }),
  previewSource: (input) => invoke(CHANNELS.PREVIEW_SOURCE, input),
  readSourceForAttachment: (input: { sourceIdentityId: string; contextId: string }) =>
    invoke(CHANNELS.READ_SOURCE_FOR_ATTACHMENT, input),
  openVerifiedSource: (input: { sourceIdentityId: string; contextId: string }) =>
    invoke(CHANNELS.OPEN_VERIFIED_SOURCE, input),
  observeSource: (input: { connectionId: string; checkpoint?: string }) =>
    invoke(CHANNELS.OBSERVE_SOURCE, input),
  prepareFileAction: (input: PrepareFileActionInput) =>
    invoke(CHANNELS.PREPARE_FILE_ACTION, input),
  executeFileAction: (input: { preparedActionId: string; confirmationId: string }) =>
    invoke(CHANNELS.EXECUTE_FILE_ACTION, input),
  cancelFileAction: (input: { preparedActionId: string }) =>
    invoke(CHANNELS.CANCEL_FILE_ACTION, input),
  getPhysicalOpState: (input: { preparedActionId: string }) =>
    invoke(CHANNELS.GET_PHYSICAL_OP_STATE, input),
  setFileClipboard: (input: {
    intent: 'cut' | 'copy';
    sourceIdentityId: string;
    sourceConnectionId: string;
    sourceContextId: string;
  }) => invoke(CHANNELS.SET_FILE_CLIPBOARD, input),
  clearFileClipboard: () => invoke(CHANNELS.CLEAR_FILE_CLIPBOARD),
  getLocalSyncStatus: () => invoke(CHANNELS.GET_LOCAL_SYNC_STATUS),
  getOfflineLeaseState: () => invoke(CHANNELS.GET_OFFLINE_LEASE_STATE),
  startDesktopAuth: (input: StartDesktopAuthInput) =>
    invoke(CHANNELS.START_DESKTOP_AUTH, input),
  cancelDesktopAuth: () => invoke(CHANNELS.CANCEL_DESKTOP_AUTH),
  proveDesktopIdentity: (input: ProveDesktopIdentityInput) => invoke(CHANNELS.PROVE_DESKTOP_IDENTITY, input),
  getDesktopAuthState: () => invoke(CHANNELS.GET_DESKTOP_AUTH_STATE),
  signOutDesktop: () => invoke(CHANNELS.SIGN_OUT_DESKTOP),
  saveLocalDraftAndEnqueueOp: (input: SaveLocalDraftAndEnqueueInput) =>
    invoke(CHANNELS.SAVE_LOCAL_DRAFT_AND_ENQUEUE, input),
  listLocalRecords: () => invoke(CHANNELS.LIST_LOCAL_RECORDS),
  listLocalConflicts: () => invoke(CHANNELS.LIST_LOCAL_CONFLICTS),
  listLocalHierarchy: () => invoke(CHANNELS.LIST_LOCAL_HIERARCHY),
  listLocalBoardsAndPins: () => invoke(CHANNELS.LIST_LOCAL_BOARDS_AND_PINS),
  syncNow: () => invoke(CHANNELS.RUN_SYNC_NOW),
  lockLocalSession: () => invoke(CHANNELS.LOCK_LOCAL_SESSION),
  getQuarantinedWorkSummary: () => invoke(CHANNELS.GET_QUARANTINED_SUMMARY),
  retryQuarantinedOp: (opId: string) => invoke(CHANNELS.RETRY_QUARANTINED_OP, { opId }),
  discardQuarantinedOp: (opId: string) => invoke(CHANNELS.DISCARD_QUARANTINED_OP, { opId }),
  getStorageOverview: () => invoke(CHANNELS.GET_STORAGE_OVERVIEW),
  chooseProjectFolder: (input: ChooseProjectFolderInput) => invoke(CHANNELS.CHOOSE_PROJECT_FOLDER, input),
  signInToCloud: (input) => invoke(CHANNELS.SIGN_IN_TO_CLOUD, input),
  listCloudFolders: (input) => invoke(CHANNELS.LIST_CLOUD_FOLDERS, input),
  connectCloudFolder: (input) => invoke(CHANNELS.CONNECT_CLOUD_FOLDER, input),
  connectStorage: (input: { provider: ExternalStorageProvider }) => invoke(CHANNELS.CONNECT_STORAGE, input),
  recheckStorage: (input: { locationId: string }) => invoke(CHANNELS.RECHECK_STORAGE, input),
  disconnectStorage: (input: { locationId: string }) => invoke(CHANNELS.DISCONNECT_STORAGE, input),
  createProjectInFolder: (input: CreateProjectInFolderInput) => invoke(CHANNELS.CREATE_PROJECT_IN_FOLDER, input),
  openProjectLocation: (input: { projectId: string }) => invoke(CHANNELS.OPEN_PROJECT_LOCATION, input),
  consumePendingCwosPackage: () => invoke(CHANNELS.CONSUME_PENDING_CWOS_PACKAGE),
  onCwosPackageOpened: (handler: () => void) => {
    const listener = () => handler();
    ipcRenderer.on('cwos:app:open-cwos-package', listener);
    return () => { ipcRenderer.removeListener('cwos:app:open-cwos-package', listener); };
  },
  onOpenPage: (open: (page: string) => void) => {
    const listener = (_event: unknown, page: unknown) => { if (typeof page === 'string') open(page); };
    ipcRenderer.on('cwos:app:open-page', listener);
    return () => { ipcRenderer.removeListener('cwos:app:open-page', listener); };
  },
  onFilesChanged: (changed: () => void) => {
    const listener = () => changed();
    ipcRenderer.on('cwos:app:files-changed', listener);
    return () => { ipcRenderer.removeListener('cwos:app:files-changed', listener); };
  }
};

contextBridge.exposeInMainWorld('creativeWorkDesktop', desktopApi);
