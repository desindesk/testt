import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { DomainError } from '@cwos/domain';
import { assertNotWholeDisk } from '../source-registry/capability-registry';

/** Who may read and who may change a folder, by their Windows account. A folder in it that is open to fewer people stands in `folders`. */
export interface WindowsPlan { connectionId: string; read: string[]; change: string[]; missing: string[]; folders: Array<{ path: string; read: string[]; change: string[] }> }

const tool = (name: string) => path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', name);

/** Runs a fixed script. What changes, such as names and paths, travels as data on its input and is never part of a command. */
export function runPowerShell(script: string, data: unknown): Promise<string> {
  const prepared = `$ErrorActionPreference='Stop';$ProgressPreference='SilentlyContinue';[Console]::OutputEncoding=[Text.Encoding]::UTF8;$p=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String([Console]::In.ReadToEnd().Trim()))|ConvertFrom-Json\n${script}`;
  // Started from PowerShell 7, the app inherits a module path that Windows PowerShell cannot use. Without it, it finds its own.
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^psmodulepath$/i.test(name)));
  return new Promise((resolve, reject) => {
    const child = execFile(tool('WindowsPowerShell\\v1.0\\powershell.exe'), ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', Buffer.from(prepared, 'utf16le').toString('base64')],
      { env, windowsHide: true, maxBuffer: 16 * 1024 * 1024, timeout: 15 * 60_000 }, (error, stdout, stderr) => (error ? reject(new Error(plainProblem(stderr || error.message))) : resolve(stdout)));
    child.stdin!.on('error', () => undefined);
    child.stdin!.end(Buffer.from(JSON.stringify(data), 'utf8').toString('base64'));
  });
}
/** PowerShell wraps an error of its own in XML. The first readable line is enough. */
const plainProblem = (text: string) => (/<S S="Error">([^<]+)/.exec(text)?.[1] ?? text).replace(/_x000D__x000A_/g, ' ').trim().slice(0, 400);

/**
 * Each folder gets a list of its own that takes nothing from the folder above. Three always keep full control: Windows itself,
 * the administrators of this computer, and the account the app runs under, so nobody can lock the studio out of its own files.
 * "Change" includes delete, because Word and AutoCAD save by writing a new file and deleting the old one.
 */
const APPLY = `
$me=[Security.Principal.WindowsIdentity]::GetCurrent().User.Value; $sids=@{}; $unknown=New-Object Collections.Generic.List[string]
function Sid([string]$n){ if(-not $sids.ContainsKey($n)){ try{$sids[$n]=(New-Object Security.Principal.NTAccount($n)).Translate([Security.Principal.SecurityIdentifier]).Value}catch{$sids[$n]='';$unknown.Add($n)} }; $sids[$n] }
function Put([string]$folder,$read,$change){
  $d='D:PAI(A;OICI;FA;;;SY)(A;OICI;FA;;;BA)(A;OICI;FA;;;'+$me+')'
  foreach($n in $change){$s=Sid $n; if($s -and $s -ne $me){$d+='(A;OICI;0x1301bf;;;'+$s+')'}}
  foreach($n in $read){$s=Sid $n; if($s -and $s -ne $me){$d+='(A;OICI;0x1200a9;;;'+$s+')'}}
  $acl=New-Object Security.AccessControl.DirectorySecurity; $acl.SetSecurityDescriptorSddlForm($d,'Access')
  (New-Object IO.DirectoryInfo($folder)).SetAccessControl($acl)
}
$closed=@($p.folders | Where-Object { Test-Path -LiteralPath $_.full -PathType Container })
# What is already in a folder may carry permissions of its own, from before or from the place it was moved from. It gets those of its folder.
function Tidy([string]$folder){
  foreach($c in Get-ChildItem -LiteralPath $folder -Force){
    if($c.Attributes -band [IO.FileAttributes]::ReparsePoint){continue}
    $f=$c.FullName; $isClosed=@($closed|Where-Object{$_.full -ieq $f}).Count -gt 0; $holds=@($closed|Where-Object{$_.full.StartsWith($f+'\\',[StringComparison]::OrdinalIgnoreCase)}).Count -gt 0
    if(-not $isClosed){ if($holds){ & $p.icacls $f /reset /C /Q /L | Out-Null } else { & $p.icacls $f /reset /T /C /Q /L | Out-Null } }
    if($isClosed -or $holds){ Tidy $f }
  }
}
# The closed folders first, so none of them stands open for a moment.
foreach($c in $closed){ Put $c.full $c.read $c.change }
Put $p.root $p.read $p.change
Tidy $p.root
ConvertTo-Json -Compress @{unknown=@($unknown)}
`;

const inCloudFolder = (target: string) => path.resolve(target).split(/[\\/]/).some((part) => /^(onedrive|dropbox|google ?drive)\b/i.test(part));

/** Sets the plan on the real folder. `unknown` are accounts this computer does not know; they got nothing. */
export async function applyWindowsAccess(root: string, plan: Pick<WindowsPlan, 'read' | 'change' | 'folders'>): Promise<{ unknown: string[] }> {
  if (process.platform !== 'win32') throw new DomainError('PRECONDITION_FAILED', 'This works for folders on Windows only.');
  await assertNotWholeDisk(root);
  if (inCloudFolder(root)) throw new DomainError('PRECONDITION_FAILED', 'This folder is synchronised by OneDrive, Google Drive or Dropbox. Share it there: permissions of Windows do not reach the other computers.');
  const inside = (relative: string) => {
    const full = path.resolve(root, relative);
    if (!full.toLowerCase().startsWith(`${path.resolve(root).toLowerCase()}${path.sep}`)) throw new DomainError('VALIDATION_ERROR', 'A folder of this list is not inside the Project folder.');
    return full;
  };
  const out = await runPowerShell(APPLY, { root: path.resolve(root), read: plan.read, change: plan.change, icacls: tool('icacls.exe'), folders: plan.folders.map((f) => ({ full: inside(f.path), read: f.read, change: f.change })) });
  return JSON.parse(out.trim().split('\n').at(-1)!) as { unknown: string[] };
}

const icacls = (args: string[]) => new Promise<void>((resolve, reject) => {
  execFile(tool('icacls.exe'), args, { windowsHide: true, maxBuffer: 16 * 1024 * 1024 }, (error) => (error ? reject(new Error('Windows did not let the app read or set the permissions of this folder.')) : resolve()));
});
/** What the folder had before the app touched it, so turning this off brings exactly that back. */
export const saveWindowsAccess = (root: string, file: string) => icacls([path.resolve(root), '/save', file, '/T', '/C', '/Q', '/L']);
export const restoreWindowsAccess = (root: string, file: string) => icacls([path.dirname(path.resolve(root)), '/restore', file, '/C', '/Q', '/L']);

interface Kept { accountId: string; root: string; applied: string; at: string | null; tidiedAt: number; unknown: string[]; missing: string[]; problem: string | null }
export interface WindowsAccessState { connectionId: string; at: string | null; unknown: string[]; missing: string[]; problem: string | null }

/** Which folders of this computer follow the access of the app, and keeps them doing so while the app is open. */
export class WindowsAccessKeeper {
  private running: Promise<void> = Promise.resolve();
  constructor(
    private readonly folder: string,
    private readonly ask: (connectionIds: string[]) => Promise<WindowsPlan[]>,
    private readonly tools = { apply: applyWindowsAccess, save: saveWindowsAccess, restore: restoreWindowsAccess }
  ) {}
  private get file() { return path.join(this.folder, 'folders.json'); }
  private backup(connectionId: string) { return path.join(this.folder, `${connectionId}.acl`); }
  private read = async () => JSON.parse(await fs.readFile(this.file, 'utf8').catch(() => '{}')) as Record<string, Kept>;
  private async write(all: Record<string, Kept>) { await fs.mkdir(this.folder, { recursive: true }); await fs.writeFile(`${this.file}.new`, JSON.stringify(all)); await fs.rename(`${this.file}.new`, this.file); }
  /** One change at a time, so two never set the same folder at once. */
  private once<T>(run: () => Promise<T>): Promise<T> { const next = this.running.catch(() => undefined).then(run); this.running = next.then(() => undefined, () => undefined); return next; }

  async list(accountId: string): Promise<WindowsAccessState[]> {
    return Object.entries(await this.read()).filter(([, one]) => one.accountId === accountId).map(([connectionId, { at, unknown, missing, problem }]) => ({ connectionId, at, unknown, missing, problem }));
  }

  turnOn(accountId: string, connectionId: string, root: string): Promise<void> {
    return this.once(async () => {
      const [plan] = await this.ask([connectionId]);
      if (!plan) throw new DomainError('FORBIDDEN', 'You need Full Access in this Project to do this.');
      const all = await this.read();
      await fs.mkdir(this.folder, { recursive: true });
      if (!all[connectionId]) await this.tools.save(root, this.backup(connectionId));
      all[connectionId] = { accountId, root, applied: '', at: null, tidiedAt: 0, unknown: [], missing: [], problem: null };
      await this.set(all, plan);
      if (all[connectionId].problem) { const problem = all[connectionId].problem!; await this.tools.restore(root, this.backup(connectionId)).catch(() => undefined); delete all[connectionId]; await this.write(all); throw new DomainError('PRECONDITION_FAILED', problem); }
    });
  }

  turnOff(connectionId: string): Promise<void> {
    return this.once(async () => {
      const all = await this.read(), one = all[connectionId];
      if (!one) return;
      await this.tools.restore(one.root, this.backup(connectionId));
      delete all[connectionId];
      await this.write(all);
      await fs.rm(this.backup(connectionId), { force: true });
    });
  }

  /** shortcut: a file moved in Explorer into a closed folder keeps the access it had until the next full look, at most an hour; watch the folders when that is too long. */
  refresh(accountId: string): Promise<void> {
    return this.once(async () => {
      const all = await this.read(), mine = Object.keys(all).filter((id) => all[id]!.accountId === accountId);
      if (!mine.length) return;
      for (const plan of await this.ask(mine)) await this.set(all, plan);
    });
  }

  private async set(all: Record<string, Kept>, plan: WindowsPlan) {
    const one = all[plan.connectionId]!, wanted = JSON.stringify([plan.read, plan.change, plan.folders]);
    // What did not work is tried again sooner than a folder that is in order is looked at again.
    if (one.applied === wanted && Date.now() - one.tidiedAt < (one.problem || one.unknown.length ? 600_000 : 3_600_000)) {
      if (JSON.stringify(one.missing) !== JSON.stringify(plan.missing)) { one.missing = plan.missing; await this.write(all); }
      return;
    }
    try {
      const { unknown } = await this.tools.apply(one.root, plan);
      Object.assign(one, { applied: wanted, at: new Date().toISOString(), tidiedAt: Date.now(), unknown, missing: plan.missing, problem: null });
    } catch (cause) {
      Object.assign(one, { applied: wanted, tidiedAt: Date.now(), problem: cause instanceof Error ? cause.message : 'The permissions could not be set.' });
    }
    await this.write(all);
  }
}
