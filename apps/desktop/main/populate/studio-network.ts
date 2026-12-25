import dgram from 'node:dgram';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';

/**
 * Populate CWOS on several computers of one network. One of them is the main computer: it holds the studio. The others find it
 * and use it. Each window still talks only to its own loopback address, and a relay carries that to the main computer, so nothing
 * else in the app knows about the network.
 *
 * Only for the populated demo with made-up people. It has no encryption and anyone on the same network can open it.
 */
export const STUDIO_PORT = 47331;
export const FIND_PORT = 47332;
const QUESTION = 'populate-cwos?';

export interface FoundStudio { name: string; address: string }
export type StudioRole = { role: 'main' } | { role: 'join'; name: string; address: string };

/** Home and office networks only. Whatever comes from the internet is refused. */
export function isPrivateAddress(raw: string | undefined): boolean {
  const address = (raw ?? '').replace(/^::ffff:/i, '');
  if (!net.isIPv4(address)) return false;
  const [a = 0, b = 0] = address.split('.').map(Number);
  return a === 127 || a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254);
}

const ownNetworks = () => Object.values(os.networkInterfaces()).flat().filter((i): i is os.NetworkInterfaceInfo => i?.family === 'IPv4' && !i.internal && isPrivateAddress(i.address));

/** What someone types on another computer when the main computer is not found by itself. */
export const ownAddresses = () => ownNetworks().map((i) => i.address);

const join = (one: net.Socket, other: net.Socket) => {
  const end = () => { one.destroy(); other.destroy(); };
  one.on('error', end).on('close', end).pipe(other).on('error', end).on('close', end).pipe(one);
};
const listen = (server: net.Server, port: number, host: string) => new Promise<number>((resolve, reject) => {
  server.once('error', reject);
  server.listen(port, host, () => { server.removeListener('error', reject); server.on('error', () => undefined); resolve((server.address() as net.AddressInfo).port); });
});

/** Opens the studio of this computer to the network, and answers computers that look for it. */
export async function openToNetwork(apiUrl: string, name = os.hostname(), ports = { studio: STUDIO_PORT, find: FIND_PORT }): Promise<{ close: () => void }> {
  const target = new URL(apiUrl);
  const server = net.createServer((socket) => {
    if (!isPrivateAddress(socket.remoteAddress)) return socket.destroy();
    join(socket, net.connect(Number(target.port), target.hostname));
  });
  await listen(server, ports.studio, '0.0.0.0');
  const answers = dgram.createSocket({ type: 'udp4', reuseAddr: true });
  answers.on('error', () => undefined);
  answers.on('message', (message, from) => {
    if (message.toString() === QUESTION && isPrivateAddress(from.address)) answers.send(JSON.stringify({ app: 'populate-cwos', name }), from.port, from.address);
  });
  answers.bind(ports.find, '0.0.0.0');
  let closed = false;
  // Quitting asks twice: once before the studio is stored, and once after it.
  return { close: () => { if (closed) return; closed = true; server.close(); answers.close(); } };
}

/** Asks this computer and the whole network. Nothing is scanned: a main computer answers or it does not. */
export function findStudios(waitMs = 1500, port = FIND_PORT): Promise<FoundStudio[]> {
  return new Promise((resolve) => {
    const found = new Map<string, FoundStudio>();
    const socket = dgram.createSocket('udp4');
    const own = new Set(ownAddresses());
    const done = () => { try { socket.close(); } catch { /* closed already */ } resolve([...found.values()]); };
    socket.on('error', done);
    socket.on('message', (message, from) => {
      try {
        const answer = JSON.parse(message.toString()) as { app?: string; name?: string };
        // This computer answers on each of its addresses. It counts once.
        const address = own.has(from.address) ? '127.0.0.1' : from.address;
        if (answer.app === 'populate-cwos' && isPrivateAddress(from.address)) found.set(address, { name: String(answer.name ?? address).slice(0, 80), address });
      } catch { /* something else on this port */ }
    });
    socket.bind(0, '0.0.0.0', () => {
      socket.setBroadcast(true);
      const everywhere = ownNetworks().map(({ address, netmask }) => { const mask = netmask.split('.').map(Number); return address.split('.').map((part, i) => Number(part) | (~mask[i]! & 255)).join('.'); });
      const ask = () => { for (const address of new Set(['127.0.0.1', '255.255.255.255', ...everywhere])) socket.send(QUESTION, port, address, () => undefined); };
      ask();
      // A single packet can get lost, on Wi-Fi above all.
      setTimeout(ask, waitMs / 3).unref();
    });
    setTimeout(done, waitMs);
  });
}

export const reaches = (address: string, port = STUDIO_PORT) => fetch(`http://${address}:${port}/v1/auth/entry-config`, { signal: AbortSignal.timeout(2500) }).then((r) => r.ok, () => false);

/** Gives this window a loopback address that leads to the main computer. When that got a new address, it is looked for by name. */
export async function connectToStudio(studio: FoundStudio, ports = { studio: STUDIO_PORT, find: FIND_PORT }): Promise<{ apiUrl: string; close: () => void }> {
  let { address } = studio;
  let looking = false;
  const server = net.createServer((socket) => {
    const far = net.connect(ports.studio, address);
    far.once('error', () => {
      if (looking) return;
      looking = true;
      void findStudios(1500, ports.find).then((all) => { address = all.find((one) => one.name === studio.name)?.address ?? address; }).finally(() => { looking = false; });
    });
    join(socket, far);
  });
  const port = await listen(server, 0, '127.0.0.1');
  return { apiUrl: `http://127.0.0.1:${port}`, close: () => server.close() };
}

export function readRole(file: string): StudioRole | null {
  try {
    const saved = JSON.parse(fs.readFileSync(file, 'utf8')) as StudioRole;
    return saved.role === 'main' || (saved.role === 'join' && isPrivateAddress(saved.address)) ? saved : null;
  } catch { return null; }
}
export const saveRole = (file: string, role: StudioRole) => fs.writeFileSync(file, JSON.stringify(role), 'utf8');

const plain = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** The question on the first start. It is a page without scripts: a button is a form, and the app reads where it leads. */
export function choicePage(found: FoundStudio[], problem?: string): string {
  const button = (label: string, target: string, main = false) => `<form action="https://populate.invalid/${target}"><button${main ? ' class="main"' : ''}>${plain(label)}</button></form>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Populate CWOS</title><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; form-action https://populate.invalid"><style>
*{box-sizing:border-box}body{margin:0;padding:28px 32px;font:14px/1.5 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#101010;color:#fff}
h1{font-size:20px;margin:0 0 6px}p{margin:0 0 16px;color:#bfbfbf}section{padding:16px;margin-bottom:12px;border:1px solid #383838;border-radius:7px;background:#151515}
h2{font-size:14px;margin:0 0 4px}section p{margin-bottom:10px;font-size:13px}form{display:flex;gap:8px;margin-top:8px}button{padding:7px 14px;border:1px solid #434343;border-radius:6px;background:transparent;color:#fff;font:inherit;cursor:pointer}
button.main{background:#1677ff;border-color:#1677ff;font-weight:600}button:focus-visible,input:focus-visible{outline:2px solid #1677ff;outline-offset:2px}input{flex:1;min-width:0;padding:7px 10px;border:1px solid #434343;border-radius:6px;background:#101010;color:#fff;font:inherit}
[role=alert]{padding:8px 12px;border:1px solid #a61d24;border-radius:6px;color:#ff7875}</style></head><body>
<h1>Populate CWOS</h1><p>One computer holds the studio. The others connect to it over the same network.</p>
${problem ? `<p role="alert">${plain(problem)}</p>` : ''}
<section><h2>Connect to the main computer</h2>
${found.length ? `<p>Found on this network:</p>${found.map((one) => button(`Connect to ${one.name}`, `join/${encodeURIComponent(one.address)}/${encodeURIComponent(one.name)}`, true)).join('')}`
    : '<p>None was found yet. Start the main computer first, then look again.</p>'}
${button('Look again', 'again')}
<form action="https://populate.invalid/type"><input name="address" aria-label="Address of the main computer" placeholder="Or its address, such as 192.168.1.20"><button>Connect</button></form></section>
<section><h2>This is the main computer</h2><p>It fills a studio with people and work, and stays open while the others use it. When Windows asks, allow access on private networks.</p>
${button('Start the studio here', 'main', !found.length)}</section></body></html>`;
}

/** What a button of that page asks for. Null for any other address. */
export function choiceOf(url: string): { kind: 'main' | 'again' } | { kind: 'join'; studio: FoundStudio } | null {
  const target = URL.canParse(url) ? new URL(url) : null;
  if (target?.origin !== 'https://populate.invalid') return null;
  const [kind, address, name] = target.pathname.slice(1).split('/').map(decodeURIComponent);
  if (kind === 'main') return { kind };
  const typed = kind === 'type' ? target.searchParams.get('address')?.trim() : address;
  if ((kind === 'join' || kind === 'type') && isPrivateAddress(typed)) return { kind: 'join', studio: { address: typed!, name: name || typed! } };
  return { kind: 'again' };
}
