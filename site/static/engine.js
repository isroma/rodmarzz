(() => {
  // Everything data-driven comes from the build: chips, test counts, the contribution heatmap
  const DATA = JSON.parse(document.getElementById('engine-data').textContent);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.getElementById('engine');
  const isPortrait = () => innerWidth < innerHeight;

  // Oblique projections. Landscape: model x runs almost horizontally, y recedes down-left, z is up.
  // Portrait: the same model with x turned steeply down the screen, so the pipeline reads top to bottom.
  // Both keep the top, +x and +y faces towards the viewer, so the drawing code is shared.
  // Portrait also squashes heights (ZS) so tall machines don't cover the next one down the belt.
  const PROJ = { land: { PX: [1, .16], PY: [-.62, .38], ZS: 1 }, port: { PX: [.36, .78], PY: [-.8, .28], ZS: .72 } };
  let PORT, PX, PY, ZS, T0, FRONT;
  const P = (x, y, z) => [x * PX[0] + y * PY[0], x * PX[1] + y * PY[1] - z * ZS];
  const pts = a => a.map(p => p[0].toFixed(2) + ',' + p[1].toFixed(2)).join(' L');
  const add = (tag, attrs, parent = svg) => {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    parent.appendChild(e); return e;
  };
  const poly = (parent, cls, a, extra = {}) => add('path', { class: cls, d: 'M' + pts(a) + 'Z', ...extra }, parent);

  // Box: visible faces are top, +y (front) and +x (right)
  function box(parent, x0, y0, x1, y1, h, z = 0) {
    const z1 = z + h;
    poly(parent, 'face-l', [P(x0,y1,z), P(x1,y1,z), P(x1,y1,z1), P(x0,y1,z1)]);
    poly(parent, 'face-r', [P(x1,y0,z), P(x1,y1,z), P(x1,y1,z1), P(x1,y0,z1)]);
    poly(parent, 'face-top', [P(x0,y0,z1), P(x1,y0,z1), P(x1,y1,z1), P(x0,y1,z1)]);
  }
  // Cylinder: sample the projected circle; the silhouette runs between the two screen-x extremes
  const ring = (cx, cy, r, z, a, b, n = 28) => Array.from({ length: n + 1 }, (_, i) => { const t = a + (b - a) * i / n; return P(cx + r * Math.cos(t), cy + r * Math.sin(t), z); });
  function cyl(parent, cx, cy, r, z, h, bands = []) {
    const a = FRONT, b = FRONT + Math.PI, mid = (a + b) / 2;
    poly(parent, 'face-l', [...ring(cx, cy, r, z, a, b), ...ring(cx, cy, r, z + h, b, a)]);
    const xa = P(cx + r * Math.cos(a), cy + r * Math.sin(a), 0)[0], xb = P(cx + r * Math.cos(b), cy + r * Math.sin(b), 0)[0];
    const rightEnd = xa > xb ? a : b;
    poly(parent, 'face-r', [...ring(cx, cy, r, z, mid, rightEnd, 14), ...ring(cx, cy, r, z + h, rightEnd, mid, 14)]);
    bands.forEach(bz => add('path', { class: 'band', d: 'M' + pts(ring(cx, cy, r, z + bz, a, b)) }, parent));
    poly(parent, 'face-top', ring(cx, cy, r, z + h, 0, Math.PI * 2, 48));
  }
  const Y0 = 22, Y1 = 38, YC = 30, XEND = 650;
  const mouth = (parent, x) => poly(parent, 'mouth', [P(x,Y0,0), P(x,Y1,0), P(x,Y1,15), P(x,Y0,15)]);

  const NAMES = { sources: ['Sources', 'cv · experience'], ingest: ['Ingest', 'stack'], staging: ['Staging', 'right now'], tests: ['Tests', 'how I work'], marts: ['Marts', 'projects shipped'], serve: ['Serve', 'say hi'] };
  const cards = [...document.querySelectorAll('.card')];

  // ---------- Scene: rebuilt when the screen flips between landscape and portrait ----------
  let M, sceneBB, MAXLIFT, LIFT, tagLayer, pile;
  function build() {
    PORT = isPortrait();
    ({ PX, PY, ZS } = PROJ[PORT ? 'port' : 'land']);
    T0 = Math.atan2(PY[0], PX[0]);
    FRONT = (() => { const t = T0 + Math.PI / 2; return (Math.cos(t) * PX[1] + Math.sin(t) * PY[1]) > 0 ? T0 : T0 + Math.PI; })();
    LIFT = PORT ? .62 : 1; // exploded parts rise less in portrait, where "up" is the previous machine
    svg.textContent = '';
    svg.classList.toggle('portrait', PORT);
    const defs = add('defs', {});
    const scene = add('g', {});

    // Plate and conveyor
    const [px0, py0, px1, py1, TH] = [-30, -14, XEND, 78, 7];
    poly(scene, 'plate-side', [P(px0,py1,0), P(px1,py1,0), P(px1,py1,-TH), P(px0,py1,-TH)]);
    poly(scene, 'plate-side', [P(px1,py0,0), P(px1,py1,0), P(px1,py1,-TH), P(px1,py0,-TH)], { style: 'filter:brightness(.92)' });
    poly(scene, 'plate-top', [P(px0,py0,0), P(px1,py0,0), P(px1,py1,0), P(px0,py1,0)]);
    // Factory floor: one tile per week of GitHub contributions, along the front edge of the plate,
    // in front of every machine's footprint (the staging cylinder reaches y = 66) so nothing stands on it
    const weeks = DATA.activity, HY0 = 68, HY1 = 76;
    if (weeks.length) {
      const floor = add('g', { 'aria-hidden': 'true' }, scene);
      const step = (px1 - px0 - 20) / weeks.length;
      weeks.forEach((h, k) => {
        const x = px0 + 10 + k * step;
        poly(floor, 'heat h' + h, [P(x, HY0, 0), P(x + step - 2, HY0, 0), P(x + step - 2, HY1, 0), P(x, HY1, 0)]);
      });
    }
    poly(scene, 'belt', [P(44,Y0,0), P(556,Y0,0), P(556,Y1,0), P(44,Y1,0)]);
    add('path', { class: 'belt-line', d: 'M' + pts([P(44,YC,0), P(556,YC,0)]) }, scene);

    const SPEED = 36, GAP = 30;
    function segment(xa, xb, kind) {
      const g = add('g', { 'aria-hidden': 'true' }, scene);
      const len = xb - xa, dur = len / SPEED, n = Math.max(2, Math.round(len / GAP));
      const [ax, ay] = P(xa + 7, YC, 0), [bx, by] = P(xb + 8, YC, 0);
      for (let i = 0; i < n; i++) {
        const p = add('g', { class: 'packet ' + kind }, g);
        const s = kind === 'raw' ? [[7,5,2],[6,6,3],[8,4,2]][i % 3] : kind === 'clean' ? [5,5,9] : [5,5,7];
        box(p, -s[0], -s[1], s[0], s[1], s[2], 0);
        const t = i / n;
        p.setAttribute('transform', `translate(${ax + (bx - ax) * t},${ay + (by - ay) * t})`);
        p.style.cssText = `--x0:${ax}px;--y0:${ay}px;--x1:${bx}px;--y1:${by}px;--dur:${dur}s;--delay:${-dur * t}s`;
      }
      return { g, xa: xa + 7, xb: xb + 8, dur, period: dur / n };
    }
    // Machines are translucent when inactive, so packets are masked out by the silhouette of whatever they
    // run into or behind. A point inside (or behind) a convex box always projects inside its outline.
    let nMask = 0;
    function occlude(seg, draw) {
      const id = 'occ' + nMask++, big = { x: -5000, y: -5000, width: 10000, height: 10000 };
      const mk = add('mask', { id, maskUnits: 'userSpaceOnUse', ...big }, defs);
      add('rect', { ...big, fill: '#fff' }, mk);
      draw(add('g', { class: 'occluder' }, mk));
      seg.g.setAttribute('mask', `url(#${id})`);
    }

    // Machines are built from parts; each part flies to (dx, -lift) when its machine explodes
    M = [];
    const machine = id => { const g = add('g', { class: 'machine', 'data-stage': id }, scene); const m = { id, g, parts: [] }; M.push(m); return m; };
    const part = (m, lift, dx = 0) => { const g = add('g', {}, m.g); m.parts.push({ g, lift: lift * LIFT, dx }); return g; };

    let m = machine('sources'), p;
    box(part(m, 70, -46), 0, 0, 44, 18, 26);
    p = part(m, 120); box(p, 0, 21, 44, 39, 36); mouth(p, 44); // the mouth rides up with the box it is cut into
    box(part(m, 56, 44), 0, 42, 44, 60, 20);
    occlude(segment(44, 104, 'raw'), g => box(g, 104, 0, 180, 60, 34));

    m = machine('ingest');
    p = part(m, 0);
    box(p, 104, 0, 180, 60, 34); mouth(p, 180);
    const [lx, ly] = P(150, 60, 22);
    add('ellipse', { class: 'lamp beat', 'data-anim': '', cx: lx, cy: ly, rx: 3, ry: 3 }, p);
    box(part(m, 46), 108, 4, 176, 56, 18, 34);
    p = part(m, 110);
    cyl(p, 142, 30, 16, 52, 8);
    const [tx, ty] = P(142, 30, 60);
    // Turbine blades drawn in the projected top plane via an affine map of the model x/y axes
    const rot = add('g', { transform: `matrix(${PX[0]},${PX[1]},${PY[0]},${PY[1]},${tx},${ty})`, 'aria-hidden': 'true' }, p);
    const blades = add('g', { class: 'spin', 'data-anim': '' }, rot);
    for (let a = 0; a < 360; a += 60) add('path', { class: 'face-r', d: 'M0,0 L15,-4 L15,4 Z', transform: `rotate(${a})` }, blades);
    add('circle', { class: 'hub', r: 2.5 }, rot);
    occlude(segment(180, 240, 'landed'), g => cyl(g, 276, 30, 36, 0, 28));

    m = machine('staging');
    p = part(m, 0);
    cyl(p, 276, 30, 36, 0, 28);
    const mo = [];
    for (let y = Y0; y <= Y1; y += 2) mo.push(P(276 + Math.sqrt(36 * 36 - (y - 30) ** 2), y, 0));
    for (let y = Y1; y >= Y0; y -= 2) mo.push(P(276 + Math.sqrt(36 * 36 - (y - 30) ** 2), y, 15));
    poly(p, 'mouth', mo);
    cyl(part(m, 52), 276, 30, 36, 28, 26, [13]);
    cyl(part(m, 104), 276, 30, 36, 54, 26, [13]);
    cyl(part(m, 160), 276, 30, 28, 80, 5);
    // The gate's back post is drawn before the belt and the front post after it, so packets pass between them
    const testsBack = add('g', { class: 'machine', 'data-stage': 'tests' }, scene);
    box(testsBack, 356, -2, 366, 8, 56);
    const seg3 = segment(312, 410, 'clean');
    occlude(seg3, g => { box(g, 356, 52, 366, 62, 56); box(g, 410, 0, 496, 60, 40); }); // the gate's front post, then marts

    m = machine('tests');
    m.extra = [testsBack];
    const GX = 361;
    p = part(m, 0);
    const scan = poly(p, 'scan', [P(GX,8,0), P(GX,52,0), P(GX,52,56), P(GX,8,56)], { 'aria-hidden': 'true', 'data-anim': '' });
    box(p, 356, 52, 366, 62, 56);
    const tCross = ((GX - seg3.xa) / (seg3.xb - seg3.xa)) * seg3.dur % seg3.period;
    scan.style.cssText = `--period:${seg3.period}s;--phase:${tCross - seg3.period / 2}s`;
    box(part(m, 80), 356, -2, 366, 62, 8, 56);
    box(part(m, 130), 354, 18, 368, 42, 10, 64);

    m = machine('marts');
    p = part(m, 0);
    box(p, 410, 0, 496, 60, 40); mouth(p, 496);
    cyl(part(m, 90, -30), 434, 18, 13, 40, 52, [26]); cyl(part(m, 140, 30), 470, 44, 13, 40, 38, [19]);
    const segServe = segment(496, 556, 'clean');
    occlude(segServe, g => box(g, 556, 8, 620, 52, 12));

    m = machine('serve');
    p = part(m, 0);
    box(p, 556, 8, 620, 52, 12);
    // Served rows pile up on the dock, nobody consumes them (see the pile section below).
    // Rows the pole stands in front of are drawn before it, the rest after it, so the pile can bury the flag.
    const pileBack = add('g', { 'aria-hidden': 'true' }, p);
    p = part(m, 90);
    box(p, 584, 26, 590, 32, 86, 12);
    const [fx, fy] = P(590, 29, 98);
    add('path', { class: 'face-r flag', 'data-anim': '', d: `M${fx},${fy} L${fx + 36},${fy + 6} L${fx + 36},${fy + 28} L${fx},${fy + 22} Z` }, p);
    pile = { back: pileBack, front: add('g', { 'aria-hidden': 'true' }, part(m, 0)), seg: segServe, boxes: [], layers: [] };

    // Rest-state geometry
    const union = (a, b) => { const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y); return { x, y, width: Math.max(a.x + a.width, b.x + b.width) - x, height: Math.max(a.y + a.height, b.y + b.height) - y }; };
    M.forEach(mm => {
      mm.groups = [mm.g, ...(mm.extra || [])];
      mm.bb = mm.groups.map(g => g.getBBox()).reduce(union);
      mm.maxLift = Math.max(...mm.parts.map(q => q.lift));
    });
    sceneBB = scene.getBBox();
    MAXLIFT = Math.max(...M.map(mm => mm.maxLift));

    // Tags stay visible and clickable; the active one rides up with its exploded machine.
    // Landscape: above each machine. Portrait: alternating left and right, like a timeline.
    const FS = PORT ? 1.5 : 1; // portrait is drawn at a smaller scale, so its labels are bigger in scene units
    tagLayer = add('g', {});
    const placed = [], hits = (a, b) => a.x < b.x + b.w + 8 && b.x < a.x + a.w + 8 && a.y < b.y + b.h + 6 && b.y < a.y + a.h + 6;
    M.forEach((mm, i) => {
      const [name, sub] = NAMES[mm.id];
      const w = Math.ceil(Math.max(name.length * 7.4, sub.length * 5.6) * FS / 4) * 4 + 20 * FS, h = 32 * FS;
      let x, y, l;
      if (PORT) {
        mm.side = i % 2 ? 1 : -1;
        const sy = mm.bb.y + Math.min(34, mm.bb.height * .4), sx = mm.side > 0 ? mm.bb.x + mm.bb.width : mm.bb.x;
        x = mm.side > 0 ? sx + 14 : sx - 14 - w; y = sy - h / 2;
        l = [mm.side > 0 ? x : x + w, sy, sx + mm.side * 3, sy];
      } else {
        const sx = mm.bb.x + mm.bb.width / 2, sy = mm.bb.y;
        x = sx - w / 2; y = sy - h - 16;
        // Neighbouring tags must not overlap: lift this one above any it would collide with
        for (const o of placed) if (hits({ x, y, w, h }, o)) y = Math.min(y, o.y - h - 8);
        l = [sx, y + h, sx, sy - 3];
      }
      const t = add('g', { class: 'tag', tabindex: 0, role: 'button', 'aria-label': `Open ${name}: ${sub}` }, tagLayer);
      add('line', { x1: l[0], y1: l[1], x2: l[2], y2: l[3] }, t);
      add('rect', { x, y, width: w, height: h, rx: 2 }, t);
      add('text', { class: 't-name', x: x + 10 * FS, y: y + 14 * FS }, t).textContent = name;
      add('text', { class: 't-sub', x: x + 10 * FS, y: y + 25 * FS }, t).textContent = sub;
      const go = () => goTo(i + 1);
      t.addEventListener('click', go);
      t.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
      mm.groups.forEach(g => g.addEventListener('click', go));
      mm.tag = t;
      mm.tagBox = [x, x + w];
      placed.push({ x, y, w, h });
    });

    // Particles: data chips and loose rows that burst out of a machine as it explodes
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const partLayer = add('g', { 'aria-hidden': 'true', style: 'pointer-events:none' });
    const sceneMid = sceneBB.x + sceneBB.width / 2;
    M.forEach(mm => {
      const g = add('g', { opacity: 0 }, partLayer);
      const ox = mm.bb.x + mm.bb.width / 2, oy = mm.bb.y - 20;
      mm.cardSide = ox < sceneMid ? 'r' : 'l';
      // Chips drift away from the card (landscape) or away from the tag (portrait)
      const away = PORT ? -mm.side : mm.cardSide === 'r' ? -1 : 1;
      mm.particles = [];
      DATA.chips[mm.id].forEach((label, k, all) => {
        // The cv.pdf chip is a real download while Sources is open
        const host = mm.id === 'sources' && label === 'cv.pdf'
          ? (mm.link = add('a', { href: 'cv.pdf', download: 'Ismael_Rodriguez_CV.pdf', class: 'chip-link', tabindex: -1, style: 'pointer-events:none' }, g))
          : g;
        const c = add('g', { class: 'chip' + (k === 0 ? ' hot' : '') }, host);
        const w = label.length * 4.9 * FS + 10 * FS;
        add('rect', { x: -w / 2, y: -7 * FS, width: w, height: 14 * FS, rx: 2 }, c);
        add('text', { x: -w / 2 + 5 * FS, y: 3 * FS }, c).textContent = label;
        // The first (highlighted) chip flies away, the rest fan out behind it
        // (portrait: only the quarter on the side away from the tag)
        const f = k / (all.length - 1), r = k % 2 ? 1 : 1.4;
        const ang = PORT ? -Math.PI * (away > 0 ? .05 + .4 * f : .95 - .4 * f) : -Math.PI * (away > 0 ? .1 + .8 * f : .9 - .8 * f);
        const spread = PORT ? .8 : 1;
        // Keep chips inside the scene horizontally so the end machines don't throw them off screen
        const dx = Math.max(sceneBB.x + w / 2 - ox, Math.min(sceneBB.x + sceneBB.width - w / 2 - ox, (Math.cos(ang) * 95 * r + away * 40) * spread));
        if (PORT) {
          // Portrait: the chips stack into a column of rows beside the machine, on the side away from the tag
          const colX = away > 0 ? mm.bb.x + mm.bb.width + 16 + w / 2 : mm.bb.x - 16 - w / 2;
          mm.particles.push({ el: c, ox, oy, dx: colX - ox, dy: mm.bb.y - oy + 4 + k * 24, rot: (rnd() - .5) * 6 });
        } else {
          mm.particles.push({ el: c, ox, oy, dx, dy: (Math.sin(ang) * 60 * r - 30) * spread, rot: (rnd() - .5) * 20 });
        }
      });
      for (let k = 0; k < 8; k++) {
        const c = add('g', { class: 'packet' }, g);
        box(c, -4, -4, 4, 4, 7, 0);
        const ang = rnd() * Math.PI * 2;
        mm.particles.push({ el: c, ox, oy: oy + 30, dx: Math.cos(ang) * (40 + rnd() * 80), dy: Math.sin(ang) * (30 + rnd() * 50) - 40, rot: (rnd() - .5) * 180 });
      }
      mm.pg = g;
    });

    cards.forEach((c, i) => { c.classList.remove('l', 'r'); c.classList.add(M[i].cardSide); });
  }

  // ---------- The pile: every row that reaches Serve stays on the dock, until the stack hits the top of the screen ----------
  // The dock takes 6 x 4 rows per layer. Rows land when a packet goes in (read off the last segment's animation clock),
  // in batches sized so the stack reaches the top of the window CRASH_S seconds in (?crash=20 to try it), slowly at first.
  // Meanwhile the whole factory speeds up, up to 3x: a producer with no consumer.
  const CRASH_S = +new URLSearchParams(location.search).get('crash') || 180, COLS = 6, ROWS = 4, CELL = 10.5, BH = 7, BZ = 12, POLE = { x0: 584, x1: 590, y0: 26, y1: 32, top: 98 };
  const cells = [];
  for (let i = 0; i < COLS; i++) for (let j = 0; j < ROWS; j++) cells.push({ x0: 557 + i * CELL, y0: 9 + j * CELL, i, j });
  cells.sort((a, b) => a.i + a.j - b.i - b.j || a.i - b.i); // back to front, so later rows are drawn over earlier ones
  const oom = document.getElementById('oom');
  let landing = []; // rows added this tick, revealed together once their start state is applied
  let pileK = null, crashed = false, attempt = 1, runS = 0, lastNow = null, rate = 1;
  const pileClock = () => {
    const a = pile.seg.g.querySelector('.packet')?.getAnimations()[0];
    return a && a.currentTime != null ? Math.floor(a.currentTime / 1000 / pile.seg.period) : null;
  };
  const inPole = c => c.x0 < POLE.x1 && c.x0 + 10 > POLE.x0 && c.y0 < POLE.y1 && c.y0 + 10 > POLE.y0;
  const behindPole = c => c.x0 + 10 <= POLE.x0 || c.y0 + 10 <= POLE.y0;
  // Free slots of the current layer: the pole's own cells stay empty until the stack is above it
  const slots = z => cells.filter(c => z >= POLE.top || !inPole(c));
  // A single row drops onto the pile; rows in a batch just fade in where they belong (dozens mid-drop look like ghost layers)
  function addRow(drop) {
    let layer = pile.layers[pile.layers.length - 1];
    if (!layer || layer.rows.length === layer.slots.length) {
      layer = { z: BZ + pile.layers.length * BH, rows: [] };
      layer.slots = slots(layer.z);
      pile.layers.push(layer);
      mergeOld();
    }
    const c = layer.slots[layer.rows.length];
    const g = layer.z < POLE.top && behindPole(c) ? pile.back : pile.front;
    const b = add('g', { class: 'packet pile-row' }, g);
    box(b, c.x0, c.y0, c.x0 + 10, c.y0 + 10, BH, layer.z);
    if (drop) b.style.transform = 'translateY(-10px)';
    b.style.opacity = '0';
    layer.rows.push(b); pile.boxes.push(b); landing.push(b);
  }
  // Older full layers become one slab with seams drawn on it, so the page doesn't carry thousands of boxes and the
  // tower looks the same all the way up. A full layer encloses the pole, so the slab may be drawn over it.
  // Only its two front faces: the top is always under newer layers, and drawing it would cover the newer rows
  // behind the pole, which sit in the group drawn before the slab.
  function mergeOld() {
    const L = pile.layers, old = L[L.length - 3];
    if (!old || old.slab) return;
    const x0 = 557, y0 = 9, x1 = 557 + (COLS - 1) * CELL + 10, y1 = 9 + (ROWS - 1) * CELL + 10, z0 = old.z, z1 = z0 + BH;
    const g = add('g', { class: 'packet pile-row pile-slab' });
    poly(g, 'face-l', [P(x0,y1,z0), P(x1,y1,z0), P(x1,y1,z1), P(x0,y1,z1)]);
    poly(g, 'face-r', [P(x1,y0,z0), P(x1,y1,z0), P(x1,y1,z1), P(x1,y0,z1)]);
    const seams = [];
    for (let i = 1; i < COLS; i++) { const x = x0 + i * CELL - .25; seams.push('M' + pts([P(x, y1, z0), P(x, y1, z1)])); }
    for (let j = 1; j < ROWS; j++) { const y = y0 + j * CELL - .25; seams.push('M' + pts([P(x1, y, z0), P(x1, y, z1)])); }
    add('path', { class: 'seam', d: seams.join(' ') }, g);
    pile.front.insertBefore(g, old.rows.find(r => r.parentNode === pile.front) || null);
    old.rows.forEach(r => r.remove());
    pile.boxes = pile.boxes.filter(r => !old.rows.includes(r));
    old.rows = [g]; old.slab = true; pile.boxes.unshift(g);
  }
  const served = () => pile.layers.reduce((t, l) => t + (l.slab ? l.slots.length : l.rows.length), 0);
  // Screen y of the top of the pile: its back corner is the highest point on screen in both projections
  function topPx() {
    const L = pile.layers, z = BZ + (L.length ? (L.length - 1) * BH + (L[L.length - 1].rows.length ? BH : 0) : 0);
    const [x, y] = P(557, 9, z), m = svg.getScreenCTM();
    return m.b * x + m.d * y + m.f;
  }
  // The tower stays up and shakes, the screen jolts, and the headline turns into the error
  function crash() {
    crashed = true;
    document.documentElement.classList.add('halted');
    [pile.front, pile.back].forEach(g => g.classList.add('shaking'));
    svg.classList.remove('jolt'); void svg.getBoundingClientRect(); svg.classList.add('jolt');
    const failed = attempt >= 3;
    oom.querySelector('[data-attempt]').textContent = failed ? 'clear and rerun ↻' : `retry (${attempt} of 3) ↻`;
    oom.querySelector('[data-final]').hidden = !failed;
    oom.hidden = false;
    setTimeout(() => oom.querySelector('button').focus({ preventScroll: true }), 900);
  }
  function setRate(r) {
    rate = r;
    document.getAnimations().forEach(a => { if (a instanceof CSSAnimation) a.playbackRate = r; });
  }
  function restart() {
    oom.hidden = true;
    svg.classList.remove('jolt');
    [pile.front, pile.back].forEach(g => { g.classList.remove('shaking'); g.textContent = ''; });
    pile.boxes = []; pile.layers = [];
    pileK = null; crashed = false; runS = 0; setRate(1);
    attempt = attempt >= 3 ? 1 : attempt + 1;
    document.documentElement.classList.remove('halted');
  }
  oom.querySelector('button').addEventListener('click', restart);
  function pileTick(now) {
    const dt = lastNow == null ? 0 : Math.min(.25, (now - lastNow) / 1000);
    lastNow = now;
    if (!crashed && !reduce && !document.hidden) {
      runS += dt;
      const f = Math.min(1, runS / CRASH_S);
      if (Math.abs(1 + 2 * f * f - rate) > .03) setRate(1 + 2 * f * f);
      const k = pileClock();
      if (k != null) {
        if (pileK == null) pileK = k;
        if (pileK < k) {
          pileK = k;
          // How many layers fit between the pile and the top of the window, at the current camera
          const layerPx = BH * ZS * svg.getScreenCTM().d, haveL = pile.layers.length;
          const wantL = (haveL + Math.max(0, topPx()) / layerPx) * f * f;
          const want = Math.ceil(wantL * COLS * ROWS);
          let added = 0;
          const drop = want - served() <= 1;
          do { addRow(drop); added++; } while (served() < want && added < 60);
          void pile.front.getBoundingClientRect(); // apply the start state, so the drop and fade transitions run
          landing.forEach(b => { b.style.transform = ''; b.style.opacity = ''; });
          landing = [];
          if (topPx() <= 0) crash();
        }
      }
    }
    requestAnimationFrame(pileTick);
  }

  const WORDS = ['pipeline', 'extract', 'ingest', 'stage', 'test', 'ship', 'serve'];
  const wordEls = WORDS.map(w => { const d = document.createElement('div'); d.className = 'word'; d.textContent = w; document.getElementById('words').appendChild(d); return d; });

  // ---------- Camera: frames the whole pipeline, centred together with the headline ----------
  const N = 7;
  const hero = document.getElementById('hero');
  let base, cardFrac = [];
  function computeCam() {
    const W = innerWidth, H = innerHeight, B = sceneBB;
    const tagBB = tagLayer.getBBox(), tagTop = Math.min(tagBB.y, B.y), sceneBottom = B.y + B.height, Hs = sceneBottom - tagTop;
    const left = Math.min(B.x, tagBB.x), width = Math.max(B.x + B.width, tagBB.x + tagBB.width) - left;
    const hh = hero.offsetHeight, gap = Math.max(20, H * .04), margin = H * .05;
    // As wide as the screen allows, but headline + pipeline must fit, and exploded parts need headroom above the labels
    let s = Math.min(W * (PORT ? .94 : .88) / width, (H - hh - gap - 2 * margin) / Hs), top, tagTopPx;
    for (let k = 0; k < 3; k++) {
      top = Math.max(margin, (H - (hh + gap + Hs * s)) / 2);
      tagTopPx = top + hh + gap;
      if (PORT || tagTopPx - MAXLIFT * s >= 8) break;
      s = (tagTopPx - 8) / MAXLIFT;
    }
    hero.style.top = top + 'px';
    // Portrait: where each machine should sit on screen, as a fraction of the height, given its card's height
    cardFrac = cards.map(c => Math.min(.8, ((c.offsetTop + c.offsetHeight) / H + 1) / 2 + .04));
    const vw = W / s, vh = H / s;
    base = [left + width / 2 - vw / 2, tagTop - tagTopPx / s, vw, vh];
  }

  const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const clamp1 = x => Math.max(-1, Math.min(1, x));
  // Visual state at a scroll position: how visible each background word is, and how exploded each machine is
  const stateAt = p => ({ w: WORDS.map((_, k) => 1 - sstep(.2, .8, Math.abs(p - k))), e: M.map((_, i) => 1 - sstep(.18, .72, Math.abs(p - i - 1))) });

  function render(p, st = stateAt(p)) {
    hero.classList.toggle('gone', p > .15);
    const es = st.e, eMax = Math.max(...es);

    let wx = 0, wy = 0, wsum = 0;
    M.forEach((mm, i) => { wx += es[i] * (mm.bb.x + mm.bb.width / 2); wy += es[i] * (mm.bb.y + mm.bb.height / 2); wsum += es[i]; });
    const [bx, by, bw, bh] = base;
    const fx = wsum ? wx / wsum : bx + bw / 2, fy = wsum ? wy / wsum : by + bh / 2;
    let vx, vy, vw, vh;
    if (PORT) {
      // Portrait: zoom in and bring the active machine into the lower part of the screen, under the card
      // in the space left between the bottom of its card and the bottom of the screen
      const z = 1 - .22 * eMax;
      vw = bw * z; vh = bh * z;
      vx = bx + bw / 2 + (fx - (bx + bw / 2)) * .5 * eMax - vw / 2;
      // ...without cutting off the active machine or its tag at the screen edges
      const act = M[es.indexOf(eMax)], pad = 8;
      if (act && eMax > .01) {
        const lo = Math.min(act.bb.x, act.tagBox[0]) - pad, hi = Math.max(act.bb.x + act.bb.width, act.tagBox[1]) + pad;
        vx = Math.min(Math.max(vx, hi - vw), lo);
      }
      let frac = 0;
      M.forEach((mm, i) => { frac += es[i] * (wsum ? 1 / wsum : 0) * cardFrac[i]; });
      vy = by + bh * (1 - z) * .5 + ((fy - frac * vh) - (by + bh * (1 - z) * .5)) * eMax;
    } else {
      // Landscape: small drift and zoom toward the active machine; the whole pipeline stays in frame
      const z = 1 - .03 * eMax, cx = bx + bw / 2 + (fx - (bx + bw / 2)) * .04 * eMax;
      vw = bw * z; vh = bh * z; vx = cx - vw / 2; vy = by + bh * (1 - z) * .5;
    }
    svg.setAttribute('viewBox', `${vx.toFixed(2)} ${vy.toFixed(2)} ${vw.toFixed(2)} ${vh.toFixed(2)}`);

    M.forEach((mm, i) => {
      const d = clamp1(p - i - 1), e = es[i], ee = 1 - (1 - e) ** 3;
      // Inactive machines turn translucent; the packets behind them are masked out (occlude)
      mm.groups.forEach(g => g.setAttribute('opacity', (1 - .6 * Math.max(0, eMax - e)).toFixed(3)));
      mm.parts.forEach(q => q.g.setAttribute('transform', q.lift || q.dx ? `translate(${(q.dx * ee).toFixed(2)},${(-q.lift * ee).toFixed(2)})` : ''));
      mm.tag.setAttribute('transform', `translate(0,${(-mm.maxLift * ee).toFixed(2)})`);
      mm.tag.setAttribute('opacity', (1 - .88 * Math.max(0, eMax - e)).toFixed(3));
      const on = e > .5;
      mm.groups.forEach(g => g.classList.toggle('is-active', on)); mm.tag.classList.toggle('is-active', on);
      if (mm.link) mm.link.style.pointerEvents = on && !reduce ? 'auto' : 'none';
      if (!reduce) {
        mm.pg.setAttribute('opacity', ee.toFixed(3));
        mm.particles.forEach(q => q.el.setAttribute('transform', `translate(${(q.ox + q.dx * ee).toFixed(2)},${(q.oy + q.dy * ee - d * 30).toFixed(2)}) rotate(${(q.rot * ee).toFixed(1)}) scale(${(.4 + .6 * ee).toFixed(3)})`));
      }
      const c = cards[i];
      c.style.opacity = e;
      c.style.pointerEvents = on ? 'auto' : 'none';
      c.style.visibility = e > .01 ? 'visible' : 'hidden';
      c.style.transform = `translateY(${(-d * (PORT ? 40 : 90)).toFixed(1)}px)`;
    });
    wordEls.forEach((w, k) => {
      w.style.opacity = st.w[k];
      w.style.transform = `translate(calc(-50% + ${-clamp1(p - k) * 40}vw), -50%)`;
    });
  }

  // Scrolling: the scene eases toward the scroll position each frame.
  // Clicking: a timed tween that cross-fades straight from the current machine to the clicked one,
  // so the machines in between don't explode on the way.
  const scrolly = document.getElementById('scrolly');
  let target = 0, cur = 0, raf = 0, jump = null;
  const ease = t => t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
  const readScroll = () => { target = Math.max(0, Math.min(N - 1, (scrollY - scrolly.offsetTop) / innerHeight)); };
  function tick(now) {
    if (jump) {
      const t = jump.dur ? Math.min(1, (now - jump.t0) / jump.dur) : 1, k = ease(t);
      cur = jump.fromP + (jump.toP - jump.fromP) * k;
      const mix = (a, b) => a.map((v, j) => v + (b[j] - v) * k);
      render(cur, { w: mix(jump.a.w, jump.b.w), e: mix(jump.a.e, jump.b.e) });
      if (t >= 1) { cur = jump.toP; jump = null; }
      raf = requestAnimationFrame(tick);
      return;
    }
    cur = reduce ? target : cur + (target - cur) * .09;
    if (Math.abs(target - cur) < .0005) cur = target;
    render(cur);
    raf = cur === target ? 0 : requestAnimationFrame(tick);
  }
  addEventListener('scroll', () => {
    readScroll();
    if (jump && Math.abs(target - jump.toP) > .01) jump = null; // the user scrolled mid-jump: hand back to scrolling
    if (!raf) raf = requestAnimationFrame(tick);
  }, { passive: true });
  addEventListener('resize', () => {
    if (isPortrait() !== PORT) { build(); pileK = null; }
    computeCam(); render(cur);
  });
  function goTo(i) {
    if (Math.abs(i - cur) < .01) return;
    const dist = Math.abs(i - cur);
    jump = { a: stateAt(cur), b: stateAt(i), fromP: cur, toP: i, t0: performance.now(), dur: reduce ? 0 : Math.min(1000, 520 + 120 * dist) };
    target = i;
    scrollTo({ top: scrolly.offsetTop + i * innerHeight, behavior: 'auto' });
    if (!raf) raf = requestAnimationFrame(tick);
  }
  addEventListener('keydown', e => {
    if (e.target.closest('input, textarea')) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); goTo(Math.min(N - 1, Math.round(cur) + 1)); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); goTo(Math.max(0, Math.round(cur) - 1)); }
  });

  build(); computeCam(); readScroll(); cur = target; render(cur);
  requestAnimationFrame(pileTick);
  document.fonts.ready.then(() => { computeCam(); render(cur); }); // headline height changes once the fonts load
  document.addEventListener('visibilitychange', () => document.documentElement.classList.toggle('paused', document.hidden));
})();
