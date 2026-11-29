/* TELL ME HOW core — DOM-free game state machine. Shared by the browser UI and the Node test harness. */
(function (root) {
  'use strict';

  // Button layout (indices):        0
  //                               1   2
  //                             3   4   5
  const ADJ = [[1, 2], [0, 2, 3, 4], [0, 1, 4, 5], [1, 4], [1, 2, 3, 5], [2, 4]];
  const ROW = [0, 1, 1, 2, 2, 2];
  const ROWS = [[0], [1, 2], [3, 4, 5]];
  const MIRROR = [0, 2, 1, 5, 4, 3];
  const RING = [0, 2, 5, 4, 3, 1]; // clockwise around the edge
  const COL = [1, 0, 2, 0, 1, 2]; // 0 = left, 1 = centre, 2 = right
  const COLS = [[1, 3], [0, 4], [2, 5]];

  function mulberry(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  class Game {
    constructor(hooks) {
      this.h = hooks || {};
      this.sense = {
        mic: { active: false, vol: 0, pitch: 0 },
        cam: null, lean: 0, dark: false, online: true, zoom: 1, tabs: 1,
        hidden: false, portrait: false, w: 1000, h: 800,
        touch: false, tabIndex: 0, fullscreen: false, fsCapable: true, angle: 0,
      };
      this.held = new Set();
      this.hover = null;
      this.level = null;
      this.lit = [0, 0, 0, 0, 0, 0];
      this.col = [null, null, null, null, null, null];
      this.freqs = null;
    }

    load(level, seed) {
      this.clearTimers();
      this.level = level;
      this.lit = [0, 0, 0, 0, 0, 0];
      this.col = [null, null, null, null, null, null];
      this.ring = [null, null, null, null, null, null];
      this.freqs = null;
      this.s = {};
      this.t = 0;
      this.won = false;
      this.stage = null;
      this.held.clear();
      this.rand = mulberry(seed != null ? seed : (Date.now() & 0xffffffff));
      if (this.h.clear) this.h.clear();
      if (level.setup) level.setup(this);
      this.dirty();
    }

    // ---- lights
    set(i, v) {
      if (v === undefined) v = 1;
      v = Math.max(0, Math.min(1, v));
      const old = this.lit[i];
      this.lit[i] = v;
      if (old < 1 && v >= 1 && this.h.sound) this.h.sound('on', i);
      this.dirty();
    }
    on(i) { this.set(i, 1); }
    off(i) { this.set(i, 0); }
    isOn(i) { return this.lit[i] >= 1; }
    toggle(i) { this.set(i, this.isOn(i) ? 0 : 1); }
    count() { return this.lit.filter((v) => v >= 1).length; }
    allOn() { return this.lit.every((v) => v >= 1); }
    all(v) { for (let i = 0; i < 6; i++) this.set(i, v ? 1 : 0); }
    setAll(arr) { arr.forEach((v, i) => this.set(i, v ? 1 : 0)); }
    setCount(n) { for (let i = 0; i < 6; i++) this.set(i, i < n ? 1 : 0); }
    next() { for (let i = 0; i < 6; i++) if (!this.isOn(i)) return i; return -1; }
    lightNext(n) { for (let k = 0; k < (n || 1); k++) { const i = this.next(); if (i >= 0) this.on(i); } }
    color(i, c) { this.col[i] = c; this.dirty(); }
    ringColor(i, c) { this.ring[i] = c; this.dirty(); }
    dirty() { if (this.h.render) this.h.render(); }

    // ---- feedback
    fail(msg) { if (this.h.sound) this.h.sound('fail'); if (this.h.shake) this.h.shake(); if (msg) this.say(msg); }
    say(text, opts) { if (this.h.say) this.h.say(text, opts || {}); }
    ghost(text) { if (this.h.ghost) this.h.ghost(text); }
    title(text) { if (this.h.title) this.h.title(text); }
    extra(kind, on, arg) { if (this.h.extra) this.h.extra(kind, on !== false, arg); }
    log(msg) { if (this.h.log) this.h.log(msg); }
    flash(i, ms) { if (this.h.flash) this.h.flash(i, ms || 350); if (this.h.sound) this.h.sound('tone', i, ms || 350); }
    flashSilent(i, ms) { if (this.h.flash) this.h.flash(i, ms || 350); }
    tone(i, ms) { if (this.h.sound) this.h.sound('tone', i, ms || 300); }
    beep(freq, ms, vol) { if (this.h.sound) this.h.sound('beep', freq, ms || 120, vol); }
    broadcast(msg) { if (this.h.broadcast) this.h.broadcast(msg); }
    // browser-chrome and device hooks (no-ops in tests)
    favicon(spec) { if (this.h.favicon) this.h.favicon(spec); }
    setHash(text) { if (this.h.setHash) this.h.setHash(text); }
    disable(i, on) { if (this.h.disable) this.h.disable(i, on !== false); }
    tooltip(i, text) { if (this.h.tooltip) this.h.tooltip(i, text); }
    pulse(ms) { if (this.h.pulse) this.h.pulse(ms || 90); }
    now() { return new Date(this.h.now ? this.h.now() : Date.now()); }
    clearUI() { if (this.h.clear) this.h.clear(); }

    // ---- timers (game time, deterministic)
    after(ms, fn) { const id = ++Game._tid; this.timers.push({ id, at: this.t + ms, fn }); return id; }
    every(ms, fn) { const id = ++Game._tid; this.timers.push({ id, at: this.t + ms, fn, every: ms }); return id; }
    cancel(id) { this.timers = (this.timers || []).filter((x) => x.id !== id); }
    clearTimers() { this.timers = []; }

    // ---- events
    emit(type, d) {
      if (!this.level) return;
      d = d || {};
      if (type === 'down') this.held.add(d.i);
      if (type === 'up') this.held.delete(d.i);
      if (type === 'key' && /^[1-6]$/.test(d.key || '') && !d.repeat) this.held.add(+d.key - 1);
      if (type === 'keyup' && /^[1-6]$/.test(d.key || '')) this.held.delete(+d.key - 1);
      if (type === 'hover') this.hover = d.i;
      if (type === 'unhover' && this.hover === d.i) this.hover = null;
      if (this.won) return;
      const on = this.level.on || {};
      let r;
      if (on[type]) r = on[type](this, d);
      this.check();
      return r;
    }

    tick(dt) {
      if (!this.level) return;
      this.t += dt;
      if (this.won) return;
      const due = this.timers.filter((x) => x.at <= this.t);
      for (const x of due) {
        if (!this.timers.includes(x)) continue;
        if (x.every) x.at += x.every; else this.timers.splice(this.timers.indexOf(x), 1);
        x.fn(this);
        if (this.won) return;
      }
      const on = this.level.on || {};
      if (on.tick) on.tick(this, { dt });
      this.check();
    }

    check() {
      if (this.won || !this.level) return;
      const ok = this.level.win ? this.level.win(this) : this.allOn();
      if (ok) {
        this.won = true;
        this.clearTimers();
        this.lit = [1, 1, 1, 1, 1, 1];
        this.dirty();
        if (this.h.win) this.h.win();
      }
    }
  }
  Game._tid = 0;

  const api = { Game, ADJ, ROW, ROWS, MIRROR, RING, COL, COLS, mulberry };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SixCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
