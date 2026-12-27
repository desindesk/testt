import fs from 'node:fs';
import path from 'node:path';
import { app, BrowserWindow, dialog } from 'electron';
import type { EmbeddedLocalDemo } from '../local-demo';
import { studioFolders, writeSampleFiles, type SampleFolder } from './sample-files';
import { SHARED_FOLDER, makeShare, openShare, readShare, removeShare, sharePage } from './studio-share';
import { STUDIO_ORGS } from './studio-list';
import { choiceOf, choicePage, connectToStudio, findStudios, openToNetwork, ownAddresses, reaches, readRole, saveRole, type FoundStudio, type StudioRole } from './studio-network';

export interface LinkedSampleFolder { orgId: string; contextId: string; section: SampleFolder['section']; connectionId: string; folder: string }
interface OpenedStudio { apiUrl: string; title: string; here: EmbeddedLocalDemo | null; samplesFor: (sessionToken: string) => Promise<LinkedSampleFolder[]>; close: () => void }

let person = 1;
/** What all windows of this computer share: which computer is the main one, and the studio itself when it is this one. */
let sharedFolder = '';
/** Each start is one more person, with a folder of their own for what the app remembers. False when thirty are open. */
export function choosePersonFolder(): boolean {
  const first = sharedFolder = app.getPath('userData');
  for (person = 1; person <= 30; person++) {
    app.setPath('userData', person === 1 ? first : `${first} ${person}`);
    if (app.requestSingleInstanceLock()) return true;
  }
  return false;
}

/** Shows the question until the person answers. Closing the window answers null. */
function ask(found: FoundStudio[], problem?: string): Promise<ReturnType<typeof choiceOf>> {
  return new Promise((resolve) => {
    const window = new BrowserWindow({ width: 560, height: 600, title: 'Populate CWOS', backgroundColor: '#101010', autoHideMenuBar: true, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false } });
    let answer: ReturnType<typeof choiceOf> = null;
    window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    window.webContents.on('will-navigate', (event, url) => {
      event.preventDefault();
      answer = choiceOf(url);
      if (answer) window.close();
    });
    window.on('closed', () => resolve(answer));
    void window.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(choicePage(found, problem))}`);
  });
}

/** This computer is the main one, or it uses the main one. Asked once, and remembered. Null when the person closed the question. */
export async function openStudio({ startHere, say, showSplash }: {
  startHere: (folder: string) => Promise<EmbeddedLocalDemo>; say: (text: string) => void; showSplash: (shown: boolean) => void;
}): Promise<OpenedStudio | null> {
  const roleFile = path.join(sharedFolder, 'studio-role.json');
  const thisComputer: FoundStudio = { name: 'this computer', address: '127.0.0.1' };
  const lead = async (): Promise<OpenedStudio> => {
    say('Opening the studio. The first time takes about a minute...');
    const here = await startHere(sharedFolder);
    const network = await openToNetwork(here.apiUrl);
    return opened(here.apiUrl, `Populate CWOS · Main computer${ownAddresses()[0] ? ` · ${ownAddresses()[0]}` : ''}`, here, network.close, null);
  };
  const follow = async (studio: FoundStudio): Promise<OpenedStudio> => {
    const link = await connectToStudio(studio);
    return opened(link.apiUrl, `Populate CWOS · ${studio.address === '127.0.0.1' ? `Window ${person}` : `Connected to ${studio.name}`}`, null, link.close, studio);
  };

  // One more window on a computer whose studio is open already uses that studio.
  if (person > 1 && (await reaches('127.0.0.1'))) return follow(thisComputer);
  const saved = readRole(roleFile);
  if (saved?.role === 'main') {
    if (person === 1) return lead();
    say('Waiting for the studio of this computer...');
    for (let i = 0; i < 90; i++) { if (await reaches('127.0.0.1')) return follow(thisComputer); await new Promise((r) => setTimeout(r, 1000)); }
  }
  let problem: string | undefined;
  if (saved?.role === 'join') {
    say(`Connecting to ${saved.name}...`);
    if (await reaches(saved.address)) return follow(saved);
    const moved = (await findStudios()).find((one) => one.name === saved.name);
    if (moved && (await reaches(moved.address))) { saveRole(roleFile, { role: 'join', ...moved }); return follow(moved); }
    problem = `${saved.name} cannot be reached. Check that Populate CWOS is open there and that both computers use the same network.`;
  }
  say('Looking for the studio on your network...');
  let found = await findStudios();
  for (;;) {
    showSplash(false);
    const answer = await ask(found, problem);
    showSplash(true);
    if (!answer) return null;
    problem = undefined;
    if (answer.kind === 'main') {
      if (await reaches('127.0.0.1')) return follow(thisComputer);
      saveRole(roleFile, { role: 'main' });
      return lead();
    }
    if (answer.kind === 'join') {
      if (await reaches(answer.studio.address)) {
        const role: StudioRole = { role: 'join', ...answer.studio };
        saveRole(roleFile, role);
        return follow(answer.studio);
      }
      problem = `Nothing answers at ${answer.studio.address}. On the main computer, open Populate CWOS and allow it on private networks when Windows asks.`;
    }
    found = await findStudios();
    if (!found.length) problem ??= 'No main computer was found. Is Populate CWOS open there, and are both on the same network?';
  }
}

/** Where the main computer keeps the five Windows accounts of its shared folder. Only the studio of this computer reads it. */
const shareFile = () => path.join(sharedFolder, 'studio-populate-data', 'share.json');

function opened(apiUrl: string, title: string, here: EmbeddedLocalDemo | null, close: () => void, at: FoundStudio | null): OpenedStudio {
  return { apiUrl, title, here, close, samplesFor: (sessionToken) => samplesFor(apiUrl, sessionToken, at) };
}

/**
 * Says where each folder of the server is for the person who signed in. With the shared folder of the main computer everybody works on the
 * same files, as their own Windows account. Without it every computer has a copy of its own. Own files are always on the own computer.
 */
async function samplesFor(apiUrl: string, sessionToken: string, at: FoundStudio | null): Promise<LinkedSampleFolder[]> {
  const { folders: known, people } = (await fetch(`${apiUrl}/v1/demo/folders`).then((r) => r.json())) as { folders: Array<Omit<LinkedSampleFolder, 'folder'> & { studio: string; place: string }>; people: Parameters<typeof studioFolders>[0] };
  const own = path.join(app.getPath('documents'), 'Populate CWOS');
  let shared: string | null = null;
  if (process.platform === 'win32') {
    const { share } = (await fetch(`${apiUrl}/v1/demo/share`, { headers: { Authorization: `Bearer ${sessionToken}` } }).then((r) => r.json()).catch(() => ({ share: null }))) as { share: { host: string; account: string; password: string } | null };
    if (!at || at.address === '127.0.0.1') shared = (await readShare(shareFile())) ? SHARED_FOLDER : null;
    else if (share) {
      shared = await openShare(at.address, share).catch((cause: Error) => {
        void dialog.showMessageBox({ type: 'warning', message: `The shared folder of ${at.name} cannot be opened`, detail: `Files of Projects cannot be opened on this computer now. Check that both computers are on the same private network, then sign in again.\n\n${cause.message}` });
        return `\\\\${at.address}\\Populate CWOS`;
      });
    }
  }
  const personal = (section: SampleFolder['section']) => section === 'personal_workspace';
  const all = studioFolders(people);
  await writeSampleFiles(own, all.filter((folder) => !shared || personal(folder.section)));
  if (shared === SHARED_FOLDER) await writeSampleFiles(shared, all.filter((folder) => !personal(folder.section)));
  return known.map(({ orgId, contextId, section, connectionId, studio, place }) => ({ orgId, contextId, section, connectionId, folder: path.join(shared && !personal(section) ? shared : own, studio, place) }));
}

/** On the main computer: the five sign-ins, and the shared folder with Windows permissions. `changed` runs after it was made or taken away. */
export async function showShare(password: string, changed: (on: boolean) => Promise<void>, onlyOnce = false): Promise<void> {
  const asked = path.join(sharedFolder, 'share-asked');
  if (onlyOnce && ((await readShare(shareFile())) || fs.existsSync(asked))) return;
  fs.writeFileSync(asked, '');
  // A session of its own: the content policy of the app would stop the buttons of this page, which are forms without scripts.
  const window = new BrowserWindow({ width: 860, height: 620, title: 'Shared folder and sign-ins', backgroundColor: '#101010', autoHideMenuBar: true, webPreferences: { partition: 'populate-share', sandbox: true, contextIsolation: true, nodeIntegration: false } });
  const show = async (problem?: string) => { if (!window.isDestroyed()) await window.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(sharePage(await readShare(shareFile()), password, ownAddresses(), problem))}`); };
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', (event, url) => {
    event.preventDefault();
    const wanted = URL.canParse(url) && new URL(url).origin === 'https://populate.invalid' ? new URL(url).pathname.slice(1) : '';
    if (wanted === 'close') window.close();
    if (wanted !== 'share-on' && wanted !== 'share-off') return;
    window.setProgressBar(2);
    void (async () => {
      if (wanted === 'share-on') { await makeShare(shareFile(), STUDIO_ORGS.map((org) => org.name)); await changed(true); }
      else { await changed(false); await removeShare(shareFile()); }
    })().then(() => show(), (cause: Error) => show(cause.message)).finally(() => { if (!window.isDestroyed()) window.setProgressBar(-1); });
  });
  await show();
}
