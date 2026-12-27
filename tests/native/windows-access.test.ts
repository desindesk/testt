import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { WindowsAccessKeeper, applyWindowsAccess, restoreWindowsAccess, saveWindowsAccess, type WindowsPlan } from '../../apps/desktop/main/storage/windows-access';
import { SHARE_NAME, SHARE_PEOPLE, makeShare, openShare, removeShare, sharePage, type StudioShare } from '../../apps/desktop/main/populate/studio-share';

const done = (work: Promise<unknown>) => work.then(() => 'yes', (cause: NodeJS.ErrnoException) => cause.code ?? 'no');

describe('Keeping Windows in step with the app', () => {
  it('sets a plan once, again when it changes, says what does not work, and gives the folder back', async () => {
    const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'cwos-keeper-'));
    const calls: string[] = [];
    let plan: WindowsPlan = { connectionId: 'c1', read: ['a'], change: ['b'], missing: ['Ravi'], folders: [] }, fail = '';
    const keeper = new WindowsAccessKeeper(folder, async (ids) => (ids.includes('c1') ? [plan] : []), {
      apply: async (_root, wanted) => { calls.push(`apply ${JSON.stringify([wanted.read, wanted.change, wanted.folders])}`); if (fail) throw new Error(fail); return { unknown: [] }; },
      save: async () => { calls.push('save'); }, restore: async () => { calls.push('restore'); }
    });
    await keeper.turnOn('me', 'c1', 'C:\\Villa');
    await keeper.refresh('me');
    await keeper.refresh('somebody else');
    expect(calls).toEqual(['save', 'apply [["a"],["b"],[]]']);
    expect(await keeper.list('me')).toMatchObject([{ connectionId: 'c1', missing: ['Ravi'], problem: null }]);
    expect(await keeper.list('somebody else')).toEqual([]);

    plan = { ...plan, folders: [{ path: 'Fees', read: [], change: ['b'] }] };
    fail = 'The disk is gone.';
    await keeper.refresh('me');
    expect(calls).toHaveLength(3);
    expect((await keeper.list('me'))[0]!.problem).toBe('The disk is gone.');
    await keeper.turnOff('c1');
    expect(calls.at(-1)).toBe('restore');
    expect(await keeper.list('me')).toEqual([]);

    // What cannot be set the first time leaves nothing behind.
    await expect(keeper.turnOn('me', 'c1', 'C:\\Villa')).rejects.toThrow('The disk is gone.');
    expect(await keeper.list('me')).toEqual([]);
    await expect(keeper.turnOn('me', 'c2', 'C:\\Other')).rejects.toThrow('Full Access');
    await fs.rm(folder, { recursive: true, force: true });
  });

  it('shows the five sign-ins, and the Windows passwords only when there are some', () => {
    expect(sharePage(null, 'secret', [])).not.toContain('Windows account and password');
    const page = sharePage({ host: 'MAIN', people: SHARE_PEOPLE.map(({ email, account }) => ({ email, account, password: `<${account}>` })) }, 'secret', ['192.168.1.4']);
    expect(page).toContain('MAIN\\cwos_kavya');
    expect(page).toContain('&#60;cwos_kavya&#62;');
    expect(page.match(/<tr>/g)).toHaveLength(6);
  });
});

/** Real accounts, a real share and real permissions. Only on the build machine, because it makes and deletes Windows accounts. */
describe.runIf(process.platform === 'win32' && Boolean(process.env.CI))('The access of the app on a real Windows folder', () => {
  const root = path.join('C:', path.sep, `cwos-access-${process.pid}`), studio = path.join(root, 'Studio'), villa = path.join(studio, 'Projects', 'Villa');
  const kept = path.join(os.tmpdir(), `cwos-share-${process.pid}.json`), backup = path.join(os.tmpdir(), `cwos-acl-${process.pid}.txt`);
  let share: StudioShare;
  const account = (n: number) => `${share.host}\\${share.people[n]!.account}`;
  const as: Array<string> = [];
  let before: string[];
  const listed = (folder: string) => execFileSync('icacls.exe', [folder, '/T', '/C'], { encoding: 'utf8' });

  beforeAll(async () => {
    // As when the app is started from PowerShell 7.
    process.env.PSModulePath = 'C:\\Program Files\\PowerShell\\7\\Modules';
    share = await makeShare(kept, ['Studio'], root);
    for (const folder of ['Plans', 'Fees/Old', 'Moved']) await fs.mkdir(path.join(villa, folder), { recursive: true });
    for (const file of ['Plans/Ground.dwg', 'Fees/Offer.pdf', 'Fees/Old/2025.pdf', 'Moved/Bill.pdf']) await fs.writeFile(path.join(villa, file), file);
    // Something that somebody opened to everyone before.
    execFileSync('icacls.exe', [path.join(villa, 'Fees', 'Offer.pdf'), '/grant', '*S-1-1-0:F']);
    await saveWindowsAccess(villa, backup);
    // Each name of this machine counts as a computer of its own for Windows, so one test can be four people at once.
    const own = Object.values(os.networkInterfaces()).flat().find((one) => one && !one.internal && one.family === 'IPv4')!.address;
    const open = async (address: string, n: number) => path.join(await openShare(address, { host: share.host, ...share.people[n]! }), 'Studio', 'Projects');
    before = await fs.readdir(await open('127.0.0.1', 0));
    // The next person on the same computer takes the place of the one before.
    for (const [n, address] of [[1, '127.0.0.1'], [2, 'localhost'], [3, share.host], [4, own]] as const) as[n] = await open(address, n);
  }, 180_000);
  afterAll(async () => {
    await removeShare(kept).catch(() => undefined);
    await fs.rm(root, { recursive: true, force: true });
  }, 120_000);

  it('lets nobody in before the app has said who may', async () => {
    expect(before).toEqual([]);
    for (const place of as.slice(1)) expect(await fs.readdir(place)).toEqual([]);
  });

  it('gives View, Edit and a folder for few, and nothing to the rest', async () => {
    const [, ananya, vikram, kavya] = [0, 1, 2, 3].map(account);
    const { unknown } = await applyWindowsAccess(villa, { read: [kavya!], change: [ananya!, vikram!, 'NOBODY\\ghost'], folders: [{ path: 'Fees', read: [], change: [ananya!] }] });
    expect(unknown).toEqual(['NOBODY\\ghost']);

    // Edit, and one of the few.
    expect((await fs.readdir(path.join(as[1]!, 'Villa'))).sort()).toEqual(['Fees', 'Moved', 'Plans']);
    expect(await fs.readFile(path.join(as[1]!, 'Villa/Fees/Old/2025.pdf'), 'utf8')).toBe('Fees/Old/2025.pdf');
    expect(await done(fs.writeFile(path.join(as[1]!, 'Villa/Fees/Offer.pdf'), 'changed'))).toBe('yes');
    // Edit, but the folder for few is not even there.
    expect((await fs.readdir(path.join(as[2]!, 'Villa'))).sort()).toEqual(['Moved', 'Plans']);
    for (const file of ['Fees/Offer.pdf', 'Fees/Old/2025.pdf']) expect(await done(fs.readFile(path.join(as[2]!, 'Villa', file)))).not.toBe('yes');
    expect(await done(fs.writeFile(path.join(as[2]!, 'Villa/Plans/New.dwg'), 'x'))).toBe('yes');
    expect(await done(fs.rename(path.join(as[2]!, 'Villa/Plans/New.dwg'), path.join(as[2]!, 'Villa/Plans/Newer.dwg')))).toBe('yes');
    // View.
    expect((await fs.readdir(path.join(as[3]!, 'Villa'))).sort()).toEqual(['Moved', 'Plans']);
    expect(await fs.readFile(path.join(as[3]!, 'Villa/Plans/Ground.dwg'), 'utf8')).toBe('Plans/Ground.dwg');
    expect(await done(fs.writeFile(path.join(as[3]!, 'Villa/Plans/Ground.dwg'), 'x'))).not.toBe('yes');
    expect(await done(fs.writeFile(path.join(as[3]!, 'Villa/Plans/Mine.dwg'), 'x'))).not.toBe('yes');
    expect(await done(fs.rm(path.join(as[3]!, 'Villa/Plans/Ground.dwg')))).not.toBe('yes');
    // No Project.
    expect(await fs.readdir(as[4]!)).toEqual([]);
    // The studio itself always gets in.
    expect(await fs.readFile(path.join(villa, 'Fees/Offer.pdf'), 'utf8')).toBe('changed');
  }, 120_000);

  it('follows a change: less for one, more for another, and a file that was moved into the closed folder', async () => {
    const [, ananya, vikram, kavya] = [0, 1, 2, 3].map(account);
    await fs.rename(path.join(villa, 'Moved/Bill.pdf'), path.join(villa, 'Fees/Bill.pdf'));
    await applyWindowsAccess(villa, { read: [ananya!], change: [kavya!], folders: [{ path: 'Fees', read: [], change: [kavya!] }] });
    expect(await done(fs.readdir(path.join(as[2]!, 'Villa')))).not.toBe('yes');
    expect(await done(fs.writeFile(path.join(as[1]!, 'Villa/Plans/Ground.dwg'), 'x'))).not.toBe('yes');
    expect(await done(fs.readFile(path.join(as[1]!, 'Villa/Fees/Bill.pdf')))).not.toBe('yes');
    expect(await done(fs.writeFile(path.join(as[3]!, 'Villa/Fees/Bill.pdf'), 'paid'))).toBe('yes');
    // Open to the whole Project again.
    await applyWindowsAccess(villa, { read: [ananya!], change: [vikram!, kavya!], folders: [] });
    expect(await fs.readFile(path.join(as[1]!, 'Villa/Fees/Bill.pdf'), 'utf8')).toBe('paid');
  }, 120_000);

  it('brings back what the folder had, and takes the share and the accounts away', async () => {
    await restoreWindowsAccess(villa, backup);
    expect(listed(path.join(villa, 'Fees'))).toContain('Everyone:(F)');
    expect(listed(villa)).not.toContain('cwos_');
    await removeShare(kept);
    expect(execFileSync('net.exe', ['user'], { encoding: 'utf8' })).not.toContain('cwos_');
    expect(execFileSync('net.exe', ['share'], { encoding: 'utf8' })).not.toContain(SHARE_NAME);
  }, 120_000);

  it('refuses a whole drive, a personal folder and a folder that a cloud service keeps in step', async () => {
    const nobody = { read: [], change: [], folders: [] };
    await expect(applyWindowsAccess('C:\\', nobody)).rejects.toThrow('not a whole drive');
    await expect(applyWindowsAccess(os.homedir(), nobody)).rejects.toThrow('personal folder');
    await expect(applyWindowsAccess(path.join(root, 'OneDrive - Studio', 'Villa'), nobody)).rejects.toThrow('OneDrive');
    await expect(applyWindowsAccess(villa, { ...nobody, folders: [{ path: '..\\..\\Other', read: [], change: [] }] })).rejects.toThrow('not inside');
  });
});
