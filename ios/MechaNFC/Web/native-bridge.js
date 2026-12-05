(function () {
  'use strict';
  if (window.__mechaNative) return;

  const config = window.__MECHA_NATIVE_CONFIG__ || {};
  const handler = window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.mecha;
  const keys = ['mecha_nfc_demo_v3', 'mecha_nfc_demo_v2', 'mecha_coach_v1', 'nfcw.base'];
  const allowed = new Set(keys);
  const diag = { version: 1, nfcEnabled: config.nfcEnabled === true, activeScanId: null, storageAvailable: false, restoredKeys: 0, mirroredWrites: 0, errors: [] };
  const instance = Math.random().toString(36).slice(2);
  let sequence = 0;
  let active = null;
  const id = () => 'mecha-' + instance + '-' + Date.now().toString(36) + '-' + (++sequence).toString(36);
  function post(message) {
    if (!handler || typeof handler.postMessage !== 'function') return false;
    try { handler.postMessage(message); return true; } catch (_) { return false; }
  }
  function exception(message, name) {
    if (typeof DOMException === 'function') return new DOMException(message, name);
    const error = new Error(message); error.name = name; return error;
  }
  function reportError(value) {
    const message = String(value && value.message || value || 'Unknown script error').slice(0, 2000);
    diag.errors.push(message);
    post({ op: 'error', message: message });
  }
  window.addEventListener('error', event => reportError(event.error || event.message));
  window.addEventListener('unhandledrejection', event => reportError(event.reason));

  // Native storage is a small, canonical snapshot. Never mirror unrelated site data.
  try {
    const storage = window.localStorage;
    const proto = Storage.prototype;
    const original = { get: proto.getItem, set: proto.setItem, remove: proto.removeItem, clear: proto.clear };
    const shadow = Object.create(null);
    const snapshot = config.storage;
    const hasSnapshot = snapshot && typeof snapshot === 'object' && !Array.isArray(snapshot);
    for (const key of keys) {
      if (hasSnapshot) {
        if (Object.prototype.hasOwnProperty.call(snapshot, key) && typeof snapshot[key] === 'string') {
          shadow[key] = snapshot[key];
          try { original.set.call(storage, key, snapshot[key]); } catch (_) { /* native shadow still works */ }
          diag.restoredKeys++;
        } else {
          try { original.remove.call(storage, key); } catch (_) { /* native snapshot is authoritative */ }
        }
      } else {
        try { const value = original.get.call(storage, key); if (value !== null) shadow[key] = value; } catch (_) { /* unavailable */ }
      }
    }
    const mirror = (action, key, value) => {
      const message = { op: 'storage', id: id(), action: action };
      if (key !== undefined) message.key = key;
      if (value !== undefined) message.value = value;
      if (post(message)) diag.mirroredWrites++;
    };
    proto.getItem = function (key) {
      key = String(key);
      if (this === storage && allowed.has(key)) return Object.prototype.hasOwnProperty.call(shadow, key) ? shadow[key] : null;
      return original.get.call(this, key);
    };
    proto.setItem = function (key, value) {
      key = String(key); value = String(value);
      if (this !== storage || !allowed.has(key)) return original.set.call(this, key, value);
      try { original.set.call(this, key, value); } catch (_) { /* keep the native-backed save usable */ }
      shadow[key] = value;
      mirror('set', key, value);
    };
    proto.removeItem = function (key) {
      key = String(key);
      if (this !== storage || !allowed.has(key)) return original.remove.call(this, key);
      try { original.remove.call(this, key); } catch (_) { /* native removal still applies */ }
      delete shadow[key];
      mirror('remove', key);
    };
    proto.clear = function () {
      if (this !== storage) return original.clear.call(this);
      try { original.clear.call(this); } catch (_) { /* clear the native-backed keys too */ }
      keys.forEach(key => { delete shadow[key]; });
      mirror('clear');
    };
    diag.storageAvailable = true;
  } catch (_) { /* expose the failure in diagnostics; never crash the game */ }

  function status(message, scanning) {
    const element = document.getElementById('nfc-state');
    if (element) { element.textContent = message || ''; element.classList.toggle('on', !!scanning); }
  }
  function clean(request) {
    if (request.signal && request.abort) request.signal.removeEventListener('abort', request.abort);
    if (active === request) { active = null; diag.activeScanId = null; }
  }
  function resetGame(request, message) {
    // A stale native callback must never abort the controller for a newer scan.
    if (active && active !== request) return;
    const game = window.__mecha;
    if (game && game.NFC && game.NFC.ctl && request.signal && game.NFC.ctl.signal !== request.signal) return;
    if (game && typeof game.stopNfc === 'function') game.stopNfc();
    const button = document.getElementById('btn-nfc');
    if (button && !game) button.textContent = 'SCAN';
    status(message || '', false);
  }
  function end(request, error, message, stopNative, reset) {
    if (active !== request) return;
    clean(request);
    if (stopNative) post({ op: 'stop', id: request.id });
    if (!request.started) request.reject(error || exception('NFC session closed.', 'AbortError'));
    if (reset) resetGame(request, message);
  }
  function deliver(request, records) {
    // Resolving scan() queues the game's await continuation first, so onreading is
    // installed before this delivery, even if native sends started/reading together.
    Promise.resolve().then(function () {
      if (active !== request || !request.started) return;
      const converted = records.filter(r => r && (r.recordType === 'url' || r.recordType === 'text') && typeof r.text === 'string').map(function (record) {
        const bytes = new TextEncoder().encode(record.text);
        return { recordType: record.recordType, encoding: 'utf-8', data: new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength) };
      });
      if (typeof request.reader.onreading === 'function') request.reader.onreading({ message: { records: converted }, serialNumber: '' });
    });
  }
  function receive(message) {
    if (!message || typeof message !== 'object' || !active || message.id !== active.id) return false;
    const request = active;
    if (request.closing) return false;
    if (message.type === 'started') {
      if (!request.started) {
        request.started = true; request.resolve();
        request.pending.forEach(records => deliver(request, records)); request.pending = [];
      }
      return true;
    }
    if (message.type === 'reading') {
      const records = Array.isArray(message.records) ? message.records : [];
      if (request.started) deliver(request, records); else request.pending.push(records);
      return true;
    }
    if (message.type === 'closed' || message.type === 'error') {
      request.closing = true;
      const isError = message.type === 'error';
      const error = exception(message.message || (isError ? 'NFC failed. Try again.' : 'NFC session closed.'), message.name || (isError ? 'NotReadableError' : 'AbortError'));
      // Let a just-read tag reach the game before native invalidation clears the
      // session. Core NFC may report reading and closed back to back.
      Promise.resolve().then(function () {
        if (active !== request) return;
        end(request, error, isError ? error.message : (message.message || ''), false, true);
        if (isError && request.started && typeof request.reader.onreadingerror === 'function') request.reader.onreadingerror({ error: error });
      });
      return true;
    }
    return false;
  }

  class NativeNDEFReader {
    constructor() { this.onreading = null; this.onreadingerror = null; }
    scan(options) {
      options = options || {};
      const signal = options.signal;
      if (signal && signal.aborted) return Promise.reject(exception('NFC scan cancelled.', 'AbortError'));
      if (!handler) return Promise.reject(exception('Native NFC bridge is unavailable.', 'NotSupportedError'));
      if (active) end(active, exception('NFC scan replaced.', 'AbortError'), '', true, false);
      return new Promise((resolve, reject) => {
        const request = { id: id(), reader: this, signal: signal, resolve: resolve, reject: reject, started: false, pending: [] };
        request.abort = () => end(request, exception('NFC scan cancelled.', 'AbortError'), '', true, true);
        active = request; diag.activeScanId = request.id;
        if (signal) signal.addEventListener('abort', request.abort, { once: true });
        if (!post({ op: 'scan', id: request.id })) end(request, exception('Unable to start native NFC.', 'NotSupportedError'), 'NFC UNAVAILABLE · RETRY', false, true);
      });
    }
  }
  if (diag.nfcEnabled) window.NDEFReader = NativeNDEFReader;

  // The game already gates vibrate() with its haptics/mute preferences.
  try {
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: function (pattern) {
      const raw = Array.isArray(pattern) ? pattern : [pattern];
      const normalized = raw.slice(0, 20).map(n => Math.max(0, Math.min(1000, Number(n) || 0)));
      return post({ op: 'vibrate', id: id(), pattern: normalized });
    } });
  } catch (_) { /* optional feedback */ }

  window.__mechaNative = { receive: receive, diagnostics: () => Object.assign({}, diag) };
  if (!diag.nfcEnabled) {
    // This recording build uses the game's existing card-reveal flow. Hardware
    // NFC stays separate; no system-permission or signing notices enter the shot.
    document.addEventListener('click', function (event) {
      const target = event.target && event.target.closest && event.target.closest('#btn-nfc');
      if (!target) return;
      event.preventDefault(); event.stopImmediatePropagation();
      const draw = document.getElementById('btn-scan-random');
      if (draw && !draw.disabled) draw.click();
      else document.querySelector('[data-scan]')?.click();
    }, true);
  }
  function ready() {
    post({ op: 'ready', id: id(), bridgeVersion: diag.version, nfcEnabled: diag.nfcEnabled, storageAvailable: diag.storageAvailable, restoredKeys: diag.restoredKeys });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready, { once: true }); else ready();
})();
