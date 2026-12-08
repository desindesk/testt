import { contextBridge, ipcRenderer } from 'electron';
import type {
  ConnectSourceInput,
  CreativeWorkDesktopApi,
  PrepareFileActionInput,
  SaveLocalDraftAndEnqueueInput,
  StartDesktopAuthInput
} from '@cwos/desktop-contracts';

/**
 * Restricted preload bridge running inside Electron `sandbox: true`.
 * - Imports ONLY compile-time TypeScript types from `@cwos/desktop-contracts` (zero runtime require outside `electron`).
 * - Exposes ONLY narrow allowlisted methods under `window.creativeWorkDesktop`.
 * - NEVER exposes `ipcRenderer`, generic `invoke`, Node modules, raw filesystem paths, or credentials.
 */
const CHANNELS = {
  SELECT_SOURCE_FOLDER: 'cwos:source:select-folder',
  CONNECT_SOURCE: 'cwos:source:connect',
  GET_SOURCE_STATUS: 'cwos:source:get-status',
  OPEN_VERIFIED_SOURCE: 'cwos:source:open-verified',
  OBSERVE_SOURCE: 'cwos:source:observe',
  PREPARE_FILE_ACTION: 'cwos:file-op:prepare',
  EXECUTE_FILE_ACTION: 'cwos:file-op:execute',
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
  connectSource: (input: ConnectSourceInput) =>
    ipcRenderer.invoke(CHANNELS.CONNECT_SOURCE, input),
  getSourceStatus: (connectionId: string) =>
    ipcRenderer.invoke(CHANNELS.GET_SOURCE_STATUS, { connectionId }),
  openVerifiedSource: (input: { sourceIdentityId: string; contextId: string }) =>
    ipcRenderer.invoke(CHANNELS.OPEN_VERIFIED_SOURCE, input),
  observeSource: (input: { connectionId: string; checkpoint?: string }) =>
    ipcRenderer.invoke(CHANNELS.OBSERVE_SOURCE, input),
  prepareFileAction: (input: PrepareFileActionInput) =>
    ipcRenderer.invoke(CHANNELS.PREPARE_FILE_ACTION, input),
  executeFileAction: (input: { preparedActionId: string; confirmationId: string }) =>
    ipcRenderer.invoke(CHANNELS.EXECUTE_FILE_ACTION, input),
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
