import path from 'node:path';
import { app, BrowserWindow } from 'electron';
import type { EmbeddedLocalDemo } from '../local-demo';
import { studioFolders, writeSampleFiles, type SampleFolder } from './sample-files';
import { choiceOf, choicePage, connectToStudio, findStudios, openToNetwork, ownAddresses, reaches, readRole, saveRole, type FoundStudio, type StudioRole } from './studio-network';

export interface LinkedSampleFolder { orgId: string; contextId: string; section: SampleFolder['section']; connectionId: string; folder: string }
interface OpenedStudio { apiUrl: string; title: string; here: EmbeddedLocalDemo | null; samples: Promise<LinkedSampleFolder[]>; close: () => void }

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
    return opened(here.apiUrl, `Populate CWOS · Main computer${ownAddresses()[0] ? ` · ${ownAddresses()[0]}` : ''}`, here, network.close);
  };
  const follow = async (studio: FoundStudio): Promise<OpenedStudio> => {
    const link = await connectToStudio(studio);
    return opened(link.apiUrl, `Populate CWOS · ${studio.address === '127.0.0.1' ? `Window ${person}` : `Connected to ${studio.name}`}`, null, link.close);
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

function opened(apiUrl: string, title: string, here: EmbeddedLocalDemo | null, close: () => void): OpenedStudio {
  return { apiUrl, title, here, close, samples: samplesHere(apiUrl).catch(() => []) };
}

/** Writes the files of the studio on this computer, and says where each folder of the server is here. */
async function samplesHere(apiUrl: string): Promise<LinkedSampleFolder[]> {
  const { folders: known, people } = (await fetch(`${apiUrl}/v1/demo/folders`).then((r) => r.json())) as { folders: Array<Omit<LinkedSampleFolder, 'folder'> & { studio: string; place: string }>; people: Parameters<typeof studioFolders>[0] };
  const root = path.join(app.getPath('documents'), 'Populate CWOS');
  await writeSampleFiles(root, studioFolders(people));
  return known.map(({ orgId, contextId, section, connectionId, studio, place }) => ({ orgId, contextId, section, connectionId, folder: path.join(root, studio, place) }));
}
