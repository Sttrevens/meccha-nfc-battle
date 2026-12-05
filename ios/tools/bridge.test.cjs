'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const bridge = fs.readFileSync(path.join(__dirname, '../MechaNFC/Web/native-bridge.js'), 'utf8');

function harness(config = { nfcEnabled: true, storage: {} }, initial = {}) {
  const messages = [];
  const listeners = {};
  const state = { textContent: '', classList: { toggle() {} } };
  const button = { textContent: 'SCAN' };
  let demoDraws = 0;
  const drawButton = { disabled: false, click() { demoDraws++; } };
  class Storage {
    constructor(data = {}) { this.data = new Map(Object.entries(data)); }
    getItem(k) { return this.data.has(String(k)) ? this.data.get(String(k)) : null; }
    setItem(k, v) { this.data.set(String(k), String(v)); }
    removeItem(k) { this.data.delete(String(k)); }
    clear() { this.data.clear(); }
  }
  const localStorage = new Storage(initial);
  const sessionStorage = new Storage();
  const document = {
    readyState: 'loading',
    getElementById: id => id === 'nfc-state' ? state : id === 'btn-nfc' ? button : id === 'btn-scan-random' ? drawButton : null,
    querySelector: () => null,
    addEventListener: (type, fn) => (listeners[type] ||= []).push(fn),
  };
  const sandbox = {
    __MECHA_NATIVE_CONFIG__: config,
    webkit: { messageHandlers: { mecha: { postMessage: m => messages.push(JSON.parse(JSON.stringify(m))) } } },
    Storage, localStorage, sessionStorage, document, navigator: {},
    AbortController, DOMException, TextEncoder, TextDecoder, DataView, Set, Promise, Date, Error,
    addEventListener: (type, fn) => (listeners[type] ||= []).push(fn),
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(bridge, sandbox, { filename: 'native-bridge.js' });
  const api = sandbox.__mechaNative;
  let resets = 0;
  const game = sandbox.__mecha = { NFC: { ctl: null, active: false }, stopNfc() {
    resets++;
    if (game.NFC.ctl) game.NFC.ctl.abort();
    game.NFC.ctl = null; game.NFC.active = false; button.textContent = 'SCAN';
  } };
  return { sandbox, api, game, messages, localStorage, sessionStorage, state, button, listeners, resets: () => resets, demoDraws: () => demoDraws };
}
const flush = async () => { await Promise.resolve(); await Promise.resolve(); };
function start(h) {
  const reader = new h.sandbox.NDEFReader();
  const ctl = new AbortController();
  h.game.NFC.ctl = ctl;
  const promise = reader.scan({ signal: ctl.signal });
  return { reader, ctl, promise, id: h.messages.filter(m => m.op === 'scan').at(-1).id };
}

(async function () {
  {
    const h = harness();
    const scan = start(h);
    let began = false;
    const texts = [];
    scan.promise.then(() => { began = true; h.game.NFC.active = true; scan.reader.onreading = event => event.message.records.forEach(record => texts.push([record.recordType, new TextDecoder().decode(record.data)])); });
    assert.equal(began, false, 'scan must wait for native started');
    h.api.receive({ id: scan.id, type: 'started' });
    h.api.receive({ id: scan.id, type: 'reading', records: [{ recordType: 'url', text: 'https://game.example/?card=w3,h2' }, { recordType: 'text', text: 'mecha:w4;h3 卡' }] });
    await flush();
    assert.equal(began, true);
    assert.deepEqual(texts, [['url', 'https://game.example/?card=w3,h2'], ['text', 'mecha:w4;h3 卡']]);
    h.api.receive({ id: scan.id, type: 'closed' });
    await flush();
    assert.equal(h.game.NFC.active, false);
    assert.equal(h.game.NFC.ctl, null);
    assert.equal(h.api.diagnostics().activeScanId, null);
    assert.equal(h.messages.filter(m => m.op === 'stop').length, 0, 'native close must not start another cancellation');
  }
  {
    const h = harness();
    const scan = start(h);
    const rejection = assert.rejects(scan.promise, e => e.name === 'AbortError');
    scan.ctl.abort();
    await rejection;
    assert.equal(h.messages.at(-1).op, 'stop');
    assert.equal(h.messages.at(-1).id, scan.id);
    assert.equal(h.game.NFC.ctl, null);
    assert.equal(h.api.receive({ id: scan.id, type: 'started' }), false, 'cancelled response is stale');
  }
  {
    const h = harness();
    const old = start(h);
    const oldRejected = assert.rejects(old.promise, e => e.name === 'AbortError');
    const current = start(h);
    await oldRejected;
    assert.notEqual(current.id, old.id);
    assert.equal(h.api.receive({ id: old.id, type: 'error', message: 'Old error' }), false);
    assert.equal(h.api.receive({ id: old.id, type: 'closed' }), false);
    old.ctl.abort();
    assert.equal(current.ctl.signal.aborted, false);
    h.api.receive({ id: current.id, type: 'started' });
    await current.promise;
    assert.equal(h.api.diagnostics().activeScanId, current.id);
    assert.equal(h.resets(), 0, 'old session must not reset the newer scan');
    h.api.receive({ id: current.id, type: 'error', name: 'NotReadableError', message: 'NFC permission is missing.' });
    await flush();
    assert.equal(h.game.NFC.ctl, null);
    assert.equal(h.state.textContent, 'NFC permission is missing.');
  }
  {
    const h = harness();
    const scan = start(h);
    const failure = assert.rejects(scan.promise, e => e.name === 'NotAllowedError' && e.message === 'NFC entitlement missing.');
    h.api.receive({ id: scan.id, type: 'error', name: 'NotAllowedError', message: 'NFC entitlement missing.' });
    assert.equal(h.api.receive({ id: scan.id, type: 'started' }), false, 'terminal failure cannot become a successful start');
    await failure;
    assert.equal(h.game.NFC.ctl, null);
    assert.equal(h.state.textContent, 'NFC entitlement missing.');
    const again = start(h);
    h.api.receive({ id: again.id, type: 'started' });
    await again.promise;
    again.ctl.abort();
    assert.equal(h.game.NFC.active, false);
  }
  {
    const h = harness();
    const scan = start(h);
    const texts = [];
    h.api.receive({ id: scan.id, type: 'reading', records: [{ recordType: 'text', text: 'mecha:w5' }] });
    scan.promise.then(() => { scan.reader.onreading = event => texts.push(new TextDecoder().decode(event.message.records[0].data)); });
    h.api.receive({ id: scan.id, type: 'started' });
    h.api.receive({ id: scan.id, type: 'closed' });
    await flush();
    assert.deepEqual(texts, ['mecha:w5'], 'early reading must wait for scan continuation');
    assert.equal(h.api.diagnostics().activeScanId, null, 'back-to-back reading/closed keeps the card and closes');
    scan.ctl.abort();
  }
  {
    const h = harness({ nfcEnabled: true, storage: { mecha_nfc_demo_v3: '{"owned":["w3"]}', mecha_coach_v1: '1', unrelated: 'never restore' } }, { mecha_nfc_demo_v2: 'stale', unrelated: 'keep' });
    assert.equal(h.localStorage.getItem('mecha_nfc_demo_v3'), '{"owned":["w3"]}');
    assert.equal(h.localStorage.getItem('mecha_coach_v1'), '1');
    assert.equal(h.localStorage.getItem('mecha_nfc_demo_v2'), null, 'removed native keys cannot resurrect');
    assert.equal(h.localStorage.getItem('unrelated'), 'keep');
    assert.equal(h.messages.length, 0, 'restore must not produce echo writes');
    h.localStorage.setItem('mecha_nfc_demo_v3', '{"owned":["w3","h2"]}');
    assert.deepEqual(h.messages.at(-1), { op: 'storage', id: h.messages.at(-1).id, action: 'set', key: 'mecha_nfc_demo_v3', value: '{"owned":["w3","h2"]}' });
    const mirrored = h.messages.length;
    h.localStorage.setItem('unrelated', 'private');
    h.localStorage.setItem('nfcw.probe', '1');
    h.sessionStorage.setItem('mecha_nfc_demo_v3', 'session-only');
    assert.equal(h.messages.length, mirrored, 'unrelated, probe and session storage are excluded');
    h.localStorage.removeItem('mecha_coach_v1');
    assert.equal(h.localStorage.getItem('mecha_coach_v1'), null);
    assert.equal(h.messages.at(-1).action, 'remove');
    h.localStorage.clear();
    assert.equal(h.localStorage.getItem('mecha_nfc_demo_v3'), null);
    assert.equal(h.messages.at(-1).action, 'clear');
    assert.equal(h.api.diagnostics().restoredKeys, 2);
  }
  {
    const h = harness({ nfcEnabled: false, storage: {} });
    assert.equal('NDEFReader' in h.sandbox, false, 'disabled native NFC must never claim support');
    h.listeners.DOMContentLoaded.forEach(fn => fn());
    assert.equal(h.state.textContent, '', 'recording build must not show capability notices');
    assert.equal(h.messages.at(-1).op, 'ready');
    assert.equal(h.messages.at(-1).nfcEnabled, false);
    let intercepted = false;
    h.listeners.click[0]({ target: { closest: () => h.button }, preventDefault() {}, stopImmediatePropagation() { intercepted = true; } });
    assert.equal(intercepted, true);
    assert.equal(h.state.textContent, '');
    assert.equal(h.demoDraws(), 1, 'recording scan uses the existing card-reveal flow');
    assert.equal(h.messages.some(m => m.op === 'scan'), false, 'demo must not start a hardware scan');
    h.sandbox.navigator.vibrate([20, 30, 40]);
    assert.deepEqual(h.messages.at(-1).pattern, [20, 30, 40]);
  }
  console.log('Native bridge: 7 groups passed (NDEF payloads, lifecycle, stale sessions, failures, queued reads, storage, capability truth).');
})().catch(error => { console.error(error); process.exitCode = 1; });
