/* TELL ME HOW mechanics — reusable level bodies. Buttons are indexed 0..5 (players see 1..6). */
(function (root) {
  'use strict';
  const C = typeof module !== 'undefined' && module.exports ? require('./core.js') : root.SixCore;
  const { ADJ, ROW, ROWS, MIRROR, RING, COL, COLS } = C;
  const range6 = [0, 1, 2, 3, 4, 5];
  const M = {};

  // ---------- simple presses
  M.setSelf = () => ({ on: { press(g, d) { g.on(d.i); } } });

  M.toggle = (map, start) => ({
    pure: true,
    setup(g) { if (start) g.setAll(start); },
    on: { press(g, d) { map[d.i].forEach((j) => g.toggle(j)); } },
  });

  M.lightsOut = (start) => M.toggle(range6.map((i) => [i, ...ADJ[i]]), start);

  M.neighboursSet = () => ({ on: { press(g, d) { ADJ[d.i].forEach((j) => g.on(j)); } } });

  M.order = (seq) => ({
    pure: true,
    setup(g) { g.s.k = 0; },
    on: {
      press(g, d) {
        if (d.i === seq[g.s.k]) { g.on(d.i); g.s.k++; }
        else { g.fail(); g.all(0); g.s.k = 0; }
      },
    },
  });

  M.taps = (needFn) => ({
    setup(g) { g.s.c = [0, 0, 0, 0, 0, 0]; },
    on: {
      press(g, d) {
        const need = needFn(d.i);
        g.s.c[d.i]++;
        if (g.s.c[d.i] > need) { g.s.c[d.i] = 0; g.set(d.i, 0); g.fail(); return; }
        g.set(d.i, g.s.c[d.i] / need);
      },
    },
  });

  M.hold = (ms) => ({
    setup(g) { g.s.v = [0, 0, 0, 0, 0, 0]; },
    on: {
      tick(g, d) {
        for (let i = 0; i < 6; i++) {
          if (g.isOn(i)) continue;
          if (g.held.has(i)) g.s.v[i] = Math.min(1, g.s.v[i] + d.dt / ms);
          else g.s.v[i] = Math.max(0, g.s.v[i] - d.dt / 300);
          g.set(i, g.s.v[i]);
        }
      },
    },
  });

  M.dbl = () => ({ on: { dbl(g, d) { g.on(d.i); } } });

  M.hover = () => ({ on: { hover(g, d) { g.on(d.i); }, press(g, d) { g.off(d.i); } } });

  M.fade = (ms) => ({
    setup(g) { g.s.w = [0, 0, 0, 0, 0, 0]; },
    on: {
      press(g, d) { g.on(d.i); g.s.w[d.i] = g.t; },
      tick(g) { for (let i = 0; i < 6; i++) if (g.isOn(i) && g.t - g.s.w[i] > ms) g.off(i); },
    },
  });

  M.contagion = () => ({
    pure: true,
    setup(g) { g.on(0); },
    on: { press(g, d) { if (ADJ[d.i].some((j) => g.isOn(j))) g.on(d.i); else g.fail(); } },
  });

  M.support = (sup) => ({
    pure: true,
    on: {
      press(g, d) {
        if ((sup[d.i] || []).every((j) => g.isOn(j))) g.on(d.i);
        else { g.fail(); g.all(0); }
      },
    },
  });

  M.keys = (map) => ({
    on: {
      key(g, d) { const i = map.indexOf((d.key || '').toLowerCase()); if (i >= 0) g.on(i); },
      press(g, d) { g.flashSilent(d.i, 120); },
    },
  });

  M.rclick = () => ({ on: { rclick(g, d) { g.on(d.i); }, press(g) { g.all(0); } } });

  M.wheel = () => ({
    setup(g) { g.s.v = [0, 0, 0, 0, 0, 0]; },
    on: {
      wheel(g, d) {
        if (d.i == null || g.isOn(d.i)) return;
        g.s.v[d.i] = Math.min(1, g.s.v[d.i] + Math.min(Math.abs(d.dy), 120) / 700);
        if (g.s.v[d.i] > 0.97) g.s.v[d.i] = 1;
        g.set(d.i, g.s.v[d.i]);
      },
    },
  });

  M.patience = (per) => {
    const reset = (g) => { g.s.idle = 0; g.all(0); };
    return {
      setup(g) { g.s.idle = 0; },
      on: {
        tick(g, d) { g.s.idle += d.dt; g.setCount(Math.floor(g.s.idle / per)); },
        press: reset, down: reset, key: reset, wheel: reset, rclick: reset,
        move(g, d) { if (d.d > 3) reset(g); },
      },
    };
  };

  // Simon-style memory. opts: len, reverse, mirror, soundOnly, silent (flash w/o tone), gap
  M.simon = (opts) => {
    const o = Object.assign({ len: 5, gap: 650 }, opts);
    const show = (g) => {
      g.s.phase = 'show'; g.s.k = 0; g.setCount(0);
      g.s.seq.forEach((b, n) => g.after(900 + n * o.gap, () => {
        if (o.soundOnly) g.tone(b, o.gap * 0.6);
        else if (o.groups) o.groups[b].forEach((x) => g.flash(x, o.gap * 0.6));
        else g.flash(b, o.gap * 0.6);
      }));
      g.after(900 + g.s.seq.length * o.gap, () => { g.s.phase = 'input'; });
    };
    const expected = (g) => {
      let seq = g.s.seq.slice();
      if (o.reverse) seq.reverse();
      if (o.mirror) seq = seq.map((b) => MIRROR[b]);
      return seq;
    };
    const answer = (g, b) => {
      if (g.s.phase !== 'input') return;
      if (b === expected(g)[g.s.k]) {
        g.s.k++;
        if (!o.soundOnly && !o.groups && b >= 0) g.tone(b, 150);
        g.setCount(g.s.k >= o.len ? 6 : Math.floor((g.s.k * 6) / o.len));
      } else { g.fail(); show(g); }
    };
    return {
      uses: o.uses,
      setup(g) {
        const n = o.groups ? o.groups.length : 6;
        g.s.seq = [];
        for (let k = 0; k < o.len; k++) {
          let b; do { b = Math.floor(g.rand() * n); } while (n > 2 && k > 0 && b === g.s.seq[k - 1]);
          g.s.seq.push(b);
        }
        if (o.soundOnly) g.freqs = null;
        show(g);
      },
      on: { press(g, d) { if (!o.groups) answer(g, d.i); } },
      answer,
      expected,
    };
  };

  M.typeWord = (word, setupFn) => ({
    setup(g) { g.s.k = 0; if (setupFn) setupFn(g); },
    on: {
      key(g, d) {
        const k = (d.key || '').toLowerCase();
        if (k.length !== 1) return;
        if (k === word[g.s.k]) g.s.k++;
        else g.s.k = k === word[0] ? 1 : 0;
        g.setCount(g.s.k >= word.length ? 6 : Math.floor((g.s.k * 6) / word.length));
      },
    },
  });

  M.comeBack = () => ({ on: { show(g) { g.lightNext(2); } } });

  M.turn = () => ({
    setup(g) { g.s.p = g.sense.portrait; },
    on: { resize(g, d) { if (d.portrait !== g.s.p) { g.s.p = d.portrait; g.lightNext(2); } } },
  });

  M.shift = () => ({
    on: { press(g, d) { if (d.shift || d.ms > 600) g.on(d.i); else g.all(0); } },
  });

  M.carousel = () => ({
    pure: true,
    on: {
      press(g, d) {
        if (d.i === 0) { g.toggle(0); return; }
        const old = g.lit.map((v) => (v >= 1 ? 1 : 0));
        for (let k = 0; k < 6; k++) g.set(RING[(k + 1) % 6], old[RING[k]]);
      },
    },
  });

  M.bridges = () => ({
    on: {
      drag(g, d) { if (d.to != null) { g.on(d.from); g.on(d.to); } },
      press(g, d) { g.flashSilent(d.i, 120); },
    },
  });

  // The address bar: six blanks under the pyramid fill in as letters are added after a # in the URL
  M.hashLen = () => {
    const show = (g, txt) => { const t = txt.slice(0, 6); g.say('#' + t + '_'.repeat(6 - t.length), { faint: !t }); };
    return {
      setup(g) { show(g, ''); },
      on: { hash(g, d) { const t = (d.hash || '').replace(/[^a-z0-9]/gi, ''); show(g, t); g.setCount(Math.min(6, t.length)); } },
    };
  };

  M.theme = () => ({ on: { theme(g) { g.lightNext(3); } } });

  M.restless = () => ({
    setup(g) { g.s.dist = 0; g.s.last = 0; },
    on: {
      move(g, d) { g.s.dist += d.d; g.s.last = g.t; },
      tick(g, d) {
        if (g.t - g.s.last > 1200) g.s.dist = Math.max(0, g.s.dist - d.dt * 2);
        g.setCount(Math.min(6, Math.floor(g.s.dist / 1500)));
      },
    },
  });

  M.rooms = () => ({
    on: {
      move(g, d) {
        const c = Math.min(2, Math.floor(d.nx * 3));
        const map = d.ny < 0.5 ? [1, 0, 2] : [3, 4, 5];
        g.on(map[c]);
      },
    },
  });

  M.copyWord = (word) => ({
    setup(g) { g.say(word, { faint: true }); },
    on: { copy(g, d) { if ((d.text || '').toLowerCase().includes(word)) g.all(1); else g.fail(); } },
  });

  M.paste = () => ({ on: { paste(g, d) { g.setCount(Math.min(6, (d.text || '').trim().length)); } } });

  M.offline = () => ({ on: { offline(g) { g.all(1); }, online(g) { g.all(0); } } });

  M.zoom = () => ({
    setup(g) { g.s.z0 = g.sense.zoom; },
    on: {
      zoom(g, d) { g.setCount(Math.max(0, Math.min(6, Math.floor(((d.z / g.s.z0) - 1) * 12 + 0.001)))); },
    },
  });

  M.clockwork = () => ({
    on: {
      press(g, d) {
        if (g.now().getSeconds() % 6 === d.i) g.on(d.i);
        else { g.off(d.i); g.fail(); }
      },
    },
  });

  M.tabOrder = () => ({
    on: {
      focusbtn(g, d) { if (d.keyboard) g.on(d.i); },
      press(g, d) { if (!d.keyboard) g.flashSilent(d.i, 120); },
    },
  });

  const KONAMI = ['up', 'up', 'down', 'down', 'left', 'right', 'left', 'right', 'b', 'a'];
  const dirKey = (k) => ({ arrowup: 'up', arrowdown: 'down', arrowleft: 'left', arrowright: 'right', u: 'up', d: 'down', l: 'left', r: 'right' }[k] || k);
  M.konami = () => ({
    setup(g) { g.s.k = 0; },
    on: {
      key(g, d) {
        const k = dirKey((d.key || '').toLowerCase());
        if (k === KONAMI[g.s.k]) g.s.k++;
        else g.s.k = k === 'up' ? 1 : 0;
        g.setCount(g.s.k >= 10 ? 6 : Math.floor((g.s.k * 6) / 10));
      },
    },
  });

  M.withSetup = (body, fn) => Object.assign({}, body, {
    setup(g) { if (body.setup) body.setup(g); fn(g); },
  });

  M.tabs = () => ({
    setup(g) { g.setCount(Math.min(6, 2 * Math.max(1, g.sense.tabs))); },
    on: { tabs(g, d) { g.setCount(Math.min(6, 2 * Math.max(1, d.n))); } },
  });

  M.print = () => ({ on: { print(g) { g.all(1); } } });

  M.console = (cmd, clue) => ({
    setup(g) { g.log(clue); },
    on: { cmd(g, d) { if (d.name === cmd) g.all(1); else g.log('tellme: "' + d.name + '" means nothing to me.'); } },
  });

  M.selectAll = () => ({ on: { select(g, d) { if (d.ratio > 0.8) g.all(1); } } });

  // ---------- sensors
  M.clap = () => ({ uses: ['mic'], on: { clap(g) { g.lightNext(1); } } });

  M.hush = (ms) => ({
    uses: ['mic'],
    setup(g) { g.s.q = 0; },
    on: {
      tick(g, d) {
        if (!g.sense.mic.active) return;
        if (g.sense.mic.vol < 0.03) g.s.q += d.dt; else g.s.q = 0;
        g.setCount(Math.floor((g.s.q / ms) * 6));
      },
    },
  });

  const band = (p) => (p < 260 ? 2 : p < 520 ? 1 : 0); // row index: 2 = bottom (low), 0 = top (high)
  M.sing = () => ({
    uses: ['mic'],
    setup(g) { g.s.b = [0, 0, 0]; },
    on: {
      tick(g, d) {
        const m = g.sense.mic;
        if (!m.active || !m.pitch || m.vol < 0.02) return;
        const r = band(m.pitch);
        g.s.b[r] += d.dt;
        if (g.s.b[r] >= 700) ROWS[r].forEach((i) => g.on(i));
      },
    },
  });

  M.blindfold = (ms) => ({
    uses: ['cam'],
    setup(g) { g.s.d = 0; },
    on: {
      tick(g, d) {
        const c = g.sense.cam;
        if (c != null && c < 0.08) g.s.d += d.dt; else g.s.d = Math.max(0, g.s.d - d.dt * 2);
        g.setCount(Math.floor((g.s.d / ms) * 6));
      },
    },
  });

  M.blink = () => ({ uses: ['cam'], on: { uncover(g) { g.lightNext(1); } } });

  const leanZone = (l) => (l < -0.45 ? 0 : l > 0.45 ? 2 : Math.abs(l) < 0.15 ? 1 : -1);
  M.lean = () => ({
    uses: ['motion'],
    setup(g) { g.s.z = [0, 0, 0]; },
    on: {
      tick(g, d) {
        const z = leanZone(g.sense.lean);
        for (let k = 0; k < 3; k++) g.s.z[k] = k === z ? g.s.z[k] + d.dt : 0;
        if (z >= 0 && g.s.z[z] >= 1000) COLS[z].forEach((i) => g.on(i));
      },
    },
  });

  M.shake = () => ({ uses: ['motion'], on: { shake(g) { g.lightNext(1); } } });

  M.seesaw = () => ({
    uses: ['motion'],
    setup(g) { g.s.side = 0; },
    on: {
      tick(g) {
        const l = g.sense.lean;
        const side = l < -0.45 ? -1 : l > 0.45 ? 1 : 0;
        if (side !== 0 && side !== g.s.side) {
          if (g.s.side !== 0) g.lightNext(1);
          g.s.side = side;
        }
      },
    },
  });

  M.bullseye = (r) => ({
    on: {
      press(g, d) {
        const dist = Math.hypot(d.rx || 0, d.ry || 0);
        if (dist <= r) g.on(d.i); else { g.off(d.i); g.flashSilent(d.i, 120); }
      },
    },
  });

  M.whack = () => {
    const pop = (g) => {
      const free = [0, 1, 2, 3, 4, 5].filter((i) => !g.isOn(i) && i !== g.s.target);
      if (!free.length) return;
      g.s.target = free[Math.floor(g.rand() * free.length)];
      g.s.until = g.t + 700;
      g.flash(g.s.target, 650);
    };
    return {
      setup(g) { g.s.target = null; g.s.until = 0; g.after(800, (g) => { pop(g); g.every(1000, pop); }); },
      on: {
        press(g, d) {
          if (d.i === g.s.target && g.t <= g.s.until) { g.on(d.i); g.s.target = null; }
        },
      },
    };
  };

  M.chase = (ms) => {
    const draw = (g) => {
      for (let i = 0; i < 6; i++) {
        if (g.s.lock[i]) g.set(i, 1);
        else g.set(i, RING[g.s.pos] === i ? 0.4 : 0);
      }
    };
    return {
      setup(g) {
        g.s.pos = 0; g.s.lock = [0, 0, 0, 0, 0, 0];
        g.every(ms, (g) => {
          let n = 0;
          do { g.s.pos = (g.s.pos + 1) % 6; n++; } while (g.s.lock[RING[g.s.pos]] && n < 7);
          draw(g);
        });
        draw(g);
      },
      on: {
        press(g, d) {
          if (RING[g.s.pos] === d.i && !g.s.lock[d.i]) g.s.lock[d.i] = 1;
          else { g.fail(); g.s.lock = [0, 0, 0, 0, 0, 0]; }
          draw(g);
        },
      },
    };
  };

  const MORSE = { s: '...', o: '---', l: '.-..', i: '..', g: '--.', h: '....', t: '-', w: '.--', u: '..-', x: '-..-' };
  M.MORSE = MORSE;
  // Morse on any button. Spacing between letters is optional: the whole tap stream is read, and the
  // symbols so far are shown under the pyramid so the player can see what is being heard.
  M.morseKey = (word) => {
    const target = word.split('').map((c) => MORSE[c]).join('');
    const show = (g) => g.say(g.s.all.slice(-14).replace(/\./g, '·').replace(/-/g, '—').split('').join(' ') || ' ', { faint: !g.s.all });
    const progress = (g) => {
      let k = 0;
      for (let n = Math.min(target.length, g.s.all.length); n > 0; n--) if (g.s.all.endsWith(target.slice(0, n))) { k = n; break; }
      g.setCount(k >= target.length ? 6 : Math.floor((k * 6) / target.length));
    };
    return {
      setup(g) { g.s.all = ''; g.s.last = 0; show(g); },
      on: {
        up(g, d) {
          if (g.s.last && g.t - g.s.last > 4000) g.s.all = '';
          g.s.last = g.t;
          g.s.all += d.ms < 200 ? '.' : '-';
          show(g); progress(g);
        },
      },
    };
  };

  M.metronome = (period) => ({
    setup(g) {
      g.s.beat = 0;
      g.every(period, (g) => { g.s.beat = g.t; g.beep(1200, 40, 0.15); });
    },
    on: {
      press(g) {
        const off = Math.min(Math.abs(g.t - g.s.beat), Math.abs(g.s.beat + period - g.t));
        if (off <= 160) g.lightNext(1); else { g.fail(); g.all(0); }
      },
    },
  });

  M.holdExact = (ms, tol) => ({
    on: { up(g, d) { if (Math.abs(d.ms - ms) <= tol) g.all(1); else if (d.ms > 400) g.fail(); } },
  });

  M.slowHands = (lo, hi) => ({
    setup(g) { g.s.last = null; },
    on: {
      press(g) {
        const gap = g.s.last == null ? null : g.t - g.s.last;
        g.s.last = g.t;
        if (gap == null || gap > hi) { g.all(0); g.lightNext(1); return; }
        if (gap < lo) { g.fail(); g.all(0); g.s.last = null; return; }
        g.lightNext(1);
      },
    },
  });

  M.stripes = () => ({
    on: { press(g, d) { if (g.now().getSeconds() % 20 < 10) g.on(d.i); else { g.off(d.i); g.fail(); } } },
  });

  M.hideSeek = (ms) => ({ on: { show(g, d) { if (d.away >= ms) g.all(1); else g.fail(); } } });

  M.typist = (n, win) => ({
    setup(g) { g.s.ts = []; },
    on: {
      key(g, d) {
        if ((d.key || '').length !== 1) return;
        g.s.ts.push(g.t);
        g.s.ts = g.s.ts.filter((t) => g.t - t <= win);
        g.setCount(Math.min(6, Math.floor((g.s.ts.length * 6) / n)));
      },
      tick(g) {
        const before = g.s.ts.length;
        g.s.ts = g.s.ts.filter((t) => g.t - t <= win);
        if (g.s.ts.length !== before) g.setCount(Math.min(6, Math.floor((g.s.ts.length * 6) / n)));
      },
    },
  });

  M.cmdAll = (kind, cmd) => ({
    setup(g) { g.extra(kind); },
    on: { cmd(g, d) { if (d.name === cmd) g.all(1); } },
  });

  // Arrow-key cursor around the pyramid
  const POS = [[0, 2], [1, 1], [1, 3], [2, 0], [2, 2], [2, 4]];
  const moveCursor = (i, dir) => {
    const [r, x] = POS[i];
    let best = i, bd = 99;
    for (let j = 0; j < 6; j++) {
      const [r2, x2] = POS[j];
      let ok = false, dist = 0;
      if (dir === 'left' && r2 === r && x2 < x) { ok = true; dist = x - x2; }
      if (dir === 'right' && r2 === r && x2 > x) { ok = true; dist = x2 - x; }
      if (dir === 'up' && r2 === r - 1) { ok = true; dist = Math.abs(x2 - x) + (x2 < x ? 0.1 : 0); }
      if (dir === 'down' && r2 === r + 1) { ok = true; dist = Math.abs(x2 - x) + (x2 > x ? 0.1 : 0); }
      if (ok && dist < bd) { bd = dist; best = j; }
    }
    return best;
  };
  M.moveCursor = moveCursor;
  M.cursor = () => {
    const draw = (g) => { for (let i = 0; i < 6; i++) g.set(i, g.s.lock[i] ? 1 : i === g.s.c ? 0.4 : 0); };
    return {
      setup(g) { g.s.c = 0; g.s.lock = [0, 0, 0, 0, 0, 0]; draw(g); },
      on: {
        key(g, d) {
          const k = (d.key || '').toLowerCase();
          const dir = { arrowup: 'up', arrowdown: 'down', arrowleft: 'left', arrowright: 'right', w: 'up', s: 'down', a: 'left', d: 'right' }[k];
          if (dir) g.s.c = moveCursor(g.s.c, dir);
          if (k === ' ' || k === 'enter') g.s.lock[g.s.c] = g.s.lock[g.s.c] ? 0 : 1;
          draw(g);
        },
        press(g, d) { g.flashSilent(d.i, 120); },
      },
    };
  };

  M.hotPotato = (ms) => ({
    setup(g) {
      g.every(ms, (g) => { for (let i = 5; i >= 0; i--) if (g.isOn(i)) { g.off(i); break; } });
    },
    on: { press(g) { g.lightNext(1); } },
  });

  M.mute = () => ({ on: { mute(g, d) { if (d.muted) g.all(1); else g.all(0); } } });

  M.recall = (getPw) => ({
    on: {
      pass(g, d) {
        if ((d.text || '').trim().toLowerCase() === getPw().toLowerCase()) { g.all(1); return true; }
        return false;
      },
    },
  });

  // ---------- logic
  M.path = () => ({
    pure: true,
    setup(g) { g.s.prev = null; },
    on: {
      press(g, d) {
        g.on(d.i);
        if (g.s.prev != null && g.s.prev !== d.i && !ADJ[d.i].includes(g.s.prev)) g.off(g.s.prev);
        g.s.prev = d.i;
      },
    },
  });

  const TRI = [[0, 1, 2], [1, 3, 4], [2, 4, 5], [1, 2, 4]];
  M.triangles = () => ({
    pure: true,
    setup(g) { g.s.last = []; },
    on: {
      press(g, d) {
        g.s.last = g.s.last.filter((x) => x !== d.i).concat(d.i).slice(-3);
        const key = g.s.last.slice().sort().join();
        const t = TRI.find((tr) => tr.slice().sort().join() === key);
        if (t) { t.forEach((i) => g.on(i)); g.s.last = []; } else g.flashSilent(d.i, 150);
      },
    },
  });

  M.pairs = () => ({
    pure: true,
    setup(g) { g.s.prev = null; },
    on: {
      press(g, d) {
        if (g.s.prev != null && MIRROR[g.s.prev] === d.i) { g.on(d.i); g.on(g.s.prev); g.s.prev = null; }
        else { g.s.prev = d.i; g.flashSilent(d.i, 150); }
      },
    },
  });

  M.spread = (start) => ({
    pure: true,
    setup(g) { g.setAll(start); },
    on: { press(g, d) { if (!g.isOn(d.i)) { g.fail(); return; } ADJ[d.i].forEach((j) => g.toggle(j)); } },
  });

  M.parity = (start) => ({
    pure: true,
    setup(g) { g.setAll(start); },
    on: { press(g, d) { g.toggle(g.count() % 2 === 0 ? d.i : MIRROR[d.i]); } },
  });

  // cyclic multi-state; target state n-1 counts as lit
  M.cyclic = (n, map, start, colors) => {
    const draw = (g) => { for (let i = 0; i < 6; i++) { g.set(i, g.s.st[i] === n - 1 ? 1 : g.s.st[i] / (n - 1) * 0.6); g.col[i] = colors ? colors[g.s.st[i]] : null; } g.dirty(); };
    return {
      pure: true,
      setup(g) { g.s.st = (start || [0, 0, 0, 0, 0, 0]).slice(); draw(g); },
      on: { press(g, d) { map[d.i].forEach((j) => { g.s.st[j] = (g.s.st[j] + 1) % n; }); draw(g); } },
    };
  };

  M.shifty = (start) => ({
    pure: true,
    setup(g) { g.setAll(start); },
    on: { press(g, d) { g.toggle((d.i + g.count()) % 6); } },
  });

  M.oddNeighbours = (start) => ({
    pure: true,
    setup(g) { g.setAll(start); },
    on: { press(g, d) { const n = ADJ[d.i].filter((j) => g.isOn(j)).length; if (n % 2) g.toggle(d.i); else ADJ[d.i].forEach((j) => g.toggle(j)); } },
  });

  M.turntable = (start) => {
    const rot = (g, cyc) => { const v = cyc.map((i) => g.isOn(i)); cyc.forEach((i, k) => g.set(i, v[(k + cyc.length - 1) % cyc.length] ? 1 : 0)); };
    return {
      pure: true,
      setup(g) { g.setAll(start); },
      on: {
        press(g, d) {
          if (d.i === 4) g.toggle(4);
          else if (d.i === 0) rot(g, [0, 2, 1]);
          else if (d.i === 3) rot(g, [1, 4, 3]);
          else if (d.i === 5) rot(g, [2, 5, 4]);
          else rot(g, [1, 2, 4]);
        },
      },
    };
  };

  M.melody = (freqs) => {
    const order = [0, 1, 2, 3, 4, 5].sort((a, b) => freqs[a] - freqs[b]);
    return Object.assign(M.order(order), {
      pure: false,
      setup(g) { g.s.k = 0; g.freqs = freqs; },
    });
  };

  // codebreaker: mode 'pos' = lights show correct positions; 'count' = number lit = correct count;
  // 'mastermind' = exact lit + misplaced dim
  M.codebreaker = (code, mode) => {
    const clear = (g) => { g.s.in = []; g.s.busy = false; for (let i = 0; i < 6; i++) { g.set(i, 0); g.col[i] = null; } g.dirty(); };
    return {
      setup(g) { g.s.in = []; g.s.busy = false; },
      on: {
        press(g, d) {
          if (g.s.busy) return;
          g.s.in.push(d.i);
          g.flashSilent(d.i, 150);
          if (g.s.in.length < 6) { g.say('●'.repeat(g.s.in.length) + '○'.repeat(6 - g.s.in.length)); return; }
          const exact = g.s.in.map((b, k) => b === code[k]);
          const ne = exact.filter(Boolean).length;
          g.say('');
          if (ne === 6) { g.all(1); return; }
          g.s.busy = true;
          if (mode === 'pos') exact.forEach((e, k) => e && g.set(k, 0.99));
          else if (mode === 'count') g.setCount(0), [0, 1, 2, 3, 4, 5].slice(0, ne).forEach((k) => g.set(k, 0.99));
          else {
            let mis = 0; const a = [0, 0, 0, 0, 0, 0], b = [0, 0, 0, 0, 0, 0];
            g.s.in.forEach((x, k) => { if (!exact[k]) { a[x]++; b[code[k]]++; } });
            for (let v = 0; v < 6; v++) mis += Math.min(a[v], b[v]);
            for (let k = 0; k < ne; k++) g.set(k, 0.99);
            for (let k = ne; k < ne + mis; k++) { g.set(k, 0.45); g.col[k] = '#ffffff'; }
            g.dirty();
          }
          g.after(2200, clear);
        },
      },
    };
  };

  // Chinese rings. Button order = ring order. Ring 0 always toggles; ring k toggles iff k-1 lit and 0..k-2 dark.
  M.rings = (start) => ({
    pure: true,
    setup(g) { if (start) g.setAll(start); },
    on: {
      press(g, d) {
        const k = d.i;
        const ok = k === 0 || (g.isOn(k - 1) && [...Array(k - 1).keys()].every((j) => !g.isOn(j)));
        if (ok) g.toggle(k); else g.fail();
      },
    },
  });

  M.chord = () => ({
    on: { press(g, d) { const others = [...g.held].filter((x) => x !== d.i); if (others.length) g.on(d.i); else g.flashSilent(d.i, 120); } },
  });

  M.oneStroke = () => ({
    on: {
      down(g, d) { g.all(0); g.on(d.i); g.s.stroke = true; },
      hover(g, d) { if (g.s.stroke) g.on(d.i); },
      release(g) { g.s.stroke = false; if (!g.allOn()) g.all(0); },
    },
  });

  M.juggler = (ms, need) => ({
    setup(g) {
      g.all(1); g.s.full = 0; g.s.k = 0;
      g.every(ms, (g) => {
        const lit = [0, 1, 2, 3, 4, 5].filter((i) => g.isOn(i));
        if (lit.length) { const i = lit[Math.floor(g.rand() * lit.length)]; g.off(i); }
      });
    },
    win(g) { return g.s.full >= need; },
    on: {
      press(g, d) { g.on(d.i); },
      tick(g, d) { if (g.allOn()) g.s.full += d.dt; else g.s.full = Math.max(0, g.s.full - d.dt * 0.5); const n = Math.min(10, Math.floor((g.s.full / need) * 10)); if (n !== g.s.shown) { g.s.shown = n; g.say('▮'.repeat(n) + '▯'.repeat(10 - n)); } },
    },
  });

  M.typewriter = (withNeighbours) => ({
    on: {
      key(g, d) {
        const k = (d.key || '').toLowerCase();
        if (!/^[a-z]$/.test(k)) return;
        const i = k.charCodeAt(0) % 6;
        g.toggle(i);
        if (withNeighbours) ADJ[i].forEach((j) => g.toggle(j));
      },
    },
  });

  // per-button secret: tests[i](type, d, g) => true lights button i
  M.secrets = (tests, uses) => {
    const handle = (type) => (g, d) => { for (let i = 0; i < 6; i++) if (!g.isOn(i) && tests[i](type, d, g)) g.on(i); };
    const types = ['press', 'dbl', 'rclick', 'hover', 'unhover', 'wheel', 'down', 'up', 'drag', 'key', 'tick', 'clap', 'cover', 'uncover', 'shake', 'show', 'resize', 'theme', 'focusbtn', 'triple'];
    const on = {};
    types.forEach((t) => { on[t] = handle(t); });
    return { uses, setup(g) { g.s.hv = {}; g.s.wh = 0; }, on };
  };

  // ---------- blends
  M.peekaboo = () => ({
    setup(g) { g.s.p = {}; },
    on: {
      press(g, d) { if (!g.isOn(d.i)) { g.set(d.i, 0.3); g.s.p[d.i] = g.t; } },
      tick(g) {
        if (g.sense.hidden) return;
        for (const k in g.s.p) if (g.t - g.s.p[k] > 1500) { g.set(+k, 0); delete g.s.p[k]; }
      },
      hide(g) { for (const k in g.s.p) g.s.p[k] = Infinity; },
      show(g) { for (const k in g.s.p) { g.on(+k); delete g.s.p[k]; } },
    },
  });

  M.dayNight = () => ({
    on: {
      press(g, d) {
        const ok = g.sense.dark ? ROW[d.i] === 2 : ROW[d.i] < 2;
        if (ok) g.on(d.i); else g.fail();
      },
    },
  });

  M.zoomRows = () => ({
    setup(g) { g.s.z0 = g.sense.zoom; },
    on: {
      press(g, d) {
        const z = g.sense.zoom / g.s.z0;
        const row = z < 1.25 ? 2 : z < 1.75 ? 1 : 0;
        if (ROW[d.i] === row) g.on(d.i); else g.fail();
      },
    },
  });

  M.hoverOut = (start) => ({
    setup(g) { if (start) g.setAll(start); },
    on: { hover(g, d) { [d.i, ...ADJ[d.i]].forEach((j) => g.toggle(j)); } },
  });

  M.nightShift = () => ({
    uses: ['cam'],
    on: { press(g, d) { if (g.sense.cam != null && g.sense.cam < 0.08) g.on(d.i); else g.fail(); } },
  });

  M.humHold = (ms) => ({
    uses: ['mic'],
    setup(g) { g.s.v = [0, 0, 0, 0, 0, 0]; },
    on: {
      tick(g, d) {
        const loud = g.sense.mic.active && g.sense.mic.vol > 0.04;
        for (let i = 0; i < 6; i++) {
          if (g.isOn(i)) continue;
          if (g.held.has(i) && loud) g.s.v[i] = Math.min(1, g.s.v[i] + d.dt / ms);
          else g.s.v[i] = Math.max(0, g.s.v[i] - d.dt / 500);
          g.set(i, g.s.v[i]);
        }
      },
    },
  });

  M.leanIn = () => ({
    uses: ['motion'],
    on: { press(g, d) { if (leanZone(g.sense.lean) === COL[d.i]) g.on(d.i); else g.fail(); } },
  });

  M.teamwork = () => ({
    on: {
      press(g, d) { g.broadcast({ team: d.i }); g.flashSilent(d.i, 150); },
      bc(g, d) { if (d.msg && d.msg.team != null) g.on(d.msg.team); },
    },
  });

  M.hexed = () => ({
    setup(g) { g.say('#__', { faint: true }); },
    on: {
      hash(g, d) {
        g.say((d.hash || '#').slice(0, 8), { faint: false });
        const v = parseInt((d.hash || '').replace('#', ''), 16);
        if (isNaN(v)) { g.all(0); return; }
        for (let i = 0; i < 6; i++) g.set(i, (v >> i) & 1);
      },
    },
  });

  M.telegraph = (word) => M.typeWord(word, (g) => {
    const frames = [];
    word.split('').forEach((c) => { frames.push(MORSE[c].replace(/\./g, '•').replace(/-/g, '—')); frames.push('·'); });
    frames.push(' ', ' ');
    g.s.f = 0;
    g.title(frames[0]);
    g.every(1100, (g) => { g.s.f = (g.s.f + 1) % frames.length; g.title(frames[g.s.f] === ' ' ? '…' : frames[g.s.f]); });
  });

  M.fireflies = (periods) => {
    const phase = (g, i) => (g.t % periods[i]) < 450;
    return {
      setup(g) { g.s.lock = [0, 0, 0, 0, 0, 0]; },
      on: {
        tick(g) { for (let i = 0; i < 6; i++) { const v = g.s.lock[i] ? 1 : phase(g, i) ? 0.5 : 0; if (g.lit[i] !== v) g.set(i, v); } },
        press(g, d) { if (phase(g, d.i)) g.s.lock[d.i] = 1; else g.fail(); },
      },
    };
  };

  M.twoFaces = () => ({
    on: {
      press(g, d) {
        const ok = g.sense.portrait ? [0, 1, 3].includes(d.i) : [2, 4, 5].includes(d.i);
        if (ok) g.on(d.i); else g.fail();
      },
    },
  });

  M.clipboard = () => ({
    setup(g) { g.on(0); g.s.clip = false; },
    on: {
      copy(g) { if (g.hover != null) { g.s.clip = g.isOn(g.hover); g.flashSilent(g.hover, 200); } },
      copykey(g) { if (g.hover != null) { g.s.clip = g.isOn(g.hover); g.flashSilent(g.hover, 200); } },
      paste(g) { if (g.hover != null && g.s.clip) g.on(g.hover); },
      pastekey(g) { if (g.hover != null && g.s.clip) g.on(g.hover); },
    },
  });

  M.offGrid = (seq) => {
    const o = M.order(seq);
    return {
      setup: o.setup,
      on: {
        press(g, d) { if (g.sense.online) { g.fail(); g.all(0); g.s.k = 0; return; } o.on.press(g, d); },
        online(g) { g.all(0); g.s.k = 0; },
      },
    };
  };

  M.shakeMode = () => ({
    uses: ['motion'],
    setup(g) { g.s.mode = 0; },
    on: {
      shake(g) { g.s.mode ^= 1; g.say(g.s.mode ? '≡' : '∴'); },
      press(g, d) {
        if (g.s.mode === 0) ADJ[d.i].forEach((j) => g.toggle(j));
        else ROWS[ROW[d.i]].forEach((j) => g.toggle(j));
      },
    },
  });

  M.countGesture = (evt, uses, gap) => ({
    uses,
    setup(g) { g.s.n = 0; g.s.timer = null; },
    on: {
      [evt](g) {
        g.s.n++;
        if (g.s.timer) g.cancel(g.s.timer);
        g.s.timer = g.after(gap || 1500, (g) => { const n = g.s.n; g.s.n = 0; if (n >= 1 && n <= 6) g.toggle(n - 1); else g.fail(); });
      },
    },
  });

  M.safe = (combo, size) => ({
    setup(g) { g.s.dial = 0; g.s.acc = 0; g.s.k = 0; g.s.moved = null; },
    on: {
      wheel(g, d) {
        g.s.acc += d.dy;
        while (Math.abs(g.s.acc) >= 50) {
          const step = g.s.acc > 0 ? 1 : -1;
          g.s.acc -= step * 50;
          g.s.dial = (g.s.dial + step + size) % size;
          g.s.moved = g.t;
          g.beep(g.s.dial === combo[g.s.k] ? 1760 : 900, 25, 0.12);
        }
      },
      tick(g) {
        if (g.s.moved != null && g.t - g.s.moved > 1500) {
          g.s.moved = null;
          if (g.s.dial === combo[g.s.k]) { g.s.k++; g.setCount(g.s.k * 2); }
        }
      },
    },
  });

  M.goBack = () => ({
    setup(g) { if (g.h.pushHistory) g.h.pushHistory(6); },
    on: { back(g) { g.lightNext(1); } },
  });

  M.plinko = (start) => {
    const below = { 0: [1, 2], 1: [3, 4], 2: [4, 5] };
    const drop = (g) => {
      if (g.isOn(0)) return;
      let pos = 0;
      const dirIdx = g.sense.lean < -0.3 ? 0 : g.sense.lean > 0.3 ? 1 : -1;
      for (;;) {
        const opts = below[pos];
        if (!opts) break;
        let pick = null;
        const pref = dirIdx === 0 ? [opts[0], opts[1]] : dirIdx === 1 ? [opts[1], opts[0]] : null;
        if (!pref) break; // level: ball balances where it is
        for (const p of pref) if (!g.isOn(p)) { pick = p; break; }
        if (pick == null) break;
        pos = pick;
      }
      // if the ball balanced mid-air on an unsupported spot, it sits there
      g.on(pos);
    };
    return {
      uses: ['motion'],
      setup(g) { if (start) g.setAll(start); },
      on: { press(g) { drop(g); }, key(g, d) { if (d.key === ' ') drop(g); } },
    };
  };

  M.kitchenTimer = (secs) => ({
    setup(g) { g.s.hid = null; },
    on: {
      hide(g) { g.s.hid = g.t; },
      tick(g) {
        if (g.s.hid == null) return;
        const el = (g.t - g.s.hid) / 1000;
        const left = Math.ceil(secs - el);
        if (el < secs) g.title('⏲ ' + left);
        else if (el < secs + 3) g.title('🔔 NOW');
        else g.title('too late');
      },
      show(g) {
        const el = g.s.hid == null ? 0 : (g.t - g.s.hid) / 1000;
        g.s.hid = null;
        g.title('');
        if (el >= secs && el < secs + 3) g.all(1); else g.fail();
      },
    },
  });

  M.timekeeper = () => ({
    on: {
      press(g, d) {
        const s = g.now().getSeconds();
        const want = ((d.i + 1) * 10) % 60;
        const diff = Math.min(Math.abs(s - want), 60 - Math.abs(s - want));
        if (diff <= 1) g.on(d.i); else g.fail();
      },
    },
  });

  M.steer = () => {
    const draw = (g) => { for (let i = 0; i < 6; i++) g.set(i, g.s.lock[i] ? 1 : RING[Math.floor(g.s.p) % 6] === i ? 0.45 : 0); };
    const lock = (g) => { const i = RING[Math.floor(g.s.p) % 6]; g.s.lock[i] = 1; draw(g); };
    return {
      uses: ['motion'],
      setup(g) { g.s.p = 0; g.s.lock = [0, 0, 0, 0, 0, 0]; draw(g); },
      on: {
        tick(g, d) {
          const l = g.sense.lean;
          if (Math.abs(l) > 0.2) { g.s.p = (g.s.p + (l * d.dt) / 400 + 6000) % 6; draw(g); }
        },
        press(g) { lock(g); },
        key(g, d) { if (d.key === ' ' || d.key === 'Enter') lock(g); },
      },
    };
  };

  M.wireless = (word) => M.typeWord(word, (g) => {
    const dot = 120;
    const play = (g) => {
      let tt = 0;
      word.split('').forEach((c) => {
        MORSE[c].split('').forEach((sym) => { const len = sym === '.' ? dot : dot * 3; g.after(tt, (g) => g.beep(700, len, 0.25)); tt += len + dot; });
        tt += dot * 3;
      });
      return tt;
    };
    g.after(700, play);
    g.every(6000, play);
  });

  // Simon answered by a sensor: pick(g) returns group index or -1 while held
  M.sensorEcho = (groups, len, uses, pick) => {
    const s = M.simon({ len, groups, uses });
    return {
      uses,
      setup(g) { s.setup(g); g.s.hold = 0; g.s.cur = -1; g.s.armed = true; },
      on: {
        tick(g, d) {
          const b = pick(g);
          if (b !== g.s.cur) { g.s.cur = b; g.s.hold = 0; g.s.armed = true; }
          if (b < 0) return;
          g.s.hold += d.dt;
          if (g.s.armed && g.s.hold >= 500 && g.s.phase === 'input') { g.s.armed = false; groups[b].forEach((x) => g.flashSilent(x, 200)); s.answer(g, b); }
        },
      },
      simon: s,
    };
  };
  M.choir = (len) => M.sensorEcho(ROWS, len, ['mic'], (g) => {
    const m = g.sense.mic;
    return m.active && m.pitch && m.vol >= 0.02 ? band(m.pitch) : -1;
  });
  M.tiltEcho = (len) => M.sensorEcho([[1, 3], [2, 5]], len, ['motion'], (g) => { const z = leanZone(g.sense.lean); return z === 0 ? 0 : z === 2 ? 1 : -1; });

  M.blackout = (ms) => ({
    uses: ['mic', 'cam'],
    setup(g) { g.s.d = 0; },
    on: {
      tick(g, d) {
        const dark = g.sense.cam != null && g.sense.cam < 0.08;
        const quiet = g.sense.mic.active && g.sense.mic.vol < 0.03;
        if (dark && quiet) g.s.d += d.dt; else g.s.d = 0;
        g.setCount(Math.floor((g.s.d / ms) * 6));
      },
    },
  });

  M.mirrorWorld = () => ({
    on: { rclick(g, d) { g.on(MIRROR[d.i]); }, press(g) { g.all(0); } },
  });

  M.longWait = (ms) => {
    const reset = (g) => { g.s.idle = 0; g.all(0); };
    return {
      setup(g) { g.s.idle = 0; },
      on: {
        tick(g, d) { g.s.idle += d.dt; for (let i = 0; i < 6; i++) g.set(i, Math.min(1, Math.max(0, (g.s.idle / ms) * 6 - i))); },
        press: reset, down: reset, key: reset, wheel: reset, rclick: reset, hide: reset, resize: reset,
        move(g, d) { if (d.d > 3) reset(g); },
      },
    };
  };

  // ---------- rccolamachine site mechanics (visits are logged by the site's TellMeHowTracker)
  M.fieldTrip = () => ({
    on: { visits(g, d) { if ((d.list || []).some((v) => v.p !== '/tellmehow')) g.all(1); } },
  });
  M.grandTour = (paths) => ({
    on: { visits(g, d) { paths.forEach((ps, i) => { if ((d.list || []).some((v) => ps.includes(v.p))) g.on(i); }); } },
  });
  M.spellPages = (seq) => ({
    on: {
      visits(g, d) {
        let k = 0;
        for (const v of d.list || []) if (k < seq.length && seq[k].includes(v.p)) k++;
        g.setCount(k >= seq.length ? 6 : Math.floor((k * 6) / seq.length));
      },
    },
  });
  M.counterUp = () => ({
    setup(g) {
      g.s.ld = g.h.levelData ? g.h.levelData() : {};
      if (g.h.fetchJSON) g.h.fetchJSON('/api/counter', g.s.ld.v0 == null ? 'v0' : 'now');
    },
    on: {
      fetched(g, d) {
        const v = Number(d.data && d.data.value);
        if (!isFinite(v)) return;
        if (d.tag === 'v0') { g.s.ld.v0 = v; if (g.h.saveLevelData) g.h.saveLevelData(g.s.ld); }
        else if (g.s.ld.v0 != null && v > g.s.ld.v0) g.all(1);
      },
    },
  });

  // A faint on-screen "tell" under the pyramid, refreshed after every event, so levels that work
  // beyond the buttons still show the player something to react to.
  M.withTell = (body, textFn) => {
    const on = Object.assign({}, body.on || {});
    const types = new Set([...Object.keys(on), 'tick', 'theme', 'online', 'offline', 'zoom', 'tabs', 'resize', 'show', 'hide']);
    const wrapped = {};
    types.forEach((t) => {
      wrapped[t] = (g, d) => {
        const r = on[t] ? on[t](g, d) : undefined;
        const txt = typeof textFn === 'function' ? textFn(g) : textFn;
        if (txt !== g.s.__tell) { g.s.__tell = txt; g.say(txt, { faint: true }); }
        return r;
      };
    });
    return Object.assign({}, body, {
      setup(g) { if (body.setup) body.setup(g); const txt = typeof textFn === 'function' ? textFn(g) : textFn; g.s.__tell = txt; g.say(txt, { faint: true }); },
      on: wrapped,
    });
  };

  // =================== newer mechanics (all device-agnostic, with fallbacks) ===================
  M.doNotPress = (order) => {
    const msg = (g) => g.say(g.s.k < order.length ? 'do not press ' + (order[g.s.k] + 1) : '', {});
    return {
      setup(g) { g.s.k = 0; msg(g); },
      on: {
        press(g, d) {
          if (d.i === order[g.s.k]) { g.on(d.i); g.s.k++; msg(g); } else g.flashSilent(d.i, 120);
        },
      },
    };
  };

  M.fallen = () => ({
    setup(g) { g.extra('letters'); },
    on: { letterdrop(g, d) { if (!g.isOn(d.i)) g.on(d.i); }, press(g, d) { g.flashSilent(d.i, 120); } },
  });

  M.broken = (i) => ({
    setup(g) { g.s.fixed = false; g.disable(i, true); g.say('⚠', { faint: true }); },
    on: {
      press(g, d) { g.on(d.i); },
      fixed(g) { g.s.fixed = true; g.say(''); },
      cmd(g, d) { if (d.name === 'fix') { g.disable(i, false); g.s.fixed = true; g.say(''); } },
    },
  });

  M.behindBack = () => ({
    on: {
      press(g, d) { g.toggle(d.i); },
      hide(g) { for (let i = 0; i < 6; i++) g.toggle(i); },
    },
  });

  // Rules arrive as you go, and every new rule must be obeyed along with the old ones.
  M.ruleStack = () => {
    const RULES = ['RULE 1 · light them all', 'RULE 2 · never touch the last one you pressed', 'RULE 3 · take a breath between presses'];
    const show = (g) => g.say(RULES.slice(0, g.s.r).join('   ·   '), {});
    const reset = (g) => { g.fail(); g.all(0); g.s.r = 1; g.s.prev = null; g.s.last = null; show(g); };
    return {
      setup(g) { g.s.r = 1; g.s.prev = null; g.s.last = null; show(g); },
      on: {
        press(g, d) {
          if (g.isOn(d.i)) return;
          if (g.s.r >= 2 && g.s.prev != null && ADJ[d.i].includes(g.s.prev)) return reset(g);
          if (g.s.r >= 3 && g.t - g.s.last < 1500) return reset(g);
          g.on(d.i); g.s.prev = d.i; g.s.last = g.t;
          const n = g.count();
          if (n >= 2 && g.s.r < 2) { g.s.r = 2; show(g); }
          if (n >= 4 && g.s.r < 3) { g.s.r = 3; show(g); }
        },
      },
    };
  };

  const TOKCOL = ['#ffe66d', '#2de2e6', '#ff4fd8', '#3dff9a', '#8a5cff', '#ff9d3d'];
  M.sorting = (start) => {
    const draw = (g) => { for (let i = 0; i < 6; i++) { g.col[i] = TOKCOL[g.s.tok[i]]; g.ring[i] = TOKCOL[i]; g.lit[i] = g.s.tok[i] === i ? 1 : 0.15; } g.dirty(); };
    return {
      setup(g) { g.s.tok = start.slice(); draw(g); },
      on: {
        drag(g, d) {
          if (d.to == null || d.to === d.from) return;
          const t = g.s.tok; [t[d.from], t[d.to]] = [t[d.to], t[d.from]];
          draw(g); if (g.s.tok[d.to] === d.to) g.tone(d.to, 200);
        },
        press(g, d) { g.flashSilent(d.i, 120); },
      },
    };
  };

  M.seventh = () => ({
    setup(g) { g.extra('seventh'); },
    on: { cmd(g, d) { if (d.name === 'seventh') g.all(1); }, press(g, d) { g.flashSilent(d.i, 120); } },
  });

  M.reload = () => ({ setup(g) { g.say('↻', { faint: true }); }, on: { reload(g) { g.all(1); } } });

  M.haystack = (word) => ({ setup(g) { g.extra('haystack', true, word); }, on: { cmd(g, d) { if (d.name === 'needle') g.all(1); } } });

  M.printInk = (order, text) => M.withSetup(M.order(order), (g) => { g.extra('printink', true, text); g.say('⎙', { faint: true }); });

  // Felt, heard or seen: a phone buzzes; every device also gets a low thump and a tremor of the pyramid.
  M.pulses = (order) => {
    const counts = order.map((b) => b + 1);
    return Object.assign({}, M.order(order), {
      pure: false,
      setup(g) {
        g.s.k = 0;
        const play = (g) => {
          let t = 300;
          counts.forEach((n) => { for (let k = 0; k < n; k++) { g.after(t, (g) => g.pulse(90)); t += 260; } t += 1100; });
        };
        play(g);
        g.every(counts.reduce((a, n) => a + n * 260 + 1100, 300) + 2200, play);
      },
    });
  };

  M.fullscreen = () => ({
    setup(g) { g.say('⛶', { faint: true }); },
    on: {
      fullscreen(g, d) { if (d.on) g.all(1); },
      resize(g) { if (!g.sense.fsCapable && !g.sense.portrait) g.all(1); },
    },
  });

  M.antipodes = () => ({
    on: { press(g, d) { if (Math.abs(g.sense.angle || 0) > 150) g.on(d.i); else g.fail(); } },
  });

  M.lag = (start, delay) => ({
    setup(g) { g.setAll(start); g.s.pending = 0; },
    on: {
      press(g, d) {
        g.s.pending++; g.say('⧗', { faint: true });
        g.after(delay, (g) => { [d.i, ...ADJ[d.i]].forEach((j) => g.toggle(j)); g.s.pending--; if (!g.s.pending) g.say(''); });
      },
    },
  });

  // A rhythm plays (sound and a visible pulse); tap it back on any button.
  M.callResponse = (rhythms) => {
    const play = (g) => {
      g.s.phase = 'listen'; g.s.taps = [];
      const r = rhythms[g.s.round];
      r.forEach((at) => g.after(600 + at, (g) => { g.beep(660, 90, 0.2); g.flashSilent(0, 120); g.flashSilent(4, 120); }));
      g.after(600 + r[r.length - 1] + 500, (g) => { g.s.phase = 'answer'; });
    };
    const ok = (want, got) => {
      for (let k = 1; k < want.length; k++) {
        const a = want[k] - want[k - 1], b = got[k] - got[k - 1];
        if (Math.abs(a - b) > Math.max(110, a * 0.35)) return false;
      }
      return true;
    };
    return {
      setup(g) { g.s.round = 0; play(g); },
      on: {
        press(g) {
          if (g.s.phase !== 'answer') return;
          g.s.taps.push(g.t);
          const want = rhythms[g.s.round];
          if (g.s.taps.length < want.length) return;
          if (ok(want, g.s.taps)) { g.s.round++; g.setCount(Math.round((g.s.round * 6) / rhythms.length)); if (g.s.round < rhythms.length) { g.s.phase = 'wait'; g.after(700, play); } }
          else { g.fail(); g.s.phase = 'wait'; g.after(700, play); }
        },
      },
    };
  };

  // Nim against the pyramid: take turns lighting one or two buttons. Whoever lights the last one wins.
  M.lastLight = () => {
    const left = (g) => 6 - g.count();
    const pick = (g, n) => { const dark = [0, 1, 2, 3, 4, 5].filter((i) => !g.isOn(i)); for (let k = 0; k < n && dark.length; k++) { const i = dark.splice(Math.floor(g.rand() * dark.length), 1)[0]; g.color(i, '#ffffff'); g.on(i); } };
    const cpu = (g) => {
      g.s.turn = 'cpu';
      const r = left(g); const take = r % 3 === 0 ? 1 : r % 3;
      pick(g, take);
      if (left(g) === 0) { g.fail(); g.after(1200, (g) => { for (let i = 0; i < 6; i++) { g.col[i] = null; } g.all(0); g.after(600, cpu); }); return; }
      g.s.turn = 'you'; g.s.mine = 0;
    };
    const endTurn = (g) => { if (g.s.timer) { g.cancel(g.s.timer); g.s.timer = null; } g.s.turn = 'cpu'; g.after(700, cpu); };
    return {
      setup(g) { g.s.won = false; g.s.turn = 'cpu'; g.after(900, cpu); },
      win(g) { return g.s.won; },
      on: {
        press(g, d) {
          if (g.s.turn !== 'you' || g.isOn(d.i)) return;
          g.color(d.i, null); g.on(d.i); g.s.mine++;
          if (left(g) === 0) { g.s.won = true; return; }
          if (g.s.mine >= 2) return endTurn(g);
          if (g.s.timer) g.cancel(g.s.timer);
          g.s.timer = g.after(1300, endTurn);
        },
      },
    };
  };

  M.lasso = () => ({ on: { loop(g) { g.lightNext(2); } } });

  M.steady = () => ({
    setup(g) { g.on(0); },
    on: {
      drag(g, d) {
        if (d.to == null || !g.isOn(d.from) || g.isOn(d.to) || !ADJ[d.from].includes(d.to)) return;
        if ((d.maxSpeed || 0) < 0.35) g.on(d.to); else g.fail();
      },
      press(g, d) { g.flashSilent(d.i, 120); },
    },
  });

  M.grip = () => {
    const upd = (g) => g.setCount(Math.min(6, g.held.size * 2));
    return { on: { down: upd, up: upd, key: upd, keyup: upd } };
  };

  M.whisper = (order) => {
    const W = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth'];
    const o = M.order(order);
    return {
      setup(g) { o.setup(g); order.forEach((b, k) => g.tooltip(b, W[k])); g.say('…', { faint: true }); },
      on: {
        press: o.on.press,
        rclick(g, d) { if (d.touch) g.say(W[order.indexOf(d.i)], { faint: true }); },
      },
    };
  };

  M.sidestep = () => ({
    setup(g) { g.s.v = [0, 0, 0, 0, 0, 0]; },
    on: {
      wheel(g, d) {
        if (d.i == null || g.isOn(d.i)) return;
        if (Math.abs(d.dx || 0) <= Math.abs(d.dy || 0)) { if (g.t - (g.s.nudge || 0) > 400) { g.s.nudge = g.t; g.flashSilent(d.i, 90); } return; }
        g.s.v[d.i] = Math.min(1, g.s.v[d.i] + Math.min(Math.abs(d.dx), 120) / 600);
        if (g.s.v[d.i] > 0.97) g.s.v[d.i] = 1;
        g.set(d.i, g.s.v[d.i]);
      },
    },
  });

  M.tinyScreen = (order) => Object.assign({}, M.order(order), {
    pure: false,
    setup(g) {
      g.s.k = 0; g.s.f = 0; g.say('◰', { faint: true });
      const frames = order.map((b) => ({ digit: b + 1 })).flatMap((f) => [f, { digit: '' }]).concat([{ digit: '·' }, { digit: '·' }]);
      g.favicon(frames[0]);
      g.every(700, (g) => { g.s.f = (g.s.f + 1) % frames.length; g.favicon(frames[g.s.f]); });
    },
  });

  M.lighthouse = () => {
    const show = (g) => g.favicon({ cells: [0, 1, 2, 3, 4, 5].map((i) => (i === g.s.target ? 1 : 0)) });
    const pickTarget = (g) => {
      const dark = [0, 1, 2, 3, 4, 5].filter((i) => !g.isOn(i) && i !== g.s.target);
      g.s.target = dark.length ? dark[Math.floor(g.rand() * dark.length)] : null; show(g);
    };
    return {
      setup(g) { g.s.target = null; g.say('◰', { faint: true }); pickTarget(g); g.every(1700, pickTarget); },
      on: { press(g, d) { if (d.i === g.s.target) { g.on(d.i); pickTarget(g); } else g.flashSilent(d.i, 120); } },
    };
  };

  M.marquee = () => {
    const CORNERS = [0, 3, 5];
    return {
      setup(g) { g.setHash('corners-first,then-the-rest'); g.say('⇡', { faint: true }); },
      on: {
        press(g, d) {
          const cornersDone = CORNERS.every((i) => g.isOn(i));
          if (CORNERS.includes(d.i) || cornersDone) g.on(d.i); else { g.fail(); g.all(0); }
        },
      },
    };
  };

  // A tiny runner game that lives in the tab title (mirrored under the pyramid on touch screens).
  M.runner = (need) => {
    const W = 14;
    const draw = (g) => {
      const row = Array(W).fill('_');
      g.s.obs.forEach((x) => { if (x >= 0 && x < W) row[x] = '|'; });
      row[1] = g.t < g.s.jump ? '°' : 'o';
      const txt = row.join('');
      g.title(txt);
      if (g.sense.touch) g.say(txt, { faint: true });
    };
    const jump = (g) => { if (g.t >= g.s.jump) g.s.jump = g.t + 650; };
    return {
      setup(g) {
        g.s.obs = []; g.s.jump = 0; g.s.next = 1200; g.s.ok = 0;
        if (!g.sense.touch) g.say('▁ ▁ ▁', { faint: true });
        g.every(140, (g) => {
          g.s.obs = g.s.obs.map((x) => x - 1).filter((x) => x >= 0);
          if (g.s.obs.includes(1)) {
            if (g.t < g.s.jump) { g.s.ok++; g.setCount(Math.min(6, Math.round((g.s.ok * 6) / need))); }
            else { g.s.ok = 0; g.setCount(0); g.fail(); }
          }
          g.s.next -= 140;
          if (g.s.next <= 0) { g.s.obs.push(W - 1); g.s.next = 1300 + Math.floor(g.rand() * 1100); }
          draw(g);
        });
      },
      on: { press: jump, key(g, d) { if (d.key === ' ' || d.key === 'ArrowUp') jump(g); } },
    };
  };

  // Each open copy of the game shows its own slice of the code.
  M.splitScreen = (code) => {
    const show = (g) => {
      const idx = Math.min(2, g.sense.tabIndex || 0);
      const txt = code.map((b, k) => (Math.floor(k / 2) === idx ? b + 1 : '?')).join(' ');
      g.title(txt); g.say(txt, { faint: true });
    };
    const o = M.order(code);
    return { setup(g) { o.setup(g); show(g); }, on: { press: o.on.press, tabs: show } };
  };

  // ---------- multi-stage combinator
  M.stages = (parts) => {
    const types = new Set(['tick']);
    parts.forEach((p) => Object.keys(p.on || {}).forEach((t) => types.add(t)));
    const uses = [...new Set(parts.flatMap((p) => p.uses || []))];
    const start = (g, k) => {
      g.stage.k = k; g.clearTimers(); g.clearUI();
      g.lit = [0, 0, 0, 0, 0, 0]; g.col = [null, null, null, null, null, null]; g.freqs = null;
      g.s = {};
      if (parts[k].setup) parts[k].setup(g);
      g.stage.sub = g.s;
      g.stage.busy = false;
      if (g.h.stage) g.h.stage(k, parts.length);
      g.dirty();
    };
    const solved = (g, p) => (p.win ? p.win(g) : g.allOn());
    const on = {};
    types.forEach((type) => {
      on[type] = (g, d) => {
        if (g.stage.busy) return;
        const p = parts[g.stage.k];
        g.s = g.stage.sub;
        let r;
        if (p.on && p.on[type]) r = p.on[type](g, d);
        if (!g.stage.busy && solved(g, p)) {
          g.stage.busy = true;
          g.clearTimers();
          g.all(1);
          if (g.stage.k + 1 >= parts.length) { g.stage.done = true; }
          else { if (g.h.sound) g.h.sound('stage'); g.after(900, (g) => start(g, g.stage.k + 1)); }
        }
        return r;
      };
    });
    return {
      uses,
      setup(g) { g.stage = { k: 0, done: false }; start(g, 0); },
      win(g) { return !!(g.stage && g.stage.done); },
      on,
      parts,
    };
  };

  M.ADJ = ADJ; M.ROW = ROW; M.ROWS = ROWS; M.MIRROR = MIRROR; M.RING = RING; M.COL = COL; M.COLS = COLS; M.TRI = TRI;
  if (typeof module !== 'undefined' && module.exports) module.exports = M;
  else root.SixMech = M;
})(typeof window !== 'undefined' ? window : globalThis);
