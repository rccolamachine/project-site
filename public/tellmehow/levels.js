/* TELL ME HOW — the 150 levels. Players number buttons 1–6: 1 = top, 2–3 = middle row, 4–6 = bottom row. */
(function (root) {
  'use strict';
  const isNode = typeof module !== 'undefined' && module.exports;
  const M = isNode ? require('./mechanics.js') : root.SixMech;
  const { ADJ, ROW, ROWS, MIRROR, COLS, COL } = M;
  const LO = [0, 1, 2, 3, 4, 5].map((i) => [i, ...ADJ[i]]);

  const PASSWORDS = (
    'EMBER LANTERN QUARTZ MAPLE COMET VELVET PEBBLE ORBIT HARBOR TINSEL ' +
    'FALCON MOSAIC PRISM CINDER WALNUT GLACIER SPROCKET MEADOW BEACON NECTAR ' +
    'TUNDRA ZEPHYR CANYON PIXEL RIDDLE SAFFRON MARBLE OYSTER THICKET BRAMBLE ' +
    'ANVIL GOBLIN HOLLOW JUNIPER KESTREL LAGOON MAGNET NOODLE OCELOT PAPRIKA ' +
    'QUILL RAVEN SPINDLE TOFFEE UMBRA VORTEX WICKER YONDER ZIGZAG ACORN ' +
    'BISCUIT CRICKET DYNAMO ECLIPSE FIDDLE GADGET HERON IGLOO JASPER KAZOO ' +
    'LOCKET MUFFIN NEBULA OBELISK PUFFIN QUASAR RUSTLE SORBET TEACUP URCHIN ' +
    'VIOLET WOMBAT XYLEM YODEL ZIRCON AMBER BOREAL CACTUS DOODLE EMBLEM ' +
    'FERRET GRAVEL HOPSCOTCH INKWELL JIGSAW KETTLE LYCHEE MOTHBALL NUTMEG ONYX ' +
    'PARSNIP QUOKKA RHUBARB SEQUIN TRUFFLE UKULELE VANILLA WAFFLE YARROW ZESTER ' +
    'ALCOVE BRONZE COBALT DRIZZLE ELFIN FOXGLOVE GUMBO HAZEL ICICLE JUBILEE ' +
    'KIWI LILAC MANGO NARWHAL OPAL PELICAN QUIVER RADISH SPARROW TURNIP ' +
    'UPLAND VERBENA WILLOW YAKSHAVE ZEBRA ARGYLE BANJO CLOVER DAHLIA EGRET ' +
    'FJORD GINGER HUMBUG IVORY JACKAL KOALA LIMPET MINNOW NIMBUS OTTER ' +
    'PLUM QUINCE ROBIN SABLE THISTLE UNICORN VOLCANO WREN YETI COMPASS POSTCARD SOUVENIR DETOUR CARAMEL DOMINO GAZEBO HAMMOCK JAMBOREE KINDLE MERINGUE NOVA OBOE PAGODA QUILT RIPPLE SPROUT TORNADO UMBRELLA VELCRO WHISTLE XENON YOGURT ZODIAC ANCHOR BAGEL CATKIN DRAGNET ELBOW FROSTING HOWDUNIT'
  ).split(' ');

  // ---- extra one-off mechanics
  const abacus = () => ({
    setup(g) { g.s.v = 0; },
    on: { press(g, d) { g.s.v = (g.s.v + d.i + 1) % 64; for (let i = 0; i < 6; i++) g.set(i, (g.s.v >> i) & 1); } },
  });
  const calc = () => ({
    setup(g) { g.s.v = 0; },
    on: {
      press(g, d) {
        let v = g.s.v;
        if (d.i === 0) v = Math.min(63, v + 1);
        if (d.i === 1) v = (v * 2) & 63;
        if (d.i === 2) v = Math.max(0, v - 1);
        if (d.i === 3) v = v >> 1;
        if (d.i === 4) { let r = 0; for (let k = 0; k < 6; k++) if (v & (1 << k)) r |= 1 << (5 - k); v = r; }
        if (d.i === 5) v = 0;
        g.s.v = v;
        for (let i = 0; i < 6; i++) g.set(i, (v >> i) & 1);
      },
    },
  });
  const mirrorLO = (start) => ({
    setup(g) { g.setAll(start); },
    on: {
      rclick(g, d) { const m = MIRROR[d.i]; [m, ...ADJ[m]].forEach((j) => g.toggle(j)); },
      press(g) { g.setAll(start); g.fail(); },
    },
  });
  const keyLO = (start) => ({
    setup(g) { g.setAll(start); },
    on: {
      key(g, d) { if (/^[1-6]$/.test(d.key || '') && !d.repeat) { const i = +d.key - 1; [i, ...ADJ[i]].forEach((j) => g.toggle(j)); } },
      press(g, d) { g.flashSilent(d.i, 120); },
    },
  });
  const melodyLevel = (freqs) => {
    const m = M.melody(freqs);
    return Object.assign({}, m, { on: { press(g, d) { if (g.s.k < 6) g.tone(d.i, 250); m.on.press(g, d); } } });
  };
  const crossMap = [0, 1, 2, 3, 4, 5].map((i) => [...new Set([...ROWS[ROW[i]], ...COLS[COL[i]]])]);
  const DL = [[0, 1, 3], [2, 4], [5]], DR = [[0, 2, 5], [1, 4], [3]];
  const diagMap = [0, 1, 2, 3, 4, 5].map((i) => [...new Set([...DL.find((l) => l.includes(i)), ...DR.find((l) => l.includes(i))])]);
  const gcd = (a, b) => (b ? gcd(b, a % b) : a);
  const nums = [1, 2, 3, 4, 5, 6];
  const multMap = nums.map((n) => nums.filter((m) => m % n === 0).map((m) => m - 1));
  const divMap = nums.map((n) => nums.filter((m) => n % m === 0).map((m) => m - 1));
  const facMap = nums.map((n) => nums.filter((m) => (n === 1 ? m === 1 : gcd(n, m) > 1)).map((m) => m - 1));

  // secrets tests helpers
  const S = {
    dbl: (i) => (t, d) => t === 'dbl' && d.i === i,
    holdUp: (i, ms) => (t, d) => t === 'up' && d.i === i && d.ms >= ms,
    rclick: (i) => (t, d) => t === 'rclick' && d.i === i,
    hoverFor: (i, ms) => (t, d, g) => {
      if (t === 'hover' && d.i === i) g.s.hv[i] = g.t;
      if (t === 'unhover' && d.i === i) delete g.s.hv[i];
      return t === 'tick' && g.s.hv[i] != null && g.t - g.s.hv[i] >= ms;
    },
    shift: (i) => (t, d) => t === 'press' && d.i === i && !!d.shift,
    wheel: (i, amt) => (t, d, g) => { if (t === 'wheel' && d.i === i) g.s.wh += Math.abs(d.dy); return t === 'wheel' && g.s.wh >= amt; },
    evt: (name) => (t) => t === name,
    chord: (i) => (t, d, g) => t === 'press' && d.i === i && [...g.held].some((x) => x !== i),
    triple: (i) => (t, d) => t === 'triple' && d.i === i,
    centre: (i) => (t, d) => t === 'press' && d.i === i && Math.hypot(d.rx || 0, d.ry || 0) <= 0.3,
    dragFrom: (i) => (t, d) => t === 'drag' && d.from === i,
    tabFocus: (i) => (t, d) => t === 'focusbtn' && d.i === i && d.keyboard,
    alt: (i) => (t, d) => t === 'press' && d.i === i && !!d.alt,
  };

  const SENS = { mic: 'needs the microphone', cam: 'needs the camera', motion: 'reads tilt and movement' };
  void SENS;

  // L(name, [h1, h2, h3], body, test)
  const L = (name, hints, body, test, extra) => Object.assign({ name, hints, test }, body, extra || {});
  const p = (h, ...is) => is.forEach((i) => h.press(i));

  const levels = [
    // ================= CHAPTER 1 — TOUCH =================
    L('First Light', ['Just press.', 'Every button wants to be pressed once.', 'There are six. Have you pressed every one?'],
      M.setSelf(), (h) => p(h, 0, 1, 2, 3, 4, 5)),
    L('Flip', ["Some are already on. Pressing changes a button's mind.", 'Each press flips that button between on and off.', 'Look at which ones are dark. Those are the only ones that need you.'],
      M.toggle([[0], [1], [2], [3], [4], [5]], [1, 0, 0, 1, 0, 1]), (h) => p(h, 1, 2, 4)),
    L('Elsewhere', ["The button you press isn't the one that changes.", 'Each button flips exactly one other button. Map them out.', 'Press one button at a time and watch which light changes. Write down the pairs.'],
      M.toggle([[5], [3], [0], [4], [1], [2]], [1, 1, 0, 0, 0, 0]), (h) => p(h, 0, 1, 3, 5)),
    L('Neighbours', ['Pressing a button helps the buttons around it.', 'A press lights the buttons touching it — never itself.', 'The middle row touches more buttons than anything else.'],
      M.neighboursSet(), (h) => p(h, 1, 2)),
    L('Top Down', ['Order matters. A wrong press resets everything.', 'Read the pyramid like a page.', 'Start at the top. On each row, left before right.'],
      M.order([0, 1, 2, 3, 4, 5]), (h) => p(h, 0, 1, 2, 3, 4, 5)),
    L('Ground Up', ['Order matters again — but not the obvious order.', 'Build it the way you would build a real pyramid.', 'Real pyramids start at the ground.'],
      M.order([3, 4, 5, 1, 2, 0]), (h) => p(h, 3, 4, 5, 1, 2, 0)),
    L('Two Taps', ['Half-lit is not lit.', 'Every button needs a little more encouragement.', 'Watch a button get brighter with each press. How many presses until it\'s fully lit?'],
      M.taps(() => 2), (h) => p(h, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5)),
    L('Long Press', ["Quick presses won't do it.", 'Patience, at your fingertip.', 'Keep your finger down and let the light fill all the way before letting go.'],
      M.hold(800), (h) => [0, 1, 2, 3, 4, 5].forEach((i) => h.hold(i, 900))),
    L('Double Tap', ["One press isn't enough, but speed matters.", 'Think about how you open a folder.', 'Two quick clicks on the same button.'],
      M.dbl(), (h) => [0, 1, 2, 3, 4, 5].forEach((i) => h.emit('dbl', { i }))),
    L('Look, No Hands', ['Clicking makes things worse here.', "Don't press — just visit.", 'Your pointer can light things just by passing over them. On a phone, slide in from the edge.'],
      M.hover(), (h) => [0, 1, 2, 3, 4, 5].forEach((i) => h.emit('hover', { i }))),
    L('Hurry', ["Lights don't stay on for long.", 'Each light lasts about three seconds.', 'Plan your route first, then go fast.'],
      M.fade(3000), (h) => p(h, 0, 1, 2, 3, 4, 5)),
    L('Contagion', ['Light spreads.', 'A button can only light if a lit button is touching it.', 'The top is already lit. Work outward from it, one neighbour at a time.'],
      M.contagion(), (h) => p(h, 1, 2, 3, 4, 5)),
    L('Foundations', ['Nothing floats.', 'A button can only light if both buttons beneath it are lit.', 'Which buttons have nothing beneath them? Those can always light.'],
      M.support({ 0: [1, 2], 1: [3, 4], 2: [4, 5] }), (h) => p(h, 3, 4, 5, 1, 2, 0)),
    L('Count Up', ['Each button has its own number.', 'Count carefully — one press too many and that button starts over.', 'Count from the top: the first button wants one press, the next wants two…'],
      M.taps((i) => i + 1), (h) => [0, 1, 2, 3, 4, 5].forEach((i) => { for (let k = 0; k <= i; k++) h.press(i); })),
    L('Ladder', ['Each press changes two buttons.', 'A button flips itself and the next one in reading order (6 only flips itself).', 'Fix button 1 first, then 2, then 3. A press only affects its own button and the next one.'],
      M.toggle([[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5]], [0, 1, 1, 0, 0, 0]), (h) => p(h, 0, 1, 2, 4)),
    L('Keys', ["Your mouse isn't the only way in.", 'Look down at your keyboard. (On a phone, tap ⌨ first.)', 'The number row on your keyboard.'],
      M.keys(['1', '2', '3', '4', '5', '6']), (h) => '123456'.split('').forEach((k) => h.key(k))),
    L('The Other Click', ['Left is wrong.', 'Try the other mouse button. (On a phone, long-press.)', 'Click with the other mouse button. On a phone, press and hold.'],
      M.rclick(), (h) => [0, 1, 2, 3, 4, 5].forEach((i) => h.emit('rclick', { i }))),
    L('Wheel', ['Your mouse has more than buttons.', 'Something on your mouse rolls.', 'Point at a button and roll.'],
      M.wheel(), (h) => [0, 1, 2, 3, 4, 5].forEach((i) => { for (let k = 0; k < 8; k++) h.emit('wheel', { i, dy: 100 }); })),
    L('Patience', ['Try doing less.', "Don't touch anything — not even the mouse.", 'Let go of the mouse, sit back and watch.'],
      M.patience(2500), (h) => h.wait(15500)),
    L('Echo', ['Watch, then repeat.', 'The buttons flash a sequence of five. A wrong answer replays it.', 'Watch the whole pattern before pressing anything. It replays if you get it wrong.'],
      M.simon({ len: 5 }), (h) => h.simon()),

    // ================= CHAPTER 2 — REACH =================
    L('Opposite of Dim', ['The level name is a clue.', 'Spell it on your keyboard. (On a phone, tap ⌨.)', 'A six-letter word meaning full of light.'],
      M.typeWord('bright'), (h) => 'bright'.split('').forEach((k) => h.key(k))),
    L('Come Back', ['The game misses you when you are gone.', 'Go somewhere else for a moment, then return.', 'Each return lights two. Count how many trips that takes.'],
      M.withTell(M.comeBack(), 'see you soon'), (h) => { for (let k = 0; k < 3; k++) { h.emit('hide'); h.wait(500); h.emit('show', { away: 500 }); } }),
    L('Turnaround', ['Change your point of view.', 'The shape of the window matters — tall or wide.', 'Watch the lights while you turn your phone or resize the window.'],
      M.withTell(M.turn(), (g) => (g.sense.portrait ? '▯' : '▭')), (h) => { [true, false, true].forEach((pt) => h.emit('resize', { portrait: pt })); }),
    L('Reflection', ["What you press isn't what changes — but it's close.", "Each button flips its reflection across the pyramid's centre line.", 'Imagine a line down the middle. Every button\'s twin is on the other side.'],
      M.toggle([0, 1, 2, 3, 4, 5].map((i) => [MIRROR[i]]), [0, 1, 0, 0, 1, 1]), (h) => p(h, 0, 1, 5)),
    L('Shift Work', ['A plain click wipes the board.', 'Hold something down while you click. (On a phone, long-press.)', 'The key you hold for capital letters.'],
      M.shift(), (h) => [0, 1, 2, 3, 4, 5].forEach((i) => h.press(i, { shift: true }))),
    L('Carousel', ['The top button is different from the rest.', 'Only the top button switches itself. Every other button spins the lights one step around the edge.', 'Light the top, then move it out of the way. Repeat.'],
      M.carousel(), (h) => p(h, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0)),
    L('Bridges', ['Clicking alone does nothing.', 'Connect them.', 'Press on one button, drag, and let go on a different one.'],
      M.bridges(), (h) => [[0, 1], [2, 3], [4, 5]].forEach(([a, b]) => h.emit('drag', { from: a, to: b }))),
    L('Address', ['Six blanks under the pyramid. Where else on your screen could you type?', 'Look at the address bar at the very top of the browser. Add a # to the end of the address, type after it, and press Enter.', 'Each letter after the # fills one blank.'],
      M.hashLen(), (h) => h.emit('hash', { hash: '#abcdef' })),
    L('Midnight', ['Your device has moods.', 'Switch your system between light and dark appearance.', 'Look in your system settings for Appearance.'],
      M.withTell(M.theme(), (g) => (g.sense.dark ? '☾' : '☼')), (h) => { h.emit('theme', { dark: true }); h.emit('theme', { dark: false }); }),
    L('Restless', ['Stillness gets you nowhere.', 'Keep the pointer moving — lots of distance, no long pauses.', 'Distance adds up, and stopping drains it. Keep moving.'],
      M.restless(), (h) => { for (let k = 0; k < 100; k++) { h.emit('move', { d: 100, nx: 0.5, ny: 0.5 }); h.wait(20); } }),
    L('Six Rooms', ['The whole window is part of the puzzle.', 'The window is split into six invisible rooms: two rows of three.', 'Top-left, top-middle, top-right… visit every part of the window.'],
      M.rooms(), (h) => [[0.1, 0.1], [0.5, 0.1], [0.9, 0.1], [0.1, 0.9], [0.5, 0.9], [0.9, 0.9]].forEach(([nx, ny]) => h.emit('move', { nx, ny, d: 5 }))),
    L('Copycat', ['Something faint is written below the buttons.', 'It is a word worth duplicating.', 'Look for very faint text below the buttons. Select it.'],
      M.copyWord('ember'), (h) => h.emit('copy', { text: 'ember' })),
    L('Import', ['Bring something in from outside.', 'The game counts whatever you give it.', 'Copy something at least six characters long, then paste it here.'],
      M.paste(), (h) => h.emit('paste', { text: 'hello!' })),
    L('Unplugged', ['You are too connected.', 'The game wants you off the internet for a moment.', 'Wi-Fi off. Or airplane mode on.'],
      M.withTell(M.offline(), (g) => (g.sense.online ? '((•)) online' : '(( )) offline')), (h) => h.emit('offline')),
    L('Magnify', ['Get a closer look.', 'Make everything bigger.', 'Make the page bigger — about one and a half times.'],
      M.withTell(M.zoom(), (g) => Math.round((g.sense.zoom / (g.s.z0 || 1)) * 100) + '%'), (h) => h.emit('zoom', { z: 1.5 })),
    L('Clockwork', ['Timing matters.', 'Watch the clock in the corner — specifically the seconds.', 'Six buttons, sixty seconds. Divide.'],
      M.clockwork(), (h) => [0, 1, 2, 3, 4, 5].forEach((i) => { h.setClock(i * 1000 + 100); h.press(i); })),
    L('Tab Order', ["Clicking won't help.", 'Use the keyboard to move around the page.', 'Put the mouse down. Tab.'],
      M.withTell(M.tabOrder(), '⇥'), (h) => [0, 1, 2, 3, 4, 5].forEach((i) => h.emit('focusbtn', { i, keyboard: true }))),
    L('Thirty Lives', ['A famous cheat code.', 'Up, up, …', 'A famous code from old Konami games. It starts: up, up, down, down…'],
      M.konami(), (h) => ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'].forEach((k) => h.key(k))),
    L('Invisible Ink', ['There is more on this page than you can see.', 'Something is written in invisible ink just below the buttons. Highlight it.', 'Drag across the empty space under the pyramid to highlight it.'],
      M.withSetup(M.order([5, 0, 4, 1, 3, 2]), (g) => g.ghost('press 6 · 1 · 5 · 2 · 4 · 3')), (h) => p(h, 5, 0, 4, 1, 3, 2)),
    L('Headline', ['Look beyond the page.', "Check the browser tab's title.", 'Look at the browser tab, above the address bar.'],
      M.withSetup(M.order([1, 4, 0, 5, 2, 3]), (g) => g.title('2 › 5 › 1 › 6 › 3 › 4')), (h) => p(h, 1, 4, 0, 5, 2, 3)),
    L('Under the Hood', ['The answer is written down — just not on screen.', 'Every web page has a source. View it (Ctrl+U, or put view-source: in front of the address).', 'Right-click the page, choose View Page Source and search for “Under the Hood”.'],
      M.withTell(M.order([3, 0, 5, 2, 4, 1]), '</>'), (h) => p(h, 3, 0, 5, 2, 4, 1)),
    L('Crowd', ["One isn't enough.", 'Open this game again in another tab or window.', 'Each copy of the game lights two buttons.'],
      M.withTell(M.tabs(), (g) => '▣ '.repeat(Math.max(1, g.sense.tabs)).trim()), (h) => h.emit('tabs', { n: 3 })),
    L('Hard Copy', ['Some things belong on paper.', 'Ask your browser to put this on paper.', 'Ctrl+P (Cmd+P on a Mac).'],
      M.withTell(M.print(), '⎙'), (h) => h.emit('print')),
    L('Wake Up', ['Developers have a different view of this page.', "Open your browser's developer console (F12, or Cmd+Option+J on a Mac) and read it.", 'The console speaks first. Read it and do what it suggests.'],
      M.withTell(M.console('wake', 'Tell Me How is asleep. Try tellme.wake()'), 'z z z'), (h) => h.emit('cmd', { name: 'wake' })),
    L('Everything', ['Grab it all.', 'Highlight. Everything.', 'Ctrl+A (Cmd+A on a Mac).'],
      M.withTell(M.selectAll(), '[ · · · ]'), (h) => h.emit('select', { ratio: 0.95 })),

    // ================= CHAPTER 3 — SENSE =================
    L('Applause', ['This one is listening. (Turn on the microphone under ⚙ Sensors.)', 'Make a sharp noise.', 'Check the mic is on under ⚙ Sensors, then make sharp noises.'],
      M.clap(), (h) => { for (let k = 0; k < 6; k++) h.emit('clap'); }),
    L('Hush', ['This one is listening. (⚙ Sensors → microphone.)', 'Noise sets you back.', 'Mic on, then not a sound. Count slowly to eight.'],
      M.hush(8000), (h) => { h.sense('mic', { active: true, vol: 0.005, pitch: 0 }); h.wait(8200); }),
    L('Scales', ['This one is listening. (⚙ Sensors → microphone.)', 'The pyramid has a low end and a high end.', 'Three rows, three pitches. Low is at the bottom.'],
      M.sing(), (h) => [150, 400, 900].forEach((pitch) => { h.sense('mic', { active: true, vol: 0.1, pitch }); h.wait(800); })),
    L('Blindfold', ['This one is watching. (⚙ Sensors → camera.)', 'It is too bright in here.', 'Not the mic — the camera. Put your finger over it and wait.'],
      M.blindfold(3000), (h) => { h.sense('cam', 0.01); h.wait(3200); }),
    L('Blink', ['This one is watching. (⚙ Sensors → camera.)', 'Darkness, then light.', 'Darkness alone isn\'t enough. Each time the light comes back, something happens.'],
      M.blink(), (h) => { for (let k = 0; k < 6; k++) { h.emit('cover'); h.emit('uncover'); } }),
    L('Lean', ['This pyramid is not bolted down.', 'Grab the empty space around the buttons and drag in a circle. (On a phone, tilting works too.)', 'Hold it tipped one way for a second, then the other way, then perfectly upright.'],
      M.lean(), (h) => [-0.8, 0.8, 0].forEach((l) => { h.sense('lean', l); h.wait(1100); })),
    L('Stir', ['Stirring helps.', 'Something needs to move — fast, back and forth. (Phones can also be shaken.)', 'Short, quick side-to-side strokes, like scrubbing out a mistake. More than once.'],
      M.shake(), (h) => { for (let k = 0; k < 6; k++) h.emit('shake'); }),
    L('Seesaw', ['Back and forth.', 'The pyramid turns. Grab the empty space around the buttons.', 'Tip it one way, then the other, again and again.'],
      M.seesaw(), (h) => { for (let k = 0; k < 8; k++) { h.sense('lean', k % 2 ? 0.8 : -0.8); h.wait(60); } }),
    L('Bullseye', ['Close is not good enough.', 'Aim for the middle.', 'Hit the exact centre of each button.'],
      M.bullseye(0.35), (h) => [0, 1, 2, 3, 4, 5].forEach((i) => h.press(i, { rx: 0.05, ry: 0.05 }))),
    L('Whack', ['Quick reflexes.', 'A button flashes. Catch it.', 'Only the flashing button counts, and only while it\'s flashing.'],
      M.whack(), (h) => { for (let k = 0; k < 400 && !h.g.won; k++) { if (h.g.s.target != null) h.press(h.g.s.target, {}, 10); else h.wait(50); } }),
    L('Chase', ['Something is going round.', 'Catch the travelling light.', 'Watch the dim light go round. Press its button just as it arrives.'],
      M.chase(500), (h) => { for (let k = 0; k < 400 && !h.g.won; k++) { h.wait(30); const i = M.RING[h.g.s.pos]; if (!h.g.s.lock[i]) h.press(i, {}, 5); } }),
    L('Mayday', ['Send a message.', 'Short and long presses, like a telegraph key.', 'Short and long presses on one button. The most famous distress signal there is.'],
      M.morseKey('sos'), (h) => h.morse('... --- ...')),
    L('Metronome', ['Listen for the beat. (Sound on.)', 'Every second there is a click. Press on it.', 'Turn the sound on. Press with the click, not after it.'],
      M.metronome(1000), (h) => { for (let k = 0; k < 6; k++) { h.waitUntil(() => h.g.t - h.g.s.beat < 40 && h.g.s.beat > 0); h.press(0, {}, 5); h.wait(500); } }),
    L('Six Seconds', ['Patience at your fingertip — exactly.', 'There is a perfect length of time.', 'Count slowly in your head: one-Mississippi, two-Mississippi…'],
      M.holdExact(6000, 300), (h) => h.hold(2, 6000)),
    L('Slow Hands', ['Slow down.', 'Too fast resets; too slow starts over.', 'Count to four between presses.'],
      M.slowHands(3000, 5000), (h) => { for (let k = 0; k < 6; k++) { h.press(0); h.wait(3800); } }),
    L('Stripes', ["Sometimes it works, sometimes it doesn't.", "Watch the clock's seconds.", 'Use the clock in the corner. Some ten-second windows work and some don\'t.'],
      M.stripes(), (h) => { h.setClock(1000); p(h, 0, 1, 2, 3, 4, 5); }),
    L('Hide and Seek', ['Count to ten.', 'Go away. Long enough.', 'Stay away longer than feels necessary.'],
      M.withTell(M.hideSeek(10000), '1, 2, 3 …'), (h) => { h.emit('hide'); h.wait(10500); h.emit('show', { away: 10500 }); }),
    L('Typist', ['Your keyboard is involved. (On a phone, tap ⌨.)', 'Speed matters.', 'Type anything at all. Type fast.'],
      M.typist(60, 10000), (h) => { for (let k = 0; k < 60; k++) { h.key('x'); h.wait(50); } }),
    L('Deep', ['There is more to this page.', 'Go down. Way down.', 'Keep scrolling, past where the page seems to end.'],
      M.cmdAll('deep', 'deep'), (h) => h.emit('cmd', { name: 'deep' })),
    L('The Switch', ['Look carefully around the edges.', 'There is something tiny you can press.', 'The bottom-right corner of the window. Very small.'],
      M.cmdAll('dot', 'dot'), (h) => h.emit('cmd', { name: 'dot' })),
    L('Home Row', ['Your fingers rest somewhere.', 'Touch typists know this row.', 'The middle row of letters, starting under your left little finger.'],
      M.keys(['a', 's', 'd', 'f', 'g', 'h']), (h) => 'asdfgh'.split('').forEach((k) => h.key(k))),
    L('Cursor', ["Clicks don't count here.", 'Move with the arrow keys, select with another key. (On a phone, tap ⌨ and use W A S D.)', 'Arrow keys move the dim light; Space or Enter picks.'],
      M.cursor(), (h) => ['Enter', 'ArrowDown', 'Enter', 'ArrowRight', 'Enter', 'ArrowDown', 'Enter', 'ArrowLeft', 'Enter', 'ArrowRight', 'ArrowRight', 'Enter'].forEach((k) => h.key(k))),
    L('Hot Potato', ['Keep up.', 'Lights keep going out. Be faster than they are.', 'Speed beats strategy. Just press as fast as you can.'],
      M.hotPotato(700), (h) => { for (let k = 0; k < 20 && !h.g.won; k++) h.press(0, {}, 50); }),
    L('Silence Is Golden', ['Take the name literally.', "Turn something off. Not your computer.", 'There\'s a speaker icon in the toolbar.'],
      M.mute(), (h) => h.emit('mute', { muted: true })),
    L('Day One', ['Remember where you started.', 'You were given a password at the end of level 1.', 'You got it when you finished level 1. Replay level 1 if you\'ve forgotten it, then use the Password box.'],
      M.recall(() => PASSWORDS[0]), (h) => h.emit('pass', { text: PASSWORDS[0] })),

    // ================= CHAPTER 4 — LOGIC =================
    L('Lights Out', ['The classic.', 'Each button flips itself and every button touching it.', 'It can be done in three presses, and no button needs pressing twice.'],
      M.lightsOut([1, 0, 0, 1, 0, 1]), null),
    L('Neighbourly', ['Like the last one, with a twist.', 'A button flips the buttons touching it — but not itself.', 'Two presses are enough, and no button needs pressing twice.'],
      M.toggle(ADJ, [0, 1, 0, 1, 0, 0]), null),
    L('Crossroads', ['Lines matter.', 'A button flips its whole row and its column (left, centre or right).', 'Four presses, none repeated.'],
      M.toggle(crossMap, [0, 1, 1, 1, 0, 0]), null),
    L('Diagonals', ['Lines again, but slanted.', 'A button flips everything on both diagonals running through it.', 'Three presses, none repeated.'],
      M.toggle(diagMap, null), null),
    L('Abacus', ['Count the lights in a new way.', 'The lights are a binary number (1 = 1, 2 = 2, 3 = 4 … 6 = 32). Each button adds its own number.', 'You need 63 — all six lit. Use the biggest button a lot.'],
      abacus(), (h) => p(h, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 2), { pure: true }),
    L('Path', ['Lights follow you — if you stay close.', "Pressing a button that isn't touching the last one you pressed turns the last one off.", 'Every press has to touch the one before it. Find a route through all six that never jumps.'],
      M.path(), (h) => p(h, 0, 1, 3, 4, 2, 5)),
    L('Triangles', ['Three of a kind.', 'Press three buttons that form a small triangle, one after another.', 'There are three upright triangles: the one at the top and the two along the bottom.'],
      M.triangles(), (h) => p(h, 0, 1, 2, 1, 3, 4, 2, 4, 5)),
    L('Partners', ['Everything has a partner.', 'Partners are reflections across the centre line. Buttons on the line are their own partners.', 'Press a button, then its reflection. A button on the centre line is its own reflection.'],
      M.pairs(), (h) => p(h, 1, 2, 3, 5, 0, 0, 4, 4)),
    L('Spread', ['Light moves outward.', 'Only a lit button can be pressed. It flips everything touching it.', 'Three presses. You can only begin with a lit button.'],
      M.spread([1, 0, 1, 0, 0, 0]), null),
    L('Contrary', ['Contrary buttons.', 'A button flips everything except itself.', 'Pressing every button once flips each light five times. Which presses could you leave out?'],
      M.toggle([0, 1, 2, 3, 4, 5].map((i) => [0, 1, 2, 3, 4, 5].filter((j) => j !== i)), [1, 0, 1, 0, 0, 0]), (h) => p(h, 1, 3, 4, 5)),
    L('Even Odds', ['It depends how many are lit.', 'With an even number lit, a button flips itself. With an odd number lit, it flips its reflection.', 'Four presses, using only two different buttons.'],
      M.parity([1, 0, 0, 0, 1, 0]), null),
    L('Traffic Light', ['Three colours this time.', 'A press advances itself and its neighbours: dark → red → lit → dark.', 'Order doesn\'t matter — only how many times each button is pressed. Nine presses in all.'],
      M.cyclic(3, LO, null, [null, '#ff3344', null]), null),
    L('Shifty', ['The button you press is not quite the one that flips.', 'It flips the button that many places further on, where "that many" is how many are lit (wrapping 6 → 1).', 'Four presses. Start with button 1.'],
      M.shifty([0, 1, 0, 0, 0, 1]), null),
    L('Trickle Down', ['Nothing floats — but upside down.', 'A button lights only if the button(s) directly above it are lit.', 'Start at the top and work down.'],
      M.support({ 1: [0], 2: [0], 3: [1], 4: [1, 2], 5: [2] }), (h) => p(h, 0, 1, 2, 3, 4, 5)),
    L('Odd Company', ['Company matters.', 'If an odd number of its neighbours are lit, a press flips the button. Otherwise it flips the neighbours instead.', 'Five presses, starting with button 1.'],
      M.oddNeighbours([0, 1, 1, 0, 1, 0]), null),
    L('Multiples', ['Numbers, numbers.', 'Button N flips every button whose number is a multiple of N.', 'Button 1 flips everything. Tidy up the rest from there.'],
      M.toggle(multMap, [0, 1, 0, 1, 0, 0]), (h) => p(h, 0, 1, 5)),
    L('Divisors', ['Numbers, the other way round.', 'Button N flips every button whose number divides N.', 'Bigger numbers have more divisors. Three presses.'],
      M.toggle(divMap, [0, 0, 0, 0, 0, 1]), (h) => p(h, 2, 3, 4)),
    L('Turntable', ['Things go round.', 'The corners spin their little triangle. 2 and 3 spin the centre triangle. Only 5 flips itself.', 'Seven presses, using only 2, 5 and 6.'],
      M.turntable([1, 0, 0, 1, 0, 0]), null),
    L('Echo II', ['You know this one.', 'Longer this time — eight.', 'Write the sequence down as it plays.'],
      M.simon({ len: 8 }), (h) => h.simon()),
    L('Rewind', ['Watch, then repeat — but not forwards.', 'Reverse it.', 'Write it down, then read it backwards.'],
      M.simon({ len: 6, reverse: true }), (h) => h.simon()),
    L('In the Dark', ['Listen. (Sound on.)', 'Each button has its own note. Nothing lights up.', 'Press each button once to learn its note. Turn the volume up.'],
      M.simon({ len: 5, soundOnly: true }), (h) => h.simon()),
    L('Melody', ['Listen. (Sound on.)', 'Every button sings a different note. Put them in order.', 'Press each button to hear its note, then put them in order from low to high.'],
      melodyLevel([523, 392, 784, 440, 659, 330]), (h) => p(h, 5, 1, 3, 0, 4, 2)),
    L('Codebreaker', ['Enter a six-press code.', 'After six presses, the lit buttons show which positions were right (button 1 = your first press … button 6 = your sixth).', 'Try pressing the same button six times. Lit positions show where that button belongs. Then try the next button.'],
      M.codebreaker([2, 5, 0, 3, 1, 4], 'pos'), (h) => p(h, 2, 5, 0, 3, 1, 4)),
    L('Rings', ['An ancient puzzle in disguise.', 'Button 1 always flips. Any other button flips only when the button before it is lit and every button before that is dark.', 'Ten moves. Button 1 is always free to use — it\'s the key to unlocking the others.'],
      M.rings([0, 0, 0, 0, 1, 1]), null),
    L('Four Shades', ['More than on and off.', 'Each press brightens itself and its neighbours by a step: dark → dim → brighter → lit → dark.', 'Order doesn\'t matter — only how many times. Twelve presses in all.'],
      M.cyclic(4, LO, null, null), null),
    L('Chord', ["One finger isn't enough.", 'A button only lights while another is being held down.', 'Two fingers on a touchscreen. On a computer, hold a number key while you click.'],
      M.chord(), (h) => { h.emit('down', { i: 0 }); p(h, 1, 2, 3, 4, 5); h.emit('up', { i: 0, ms: 2000 }); h.emit('down', { i: 1 }); h.press(0); }),
    L('One Stroke', ['Do not lift.', 'Draw.', 'Press, drag over every button, and only let go at the very end. Plan the path first.'],
      M.oneStroke(), (h) => { h.emit('down', { i: 0 }); [1, 3, 4, 2, 5].forEach((i) => h.emit('hover', { i })); h.emit('release'); }),
    L('Juggler', ["They won't stay lit.", 'The bar below fills while all six are lit, and drains when any are dark.', 'Watch the bar, and just keep up.'],
      M.juggler(900, 5000), (h) => { for (let k = 0; k < 400 && !h.g.won; k++) { const i = h.g.lit.findIndex((v) => v < 1); if (i >= 0) h.press(i, {}, 10); else h.wait(50); } }),
    L('Typewriter', ['Your keyboard is involved. (On a phone, tap ⌨.)', 'Each letter flips one button. Which one depends on the letter.', 'Try A, B, C… Each letter flips a different button, and you need six different ones.'],
      M.typewriter(false), (h) => 'abcdef'.split('').forEach((k) => h.key(k))),
    L('Six Secrets', ['Every button has its own secret.', 'You have met all six before: double, hold, the other click, hover, a modifier key, and the wheel.', 'Try every trick on every button. Each button answers to exactly one.'],
      M.secrets([S.dbl(0), S.holdUp(1, 1000), S.rclick(2), S.hoverFor(3, 2000), S.shift(4), S.wheel(5, 600)]),
      (h) => { h.emit('dbl', { i: 0 }); h.hold(1, 1100); h.emit('rclick', { i: 2 }); h.emit('hover', { i: 3 }); h.wait(2100); h.press(4, { shift: true }); for (let k = 0; k < 7; k++) h.emit('wheel', { i: 5, dy: 100 }); }),

    // ================= CHAPTER 5 — BLEND =================
    L('Peekaboo', ['Shy buttons.', 'They only light up when you are not looking.', 'Press them, then immediately look away (switch tabs) and come back.'],
      M.withTell(M.peekaboo(), '◉ ◉'), (h) => { p(h, 0, 1, 2, 3, 4, 5); h.emit('hide'); h.sense('hidden', true); h.wait(300); h.sense('hidden', false); h.emit('show', { away: 300 }); }),
    L('Day and Night', ['Two moods.', 'Light mode wakes the top; dark mode wakes the bottom.', 'Switch your system\'s appearance partway through.'],
      M.withTell(M.dayNight(), (g) => (g.sense.dark ? '☾' : '☼')), (h) => { h.sense('dark', false); p(h, 0, 1, 2); h.sense('dark', true); p(h, 3, 4, 5); }),
    L('Magnifying Glass', ['Different rows at different scales.', 'Zoom level decides which row will respond.', 'Zoom in a step at a time and try each row.'],
      M.withTell(M.zoomRows(), (g) => Math.round((g.sense.zoom / (g.s.z0 || 1)) * 100) + '%'), (h) => { p(h, 3, 4, 5); h.sense('zoom', 1.5); p(h, 1, 2); h.sense('zoom', 2); h.press(0); }),
    L('Hover Out', ['Lights Out — without clicking.', 'Passing over a button flips it and its neighbours. Enter buttons from the outside so you do not cross others.', 'Three buttons need flipping. Come at each one from outside the pyramid so you don\'t cross others.'],
      M.hoverOut([1, 0, 0, 1, 0, 1]), null, { pureEvent: 'hover' }),
    L('Night Shift', ['This one is watching. (⚙ Sensors → camera.)', 'These buttons only work in the dark.', 'Cover the camera with one hand, press with the other.'],
      M.nightShift(), (h) => { h.sense('cam', 0.02); p(h, 0, 1, 2, 3, 4, 5); }),
    L('Hum and Hold', ['This one is listening. (⚙ Sensors → microphone.)', 'Holding is not enough on its own.', 'Hold the button and make a sound at the same time.'],
      M.humHold(800), (h) => { h.sense('mic', { active: true, vol: 0.2, pitch: 200 }); [0, 1, 2, 3, 4, 5].forEach((i) => h.hold(i, 900)); }),
    L('Lean In', ['Lean towards it.', 'Turn the pyramid, then press. Which way it leans matters for each button.', 'Left buttons want a left lean, right ones a right lean, the middle ones upright.'],
      M.leanIn(), (h) => { h.sense('lean', -0.8); p(h, 1, 3); h.sense('lean', 0.8); p(h, 2, 5); h.sense('lean', 0); p(h, 0, 4); }),
    L('Teamwork', ['You cannot do this alone.', 'Pressing a button here lights it somewhere else.', 'Open the same page in a second tab, side by side.'],
      M.teamwork(), (h) => [0, 1, 2, 3, 4, 5].forEach((i) => h.emit('bc', { msg: { team: i } }))),
    L('Hexed', ['Look at the address again.', 'Six lights, six bits. The address speaks hexadecimal.', 'Hexadecimal for “all six bits on”.'],
      M.hexed(), (h) => h.emit('hash', { hash: '#3f' })),
    L('Telegraph', ['Look beyond the page.', 'The tab title is blinking a message in Morse code.', 'Dots and dashes. Four letters.'],
      M.telegraph('glow'), (h) => 'glow'.split('').forEach((k) => h.key(k))),
    L('Fireflies', ['They blink at their own pace.', 'Press a button while it is glowing.', 'Each button glows briefly in its own rhythm. Wait for the glow.'],
      M.fireflies([1100, 1300, 1700, 1900, 2300, 2900]), (h) => { for (let k = 0; k < 2000 && !h.g.won; k++) { h.wait(20); for (let i = 0; i < 6; i++) if (!h.g.s.lock[i] && h.g.t % [1100, 1300, 1700, 1900, 2300, 2900][i] < 400) h.press(i, {}, 0); } }),
    L('Two Faces', ['Some buttons prefer tall, some prefer wide.', 'Portrait wakes one side; landscape wakes the other.', 'Turn your phone sideways halfway through, or make the window narrow and then wide.'],
      M.withTell(M.twoFaces(), (g) => (g.sense.portrait ? '▯' : '▭')), (h) => { h.sense('portrait', true); p(h, 0, 1, 3); h.sense('portrait', false); p(h, 2, 4, 5); }),
    L('Clipboard', ['Duplicate the light. (Keyboard needed.)', 'Copy from a lit button; paste onto a dark one.', 'Keyboard shortcuts for copy and paste, while hovering over buttons.'],
      M.clipboard(), (h) => { h.emit('hover', { i: 0 }); h.emit('copykey'); [1, 2, 3, 4, 5].forEach((i) => { h.emit('hover', { i }); h.emit('pastekey'); }); }),
    L('Off the Grid', ['These buttons only work offline.', 'Go offline, then mind the order.', 'Disconnect first. Then think backwards.'],
      M.withTell(M.offGrid([5, 4, 3, 2, 1, 0]), (g) => (g.sense.online ? '((•)) online' : '(( )) offline')), (h) => { h.sense('online', false); p(h, 5, 4, 3, 2, 1, 0); }),
    L('Shake It Up', ['Stuck? Shake things up.', 'Scrubbing back and forth switches what a press does: flip its neighbours, or flip its whole row.', 'Three presses and one scribble.'],
      M.shakeMode(), null, { pureEvent: 'press', modeEvent: 'shake' }),
    L('Choir', ['This one is listening. (⚙ Sensors → microphone.)', 'Rows flash: the top is high, the bottom is low. Answer by singing.', 'Watch which row flashes, then sing it: low for the bottom, high for the top.'],
      M.choir(5), (h) => h.sensorEcho((b) => ({ active: true, vol: 0.1, pitch: [900, 400, 150][b] }), 'mic')),
    L('Encore', ['This one is listening. (⚙ Sensors → microphone.)', 'Clap a number.', 'One clap for button 1, two quick claps for button 2…'],
      M.countGesture('clap', ['mic']), (h) => h.gestures('clap', 1500)),
    L('Shadow Count', ['This one is watching. (⚙ Sensors → camera.)', 'Cover it a number of times.', 'Cover and uncover once for button 1, twice for button 2…'],
      M.countGesture('uncover', ['cam'], 1800), (h) => h.gestures('uncover', 1800)),
    L('Manners', ["The developers' view again.", 'The console has a message for you. Be nice.', 'Ask nicely. In the console.'],
      M.withTell(M.console('please', 'tellme is listening — but only to polite requests.'), '>_'), (h) => h.emit('cmd', { name: 'please' })),
    L('Safecracker', ['Like a safe. Sound on.', 'Scroll to turn the dial. Listen for the different click, then pause there.', 'Sound on. One number makes a higher click — stop there and wait. There are three numbers.'],
      M.safe([7, 22, 13], 30), (h) => { [7, 15, -9].forEach((n) => { for (let k = 0; k < Math.abs(n); k++) h.emit('wheel', { dy: n > 0 ? 50 : -50 }); h.wait(1600); }); }),
    L('Go Back', ['Retrace your steps.', 'Your browser has a button for this.', 'The browser\'s back arrow.'],
      M.withTell(M.goBack(), '←'), (h) => { for (let k = 0; k < 6; k++) h.emit('back'); }),
    L('Plinko', ['Drop it.', 'Every press drops a light from the top. Turn the pyramid to choose where it rolls. Upright, it stays at the top (and a press with the top lit clears the board).', 'Fill the bottom row first. Each drop rolls the way the pyramid leans.'],
      M.plinko(), (h) => [-0.8, -0.8, 0.8, -0.8, 0.8, 0].forEach((l) => { h.sense('lean', l); h.press(1); })),
    L('Kitchen Timer', ['Set a timer.', 'Leave this tab — and watch its title.', 'Leave, watch the tab title count down, and come back at the right moment.'],
      M.withTell(M.kitchenTimer(10), '⏲'), (h) => { h.emit('hide'); h.sense('hidden', true); h.wait(11000); h.sense('hidden', false); h.emit('show', { away: 11000 }); }),
    L('Timekeeper', ['Every button has its moment.', 'Watch the clock. Each moment is a multiple of ten seconds.', 'Each button belongs to a multiple of ten on the clock\'s seconds.'],
      M.timekeeper(), (h) => [0, 1, 2, 3, 4, 5].forEach((i) => { h.setClock((((i + 1) * 10) % 60) * 1000 + 200); h.press(i); })),
    L('Steering', ['Drive.', 'Turning the pyramid moves the dim light around the edge; pressing parks it.', 'Tip it gently to steer, and press (or Space) when the light sits on a dark button.'],
      M.steer(), (h) => { h.sense('lean', 0.6); for (let k = 0; k < 600 && !h.g.won; k++) { h.wait(20); const i = M.RING[Math.floor(h.g.s.p) % 6]; if (!h.g.s.lock[i]) h.press(0, {}, 0); } }),

    // ================= CHAPTER 6 — MASTER =================
    L('Maracas', ['Movement, counted.', 'Scribble a number of times — in short bursts.', 'One burst for button 1, two quick bursts for button 2…'],
      M.countGesture('shake', ['motion']), (h) => h.gestures('shake', 1500)),
    L('Wireless', ['Sound on. Listen.', 'Beeps in Morse code.', 'Dots and dashes, by ear. Three letters.'],
      M.wireless('lux'), (h) => 'lux'.split('').forEach((k) => h.key(k))),
    L('Codebreaker II', ['Another code.', 'This time the number of lit buttons only tells you how many positions are right — not which ones.', 'Change one press at a time and watch whether the count goes up or down.'],
      M.codebreaker([4, 1, 5, 0, 2, 3], 'count'), (h) => p(h, 4, 1, 5, 0, 2, 3)),
    L('Rings II', ['The ancient puzzle, in full.', 'Same rule as Rings: 1 always flips; any other flips only when the one before it is lit and all earlier ones are dark. It takes 42 moves.', 'The same rule as Rings, only longer. Button 1 unlocks everything — be patient.'],
      M.rings(null), null),
    L('Six Senses', ['Six buttons, six senses. (Turn on the sensors.)', 'Each button answers something you have done before: sound, darkness, a scribble, absence, shape and mood.', 'One sense per button, in that order.'],
      M.secrets([S.evt('clap'), S.evt('cover'), S.evt('shake'), S.evt('show'), S.evt('resize'), S.evt('theme')], ['mic', 'cam', 'motion']),
      (h) => ['clap', 'cover', 'shake', 'show', 'resize', 'theme'].forEach((e) => h.emit(e, {}))),
    L('Traffic Light II', ['Three colours again.', 'A press advances its neighbours (not itself): dark → red → lit → dark.', 'Order doesn\'t matter. Nine presses in all.'],
      M.cyclic(3, ADJ, [1, 0, 2, 0, 1, 0], [null, '#ff3344', null]), null),
    L('Keyboard Out', ['Lights Out, but the mouse is useless.', 'Number keys 1–6 each flip a button and its neighbours. (On a phone, tap ⌨.)', 'Three keys.'],
      keyLO([0, 1, 1, 0, 1, 0]), null, { pureEvent: 'key' }),
    L('Blind Rewind', ['Listen. (Sound on.)', 'Notes only, and you answer backwards.', 'Learn the notes first, then answer from the last note back to the first.'],
      M.simon({ len: 6, soundOnly: true, reverse: true }), (h) => h.simon()),
    L('Looking Glass', ['Invisible ink again.', 'The ⇆ means everything is reflected across the centre line.', 'Highlight the invisible ink, then reflect every number in it.'],
      M.withSetup(M.order([2, 3, 0, 5, 1, 4]), (g) => g.ghost('⇆ 2 · 6 · 1 · 4 · 3 · 5')), (h) => p(h, 2, 3, 0, 5, 1, 4)),
    L('Blackout', ['Watching and listening. (Camera and microphone.)', 'Darkness and silence, together.', 'Cover the camera and hold your breath.'],
      M.blackout(8000), (h) => { h.sense('cam', 0.01); h.sense('mic', { active: true, vol: 0.005, pitch: 0 }); h.wait(8200); }),
    L('Tilt Echo', ['Watch, then repeat — with the whole pyramid.', 'The left or right side flashes. Turn the pyramid that way to answer.', 'Tip it towards each flash for half a second, coming back upright between repeats.'],
      M.tiltEcho(6), (h) => h.sensorEcho((b) => (b === 0 ? -0.8 : 0.8), 'lean')),
    L('Six Secrets II', ['More secrets.', 'Two fingers, three taps, the bullseye, a getaway, the keyboard, and a different modifier.', 'Try the advanced tricks on every button: two fingers, three taps, dead centre, dragging away, Tab, Alt.'],
      M.secrets([S.chord(0), S.triple(1), S.centre(2), S.dragFrom(3), S.tabFocus(4), S.alt(5)]),
      (h) => { h.emit('down', { i: 5 }); h.press(0); h.emit('up', { i: 5, ms: 1500 }); h.emit('triple', { i: 1 }); h.press(2, { rx: 0, ry: 0 }); h.emit('drag', { from: 3, to: null }); h.emit('focusbtn', { i: 4, keyboard: true }); h.press(5, { alt: true }); }),
    L('Mirror Echo', ['Watch, then repeat — in the mirror.', 'Answer with the reflection of each flash.', 'For each flash, press its reflection.'],
      M.simon({ len: 6, mirror: true }), (h) => h.simon()),
    L('Plinko II', ['Drop it, again.', 'One spot is already taken. Turn the pyramid to steer each drop.', 'Fill the empty bottom corners first.'],
      M.plinko([0, 0, 0, 0, 1, 0]), (h) => [-0.8, 0.8, -0.8, 0.8, 0].forEach((l) => { h.sense('lean', l); h.press(1); })),
    L('Juggler II', ['Faster.', 'Same bar, faster lights.', 'The same as Juggler, only faster. Don\'t stop.'],
      M.juggler(600, 6000), (h) => { for (let k = 0; k < 600 && !h.g.won; k++) { const i = h.g.lit.findIndex((v) => v < 1); if (i >= 0) h.press(i, {}, 5); else h.wait(30); } }),
    L('Common Ground', ['Numbers again.', 'A button flips every button that shares a factor with it (1 only flips itself).', 'Three presses. Button 1 only affects itself.'],
      M.toggle(facMap, [0, 0, 1, 0, 0, 0]), (h) => p(h, 0, 1, 4)),
    L('Turntable II', ['Round and round.', 'Same rules as Turntable: corners spin their triangle, 2 and 3 spin the centre, only 5 flips itself.', 'Eight presses, using only 1, 2, 4 and 5.'],
      M.turntable([0, 1, 0, 0, 0, 1]), null),
    L('Calculator', ['The lights are a number.', 'Binary again (1 = 1, 2 = 2, 3 = 4 … 6 = 32). Each button is an operation.', '+1 and ×2 will get you anywhere.'],
      calc(), (h) => p(h, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0), { pure: true }),
    L('The Long Wait', ['Try doing even less.', 'Absolutely nothing. Not even leaving.', 'Leave the device alone. Completely.'],
      M.longWait(40000), (h) => h.wait(40500)),
    L('Marathon', ['Three trials in a row.', 'Each stage is something you have beaten before.', 'Three stages: flip, remember, signal.'],
      M.stages([M.lightsOut([0, 1, 1, 0, 1, 0]), M.simon({ len: 6 }), Object.assign(M.morseKey('sos'), { test: (h) => h.morse('... --- ...') })]), null, { stageTests: true }),
    L('Mirror World', ['Everything is backwards.', 'A normal click resets. The other click works — on the reflection — and flips neighbours too.', 'The other click works on the reflected side. Three of them.'],
      mirrorLO([1, 1, 0, 0, 0, 1]), null, { pureEvent: 'rclick' }),
    L('Typewriter II', ['Your keyboard again. (On a phone, tap ⌨.)', 'Each letter flips a button — and that button\'s neighbours.', 'Three letters.'],
      M.withSetup(M.typewriter(true), (g) => g.setAll([1, 0, 0, 1, 0, 1])), null, { pureEvent: 'key' }),
    L('Codebreaker III', ['The final code.', 'Bright = right button in the right place. White = right button, wrong place. Buttons can repeat.', 'Start with all ones, then all twos, to learn which buttons appear in the code.'],
      M.codebreaker([3, 3, 0, 5, 1, 1], 'mastermind'), (h) => p(h, 3, 3, 0, 5, 1, 1)),
    L('Gauntlet', ['Six old friends, one after another.', 'Carousel, Path, Foundations, Codebreaker, Melody, Hurry.', 'Six stages, all from earlier levels. Those levels\' hints still apply.'],
      M.stages([M.carousel(), M.path(), M.support({ 0: [1, 2], 1: [3, 4], 2: [4, 5] }), Object.assign(M.codebreaker([1, 0, 2, 4, 3, 5], 'pos'), { test: (h) => p(h, 1, 0, 2, 4, 3, 5) }), Object.assign(melodyLevel([660, 330, 495, 440, 392, 880]), { test: (h) => p(h, 1, 4, 3, 2, 0, 5) }), Object.assign(M.fade(2500), { test: (h) => p(h, 0, 1, 2, 3, 4, 5) })]), null, { stageTests: true }),
    // ================= CHAPTER 7 — WANDER (other pages of rccolamachine) =================
    L('Field Trip', ['This game is not the only thing here.', 'Leave this page — but stay on the site.', 'The menu at the top of the page goes places.'],
      M.fieldTrip(), (h) => h.emit('visits', { list: [{ p: '/about', t: 1 }] })),
    L('Grand Tour', ['Each button stands for somewhere else.', 'This site has other things to play.', 'The Play menu, in order. Button 1 is the first stop.'],
      M.grandTour([['/farm'], ['/pixelbooth'], ['/reactor'], ['/petworld', '/pet'], ['/button'], ['/mixtape']]),
      (h) => h.emit('visits', { list: ['/farm', '/pixelbooth', '/reactor', '/petworld', '/button', '/mixtape'].map((p, t) => ({ p, t })) })),
    L('Brag', ['Where you go matters — and in what order.', 'Every page you visit lends its first letter.', 'A four-letter word for showing off.'],
      M.spellPages([['/button'], ['/reactor', '/resume'], ['/about'], ['/guestbook']]),
      (h) => h.emit('visits', { list: ['/farm', '/button', '/reactor', '/about', '/guestbook'].map((p, t) => ({ p, t })) })),
    L('Shared Switch', ['This one is wired to another game on the site.', 'There is a big shared button somewhere on rccolamachine.', 'Make its number go up, then come back.'],
      M.counterUp(), (h) => { h.emit('fetched', { tag: 'v0', data: { value: 41 } }); h.emit('fetched', { tag: 'now', data: { value: 42 } }); }),
    // ================= NEW MECHANICS (placed by the ORDER list below) =================
    L('Do Not Press', ['It is very clear about what it wants.', 'What happens if you do exactly what it says not to?', 'Disobey. Every single time.'],
      M.doNotPress([3, 0, 5, 1, 4, 2]), (h) => p(h, 3, 0, 5, 1, 4, 2), { clue: 'Rules are rules.', tools: ['press'] }),
    L('Fallen', ['Look closely at the level name.', 'Some things on this screen can be picked up.', 'Letters can land on buttons.'],
      M.fallen(), (h) => [0, 1, 2, 3, 4, 5].forEach((i) => h.emit('letterdrop', { i, ch: 'x' })), { clue: 'Things fall apart.', tools: ['press'] }),
    L('Broken', ['One button is broken.', 'Broken things can be fixed from under the hood. On a computer: right-click it, Inspect.', 'In the inspector, a button can be disabled — and un-disabled. (No inspector? The Password box understands tellme commands.)'],
      M.broken(5), (h) => { p(h, 0, 1, 2, 3, 4); h.emit('cmd', { name: 'fix' }); h.press(5); }, { clue: 'Have you tried fixing it?', tools: ['press', 'beyond'] }),
    L('Behind Your Back', ['Something happens while you are away.', 'Light a few, then look away (switch tabs or apps) and come back.', 'Leaving flips everything. Plan what you light before you go.'],
      M.withTell(M.behindBack(), '◑'), (h) => { p(h, 0, 1, 2); h.emit('hide'); h.emit('show', { away: 500 }); p(h, 0, 1, 2); }, { clue: "When you're not looking…", tools: ['press', 'beyond'] }),
    L('Terms and Conditions', ['New rules appear as you go.', 'Every rule stays in force once it appears. Break one and you start over.', 'Plan a route where, from the third press on, no press touches the one before it.'],
      M.ruleStack(), (h) => { p(h, 1, 4, 0, 5); h.wait(1600); h.press(3); h.wait(1600); h.press(2); }, { clue: 'Read the small print.', tools: ['press'] }),
    L('Out of Place', ['Each button wears a colour that is not its own.', 'Buttons can be dragged onto each other.', 'Match each fill to its ring.'],
      M.sorting([3, 0, 5, 1, 2, 4]), (h) => { for (let i = 0; i < 6; i++) { const j = h.g.s.tok.indexOf(i); if (j !== i) h.emit('drag', { from: j, to: i }); } }, { clue: 'Everything in its place.', tools: ['press'] }),
    L('Hidden', ['One button is not sitting quite straight.', 'Things on this pyramid can be moved out of the way.', 'Drag the crooked button aside and look underneath.'],
      M.seventh(), (h) => h.emit('cmd', { name: 'seventh' }), { clue: "There's more than meets the eye.", tools: ['press'] }),
    L('Off and On', ['The game is fine. Have you tried the oldest trick in the book?', 'The ↻ is a clue.', 'The circular arrow next to the address bar.'],
      M.reload(), (h) => h.emit('reload'), { clue: 'IT says hello.', tools: ['beyond'] }),
    L('Haystack', ['Something is hiding in all that noise.', 'Your browser can find words on a page for you.', 'Ctrl+F (Cmd+F), or "Find in page" in a phone browser menu — and you already know the word.'],
      M.haystack('NEEDLE'), (h) => h.emit('cmd', { name: 'needle' }), { clue: 'Needle.', tools: ['beyond'] }),
    L('Small Print', ['Something on this page is invisible on screen.', 'Remember Hard Copy?', 'Open the print preview, read it, then come back and press.'],
      M.printInk([4, 1, 5, 0, 3, 2], 'press 5 · 2 · 6 · 1 · 4 · 3'), (h) => p(h, 4, 1, 5, 0, 3, 2), { clue: 'Some ink only shows on paper.', tools: ['beyond'] }),
    L('Pulse', ['Watch the pyramid closely, and listen. (On a phone, hold it.)', 'Count the beats in each burst.', 'Each burst is a button number. Press them in the order they come.'],
      M.pulses([2, 5, 0, 3, 1, 4]), (h) => p(h, 2, 5, 0, 3, 1, 4), { clue: 'Can you feel it?', tools: ['feel'] }),
    L('Full Screen', ['The ⛶ is a clue.', 'Make the browser take over the whole screen.', 'F11 on a PC (Ctrl+Cmd+F on a Mac). On a phone, turn it sideways.'],
      M.fullscreen(), (h) => h.emit('fullscreen', { on: true }), { clue: 'Bigger. No, bigger.', tools: ['beyond'] }),
    L('Antipodes', ['These buttons are fussy about which way up the world is.', 'The pyramid turns — all the way round.', 'Press while the world is upside down.'],
      M.antipodes(), (h) => { h.sense('angle', 180); p(h, 0, 1, 2, 3, 4, 5); }, { clue: 'Down under.', tools: ['tilt', 'press'] }),
    L('Lag', ['Everything happens… eventually.', 'Each press flips a button and its neighbours — two seconds later.', 'Three presses, then patience.'],
      M.lag([0, 1, 1, 0, 1, 0], 2000), (h) => { p(h, 0, 3, 5); h.wait(2500); }, { clue: 'Wait for it…', tools: ['press'] }),
    L('Call and Response', ['Watch and listen first.', 'Tap back what you just heard, on any button.', 'It is the timing that matters, not which button.'],
      M.callResponse([[0, 300, 600], [0, 200, 400, 1000], [0, 500, 700, 900, 1400]]),
      (h) => { const R = [[0, 300, 600], [0, 200, 400, 1000], [0, 500, 700, 900, 1400]]; R.forEach((r) => { h.waitUntil(() => h.g.s.phase === 'answer'); let t0 = 0; r.forEach((at) => { h.wait(at - t0); t0 = at; h.emit('press', { i: 0, ms: 40 }); }); }); h.wait(200); },
      { clue: 'Repeat after me.', tools: ['press', 'listen'] }),
    L('Last Light', ['You are not alone in here.', 'You and the pyramid take turns lighting one or two buttons. Whoever lights the last one wins.', "Always leave the pyramid a number of dark buttons it can't win from."],
      M.lastLight(), (h) => { for (let k = 0; k < 200 && !h.g.won; k++) { h.waitUntil(() => h.g.s.turn === 'you' || h.g.won, 5000); if (h.g.won) break; const r = 6 - h.g.count(); const take = r % 3 === 0 ? 1 : r % 3; for (let t = 0; t < take; t++) { const i = h.g.lit.findIndex((v) => v < 1); h.emit('press', { i, ms: 40 }); h.wait(50); } h.wait(1500); } },
      { clue: 'Take turns.', tools: ['press'] }),
    L('Lasso', ['The empty space around the buttons is part of the puzzle.', 'Draw something around the pyramid.', 'Circle the whole pyramid — more than once.'],
      M.lasso(), (h) => { for (let k = 0; k < 3; k++) h.emit('loop'); }, { clue: 'Round them up.', tools: ['press'] }),
    L('Steady Hands', ['The light at the top wants to travel.', 'Drag from a lit button to a dark neighbour.', 'Slowly. Very slowly.'],
      M.steady(), (h) => [[0, 1], [0, 2], [1, 3], [1, 4], [2, 5]].forEach(([a, b]) => h.emit('drag', { from: a, to: b, maxSpeed: 0.1 })), { clue: 'Carry it carefully.', tools: ['press'] }),
    L('Grip', ['One finger is not enough.', 'Hold several buttons down at once.', 'Three at once. Number keys count — so do fingers on a touchscreen.'],
      M.grip(), (h) => { h.emit('down', { i: 0 }); h.emit('down', { i: 1 }); h.emit('down', { i: 2 }); }, { clue: 'Hold on.', tools: ['press', 'keys'] }),
    L('Whisper', ['The buttons have something to say — quietly.', 'Rest the pointer on a button and wait. (On a phone, press and hold.)', 'Each button tells you its place in line.'],
      M.whisper([3, 0, 4, 1, 5, 2]), (h) => p(h, 3, 0, 4, 1, 5, 2), { clue: 'Pssst.', tools: ['press'] }),
    L('Sidestep', ['Your wheel can do more than you think.', 'Not up and down. The other way.', 'Hold Shift while scrolling, or swipe a trackpad sideways. On a phone, press a button and swipe left and right.'],
      M.sidestep(), (h) => [0, 1, 2, 3, 4, 5].forEach((i) => { for (let k = 0; k < 6; k++) h.emit('wheel', { i, dx: 120, dy: 0 }); }), { clue: 'Not up, not down.', tools: ['press'] }),
    L('Tiny Screen', ['There is a screen you are not looking at.', 'Look at the tab: the little icon beside the title. (On a phone, it is mirrored under the pyramid.)', 'It shows numbers one at a time. That is your order.'],
      M.tinyScreen([3, 0, 5, 2, 4, 1]), (h) => p(h, 3, 0, 5, 2, 4, 1), { clue: 'The smallest screen you own.', tools: ['beyond'] }),
    L('Lighthouse', ['The little icon on the tab is watching.', 'It shows a tiny pyramid with one dot lit.', 'Press the button its dot points to, before it moves on.'],
      M.lighthouse(), (h) => { for (let k = 0; k < 300 && !h.g.won; k++) { if (h.g.s.target != null) h.press(h.g.s.target, {}, 20); else h.wait(50); } }, { clue: 'Follow the beam.', tools: ['beyond'] }),
    L('Marquee', ['There is a message on your screen — just not on the page.', 'Look at the very end of the address bar. (On a phone, tap it.)', 'It tells you which buttons come first.'],
      M.marquee(), (h) => p(h, 0, 3, 5, 1, 2, 4), { clue: 'Directions are posted.', tools: ['beyond'] }),
    L('Runner', ['Something is moving up there. (On a phone, look under the pyramid.)', 'The tab title is a tiny game. The o is you.', 'Press any button (or Space) to jump just before an obstacle arrives. Six clean jumps.'],
      M.runner(6), (h) => { for (let k = 0; k < 2000 && !h.g.won; k++) { h.wait(20); if (h.g.s.obs.includes(2) && h.g.t >= h.g.s.jump) h.press(0, {}, 0); } }, { clue: 'Keep running.', tools: ['beyond', 'press'] }),
    L('Split Screen', ['Only part of the code is showing.', 'Each copy of the game shows a different part.', 'Open this level in two more tabs and read each one.'],
      M.splitScreen([3, 0, 5, 1, 4, 2]), (h) => p(h, 3, 0, 5, 1, 4, 2), { clue: 'Divide and conquer.', tools: ['beyond'] }),
    L('Tell Me How', ['Six trials. The last level.', 'Every stage is a mechanic you have already beaten: counting, a cheat code, flipping, a mirror, rings and juggling.', 'Six stages, each one an old friend. Take them one at a time.'],
      M.stages([Object.assign(M.taps((i) => i + 1), { test: (h) => [0, 1, 2, 3, 4, 5].forEach((i) => { for (let k = 0; k <= i; k++) h.press(i); }) }), Object.assign(M.konami(), { test: (h) => ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'].forEach((k) => h.key(k)) }), M.lightsOut([1, 0, 1, 0, 0, 1]), M.simon({ len: 6, mirror: true }), M.rings([0, 0, 0, 1, 1, 1]), Object.assign(M.juggler(800, 4000), { test: (h) => { for (let k = 0; k < 600 && !h.g.stage.busy && !h.g.won; k++) { const i = h.g.lit.findIndex((v) => v < 1); if (i >= 0) h.press(i, {}, 10); else h.wait(50); } } })]), null, { stageTests: true }),
  ];


  // Opening clue + tool lights, by level name (levels added later carry their own).
  const META = {"First Light":["Say hello to everyone.",["press"]],"Flip":["Some are awake. Wake the rest.",["press"]],"Elsewhere":["Cause, meet effect. Not here.",["press"]],"Neighbours":["Help thy neighbour, not thyself.",["press"]],"Top Down":["Read me.",["press"]],"Ground Up":["Up from the ground.",["press"]],"Two Taps":["Halfway isn't there.",["press"]],"Long Press":["Linger.",["press"]],"Double Tap":["Knock knock.",["press"]],"Look, No Hands":["Look, but don't touch.",["press"]],"Hurry":["Fleeting.",["press"]],"Contagion":["Catching.",["press"]],"Foundations":["Stone upon stone.",["press"]],"Count Up":["One, two, three…",["press"]],"Ladder":["Each step moves two feet.",["press"]],"Keys":["Type casting.",["keys"]],"The Other Click":["The road less clicked.",["press"]],"Wheel":["Roll with it.",["press"]],"Patience":["Good things come.",["clock"]],"Echo":["Simon says.",["press"]],"Opposite of Dim":["Spell it out.",["keys"]],"Come Back":["Absence makes the heart grow fonder.",["beyond"]],"Turnaround":["Change your angle.",["beyond"]],"Reflection":["Mirror, mirror.",["press"]],"Shift Work":["Raise your voice.",["press","keys"]],"Carousel":["Round and round.",["press"]],"Bridges":["Connect the dots.",["press"]],"Address":["Where do you live?",["beyond"]],"Midnight":["Night and day.",["beyond"]],"Restless":["Don't stop moving.",["press"]],"Six Rooms":["Explore the house.",["press"]],"Copycat":["Imitation is flattery.",["beyond","keys"]],"Import":["Bring your own.",["beyond","keys"]],"Unplugged":["Unplug and unwind.",["beyond"]],"Magnify":["Closer…",["beyond"]],"Clockwork":["Tick, tock.",["press","clock"]],"Tab Order":["Next, next, next.",["keys"]],"Thirty Lives":["Cheaters sometimes prosper.",["keys"]],"Invisible Ink":["Read between the lines.",["press","beyond"]],"Headline":["Look up. Further.",["press","beyond"]],"Under the Hood":["What's underneath?",["press","beyond"]],"Crowd":["Bring friends.",["beyond"]],"Hard Copy":["Put it in writing.",["beyond"]],"Wake Up":["Someone backstage is sleeping.",["beyond"]],"Everything":["All of it.",["beyond","keys"]],"Applause":["Let me hear you.",["mic"]],"Hush":["Shh.",["mic"]],"Scales":["Do, re, mi.",["mic"]],"Blindfold":["Close my eyes.",["cam"]],"Blink":["Now you see me.",["cam"]],"Lean":["Lean on me.",["tilt"]],"Stir":["Shaken, not stirred.",["scribble"]],"Seesaw":["Back and forth.",["tilt"]],"Bullseye":["Aim small.",["press"]],"Whack":["Moles.",["press"]],"Chase":["Catch me if you can.",["press"]],"Mayday":["Help!",["press"]],"Metronome":["Keep the beat.",["press","listen"]],"Six Seconds":["Hold that thought.",["press","clock"]],"Slow Hands":["Easy does it.",["press","clock"]],"Stripes":["Now you can. Now you can't.",["press","clock"]],"Hide and Seek":["Ready or not.",["beyond","clock"]],"Typist":["Words per minute.",["keys"]],"Deep":["Dig.",["beyond"]],"The Switch":["Something small is out of place.",["beyond"]],"Home Row":["There's no place like home.",["keys"]],"Cursor":["Steer without the mouse.",["keys"]],"Hot Potato":["Don't let them cool.",["press"]],"Silence Is Golden":["Golden.",["listen"]],"Day One":["Remember the beginning.",["beyond"]],"Lights Out":["The classic.",["press"]],"Neighbourly":["Everyone but you.",["press"]],"Crossroads":["Rows and columns.",["press"]],"Diagonals":["Slanted.",["press"]],"Abacus":["Counting machine.",["press"]],"Path":["Don't jump.",["press"]],"Triangles":["Three's company.",["press"]],"Partners":["Two by two.",["press"]],"Spread":["Pass it on.",["press"]],"Contrary":["Not me — everyone else.",["press"]],"Even Odds":["Count first.",["press"]],"Traffic Light":["Stop, go.",["press"]],"Shifty":["Off by some.",["press"]],"Trickle Down":["Water runs downhill.",["press"]],"Odd Company":["Odd one in.",["press"]],"Multiples":["Times tables.",["press"]],"Divisors":["Fair shares.",["press"]],"Turntable":["Spin.",["press"]],"Echo II":["Simon says more.",["press"]],"Rewind":["Play it backwards.",["press"]],"In the Dark":["Listen closely.",["press","listen"]],"Melody":["Tune up.",["press","listen"]],"Codebreaker":["Six-digit combination.",["press"]],"Rings":["Old as the hills.",["press"]],"Four Shades":["Shades of grey.",["press"]],"Chord":["Together.",["press","keys"]],"One Stroke":["Without lifting your pen.",["press"]],"Juggler":["Keep them in the air.",["press"]],"Typewriter":["Letters have numbers.",["keys"]],"Six Secrets":["Six locks, six keys.",["press","keys"]],"Peekaboo":["Don't look.",["press","beyond"]],"Day and Night":["Morning and evening.",["press","beyond"]],"Magnifying Glass":["Scale matters.",["press","beyond"]],"Hover Out":["The classic, hands-free.",["press"]],"Night Shift":["Work in the dark.",["press","cam"]],"Hum and Hold":["Hold a tune.",["press","mic"]],"Lean In":["Gravity has favourites.",["press","tilt"]],"Teamwork":["It takes two.",["press","beyond"]],"Hexed":["Speak in bits.",["beyond"]],"Telegraph":["Dots and dashes, up top.",["keys","beyond"]],"Fireflies":["Catch the glow.",["press"]],"Two Faces":["Tall or wide?",["press","beyond"]],"Clipboard":["Copy that.",["press","keys"]],"Off the Grid":["No signal. Backwards.",["press","beyond"]],"Shake It Up":["Change modes.",["press","scribble"]],"Choir":["Sing it back.",["mic"]],"Encore":["Count the applause.",["mic"]],"Shadow Count":["Count the shadows.",["cam"]],"Manners":["The magic word.",["beyond"]],"Safecracker":["Listen for the click.",["press","listen"]],"Go Back":["Retreat.",["beyond"]],"Plinko":["Drop and roll.",["press","tilt"]],"Kitchen Timer":["A watched pot never boils.",["beyond","clock"]],"Timekeeper":["Every ten.",["press","clock"]],"Steering":["Drive.",["press","tilt"]],"Maracas":["Shake a number.",["scribble"]],"Wireless":["Radio silence, broken.",["keys","listen"]],"Codebreaker II":["Warmer or colder.",["press"]],"Rings II":["The long way round.",["press"]],"Six Senses":["All your senses.",["mic","cam","scribble","beyond"]],"Traffic Light II":["Stop, go — for others.",["press"]],"Keyboard Out":["The classic, typed.",["keys"]],"Blind Rewind":["Backwards, by ear.",["press","listen"]],"Looking Glass":["Through the looking glass.",["press","beyond"]],"Blackout":["Dark and quiet.",["mic","cam"]],"Tilt Echo":["Simon sways.",["tilt"]],"Six Secrets II":["Six harder locks.",["press","keys"]],"Mirror Echo":["Simon says, reflected.",["press"]],"Plinko II":["Drop around it.",["press","tilt"]],"Juggler II":["Faster.",["press"]],"Common Ground":["Shared factors.",["press"]],"Turntable II":["Spin again.",["press"]],"Calculator":["Do the maths.",["press"]],"The Long Wait":["Nothing. For a long time.",["clock"]],"Marathon":["Pace yourself.",["press"]],"Mirror World":["Everything backwards.",["press"]],"Typewriter II":["Letters with company.",["keys"]],"Codebreaker III":["The last combination.",["press"]],"Gauntlet":["Old friends.",["press","listen"]],"Field Trip":["Go outside.",["beyond"]],"Grand Tour":["See the sights.",["beyond"]],"Brag":["Spell it with your feet.",["beyond"]],"Shared Switch":["Someone else's switch.",["beyond"]],"Tell Me How":["Everything you've learned.",["press","keys"]]};
  // Play order: easiest first, each new mechanic introduced gently before harder levels build on it.
  // Acts: Touch 1–30 · Reach 31–60 · Beyond 61–100 · Logic 101–135 · Blend 136–165 · Master 166–180.
  const ORDER = ["First Light", "Flip", "Neighbours", "Top Down", "Elsewhere", "Two Taps", "Ground Up", "Long Press", "Double Tap", "Do Not Press", "Look, No Hands", "Hurry", "Contagion", "Foundations", "Count Up", "The Other Click", "Wheel", "Hidden", "Keys", "Patience", "Echo", "Fallen", "Ladder", "Reflection", "Sidestep", "Whisper", "Bullseye", "Shift Work", "Trickle Down", "Carousel", "Opposite of Dim", "Bridges", "Six Rooms", "Restless", "Out of Place", "Tab Order", "Home Row", "Thirty Lives", "Cursor", "Lasso", "Steady Hands", "Grip", "Chord", "One Stroke", "Lean", "Seesaw", "Stir", "Invisible Ink", "Copycat", "Import", "Everything", "The Switch", "Deep", "Haystack", "Whack", "Chase", "Hot Potato", "Typist", "Typewriter", "Silence Is Golden", "Come Back", "Turnaround", "Headline", "Address", "Midnight", "Magnify", "Unplugged", "Off and On", "Crowd", "Behind Your Back", "Hard Copy", "Small Print", "Under the Hood", "Wake Up", "Full Screen", "Go Back", "Field Trip", "Tiny Screen", "Day One", "Applause", "Hush", "Blindfold", "Blink", "Scales", "Pulse", "Metronome", "Mayday", "Six Seconds", "Slow Hands", "Clockwork", "Stripes", "Hide and Seek", "Peekaboo", "Grand Tour", "Melody", "In the Dark", "Call and Response", "Fireflies", "Juggler", "Six Secrets", "Path", "Triangles", "Partners", "Lights Out", "Neighbourly", "Contrary", "Multiples", "Divisors", "Abacus", "Spread", "Crossroads", "Diagonals", "Echo II", "Rewind", "Codebreaker", "Rings", "Last Light", "Terms and Conditions", "Even Odds", "Shifty", "Odd Company", "Traffic Light", "Turntable", "Four Shades", "Lag", "Hover Out", "Keyboard Out", "Common Ground", "Calculator", "Mirror Echo", "Codebreaker II", "Typewriter II", "Blind Rewind", "Mirror World", "Traffic Light II", "Day and Night", "Magnifying Glass", "Two Faces", "Lean In", "Plinko", "Shake It Up", "Night Shift", "Hum and Hold", "Encore", "Shadow Count", "Maracas", "Hexed", "Telegraph", "Manners", "Teamwork", "Clipboard", "Off the Grid", "Safecracker", "Kitchen Timer", "Timekeeper", "Steering", "Lighthouse", "Marquee", "Runner", "Split Screen", "Brag", "Shared Switch", "Looking Glass", "Choir", "Wireless", "Antipodes", "Broken", "Tilt Echo", "Plinko II", "Juggler II", "Turntable II", "Rings II", "Codebreaker III", "Blackout", "Six Secrets II", "Six Senses", "The Long Wait", "Marathon", "Gauntlet", "Tell Me How"];
  {
    const byName = new Map(levels.map((lv) => [lv.name, lv]));
    const missing = levels.filter((lv) => !ORDER.includes(lv.name)).map((lv) => lv.name);
    const unknown = ORDER.filter((n) => !byName.has(n));
    if (missing.length || unknown.length || ORDER.length !== levels.length) throw new Error('ORDER mismatch: missing ' + missing + ' unknown ' + unknown);
    const sorted = ORDER.map((n) => byName.get(n));
    levels.length = 0; sorted.forEach((lv) => levels.push(lv));
  }
  levels.forEach((lv, k) => { lv.n = k + 1; lv.password = PASSWORDS[k]; const m = META[lv.name] || []; lv.clue = lv.clue || m[0]; lv.tools = lv.tools || m[1]; });

  const api = { levels, PASSWORDS };
  if (isNode) module.exports = api;
  else root.SixLevels = api;
})(typeof window !== 'undefined' ? window : globalThis);
