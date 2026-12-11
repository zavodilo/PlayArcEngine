// The dev server must report the port it REALLY bound. A busy port is retried (+1), and
// server.listen(port, host, cb) queues cb as a 'listening' listener: without removing it on
// retry, every queued callback fires on the successful bind and the first one prints the
// busy port. `run --all` opens exactly that URL, so a wrong port means five tabs on nothing.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import http from 'node:http';
import { after, test } from 'node:test';
import { ROOT } from './browser-scripts.mjs';

const children = [];
const servers = [];

after(() => {
    for (const c of children) { try { c.kill(); } catch { /* already gone */ } }
    for (const s of servers) { try { s.close(); } catch { /* already closed */ } }
});

/** Occupy a port and return it (the blocker is a plain loopback server). */
function blockPort() {
    return new Promise((resolve) => {
        const s = http.createServer((req, res) => { res.writeHead(200); res.end('busy'); });
        s.listen(0, '127.0.0.1', () => { servers.push(s); resolve(s.address().port); });
    });
}

/** Start the dev server on a port and collect its stdout until it prints a URL. */
function startDev(port, extraArgs = []) {
    return new Promise((resolve, reject) => {
        const child = spawn(process.execPath, ['tools/dev-server.mjs', '--port=' + port, '--no-open', ...extraArgs],
            { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
        children.push(child);
        let out = '';
        const timer = setTimeout(() => reject(new Error('dev server printed no URL:\n' + out)), 15000);
        child.stdout.on('data', (d) => {
            out += String(d);
            const m = out.match(/http:\/\/(?:localhost|127\.0\.0\.1):(\d+)\/\S*/);
            if (m) { clearTimeout(timer); resolve({ child, url: m[0], port: Number(m[1]), out }); }
        });
        child.stderr.on('data', (d) => { out += String(d); });
        child.on('exit', (code) => { clearTimeout(timer); reject(new Error('dev server exited ' + code + ':\n' + out)); });
    });
}

test('dev-server: занятый порт — в URL тот порт, на котором сервер действительно слушает', async () => {
    const busy = await blockPort();
    const started = await startDev(busy);
    assert.notEqual(started.port, busy, 'сервер должен уйти с занятого порта');
    assert.match(started.out, new RegExp('порт ' + busy + ' занят'));
    // the printed URL is the served one: it answers with the game page
    const r = await fetch(started.url);
    assert.equal(r.status, 200);
    const html = await r.text();
    assert.match(html, /<canvas id="world3d"/);
    assert.match(html, /js\/presentation\/Variants\.js/);
    // and the busy port is still the blocker, not the game
    const busyRes = await fetch(`http://127.0.0.1:${busy}/`);
    assert.equal(await busyRes.text(), 'busy');
});

test('dev-server: --variant попадает в URL, который печатается и открывается', async () => {
    const busy = await blockPort();
    const started = await startDev(busy, ['--variant=arcengine-sample-2d', '--project=arcengine-sample']);
    assert.notEqual(started.port, busy);
    assert.match(started.url, /variant=arcengine-sample-2d/);
    assert.match(started.url, /project=arcengine-sample/);
    const r = await fetch(started.url);
    assert.equal(r.status, 200);
});

test('dev-server: свободный порт — URL без изменений', async () => {
    const free = await blockPort();
    // release it, then ask for exactly that port
    await new Promise((resolve) => { const s = servers.pop(); s.close(resolve); });
    const started = await startDev(free);
    assert.equal(started.port, free);
    const r = await fetch(started.url);
    assert.equal(r.status, 200);
});
