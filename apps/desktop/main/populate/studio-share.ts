import { randomBytes } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { runPowerShell } from '../storage/windows-access';

/**
 * Populate CWOS on Windows: the files of the studio in one shared folder of the main computer, and a Windows account for each of five
 * made-up people. So the access that the app gives can be tried where it counts: in Explorer, on another computer.
 */
export const SHARE_NAME = 'Populate CWOS';
export const SHARED_FOLDER = path.join(process.env.SystemDrive ?? 'C:', path.sep, SHARE_NAME);
export const SHARE_PEOPLE = [
  { email: 'owner@meridian-arch.test', name: 'Aarav Menon', account: 'cwos_aarav', may: 'Owner. Opens and changes everything' },
  { email: 'architect2@meridian-arch.test', name: 'Ananya Sharma', account: 'cwos_ananya', may: 'Edit. Also opens 05 Fees' },
  { email: 'architect3@meridian-arch.test', name: 'Vikram Desai', account: 'cwos_vikram', may: 'Edit. 05 Fees is not there for this person' },
  { email: 'viewer2@meridian-arch.test', name: 'Kavya Reddy', account: 'cwos_kavya', may: 'View. Opens files and cannot save over them' },
  { email: 'noaccess@meridian-arch.test', name: 'Deepak Malhotra', account: 'cwos_deepak', may: 'No Project. No Project folder is there' }
] as const;
export interface StudioShare { host: string; people: Array<{ email: string; account: string; password: string }> }

/** Letters of each kind and a sign, because Windows can ask for all of them. */
export const newPassword = () => `Cw-${randomBytes(12).toString('base64url')}7a`;

export async function readShare(file: string): Promise<StudioShare | null> {
  return fs.readFile(file, 'utf8').then((text) => JSON.parse(text) as StudioShare, () => null);
}

const MAKE = `
$names=@()
foreach($a in $p.people){
  $secret=ConvertTo-SecureString $a.password -AsPlainText -Force
  if(Get-LocalUser -Name $a.account -ErrorAction SilentlyContinue){ Set-LocalUser -Name $a.account -Password $secret } else { New-LocalUser -Name $a.account -Password $secret -PasswordNeverExpires -UserMayNotChangePassword -Description 'Populate CWOS test' | Out-Null }
  $names+="$env:COMPUTERNAME\\$($a.account)"
}
# The five see the way to the Projects, and nothing below it until the app gives it to them.
$d='D:PAI(A;OICI;FA;;;SY)(A;OICI;FA;;;BA)(A;OICI;FA;;;'+$p.me+')'
foreach($a in $p.people){ $d+='(A;;0x1200a9;;;'+(Get-LocalUser -Name $a.account).SID.Value+')' }
foreach($f in $p.folders){
  $i=New-Item -ItemType Directory -Force -Path $f
  $acl=New-Object Security.AccessControl.DirectorySecurity; $acl.SetSecurityDescriptorSddlForm($d,'Access'); $i.SetAccessControl($acl)
}
if(Get-SmbShare -Name $p.share -ErrorAction SilentlyContinue){ Remove-SmbShare -Name $p.share -Force }
New-SmbShare -Name $p.share -Path $p.folders[0] -ChangeAccess $names -FolderEnumerationMode AccessBased -EncryptData $true -CachingMode None | Out-Null
Remove-NetFirewallRule -Name 'populate-cwos-files' -ErrorAction SilentlyContinue
New-NetFirewallRule -Name 'populate-cwos-files' -DisplayName 'Populate CWOS files' -Direction Inbound -Protocol TCP -LocalPort 445 -RemoteAddress LocalSubnet -Profile Private,Domain -Action Allow | Out-Null
'done'
`;
const UNMAKE = `
if(Get-SmbShare -Name $p.share -ErrorAction SilentlyContinue){ Remove-SmbShare -Name $p.share -Force }
Remove-NetFirewallRule -Name 'populate-cwos-files' -ErrorAction SilentlyContinue
foreach($a in $p.people){ $u=Get-LocalUser -Name $a.account -ErrorAction SilentlyContinue; if($u -and $u.Description -eq 'Populate CWOS test'){ Remove-LocalUser -Name $a.account } }
'done'
`;

/** Asks Windows for an administrator. The passwords go through a file that only this person can read, and that is deleted at once. */
async function asAdministrator(script: string, data: object): Promise<void> {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'cwos-share-'));
  try {
    const [run, input, output] = ['run.ps1', 'input.json', 'output.txt'].map((name) => path.join(folder, name)) as [string, string, string];
    const quoted = (value: string) => `'${value.replace(/'/g, "''")}'`;
    await fs.writeFile(input, JSON.stringify(data), 'utf8');
    await fs.writeFile(run, `\ufeff$ErrorActionPreference='Stop';$ProgressPreference='SilentlyContinue'\ntry{ $p=Get-Content -Raw -Encoding UTF8 -LiteralPath ${quoted(input)}|ConvertFrom-Json\n$r=& {${script}}\n Set-Content -Encoding UTF8 -LiteralPath ${quoted(output)} -Value 'done' }catch{ Set-Content -Encoding UTF8 -LiteralPath ${quoted(output)} -Value ('failed '+$_.Exception.Message) }`, 'utf8');
    await runPowerShell(`Start-Process -FilePath (Join-Path $PSHOME 'powershell.exe') -Verb RunAs -Wait -WindowStyle Hidden -ArgumentList @('-NoProfile','-ExecutionPolicy','Bypass','-File',('"'+$p.run+'"'))`, { run })
      .catch((cause: Error) => { throw new Error(/cancel/i.test(cause.message) ? 'Nothing was changed, because Windows did not get the permission of an administrator.' : cause.message); });
    const answer = (await fs.readFile(output, 'utf8').catch(() => 'failed Windows gave no answer.')).replace(/^\ufeff/, '').trim();
    if (answer !== 'done') throw new Error(answer.replace(/^failed /, ''));
  } finally {
    await fs.rm(folder, { recursive: true, force: true });
  }
}

/** Makes the shared folder and the accounts, and remembers them for the studio of this computer. Doing it again gives new passwords. */
export async function makeShare(file: string, studios: readonly string[], folder = SHARED_FOLDER): Promise<StudioShare> {
  const me = (await runPowerShell('[Security.Principal.WindowsIdentity]::GetCurrent().User.Value', {})).trim();
  const share: StudioShare = { host: os.hostname(), people: SHARE_PEOPLE.map(({ email, account }) => ({ email, account, password: newPassword() })) };
  const between = studios.flatMap((studio) => [studio, `${studio}/Projects`, `${studio}/Documents`, `${studio}/Project libraries`].map((one) => path.join(folder, one)));
  await asAdministrator(MAKE, { me, share: SHARE_NAME, people: share.people, folders: [folder, ...between] });
  await fs.writeFile(file, JSON.stringify(share), 'utf8');
  return share;
}

/** Takes the share, the firewall rule and the five accounts away. The folder with the sample files stays. */
export async function removeShare(file: string): Promise<void> {
  await asAdministrator(UNMAKE, { share: SHARE_NAME, people: SHARE_PEOPLE });
  await fs.rm(file, { force: true });
}

/**
 * Opens the shared folder of the main computer as one of the five. Windows keeps one account for each computer it is connected to,
 * so the account of the person before goes first. Returns where the folder is.
 */
export async function openShare(address: string, access: { host: string; account: string; password: string }): Promise<string> {
  const place = `\\\\${address}\\${SHARE_NAME}`;
  await runPowerShell(`
Get-SmbMapping -ErrorAction SilentlyContinue | Where-Object { $_.RemotePath.StartsWith('\\\\'+$p.address+'\\') } | ForEach-Object { Remove-SmbMapping -RemotePath $_.RemotePath -Force -ErrorAction SilentlyContinue }
New-SmbMapping -RemotePath $p.place -UserName $p.user -Password $p.password -Persistent $false | Out-Null`, { address, place, user: `${access.host}\\${access.account}`, password: access.password });
  return place;
}

const plain = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/** What the main computer shows about it. A page without scripts, like the question on the first start. */
export function sharePage(share: StudioShare | null, password: string, addresses: string[], problem?: string, windows = process.platform === 'win32'): string {
  const button = (label: string, target: string, main = false) => `<form action="https://populate.invalid/${target}"><button${main ? ' class="main"' : ''}>${plain(label)}</button></form>`;
  const secret = (email: string) => share?.people.find((one) => one.email === email);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Shared folder and sign-ins</title><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; form-action https://populate.invalid"><style>
*{box-sizing:border-box}body{margin:0;padding:24px 28px;font:14px/1.5 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#101010;color:#fff;user-select:text}
h1{font-size:20px;margin:0 0 6px}p{margin:0 0 14px;color:#bfbfbf}table{width:100%;border-collapse:collapse;margin:0 0 16px;font-size:13px}th,td{padding:8px 10px;border:1px solid #383838;text-align:left;vertical-align:top}th{color:#bfbfbf;font-weight:600}
code{font:12px Consolas,monospace}.row{display:flex;gap:8px}button{padding:7px 14px;border:1px solid #434343;border-radius:6px;background:transparent;color:#fff;font:inherit;cursor:pointer}
button.main{background:#1677ff;border-color:#1677ff;font-weight:600}button:focus-visible{outline:2px solid #1677ff;outline-offset:2px}[role=alert]{padding:8px 12px;border:1px solid #a61d24;border-radius:6px;color:#ff7875}</style></head><body>
<h1>Shared folder and sign-ins</h1>${problem ? `<p role="alert">${plain(problem)}</p>` : ''}
<p>Five people of Meridian Architecture Studio. In the app they all sign in with the password <code>${plain(password)}</code>.</p>
<table><tr><th>Person</th><th>Email for the app</th><th>What they may do</th>${share ? '<th>Windows account and password</th>' : ''}</tr>
${SHARE_PEOPLE.map((one) => `<tr><td>${plain(one.name)}</td><td><code>${plain(one.email)}</code></td><td>${plain(one.may)}</td>${share ? `<td><code>${plain(`${share.host}\\${one.account}`)}<br>${plain(secret(one.email)?.password ?? '')}</code></td>` : ''}</tr>`).join('')}</table>
${share ? `<p>The files are in <code>${plain(SHARED_FOLDER)}</code>. On another computer the app opens them by itself. To look in Explorer, type <code>${plain(`\\\\${addresses[0] ?? share.host}\\${SHARE_NAME}`)}</code> and use a Windows account from the table. Sign in as Aarav Menon on this computer first: that sets the permissions, which takes a minute or two.</p>
<div class="row">${button('Close', 'close', true)}${button('Take it all away', 'share-off')}</div>`
    : windows ? `<p>To try the same access in Windows too, this computer needs one shared folder and a Windows account for each of the five. Windows asks for an administrator. The accounts can only reach this folder over your network, and you can take everything away again here.</p>
<div class="row">${button('Set up the shared folder', 'share-on', true)}${button('Not now', 'close')}</div>`
      : `<p>The shared folder with Windows permissions can only be set up when the main computer runs Windows.</p><div class="row">${button('Close', 'close', true)}</div>`}
</body></html>`;
}
