import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, expect, it } from 'vitest';
import { choiceOf, choicePage, connectToStudio, findStudios, isPrivateAddress, openToNetwork } from '../../apps/desktop/main/populate/studio-network';
import { sampleId, studioFolders } from '../../apps/desktop/main/populate/sample-files';

describe('Populate CWOS on one network', () => {
  it('serves home and office networks only', () => {
    for (const ok of ['127.0.0.1', '10.0.0.4', '172.16.0.9', '192.168.1.20', '169.254.3.3', '::ffff:192.168.1.5']) expect(isPrivateAddress(ok)).toBe(true);
    for (const no of ['8.8.8.8', '172.32.0.1', '192.169.1.1', 'example.com', '', undefined]) expect(isPrivateAddress(no)).toBe(false);
  });

  it('is found by its name, passes requests on, and comes back after the main computer was away', async () => {
    const ports = { studio: 48331, find: 48332 };
    const api = http.createServer((req, res) => res.end(`studio ${req.url}`));
    await new Promise<void>((done) => api.listen(0, '127.0.0.1', done));
    const url = `http://127.0.0.1:${(api.address() as AddressInfo).port}`;
    let open = await openToNetwork(url, 'ASHA-PC', ports);
    expect(await findStudios(400, ports.find)).toEqual([{ name: 'ASHA-PC', address: '127.0.0.1' }]);
    const link = await connectToStudio({ name: 'ASHA-PC', address: '127.0.0.1' }, ports);
    const ask = () => fetch(`${link.apiUrl}/v1/x`, { headers: { connection: 'close' } }).then((r) => r.text(), () => 'nobody');
    expect(await ask()).toBe('studio /v1/x');
    open.close();
    expect(await ask()).toBe('nobody');
    expect(await findStudios(300, ports.find)).toEqual([]);
    open = await openToNetwork(url, 'ASHA-PC', ports);
    expect(await ask()).toBe('studio /v1/x');
    link.close(); open.close(); open.close(); api.close();
  });

  it('takes only its own buttons, and never an address of the internet', () => {
    expect(choiceOf('https://populate.invalid/main')).toEqual({ kind: 'main' });
    expect(choiceOf('https://populate.invalid/join/192.168.1.20/ASHA%20PC')).toEqual({ kind: 'join', studio: { address: '192.168.1.20', name: 'ASHA PC' } });
    expect(choiceOf('https://populate.invalid/type?address=+10.0.0.7+')).toEqual({ kind: 'join', studio: { address: '10.0.0.7', name: '10.0.0.7' } });
    expect(choiceOf('https://populate.invalid/type?address=8.8.8.8')).toEqual({ kind: 'again' });
    expect(choiceOf('https://bad.test/main')).toBeNull();
    expect(choicePage([{ name: '<b>PC</b>', address: '10.0.0.7' }])).not.toContain('<b>PC');
  });

  it('makes the same files on every computer', () => {
    const people = [{ index: 1, name: 'Asha', studio: 0 as const }];
    const [one, two] = [studioFolders(people), studioFolders(people)];
    const bytes = (folders: typeof one) => [folders[0]!, folders.at(-1)!].flatMap((f) => f.files.map((x) => x.bytes().toString('base64')));
    expect(bytes(one)).toEqual(bytes(two));
    expect(one.map((f) => f.files.map((x) => x.path))).toEqual(two.map((f) => f.files.map((x) => x.path)));
    expect(one.flatMap((f) => f.files).length).toBeGreaterThan(250);
    expect(sampleId('a')).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/);
  });
});
