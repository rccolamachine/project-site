/* TELL ME HOW — browser UI: DOM, input, sound, sensors, progress, hints, passwords.
   Usage: TellMeHow.mount(element) -> returns destroy() */
(function (root) {
  'use strict';
  const { Game } = root.SixCore;
  const { levels, PASSWORDS } = root.SixLevels;
  const VISITS = 'tellmehow.visits';
  const PTS = [10, 6, 3, 1];
  const STORE = 'tellmehow.v1';
  const FREQS = [784, 587.3, 659.3, 392, 440, 523.3];
  const HUES = [52, 182, 314, 150, 262, 26];
  const N = levels.length;
  const MAX_SKIPS = 3;
  const TOOL_DEFS = [
    ['press', '🖱', 'The buttons'], ['keys', '⌨', 'Keyboard'], ['mic', '🎤', 'Microphone'], ['cam', '📷', 'Camera'],
    ['tilt', '📐', 'Turn'], ['scribble', '〰', 'Scribble'], ['feel', '📳', 'Feel'], ['beyond', '🌐', 'Beyond the buttons'], ['clock', '🕒', 'Time'], ['listen', '🔊', 'Listen'],
  ];

  function uid() {
    const a = new Uint8Array(16);
    (root.crypto || {}).getRandomValues ? root.crypto.getRandomValues(a) : a.forEach((_, i) => { a[i] = Math.floor(Math.random() * 256); });
    return Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function mount(el, opts) {
    opts = opts || {};
    const cleanups = [];
    const listen = (t, type, fn, o) => { t.addEventListener(type, fn, o); cleanups.push(() => t.removeEventListener(type, fn, o)); };

    // ---------------- persistence
    let st;
    try { st = JSON.parse(localStorage.getItem(STORE) || 'null'); } catch (e) { st = null; }
    st = Object.assign({ max: 1, cur: 1, res: {}, hints: {}, started: {}, lvdata: {}, sensors: { mic: false, cam: false, motion: false }, muted: false, seenHelp: false }, st || {});
    const save = () => { try { localStorage.setItem(STORE, JSON.stringify(st)); } catch (e) { /* private mode */ } };
    save();
    const total = () => Object.values(st.res).reduce((a, r) => a + (r.pts || 0), 0);
    const skipsUsed = () => Object.values(st.res).filter((r) => r.skipped).length;
    const solvedCount = () => Object.values(st.res).filter((r) => r.pts > 0).length;
    st.started = st.started || {}; st.lvdata = st.lvdata || {};
    const hasTrophy = () => solvedCount() === N && skipsUsed() === 0;

    // ---------------- DOM
    el.innerHTML = `
<div class="tmh" tabindex="-1">
 <div class="tmh-frame">
  <div class="tmh-layout">
   <div class="tmh-card tmh-main">
    <div class="tmh-top">
      <div class="tmh-lv"><span class="tmh-lvnum"></span><span class="tmh-lvname"></span></div>
      <div class="tmh-score"></div>
    </div>
    <div class="tmh-cluebar">
      <div class="tmh-clue"><span class="tmh-cluetext"></span><button class="tmh-act tmh-say" aria-label="Hear the clue" title="Hear the clue">🔈</button></div>
      <div class="tmh-tools" aria-label="Tools this level uses">${TOOL_DEFS.map(([k, ic, label]) => `<span class="tmh-tool" data-t="${k}" title="${label}">${ic}</span>`).join('')}</div>
    </div>
    <div class="tmh-stage">
      <div class="tmh-pips"></div>
      <div class="tmh-pyr" role="group" aria-label="Six buttons">
        <div class="tmh-row"><button class="tmh-b" data-i="0" data-n="1" aria-label="Button 1"></button></div>
        <div class="tmh-row"><button class="tmh-b" data-i="1" data-n="2" aria-label="Button 2"></button><button class="tmh-b" data-i="2" data-n="3" aria-label="Button 3"></button></div>
        <div class="tmh-row"><button class="tmh-b" data-i="3" data-n="4" aria-label="Button 4"></button><button class="tmh-b" data-i="4" data-n="5" aria-label="Button 5"></button><button class="tmh-b" data-i="5" data-n="6" aria-label="Button 6"></button></div>
      </div>
      <div class="tmh-status" aria-live="polite"></div>
      <img class="tmh-mirror" alt="" hidden>
      <div class="tmh-ghost"></div>
    </div>
    <div class="tmh-haystack" hidden></div>
    <div class="tmh-notice" hidden></div>
    <div class="tmh-printonly"></div>
    <textarea class="tmh-kbd" autocapitalize="off" autocomplete="off" autocorrect="off" spellcheck="false" aria-label="Keyboard input"></textarea>
   </div>
   <div class="tmh-side">
    <div class="tmh-card">
      <h3>Controls</h3>
      <div class="tmh-actions tmh-bar">
        <button class="tmh-act wide" data-act="hint">Hint</button>
        <button class="tmh-act wide" data-act="skip">Skip</button>
        <button class="tmh-act" data-act="levels">Levels</button>
        <button class="tmh-act" data-act="pass">Password</button>
        <button class="tmh-act" data-act="sensors">Sensors</button>
        <button class="tmh-act" data-act="mute" aria-label="Sound">Sound on</button>
        <button class="tmh-act" data-act="kbd" aria-label="Keyboard">Keyboard</button>
        <button class="tmh-act" data-act="help" aria-label="How to play">Help</button>
      </div>
    </div>
    <div class="tmh-card tmh-hintcard" hidden><h3>Hints</h3><ol class="tmh-hints"></ol></div>
    <div class="tmh-foot"><span class="tmh-clock"></span><span class="tmh-sensorline"></span></div>
   </div>
  </div>
 </div>
 <div class="tmh-deep" hidden><div class="tmh-deep-shaft">↓</div><button class="tmh-act tmh-deep-switch">switch</button></div>
 <div class="tmh-modal" hidden><div class="tmh-dialog" role="dialog" aria-modal="true"></div></div>
 <button class="tmh-dot" hidden aria-label="dot"></button>
</div>`;
    const $ = (s) => el.querySelector(s);
    const btns = [...el.querySelectorAll('.tmh-b')];
    btns.forEach((b, i) => b.style.setProperty('--h', HUES[i]));
    const ui = {
      lvnum: $('.tmh-lvnum'), lvname: $('.tmh-lvname'), score: $('.tmh-score'), stage: $('.tmh-stage'), pips: $('.tmh-pips'),
      status: $('.tmh-status'), ghost: $('.tmh-ghost'), hints: $('.tmh-hints'), clock: $('.tmh-clock'), sensorline: $('.tmh-sensorline'),
      kbd: $('.tmh-kbd'), deep: $('.tmh-deep'), dot: $('.tmh-dot'), modal: $('.tmh-modal'), card: $('.tmh-dialog'), notice: $('.tmh-notice'), hintcard: $('.tmh-hintcard'), pyr: $('.tmh-pyr'),
      hintBtn: el.querySelector('[data-act=hint]'), muteBtn: el.querySelector('[data-act=mute]'), skipBtn: el.querySelector('[data-act=skip]'),
      clue: $('.tmh-cluetext'), tools: $('.tmh-tools'), mirror: $('.tmh-mirror'), printink: $('.tmh-printonly'), haystack: $('.tmh-haystack'),
    };
    const baseTitle = document.title;

    // ---------------- audio
    let ac = null;
    const audio = () => {
      if (!ac) { try { ac = new (root.AudioContext || root.webkitAudioContext)(); } catch (e) { ac = null; } }
      if (ac && ac.state === 'suspended') ac.resume();
      return ac;
    };
    function tone(freq, ms, vol, type) {
      if (st.muted) return;
      const a = audio(); if (!a) return;
      const o = a.createOscillator(), g = a.createGain();
      o.type = type || 'triangle'; o.frequency.value = freq;
      const t = a.currentTime, v = vol == null ? 0.18 : vol;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(v, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + ms / 1000);
      o.connect(g).connect(a.destination); o.start(t); o.stop(t + ms / 1000 + 0.05);
    }
    const freqOf = (i) => (game.freqs ? game.freqs[i] : FREQS[i]);
    function sound(type, a, b, c) {
      if (type === 'on') tone(freqOf(a), 220);
      else if (type === 'tone') tone(freqOf(a), b || 300);
      else if (type === 'beep') tone(a, b || 120, c, 'sine');
      else if (type === 'fail') { tone(130, 220, 0.2, 'square'); }
      else if (type === 'stage') [523, 659, 784].forEach((f, k) => setTimeout(() => tone(f, 160), k * 90));
      else if (type === 'win') [523, 659, 784, 1047, 784, 1047].forEach((f, k) => setTimeout(() => tone(f, 220, 0.2), k * 110));
    }

    // ---------------- game + hooks
    let flashTimers = [];
    const game = new Game({
      render() {
        for (let i = 0; i < 6; i++) {
          const v = game.lit[i];
          btns[i].style.setProperty('--lv', v.toFixed(3));
          btns[i].classList.toggle('on', v >= 1);
          if (game.col[i]) btns[i].style.setProperty('--tint', game.col[i]); else btns[i].style.removeProperty('--tint');
          btns[i].classList.toggle('tinted', !!game.col[i]);
          if (game.ring[i]) btns[i].style.setProperty('--ring', game.ring[i]); else btns[i].style.removeProperty('--ring');
          btns[i].classList.toggle('ringed', !!game.ring[i]);
        }
      },
      say(text, o) { ui.status.textContent = text || ''; ui.status.classList.toggle('faint', !!(o && o.faint)); },
      ghost(text) { ui.ghost.textContent = text || ''; },
      title(text) { document.title = text || baseTitle; },
      extra(kind, on, arg) {
        if (kind === 'deep') ui.deep.hidden = !on;
        if (kind === 'dot') ui.dot.hidden = !on;
        if (kind === 'letters') setLetters(on);
        if (kind === 'seventh') setSeventh(on);
        if (kind === 'haystack') setHaystack(on, arg);
        if (kind === 'printink') { ui.printink.textContent = on ? arg || '' : ''; }
      },
      favicon(spec) { drawFavicon(spec); },
      setHash(text) {
        hashSet = true;
        history.replaceState(history.state, '', location.pathname + location.search + (text ? '#' + text : ''));
      },
      disable(i, on) { wantDisabled[i] = on; btns[i].disabled = on; btns[i].classList.toggle('broken', on); },
      tooltip(i, text) { if (text) btns[i].title = text; else btns[i].removeAttribute('title'); ui.pyr.classList.toggle('tips', btns.some((b) => b.title)); },
      pulse(ms) {
        try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* not allowed */ }
        tone(70, ms + 60, 0.35, 'sine');
        ui.stage.classList.remove('pulse'); void ui.stage.offsetWidth; ui.stage.classList.add('pulse');
      },
      log(msg) { console.log('%c' + msg, 'color:#ffcc33;font:600 14px monospace;background:#111;padding:4px 8px;border-radius:4px'); },
      flash(i, ms) {
        btns[i].classList.add('flash');
        flashTimers.push(setTimeout(() => btns[i].classList.remove('flash'), ms));
      },
      sound,
      shake() { ui.stage.classList.remove('shake'); void ui.stage.offsetWidth; ui.stage.classList.add('shake'); },
      win() { onWin(); },
      clear() {
        document.title = baseTitle; ui.status.textContent = ''; ui.status.classList.remove('faint'); ui.ghost.textContent = '';
        ui.deep.hidden = true; ui.dot.hidden = true; btns.forEach((b) => b.classList.remove('flash'));
        drawFavicon(null); setLetters(false); setSeventh(false); setHaystack(false); ui.printink.textContent = '';
        btns.forEach((b, i) => { wantDisabled[i] = false; b.disabled = false; b.classList.remove('broken'); b.removeAttribute('title'); });
        ui.pyr.classList.remove('tips');
        if (hashSet) { hashSet = false; history.replaceState(history.state, '', location.pathname + location.search); }
        flashTimers.forEach(clearTimeout); flashTimers = [];
      },
      broadcast(msg) { if (bc) bc.postMessage({ type: 'lvl', lvl: st.cur, msg }); },
      levelData() { return Object.assign({}, st.lvdata[st.cur] || {}); },
      saveLevelData(d) { st.lvdata[st.cur] = d; save(); },
      fetchJSON(url, tag) {
        const lvAt = st.cur;
        fetch(url, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((data) => { if (data && st.cur === lvAt) game.emit('fetched', { tag, data }); }).catch(() => {});
      },
      pushHistory(n) { for (let k = 0; k < n; k++) history.pushState({ tmh: k }, '', location.href); },
      stage(k, n) { ui.pips.innerHTML = Array.from({ length: n }, (_, j) => `<i class="${j < k ? 'done' : j === k ? 'cur' : ''}"></i>`).join(''); },
    });

    // ---------------- browser-chrome & page helpers for levels
    let hashSet = false;
    const wantDisabled = [false, false, false, false, false, false];
    const mo = typeof MutationObserver !== 'undefined' ? new MutationObserver((list) => {
      list.forEach((m) => {
        const i = +m.target.dataset.i;
        if (m.attributeName === 'disabled' && wantDisabled[i] && !m.target.disabled) { wantDisabled[i] = false; m.target.classList.remove('broken'); game.emit('fixed', { i }); }
      });
    }) : null;
    if (mo) { btns.forEach((b) => mo.observe(b, { attributes: true, attributeFilter: ['disabled'] })); cleanups.push(() => mo.disconnect()); }

    const iconLinks = () => [...document.querySelectorAll('link[rel~="icon"], link[rel="shortcut icon"]')];
    const iconOrig = new Map();
    let iconOwn = null;
    function drawFavicon(spec) {
      if (!spec) {
        iconLinks().forEach((l) => { if (iconOrig.has(l)) l.href = iconOrig.get(l); });
        if (iconOwn) { iconOwn.remove(); iconOwn = null; }
        iconOrig.clear(); ui.mirror.hidden = true; return;
      }
      const c = document.createElement('canvas'); c.width = c.height = 32;
      const x = c.getContext('2d');
      x.fillStyle = '#0a0914'; x.fillRect(0, 0, 32, 32);
      if (spec.digit != null) {
        x.fillStyle = '#ff4fd8'; x.font = 'bold 26px monospace'; x.textAlign = 'center'; x.textBaseline = 'middle';
        x.fillText(String(spec.digit), 16, 17);
      }
      if (spec.cells) {
        const P = [[16, 7], [10, 16], [22, 16], [5, 26], [16, 26], [27, 26]];
        P.forEach(([cx, cy], k) => { x.beginPath(); x.arc(cx, cy, 4.2, 0, Math.PI * 2); x.fillStyle = spec.cells[k] ? '#2de2e6' : '#2a2840'; x.fill(); });
      }
      const url = c.toDataURL('image/png');
      let links = iconLinks();
      if (!links.length) { iconOwn = document.createElement('link'); iconOwn.rel = 'icon'; document.head.appendChild(iconOwn); links = [iconOwn]; }
      links.forEach((l) => { if (!iconOrig.has(l) && l !== iconOwn) iconOrig.set(l, l.href); l.href = url; });
      // phones and tablets rarely show a tab icon: mirror it, tiny, under the pyramid
      if (S.touch) { ui.mirror.src = url; ui.mirror.hidden = false; } else ui.mirror.hidden = true;
    }

    let lettersOn = false;
    function setLetters(on) {
      lettersOn = on;
      if (on) {
        const name = (levels[st.cur - 1] || {}).name || '';
        ui.lvname.innerHTML = name.split('').map((ch) => (ch.trim() ? `<span class="tmh-letter">${esc(ch)}</span>` : ch)).join('');
      } else if (ui.lvname.querySelector('.tmh-letter')) ui.lvname.textContent = (levels[st.cur - 1] || {}).name || '';
    }

    function setSeventh(on) {
      seventh.on = on; seventh.off = { x: 0, y: 0 };
      btns[4].style.transform = '';
      if (seventh.el) { seventh.el.remove(); seventh.el = null; }
      btns[4].classList.toggle('askew', on);
      if (!on) return;
      const b = document.createElement('button');
      b.className = 'tmh-seventh'; b.setAttribute('aria-label', 'Button 7');
      b.style.left = btns[4].offsetLeft + btns[4].offsetWidth / 2 + 'px';
      b.style.top = btns[4].offsetTop + btns[4].offsetHeight / 2 + 'px';
      btns[4].parentNode.appendChild(b);
      b.addEventListener('click', () => game.emit('cmd', { name: 'seventh' }));
      seventh.el = b;
    }

    function setHaystack(on, word) {
      ui.haystack.hidden = !on;
      if (!on) { ui.haystack.innerHTML = ''; return; }
      const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
      let seed = 7;
      const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
      let hay = '';
      for (;;) { hay = ''; for (let k = 0; k < 1400; k++) hay += A[Math.floor(rnd() * 26)]; if (!hay.includes(word)) break; }
      const at = 900 + Math.floor(rnd() * 300);
      ui.haystack.innerHTML = esc(hay.slice(0, at)) + `<span class="tmh-needle">${esc(word)}</span>` + esc(hay.slice(at));
      ui.haystack.querySelector('.tmh-needle').addEventListener('click', () => game.emit('cmd', { name: 'needle' }));
    }

    // ---------------- sensors
    const S = game.sense;
    S.online = navigator.onLine !== false;
    const mq = root.matchMedia ? root.matchMedia('(prefers-color-scheme: dark)') : null;
    S.dark = !!(mq && mq.matches);
    const baseDpr = root.devicePixelRatio || 1;
    const curZoom = () => ((root.devicePixelRatio || 1) / baseDpr) * ((root.visualViewport && root.visualViewport.scale) || 1);
    S.zoom = curZoom();
    const measure = () => { S.w = root.innerWidth; S.h = root.innerHeight; S.portrait = S.h > S.w; };
    S.touch = !!(root.matchMedia && root.matchMedia('(pointer: coarse)').matches);
    S.fsCapable = !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);
    const isFull = () => !!(document.fullscreenElement || document.webkitFullscreenElement) || (root.innerHeight >= screen.height - 4 && root.innerWidth >= screen.width - 4 && !S.touch);
    measure();

    const mic = { stream: null, an: null, buf: null, floor: 0.01, last: 0, armed: true, ctx: null };
    async function startMic() {
      if (mic.stream) return;
      try {
        mic.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
        const a = audio(); if (!a) return;
        const src = a.createMediaStreamSource(mic.stream);
        mic.an = a.createAnalyser(); mic.an.fftSize = 2048; src.connect(mic.an);
        mic.buf = new Float32Array(mic.an.fftSize);
        mic.rate = a.sampleRate;
        S.mic.active = true;
        updateSensorLine();
      } catch (e) { S.mic.active = false; st.sensors.mic = false; save(); updateSensorLine('Microphone blocked'); }
    }
    function stopMic() { if (mic.stream) mic.stream.getTracks().forEach((t) => t.stop()); mic.stream = null; mic.an = null; S.mic = { active: false, vol: 0, pitch: 0 }; }
    function pitchOf(buf, rate) {
      const n = buf.length; let best = 0, bestLag = 0;
      const minLag = Math.floor(rate / 1500), maxLag = Math.floor(rate / 80);
      let e0 = 0; for (let i = 0; i < n; i++) e0 += buf[i] * buf[i];
      if (e0 === 0) return 0;
      for (let lag = minLag; lag <= maxLag; lag++) {
        let s = 0; for (let i = 0; i < n - lag; i++) s += buf[i] * buf[i + lag];
        s /= e0;
        if (s > best) { best = s; bestLag = lag; }
      }
      return best > 0.45 && bestLag ? rate / bestLag : 0;
    }
    let pitchSkip = 0;
    function readMic(now) {
      if (!mic.an) return;
      mic.an.getFloatTimeDomainData(mic.buf);
      let s = 0; for (let i = 0; i < mic.buf.length; i++) s += mic.buf[i] * mic.buf[i];
      const rms = Math.sqrt(s / mic.buf.length);
      const vol = Math.min(1, rms * 3);
      S.mic.vol = vol;
      if ((pitchSkip = (pitchSkip + 1) % 2) === 0) S.mic.pitch = vol > 0.02 ? pitchOf(mic.buf, mic.rate) : 0;
      const thr = Math.max(0.3, mic.floor * 6);
      if (vol < thr * 0.5) { mic.armed = true; mic.floor = mic.floor * 0.98 + vol * 0.02; }
      if (vol > thr && mic.armed && now - mic.last > 180) { mic.armed = false; mic.last = now; game.emit('clap'); }
    }

    const cam = { stream: null, video: null, canvas: null, ctx: null, covered: false, lastSample: 0 };
    async function startCam() {
      if (cam.stream) return;
      try {
        cam.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: 160, height: 120 } });
        cam.video = document.createElement('video'); cam.video.muted = true; cam.video.playsInline = true; cam.video.srcObject = cam.stream;
        await cam.video.play();
        cam.canvas = document.createElement('canvas'); cam.canvas.width = 32; cam.canvas.height = 24;
        cam.ctx = cam.canvas.getContext('2d', { willReadFrequently: true });
        updateSensorLine();
      } catch (e) { st.sensors.cam = false; save(); S.cam = null; updateSensorLine('Camera blocked'); }
    }
    function stopCam() { if (cam.stream) cam.stream.getTracks().forEach((t) => t.stop()); cam.stream = null; cam.video = null; S.cam = null; cam.covered = false; }
    function readCam(now) {
      if (!cam.ctx || now - cam.lastSample < 100) return;
      cam.lastSample = now;
      cam.ctx.drawImage(cam.video, 0, 0, 32, 24);
      const d = cam.ctx.getImageData(0, 0, 32, 24).data; let s = 0;
      for (let i = 0; i < d.length; i += 4) s += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
      S.cam = s / (d.length / 4) / 255;
      if (!cam.covered && S.cam < 0.07) { cam.covered = true; game.emit('cover'); }
      else if (cam.covered && S.cam > 0.14) { cam.covered = false; game.emit('uncover'); }
    }

    const caps = { mic: true, cam: true, known: false };
    if (navigator.mediaDevices && navigator.mediaDevices.enumerateDevices) {
      const probe = () => navigator.mediaDevices.enumerateDevices().then((ds) => {
        caps.mic = ds.some((d) => d.kind === 'audioinput'); caps.cam = ds.some((d) => d.kind === 'videoinput'); caps.known = true;
        renderNotice();
      }).catch(() => {});
      probe();
      if (navigator.mediaDevices.addEventListener) listen(navigator.mediaDevices, 'devicechange', probe);
    } else { caps.mic = caps.cam = false; caps.known = true; }
    const NEED = { mic: 'a microphone', cam: 'a camera' };
    function renderNotice() {
      const lv = levels[st.cur - 1] || {};
      const uses = (lv.uses || []).filter((u) => u === 'mic' || u === 'cam');
      const missing = caps.known ? uses.filter((u) => !caps[u]) : [];
      const off = uses.filter((u) => caps[u] && !st.sensors[u]);
      ui.tools.querySelectorAll('.tmh-tool').forEach((t) => t.classList.toggle('missing', missing.includes(t.dataset.t)));
      const r = st.res[st.cur];
      if (missing.length && !(r && r.pts > 0)) {
        ui.notice.hidden = false;
        ui.notice.innerHTML = `This level needs ${missing.map((u) => NEED[u]).join(' and ')}, and this device doesn't seem to have one.<br>You can pass it: no points, it doesn't use a skip, and you can come back and solve it later on a device that has one.<br><button class="tmh-act" data-pass>Pass this level</button>`;
        ui.notice.querySelector('[data-pass]').onclick = passLevel;
      } else if (off.length && !(r && r.pts > 0)) {
        ui.notice.hidden = false;
        ui.notice.innerHTML = `${off.map((u) => (u === 'mic' ? '🎤' : '📷')).join(' ')} is off. Turn it on under ⚙ Sensors to play this one.`;
      } else { ui.notice.hidden = true; ui.notice.innerHTML = ''; }
    }
    function passLevel() {
      const n = st.cur;
      if (n >= N || (st.res[n] && st.res[n].pts > 0)) return;
      st.res[n] = { pts: 0, passed: true, hints: st.hints[n] || 0 };
      st.max = Math.max(st.max, n + 1); save(); loadLevel(n + 1);
    }

    function syncSensors() {
      const uses = (levels[st.cur - 1] && levels[st.cur - 1].uses) || [];
      if (uses.includes('mic') && st.sensors.mic) startMic(); else stopMic();
      if (uses.includes('cam') && st.sensors.cam) startCam(); else stopCam();
      updateSensorLine(); renderNotice();
    }
    function updateSensorLine(msg) {
      const on = [];
      if (mic.stream) on.push('🎤 listening');
      if (cam.stream) on.push('📷 watching');
      ui.sensorline.textContent = msg || on.join(' · ');
    }

    // device motion / orientation, plus window-position fallback
    let devLeanAt = 0, devLean = 0, lastShake = 0;
    const turn = { angle: 0, on: false, ptrs: new Map(), base: 0, ref: 0 };
    listen(root, 'deviceorientation', (e) => {
      if (e.gamma == null) return;
      const portraitScreen = !(screen.orientation && /landscape/.test(screen.orientation.type));
      const tilt = portraitScreen ? e.gamma : (screen.orientation && screen.orientation.angle === 90 ? e.beta : -e.beta);
      devLean = clamp(tilt / 35, -1, 1); devLeanAt = performance.now();
    });
    listen(root, 'devicemotion', (e) => {
      const a = e.acceleration && e.acceleration.x != null ? e.acceleration : null;
      let mag;
      if (a) mag = Math.hypot(a.x || 0, a.y || 0, a.z || 0);
      else if (e.accelerationIncludingGravity) { const g = e.accelerationIncludingGravity; mag = Math.abs(Math.hypot(g.x || 0, g.y || 0, g.z || 0) - 9.81); }
      const now = performance.now();
      if (mag > 13 && now - lastShake > 350) { lastShake = now; game.emit('shake'); }
    });
    function pollWindow(now) {
      // lean comes from turning the pyramid; a phone's real tilt counts too while the pyramid is upright
      if (Math.abs(turn.angle) > 2 || now - devLeanAt > 2000) S.lean = clamp(Math.sin((turn.angle * Math.PI) / 180) * 1.4, -1, 1);
      else S.lean = devLean;
      const z = curZoom();
      if (Math.abs(z - S.zoom) > 0.02) { S.zoom = z; game.emit('zoom', { z }); }
      const fs = isFull();
      if (fs !== S.fullscreen) { S.fullscreen = fs; game.emit('fullscreen', { on: fs }); }
    }

    // tabs
    let bc = null;
    const peers = new Map();
    try {
      bc = new BroadcastChannel('tellmehow');
      bc.onmessage = (ev) => {
        const m = ev.data || {};
        if (m.type === 'hb') peers.set(m.id, { seen: performance.now(), born: m.born });
        if (m.type === 'bye') peers.delete(m.id);
        if (m.type === 'lvl' && m.lvl === st.cur) game.emit('bc', { msg: m.msg });
      };
    } catch (e) { bc = null; }
    const tabId = uid();
    const born = Date.now() + Math.random();
    let lastTabs = 1, lastIdx = 0, lastHb = 0;
    function pollTabs(now) {
      if (!bc) return;
      if (now - lastHb > 1000) { lastHb = now; bc.postMessage({ type: 'hb', id: tabId, born }); }
      for (const [k, p] of peers) if (now - p.seen > 2600) peers.delete(k);
      const n = 1 + peers.size;
      const idx = [...peers.values()].filter((p) => p.born < born).length;
      if (n !== lastTabs || idx !== lastIdx) { lastTabs = n; lastIdx = idx; S.tabs = n; S.tabIndex = idx; game.emit('tabs', { n, index: idx }); }
    }

    // ---------------- main loop
    let last = performance.now(), lastSec = -1;
    const loop = setInterval(() => {
      const now = performance.now();
      const dt = Math.min(250, now - last); last = now;
      readMic(now); readCam(now); pollWindow(now); pollTabs(now);
      game.tick(dt);
      const d = new Date();
      if (d.getSeconds() !== lastSec) { lastSec = d.getSeconds(); ui.clock.textContent = d.toTimeString().slice(0, 8); }
    }, 40);
    cleanups.push(() => clearInterval(loop));

    // ---------------- pointer input (multi-touch aware)
    const btnAt = (x, y) => { const t = document.elementFromPoint(x, y); const b = t && t.closest && t.closest('.tmh-b'); return b && el.contains(b) ? +b.dataset.i : null; };
    const downs = new Map(); // pointerId -> press in progress
    let hoverI = null, lastMove = null, lastRclickAt = -1e9;
    const clicks = [[], [], [], [], [], []];
    const mods = (e) => ({ shift: e.shiftKey, alt: e.altKey, ctrl: e.ctrlKey, meta: e.metaKey });
    const turnable = () => ((levels[st.cur - 1] || {}).tools || []).includes('tilt');
    const pyrCenter = () => { const r = ui.pyr.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height * 0.58 }; };
    const angleOf = (x, y, c) => (Math.atan2(y - c.y, x - c.x) * 180) / Math.PI;
    const setAngle = (a) => {
      a = ((a + 540) % 360) - 180;
      turn.angle = a;
      ui.pyr.style.transform = Math.abs(a) < 0.5 ? '' : `rotate(${a.toFixed(1)}deg)`;
      S.angle = a;
    };
    const turnRef = () => {
      const pts = [...turn.ptrs.values()];
      if (pts.length >= 2) return angleOf(pts[1].x, pts[1].y, pts[0]);
      return angleOf(pts[0].x, pts[0].y, pyrCenter());
    };
    const lasso = { id: null, last: 0, sum: 0 };
    const seventh = { on: false, off: { x: 0, y: 0 }, el: null };
    const letterDrag = { el: null, ghost: null, id: null };
    listen(root, 'pointerdown', (e) => {
      audio();
      if (!modalClosed() || !el.contains(e.target)) return;
      // title letters you can pull down
      const letter = e.target.closest && e.target.closest('.tmh-letter');
      if (letter && !letter.classList.contains('used')) {
        letterDrag.el = letter; letterDrag.id = e.pointerId;
        const g = letter.cloneNode(true); g.className = 'tmh-letter tmh-letter-ghost';
        g.style.left = e.clientX + 'px'; g.style.top = e.clientY + 'px';
        document.body.appendChild(g); letterDrag.ghost = g; letter.classList.add('lifted');
        e.preventDefault(); return;
      }
      const onStageBg = e.target.closest('.tmh-stage') && !e.target.closest('.tmh-b') && !e.target.closest('.tmh-seventh');
      if (onStageBg && turnable()) {
        turn.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
        turn.base = turn.angle; turn.ref = turnRef(); turn.on = true;
        ui.stage.classList.add('turning');
        e.preventDefault(); return;
      }
      if (onStageBg) { lasso.id = e.pointerId; lasso.last = angleOf(e.clientX, e.clientY, pyrCenter()); lasso.sum = 0; }
      const b = e.target.closest && e.target.closest('.tmh-b');
      if (!b) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const i = +b.dataset.i;
      const d = { i, t: performance.now(), x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, lt: performance.now(), type: e.pointerType, lp: false, moved: 0, maxSpeed: 0, trail: [], slide: seventh.on && i === 4 };
      downs.set(e.pointerId, d);
      if (e.pointerType !== 'mouse') {
        e.preventDefault();
        d.timer = setTimeout(() => { if (downs.get(e.pointerId) === d && d.moved < 12) { d.lp = true; lastRclickAt = performance.now(); game.emit('rclick', { i, touch: true }); } }, 550);
      }
      game.emit('down', Object.assign({ i, touch: e.pointerType !== 'mouse' }, mods(e)));
    }, { passive: false });
    const scrib = { lastX: null, dir: 0, run: 0, flips: [], last: 0 };
    listen(root, 'pointermove', (e) => {
      if (letterDrag.ghost && e.pointerId === letterDrag.id) { letterDrag.ghost.style.left = e.clientX + 'px'; letterDrag.ghost.style.top = e.clientY + 'px'; return; }
      if (turn.ptrs.has(e.pointerId)) {
        turn.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
        let d = turnRef() - turn.ref; if (d > 180) d -= 360; if (d < -180) d += 360;
        setAngle(turn.base + d);
        return;
      }
      if (lasso.id === e.pointerId) {
        const a = angleOf(e.clientX, e.clientY, pyrCenter());
        let d = a - lasso.last; if (d > 180) d -= 360; if (d < -180) d += 360;
        lasso.last = a; lasso.sum += d;
        if (Math.abs(lasso.sum) >= 340) { lasso.sum = 0; game.emit('loop', {}); }
      }
      // scribble: fast side-to-side strokes anywhere over the game
      if (el.contains(e.target)) {
        const now = performance.now();
        if (scrib.lastX != null) {
          const dx = e.clientX - scrib.lastX;
          if (Math.abs(dx) >= 2) {
            const dir = Math.sign(dx);
            if (scrib.dir && dir !== scrib.dir) { if (scrib.run >= 18) scrib.flips.push(now); scrib.run = 0; }
            scrib.dir = dir; scrib.run += Math.abs(dx);
          }
        }
        scrib.lastX = e.clientX;
        scrib.flips = scrib.flips.filter((t) => now - t < 650);
        if (scrib.flips.length >= 5 && now - scrib.last > 500) { scrib.last = now; scrib.flips = []; game.emit('shake', { scribble: true }); }
      }
      const i = btnAt(e.clientX, e.clientY);
      if (i !== hoverI) {
        if (hoverI != null) game.emit('unhover', { i: hoverI });
        hoverI = i;
        if (i != null) game.emit('hover', { i, down: downs.size > 0 });
      }
      const dd = lastMove ? Math.hypot(e.clientX - lastMove.x, e.clientY - lastMove.y) : 0;
      lastMove = { x: e.clientX, y: e.clientY };
      game.emit('move', { nx: e.clientX / root.innerWidth, ny: e.clientY / root.innerHeight, d: dd });
      const d = downs.get(e.pointerId);
      if (d) {
        const now = performance.now();
        const step = Math.hypot(e.clientX - d.lx, e.clientY - d.ly), dt = Math.max(1, now - d.lt);
        d.moved += step; void dt;
        // speed = distance covered over the last ~150 ms (single events are too jittery to judge)
        d.trail.push({ t: now, s: d.moved });
        while (d.trail.length > 2 && now - d.trail[0].t > 150) d.trail.shift();
        const span = now - d.trail[0].t;
        if (span >= 60) d.maxSpeed = Math.max(d.maxSpeed, (d.moved - d.trail[0].s) / span);
        if (d.slide) {
          btns[4].style.transform = `translate(${seventh.off.x + e.clientX - d.x}px, ${seventh.off.y + e.clientY - d.y}px)`;
        } else if (d.type !== 'mouse') {
          const dy = (d.ly - e.clientY) * 3, dx = (d.lx - e.clientX) * 3;
          if (dy || dx) game.emit('wheel', { i: d.i, dy, dx });
        }
        d.lx = e.clientX; d.ly = e.clientY; d.lt = now;
      }
    });
    const endTurn = (e) => {
      if (!turn.ptrs.has(e.pointerId)) return false;
      turn.ptrs.delete(e.pointerId);
      if (turn.ptrs.size) { turn.base = turn.angle; turn.ref = turnRef(); }
      else { turn.on = false; ui.stage.classList.remove('turning'); }
      return true;
    };
    const finish = (e, cancelled) => {
      if (letterDrag.ghost && e.pointerId === letterDrag.id) {
        const ghost = letterDrag.ghost, src = letterDrag.el;
        letterDrag.ghost = null; ghost.remove(); src.classList.remove('lifted');
        const i = cancelled ? null : btnAt(e.clientX, e.clientY);
        if (i != null) { const was = game.lit[i]; game.emit('letterdrop', { i, ch: src.textContent }); if (game.lit[i] >= 1 && was < 1) src.classList.add('used'); }
        return;
      }
      if (endTurn(e)) return;
      if (lasso.id === e.pointerId) lasso.id = null;
      const d = downs.get(e.pointerId);
      if (!d) return;
      downs.delete(e.pointerId); clearTimeout(d.timer);
      const ms = performance.now() - d.t;
      game.emit('up', { i: d.i, ms });
      if (d.slide) {
        seventh.off.x += e.clientX - d.x; seventh.off.y += e.clientY - d.y;
        if (d.moved > 10) { game.emit('release', {}); return; }
      }
      const i = cancelled ? null : btnAt(e.clientX, e.clientY);
      if (!cancelled && !d.lp) {
        if (i === d.i) {
          const r = btns[i].getBoundingClientRect();
          const rx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2), ry = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
          game.emit('press', Object.assign({ i, ms, rx, ry, touch: d.type !== 'mouse' }, mods(e)));
          const now = performance.now();
          clicks[i] = clicks[i].filter((t) => now - t < 450).concat(now);
          if (clicks[i].length === 2) game.emit('dbl', { i });
          if (clicks[i].length === 3) { game.emit('triple', { i }); clicks[i] = []; }
        } else game.emit('drag', { from: d.i, to: i, maxSpeed: d.maxSpeed });
      }
      game.emit('release', {});
      if (d.type !== 'mouse' && hoverI != null && !downs.size) { game.emit('unhover', { i: hoverI }); hoverI = null; }
    };
    listen(root, 'pointerup', (e) => finish(e, false));
    listen(root, 'pointercancel', (e) => finish(e, true));
    listen(root, 'contextmenu', (e) => {
      const b = e.target.closest && e.target.closest('.tmh-b');
      if (!b || !el.contains(b)) return;
      e.preventDefault();
      if (performance.now() - lastRclickAt < 1000) return;
      game.emit('rclick', { i: +b.dataset.i });
    });
    listen(root, 'wheel', (e) => {
      if (!el.contains(e.target) || !e.target.closest('.tmh-stage')) return;
      e.preventDefault();
      const k = e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? 400 : 1;
      let dy = e.deltaY * k, dx = e.deltaX * k;
      // Shift + wheel means "sideways" to people, but some browsers (Chrome on Windows) still report it as vertical
      if (e.shiftKey && !dx && dy) { dx = dy; dy = 0; }
      game.emit('wheel', { dy, dx, shift: e.shiftKey, i: btnAt(e.clientX, e.clientY) });
    }, { passive: false });

    // ---------------- keyboard & text
    let lastTabKey = 0;
    const isField = (t) => t && (t.tagName === 'INPUT' || (t.tagName === 'TEXTAREA' && t !== ui.kbd) || t.isContentEditable);
    listen(document, 'keydown', (e) => {
      audio();
      if (e.key === 'Tab') lastTabKey = performance.now();
      if (isField(e.target) || !modalClosed()) { if (e.key === 'Escape') closeModal(); return; }
      if (e.target === ui.kbd && e.key && e.key.length === 1 && !e.ctrlKey && !e.metaKey) return; // handled by input event
      if ((e.ctrlKey || e.metaKey) && /^[cC]$/.test(e.key)) game.emit('copykey');
      if ((e.ctrlKey || e.metaKey) && /^[vV]$/.test(e.key)) game.emit('pastekey');
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key) && (e.target === document.body || el.contains(e.target))) e.preventDefault();
      if (turnable() && (e.key === '[' || e.key === ']')) setAngle(turn.angle + (e.key === '[' ? -6 : 6));
      game.emit('key', Object.assign({ key: e.key, code: e.code, repeat: e.repeat }, mods(e)));
    });
    listen(document, 'keyup', (e) => { if (!isField(e.target)) game.emit('keyup', { key: e.key }); });
    listen(ui.kbd, 'input', () => {
      const v = ui.kbd.value; ui.kbd.value = '';
      for (const ch of v) game.emit('key', { key: ch });
    });
    listen(el, 'focusin', (e) => {
      const b = e.target.closest && e.target.closest('.tmh-b');
      if (b) game.emit('focusbtn', { i: +b.dataset.i, keyboard: performance.now() - lastTabKey < 800 });
    });
    listen(document, 'copy', () => { game.emit('copy', { text: String(root.getSelection ? root.getSelection() : '') }); });
    listen(document, 'paste', (e) => { const t = (e.clipboardData || root.clipboardData); game.emit('paste', { text: t ? t.getData('text') : '' }); });
    let selT = null;
    listen(document, 'selectionchange', () => {
      clearTimeout(selT);
      selT = setTimeout(() => {
        const sel = root.getSelection ? root.getSelection() : null;
        const text = String(sel || '');
        const all = (document.body.innerText || '').length || 1;
        const spans = !!(sel && sel.containsNode && sel.containsNode(ui.lvnum, true) && sel.containsNode(ui.clock, true));
        game.emit('select', { text, ratio: spans ? 1 : text.length / all });
      }, 150);
    });

    // ---------------- environment events
    listen(root, 'hashchange', () => game.emit('hash', { hash: location.hash }));
    listen(root, 'popstate', () => game.emit('back'));
    listen(root, 'beforeprint', () => game.emit('print'));
    let hiddenAt = 0;
    listen(document, 'visibilitychange', () => {
      if (document.hidden) { hiddenAt = Date.now(); S.hidden = true; game.emit('hide'); }
      else { S.hidden = false; game.emit('show', { away: Date.now() - hiddenAt }); }
    });
    listen(root, 'resize', () => { const p = S.portrait; measure(); game.emit('resize', { w: S.w, h: S.h, portrait: S.portrait, flipped: p !== S.portrait }); });
    listen(root, 'online', () => { S.online = true; game.emit('online'); });
    listen(root, 'offline', () => { S.online = false; game.emit('offline'); });
    if (mq) { const f = (e) => { S.dark = e.matches; game.emit('theme', { dark: e.matches }); }; mq.addEventListener ? listen(mq, 'change', f) : mq.addListener(f); }
    listen(ui.dot, 'click', () => game.emit('cmd', { name: 'dot' }));
    listen(el.querySelector('.tmh-deep-switch'), 'click', () => game.emit('cmd', { name: 'deep' }));
    listen(el.querySelector('.tmh-say'), 'click', () => {
      const text = (levels[st.cur - 1] || {}).clue;
      if (!text || !root.speechSynthesis) return;
      root.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text); u.rate = 0.92; u.pitch = 0.8;
      root.speechSynthesis.speak(u);
    });

    // visits to other rccolamachine pages (logged by the site's TellMeHowTracker)
    function emitVisits() {
      let list = [];
      try { list = JSON.parse(localStorage.getItem(VISITS) || '[]'); } catch (e) { list = []; }
      const since = st.started[st.cur] || Date.now();
      game.emit('visits', { list: list.filter((v) => v && v.t >= since && v.p) });
    }
    listen(root, 'storage', (e) => { if (e.key === VISITS) emitVisits(); });

    // console API
    const SKIP = new Set(['then', 'toJSON', 'constructor', 'valueOf', 'toString', 'inspect', 'nodeType', 'tagName', 'length', 'prototype', '__proto__', 'asymmetricMatch', '$$typeof']);
    root.tellme = new Proxy({}, {
      get(_, name) {
        if (typeof name !== 'string' || SKIP.has(name)) return undefined;
        if (name === 'help') return () => 'Tell Me How. Some levels listen here.';
        return (...args) => { game.emit('cmd', { name, args }); return '…'; };
      },
    });
    cleanups.push(() => { try { delete root.tellme; } catch (e) { root.tellme = undefined; } });

    // ---------------- levels, hints, scoring
    function loadLevel(n) {
      n = clamp(n, 1, Math.min(N, st.max));
      st.cur = n; save();
      ui.pips.innerHTML = '';
      if (!st.started[n]) { st.started[n] = Date.now(); save(); }
      game.load(levels[n - 1]);
      const lv = levels[n - 1];
      setAngle(0); turn.ptrs.clear(); turn.on = false;
      ui.stage.classList.toggle('turnable', (lv.tools || []).includes('tilt'));
      ui.clue.textContent = lv.clue || '';
      ui.tools.querySelectorAll('.tmh-tool').forEach((t) => t.classList.toggle('lit', (lv.tools || []).includes(t.dataset.t)));
      ui.tools.classList.remove('intro'); void ui.tools.offsetWidth; ui.tools.classList.add('intro');
      renderHeader(); renderHints(); syncSensors();
      emitVisits();
    }
    function renderHeader() {
      const lv = levels[st.cur - 1], r = st.res[st.cur];
      ui.lvnum.textContent = `Level ${st.cur}`;
      if (!lettersOn) ui.lvname.textContent = lv.name;
      ui.score.innerHTML = `${hasTrophy() ? '<span class="tmh-pill gold">🏆</span>' : ''}<span class="tmh-pill accent">${total()} pts</span>${r ? (r.skipped ? '<span class="tmh-pill warn">skipped</span>' : r.passed ? '<span class="tmh-pill gold">passed</span>' : `<span class="tmh-pill primary">✓ ${r.pts}</span>`) : ''}`;
      const left = MAX_SKIPS - skipsUsed();
      if (skipArm == null) ui.skipBtn.textContent = `Skip (${left} left)`;
      ui.skipBtn.disabled = left <= 0 || !!r || st.cur >= N;
      ui.muteBtn.textContent = st.muted ? 'Sound off' : 'Sound on';
      const used = st.hints[st.cur] || 0;
      ui.hintBtn.textContent = used >= 3 ? 'No hints left' : `Hint ${used + 1}/3`;
      ui.hintBtn.disabled = used >= 3;
    }
    function renderHints() {
      const used = st.hints[st.cur] || 0;
      const lv = levels[st.cur - 1];
      ui.hints.innerHTML = lv.hints.slice(0, used).map((h) => `<li>${esc(h)}</li>`).join('');
      ui.hintcard.hidden = used === 0;
    }
    let hintArm = null;
    function hint() {
      const used = st.hints[st.cur] || 0;
      if (used >= 3) return;
      const solved = !!st.res[st.cur];
      if (!solved && (hintArm == null || performance.now() - hintArm > 4000)) {
        hintArm = performance.now();
        ui.hintBtn.textContent = `Again: now ${PTS[used + 1]} pts`;
        const armedAt = hintArm; setTimeout(() => { if (hintArm === armedAt) { hintArm = null; renderHeader(); } }, 4000);
        return;
      }
      hintArm = null;
      st.hints[st.cur] = used + 1; save();
      renderHeader(); renderHints();
    }
    let skipArm = null;
    function skip() {
      const n = st.cur;
      if (st.res[n] || n >= N || skipsUsed() >= MAX_SKIPS) return;
      if (skipArm == null || performance.now() - skipArm > 4000) {
        skipArm = performance.now();
        ui.skipBtn.textContent = 'Again: 0 pts, final';
        const armedAt = skipArm; setTimeout(() => { if (skipArm === armedAt) { skipArm = null; renderHeader(); } }, 4000);
        return;
      }
      skipArm = null;
      st.res[n] = { pts: 0, skipped: true, hints: st.hints[n] || 0 };
      st.max = Math.max(st.max, n + 1);
      save();
      loadLevel(n + 1);
    }
    function onWin() {
      sound('win');
      const n = st.cur;
      const used = st.hints[n] || 0;
      const first = !st.res[n] || !!st.res[n].passed;
      if (first) st.res[n] = { pts: PTS[used], hints: used };
      st.max = Math.max(st.max, Math.min(N, n + 1));
      save(); renderHeader();
      setTimeout(() => {
        if (st.cur !== n) return;
        const pw = PASSWORDS[n - 1];
        const final = n === N;
        const r = st.res[n];
        const ptsLine = r.skipped ? '0 pts <small>(this level was skipped)</small>'
          : `${first ? '+' + r.pts : r.pts} pts${used && first ? ` <small>(${used} hint${used > 1 ? 's' : ''})</small>` : ''}${first ? '' : ' <small>(already counted)</small>'}`;
        const trophy = final ? (hasTrophy() ? '<p class="tmh-trophy">🏆 Every level, no skips. The trophy is yours.</p>'
          : `<p><small>No trophy this time: ${skipsUsed()} skipped, ${N - solvedCount() - skipsUsed()} unsolved. Solve every level without skipping to earn it.</small></p>`) : '';
        openModal(`
          <h2>${final ? 'You did it.' : 'Solved!'}</h2>
          <p class="tmh-big">${ptsLine}</p>
          ${trophy}
          <p>Password: <code class="tmh-pw">${pw}</code><br><small>${final ? 'Total: ' + total() + ' pts.' : `Enter it any time to jump to level ${n + 1}.`}</small></p>
          <div class="tmh-row-btns">
            <button class="tmh-act" data-m="replay">↺ Replay</button>
            ${final ? '' : '<button class="tmh-act primary" data-m="next">Next level →</button>'}
          </div>`);
        ui.card.querySelector('[data-m=replay]').onclick = () => { closeModal(); delete st.started[n]; delete st.lvdata[n]; loadLevel(n); };
        const nx = ui.card.querySelector('[data-m=next]');
        if (nx) { nx.onclick = () => { closeModal(); loadLevel(n + 1); }; nx.focus(); }
      }, 900);
    }

    // ---------------- modals
    const modalClosed = () => ui.modal.hidden;
    function openModal(html) { ui.card.innerHTML = html + '<button class="tmh-act tmh-x" aria-label="Close">✕</button>'; ui.modal.hidden = false; ui.card.querySelector('.tmh-x').onclick = closeModal; }
    function closeModal() { ui.modal.hidden = true; ui.card.innerHTML = ''; }
    listen(ui.modal, 'pointerdown', (e) => { if (e.target === ui.modal) closeModal(); });

    function showLevels() {
      const cells = levels.map((lv, k) => {
        const n = k + 1, r = st.res[n], open = n <= st.max;
        return `<button class="tmh-act tmh-cell ${r ? (r.skipped ? 'skipped' : r.passed ? 'passed open' : 'solved p' + r.pts) : open ? 'open' : 'locked'} ${n === st.cur ? 'cur' : ''}" ${open ? '' : 'disabled'} data-n="${n}" title="${open ? esc(lv.name) : 'Locked'}">${n}</button>`;
      }).join('');
      openModal(`<h2>Levels</h2><p><small>${solvedCount()}/${N} solved · ${total()} pts · ${skipsUsed()}/${MAX_SKIPS} skips used · gold = no hints${hasTrophy() ? ' · 🏆' : ''}</small></p><div class="tmh-grid">${cells}</div>`);
      ui.card.querySelectorAll('.tmh-cell').forEach((c) => { c.onclick = () => { closeModal(); loadLevel(+c.dataset.n); }; });
      const cur = ui.card.querySelector('.tmh-cell.cur'); if (cur) cur.scrollIntoView({ block: 'center' });
    }
    function showPass() {
      openModal(`<h2>Password</h2><p><small>Every solved level gives you a password. Enter one to jump ahead.</small></p>
        <form class="tmh-passform"><input class="tmh-passin" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="PASSWORD"><button class="tmh-act primary">Go</button></form><p class="tmh-passmsg"></p>`);
      const form = ui.card.querySelector('form'), input = ui.card.querySelector('.tmh-passin'), msg = ui.card.querySelector('.tmh-passmsg');
      input.focus();
      form.onsubmit = (e) => {
        e.preventDefault();
        const text = input.value.trim();
        if (!text) return;
        if (game.emit('pass', { text }) === true) { closeModal(); return; }
        const cm = text.match(/^(?:tellme\.)?([a-z_]\w*)\s*\(.*\)\s*;?$/i);
        if (cm) { game.emit('cmd', { name: cm[1] }); closeModal(); return; }
        const idx = PASSWORDS.findIndex((p) => p.toLowerCase() === text.toLowerCase());
        if (idx < 0) { msg.textContent = 'Unknown password.'; return; }
        if (idx === N - 1) { msg.textContent = 'That is the final password. There is nothing after it.'; return; }
        st.max = Math.max(st.max, idx + 2); save(); closeModal(); loadLevel(idx + 2);
      };
    }
    function showSensors() {
      const hasMotionPerm = typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function';
      const row = (k, label, desc, on) => `<div class="tmh-sens"><div><b>${label}</b><br><small>${desc}</small></div><button class="tmh-act ${on ? 'primary' : ''}" data-s="${k}">${on ? 'On' : 'Turn on'}</button></div>`;
      openModal(`<h2>Sensors</h2><p><small>Some puzzles listen, watch or feel movement. Nothing is recorded or sent anywhere: sound and video are read on this device, only while a level uses them.</small></p>
        ${row('mic', '🎤 Microphone', 'Claps, quiet, singing', st.sensors.mic)}
        ${row('cam', '📷 Camera', 'Only brightness — is it covered?', st.sensors.cam)}
        ${hasMotionPerm ? row('motion', '📱 Motion', 'Optional: lets a phone\'s real tilt and shake count too (iPhone/iPad need permission)', st.sensors.motion) : ''}`);
      ui.card.querySelectorAll('[data-s]').forEach((b) => {
        b.onclick = async () => {
          const k = b.dataset.s;
          if (k === 'motion') {
            try { const a = await DeviceMotionEvent.requestPermission(); const o = DeviceOrientationEvent.requestPermission ? await DeviceOrientationEvent.requestPermission() : a; st.sensors.motion = a === 'granted' && o === 'granted'; } catch (e) { st.sensors.motion = false; }
          } else if (st.sensors[k]) {
            st.sensors[k] = false;
          } else {
            try {
              const s = await navigator.mediaDevices.getUserMedia(k === 'mic' ? { audio: true } : { video: true });
              s.getTracks().forEach((t) => t.stop());
              st.sensors[k] = true;
            } catch (e) { st.sensors[k] = false; alertIn(b, 'Permission was blocked. Check your browser’s site settings.'); }
          }
          save(); syncSensors();
          b.textContent = st.sensors[k] ? 'On' : 'Turn on'; b.classList.toggle('primary', !!st.sensors[k]);
        };
      });
    }
    const alertIn = (b, text) => { const p = document.createElement('p'); p.className = 'tmh-err'; p.textContent = text; b.parentNode.after(p); };
    function showHelp() {
      st.seenHelp = true; save();
      openModal(`<h2>Tell Me How</h2>
        <p>Light up all six buttons. That's the goal of every level.</p>
        <p><b>How</b> is the puzzle. Each of the 150 levels has its own rule, and working out the rule is the game.</p>
        <p>Every level opens with a <b>clue</b> (tap 🔈 to hear it) and a row of <b>tool lights</b>. 🖱 means the buttons themselves. The other lights tell you what else is in play this time. What each one asks of you is yours to discover.</p>
        <p>Buttons are numbered <b>1</b> (top), <b>2–3</b> (middle), <b>4–6</b> (bottom).</p>
        <p>A level is worth <b>10</b> points without hints. Each hint lowers it: 6, then 3, then 1. Mistakes are free, and often the best way to learn a rule.</p>
        <p>You have <b>3 skips</b>. A skipped level scores nothing and can't be scored later. Clear all 150 without skipping to earn the 🏆.</p>
        <p>Solving a level gives you a password, so you can pick up where you left off on another device.</p>
        <div class="tmh-row-btns"><button class="tmh-act primary" data-m="go">Play</button></div>`);
      ui.card.querySelector('[data-m=go]').onclick = closeModal;
    }


    // ---------------- toolbar
    listen(el.querySelector('.tmh-bar'), 'click', (e) => {
      const b = e.target.closest('[data-act]'); if (!b) return;
      const a = b.dataset.act;
      if (a === 'hint') hint();
      if (a === 'skip') skip();
      if (a === 'levels') showLevels();
      if (a === 'pass') showPass();
      if (a === 'sensors') showSensors();
      if (a === 'help') showHelp();
      if (a === 'kbd') { ui.kbd.classList.toggle('open'); if (ui.kbd.classList.contains('open')) ui.kbd.focus(); else ui.kbd.blur(); }
      if (a === 'mute') { st.muted = !st.muted; save(); renderHeader(); game.emit('mute', { muted: st.muted }); }
    });

    // ---------------- go
    loadLevel(st.cur);
    try {
      const nav = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
      if (nav && nav.type === 'reload') setTimeout(() => game.emit('reload', {}), 300);
    } catch (e) { /* old browser */ }
    if (!st.seenHelp) showHelp();

    return function destroy() {
      cleanups.forEach((f) => { try { f(); } catch (e) { /* ignore */ } });
      stopMic(); stopCam();
      if (bc) { try { bc.postMessage({ type: 'bye', id: tabId }); bc.close(); } catch (e) { /* ignore */ } }
      game.clearTimers(); flashTimers.forEach(clearTimeout);
      document.title = baseTitle;
      if (ac) try { ac.close(); } catch (e) { /* ignore */ }
      el.innerHTML = '';
    };
  }

  root.TellMeHow = { mount };
})(window);
