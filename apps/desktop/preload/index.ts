import { contextBridge, ipcRenderer } from 'electron';
import type {
  AuthorizeCloudProviderInput,
  ConnectCloudSourceInput,
  ConnectSourceInput,
  CreativeWorkDesktopApi,
  PrepareFileActionInput,
  SaveLocalDraftAndEnqueueInput,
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
  REMOVE_INCLUSION: 'cwos:source:remove-inclusion',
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
  OBSERVE_SOURCE: 'cwos:source:observe',
  PREPARE_FILE_ACTION: 'cwos:file-op:prepare',
  EXECUTE_FILE_ACTION: 'cwos:file-op:execute',
  CANCEL_FILE_ACTION: 'cwos:file-op:cancel',
  GET_PHYSICAL_OP_STATE: 'cwos:file-op:get-state',
  SET_FILE_CLIPBOARD: 'cwos:file-op:set-clipboard',
  CLEAR_FILE_CLIPBOARD: 'cwos:file-op:clear-clipboard',
  GET_LOCAL_SYNC_STATUS: 'cwos:sync:get-status',
  GET_OFFLINE_LEASE_STATE: 'cwos:auth:get-offline-lease',
  START_DESKTOP_AUTH: 'cwos:auth:start',
  CANCEL_DESKTOP_AUTH: 'cwos:auth:cancel',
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
  RUN_SYNC_NOW: 'cwos:sync:run-now'
} as const;

const desktopApi: CreativeWorkDesktopApi = {
  selectSourceFolder: (contextId: string) =>
    ipcRenderer.invoke(CHANNELS.SELECT_SOURCE_FOLDER, { contextId }),
  selectSourceFiles: (contextId: string) =>
    ipcRenderer.invoke(CHANNELS.SELECT_SOURCE_FILES, { contextId }),
  connectSource: (input: ConnectSourceInput) =>
    ipcRenderer.invoke(CHANNELS.CONNECT_SOURCE, input),
  authorizeCloudProvider: (input: AuthorizeCloudProviderInput) =>
    ipcRenderer.invoke(CHANNELS.AUTHORIZE_CLOUD_PROVIDER, input),
  connectCloudSource: (input: ConnectCloudSourceInput) =>
    ipcRenderer.invoke(CHANNELS.CONNECT_CLOUD_SOURCE, input),
  revokeCloudProvider: (input: { connectionId: string }) =>
    ipcRenderer.invoke(CHANNELS.REVOKE_CLOUD_PROVIDER, input),
  disconnectSource: (input: { connectionId: string; confirmDisconnect: boolean }) =>
    ipcRenderer.invoke(CHANNELS.DISCONNECT_SOURCE, input),
  reconnectSource: (input: { connectionId: string; selectionToken: string }) =>
    ipcRenderer.invoke(CHANNELS.RECONNECT_SOURCE, input),
  removeInclusion: (input: { inclusionId: string; contextId: string }) =>
    ipcRenderer.invoke(CHANNELS.REMOVE_INCLUSION, input),
  setSourceVisibility: (input: { inclusionId: string; contextId: string; hiddenFromSection: boolean }) =>
    ipcRenderer.invoke(CHANNELS.SET_SOURCE_VISIBILITY, input),
  locateSource: (input: { sourceIdentityId: string; selectionToken: string; confirmUseAsReplacement?: boolean }) =>
    ipcRenderer.invoke(CHANNELS.LOCATE_SOURCE, input),
  listSourceEntries: (input: {
    contextId: string;
    sectionScope: 'work_space' | 'project_documents' | 'organisation_library' | 'project_library';
    includeHidden?: boolean;
    offset?: number;
    limit?: number;
  }) => ipcRenderer.invoke(CHANNELS.LIST_SOURCE_ENTRIES, input),
  listSourceConnections: (input: {
    contextId: string;
    sectionScope: 'work_space' | 'project_documents' | 'organisation_library' | 'project_library';
  }) => ipcRenderer.invoke(CHANNELS.LIST_SOURCE_CONNECTIONS, input),
  updateSourceMetadata: (input: UpdateSourceMetadataInput) =>
    ipcRenderer.invoke(CHANNELS.UPDATE_SOURCE_METADATA, input),
  showInFolder: (input: { sourceIdentityId: string; contextId: string }) =>
    ipcRenderer.invoke(CHANNELS.SHOW_IN_FOLDER, input),
  discardSourceMetadata: (input: { inclusionId: string; contextId: string }) =>
    ipcRenderer.invoke(CHANNELS.DISCARD_SOURCE_METADATA, input),
  getSourceStatus: (connectionId: string) =>
    ipcRenderer.invoke(CHANNELS.GET_SOURCE_STATUS, { connectionId }),
  readSourceForAttachment: (input: { sourceIdentityId: string; contextId: string }) =>
    ipcRenderer.invoke(CHANNELS.READ_SOURCE_FOR_ATTACHMENT, input),
  openVerifiedSource: (input: { sourceIdentityId: string; contextId: string }) =>
    ipcRenderer.invoke(CHANNELS.OPEN_VERIFIED_SOURCE, input),
  observeSource: (input: { connectionId: string; checkpoint?: string }) =>
    ipcRenderer.invoke(CHANNELS.OBSERVE_SOURCE, input),
  prepareFileAction: (input: PrepareFileActionInput) =>
    ipcRenderer.invoke(CHANNELS.PREPARE_FILE_ACTION, input),
  executeFileAction: (input: { preparedActionId: string; confirmationId: string }) =>
    ipcRenderer.invoke(CHANNELS.EXECUTE_FILE_ACTION, input),
  cancelFileAction: (input: { preparedActionId: string }) =>
    ipcRenderer.invoke(CHANNELS.CANCEL_FILE_ACTION, input),
  getPhysicalOpState: (input: { preparedActionId: string }) =>
    ipcRenderer.invoke(CHANNELS.GET_PHYSICAL_OP_STATE, input),
  setFileClipboard: (input: {
    intent: 'cut' | 'copy';
    sourceIdentityId: string;
    sourceConnectionId: string;
    sourceContextId: string;
  }) => ipcRenderer.invoke(CHANNELS.SET_FILE_CLIPBOARD, input),
  clearFileClipboard: () => ipcRenderer.invoke(CHANNELS.CLEAR_FILE_CLIPBOARD),
  getLocalSyncStatus: () => ipcRenderer.invoke(CHANNELS.GET_LOCAL_SYNC_STATUS),
  getOfflineLeaseState: () => ipcRenderer.invoke(CHANNELS.GET_OFFLINE_LEASE_STATE),
  startDesktopAuth: (input: StartDesktopAuthInput) =>
    ipcRenderer.invoke(CHANNELS.START_DESKTOP_AUTH, input),
  cancelDesktopAuth: () => ipcRenderer.invoke(CHANNELS.CANCEL_DESKTOP_AUTH),
  getDesktopAuthState: () => ipcRenderer.invoke(CHANNELS.GET_DESKTOP_AUTH_STATE),
  signOutDesktop: () => ipcRenderer.invoke(CHANNELS.SIGN_OUT_DESKTOP),
  saveLocalDraftAndEnqueueOp: (input: SaveLocalDraftAndEnqueueInput) =>
    ipcRenderer.invoke(CHANNELS.SAVE_LOCAL_DRAFT_AND_ENQUEUE, input),
  listLocalRecords: () => ipcRenderer.invoke(CHANNELS.LIST_LOCAL_RECORDS),
  listLocalConflicts: () => ipcRenderer.invoke(CHANNELS.LIST_LOCAL_CONFLICTS),
  listLocalHierarchy: () => ipcRenderer.invoke(CHANNELS.LIST_LOCAL_HIERARCHY),
  listLocalBoardsAndPins: () => ipcRenderer.invoke(CHANNELS.LIST_LOCAL_BOARDS_AND_PINS),
  syncNow: () => ipcRenderer.invoke(CHANNELS.RUN_SYNC_NOW),
  lockLocalSession: () => ipcRenderer.invoke(CHANNELS.LOCK_LOCAL_SESSION),
  getQuarantinedWorkSummary: () => ipcRenderer.invoke(CHANNELS.GET_QUARANTINED_SUMMARY),
  retryQuarantinedOp: (opId: string) => ipcRenderer.invoke(CHANNELS.RETRY_QUARANTINED_OP, { opId }),
  discardQuarantinedOp: (opId: string) => ipcRenderer.invoke(CHANNELS.DISCARD_QUARANTINED_OP, { opId })
};

contextBridge.exposeInMainWorld('creativeWorkDesktop', desktopApi);
