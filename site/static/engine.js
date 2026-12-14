(() => {
  // Everything data-driven comes from the build: chips, test counts, the contribution heatmap
  const DATA = JSON.parse(document.getElementById('engine-data').textContent);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.getElementById('engine');
  const isPortrait = () => innerWidth < innerHeight;
  // One stage = 100svh, which stays put while a phone's browser toolbar slides in and out (innerHeight doesn't)
  const vhProbe = document.body.appendChild(Object.assign(document.createElement('div'), { ariaHidden: 'true' }));
  vhProbe.style.cssText = 'position:fixed;top:0;left:0;width:0;height:100vh;height:100svh;visibility:hidden;pointer-events:none';
  const VH = () => vhProbe.offsetHeight || innerHeight;

  // Oblique projection: model x runs almost horizontally, y recedes down-left, z is up.
  // Portrait keeps the same projection per machine but stacks the machines down the screen: each machine
  // is drawn around its own centre at its own height, and the gaps between them are interpolated.
  const PX = [1, .16], PY = [-.62, .38], ZS = 1;
  let PORT, T0, FRONT, SL = null;
  const L = (x, y, z) => [x * PX[0] + y * PY[0], x * PX[1] + y * PY[1] - z * ZS];
  const slotP = (s, x, y, z) => { const [u, v] = L(x - s.c, y - 30, z); return [u, v + s.off]; };
  const P = (x, y, z) => {
    if (!SL) return L(x, y, z);
    for (let k = 0; k < SL.length; k++) {
      const s = SL[k];
      if (x > s.b && k < SL.length - 1) continue;
      if (x >= s.a || k === 0) return slotP(s, x, y, z);
      const r = SL[k - 1], t = (x - r.b) / (s.a - r.b), p = slotP(r, r.b, y, z), q = slotP(s, s.a, y, z);
      return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
    }
  };
  // Portrait slots: model x range of each machine and its rest height (for spacing)
  const SLOTS = [[0, 44, 36], [104, 180, 60], [240, 312, 85], [354, 368, 74], [410, 496, 92], [556, 620, 100]];
  function slots() {
    let off = 0;
    return SLOTS.map(([a, b, z], k) => {
      const c = (a + b) / 2, top = -.16 * (b - a) / 2 - .38 * 40 - z, bottom = .16 * (b - a) / 2 + .38 * 40 + 7;
      if (k) off -= top;
      const s = { a, b, c, off };
      off += bottom + 8;
      return s;
    });
  }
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
  const unwarped = f => { const s = SL; SL = null; f(); SL = s; };
  const mouth = (parent, x) => poly(parent, 'mouth', [P(x,Y0,0), P(x,Y1,0), P(x,Y1,15), P(x,Y0,15)]);

  const NAMES = { sources: ['Sources', 'cv · experience'], ingest: ['Ingest', 'stack'], staging: ['Staging', 'right now'], tests: ['Tests', 'click ×2'], marts: ['Marts', 'projects shipped'], serve: ['Serve', 'say hi'] };
  const cards = [...document.querySelectorAll('.card')];

  // ---------- Scene: rebuilt when the screen flips between landscape and portrait ----------
  let M, sceneBB, MAXLIFT, LIFT, tagLayer;
  function build() {
    PORT = isPortrait();
    SL = PORT ? slots() : null;
    T0 = Math.atan2(PY[0], PX[0]);
    FRONT = (() => { const t = T0 + Math.PI / 2; return (Math.cos(t) * PX[1] + Math.sin(t) * PY[1]) > 0 ? T0 : T0 + Math.PI; })();
    LIFT = PORT ? .35 : 1; // exploded parts rise less in portrait, where "up" is the previous machine
    svg.textContent = '';
    svg.classList.toggle('portrait', PORT);
    const defs = add('defs', {});
    const scene = add('g', {});

    // Plate and conveyor. Portrait: machines float in a column, with no plate, belt, packets or floor
    const [px0, py0, px1, py1, TH] = [-30, -14, XEND, 78, 7];
    const plate = (x0, y0, x1, y1) => {
      poly(scene, 'plate-side', [P(x0,y1,0), P(x1,y1,0), P(x1,y1,-TH), P(x0,y1,-TH)]);
      poly(scene, 'plate-side', [P(x1,y0,0), P(x1,y1,0), P(x1,y1,-TH), P(x1,y0,-TH)], { style: 'filter:brightness(.92)' });
      poly(scene, 'plate-top', [P(x0,y0,0), P(x1,y0,0), P(x1,y1,0), P(x0,y1,0)]);
    };
    const belt = (xa, xb) => {
      poly(scene, 'belt', [P(xa,Y0,0), P(xb,Y0,0), P(xb,Y1,0), P(xa,Y1,0)]);
      add('path', { class: 'belt-line', d: 'M' + pts([P(xa,YC,0), P(xb,YC,0)]) }, scene);
    };
    if (!PORT) {
      plate(px0, py0, px1, py1);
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
      belt(44, 556);
    }

    const SPEED = 36, GAP = 30;
    function segment(xa, xb, kind) {
      const g = add('g', { 'aria-hidden': 'true', ...(PORT ? { display: 'none' } : {}) }, scene);
      const len = xb - xa, dur = len / SPEED, n = Math.max(2, Math.round(len / GAP));
      const [ax, ay] = P(xa + 7, YC, 0), [bx, by] = P(xb + 8, YC, 0);
      for (let i = 0; i < n; i++) {
        const p = add('g', { class: 'packet ' + kind }, g);
        const s = kind === 'raw' ? [[7,5,2],[6,6,3],[8,4,2]][i % 3] : kind === 'clean' ? [5,5,9] : [5,5,7];
        unwarped(() => box(p, -s[0], -s[1], s[0], s[1], s[2], 0));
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
    occlude(segment(496, 556, 'clean'), g => box(g, 556, 8, 620, 52, 12));

    m = machine('serve');
    box(part(m, 0), 556, 8, 620, 52, 12);
    p = part(m, 90);
    box(p, 584, 26, 590, 32, 86, 12);
    const [fx, fy] = P(590, 29, 98);
    add('path', { class: 'face-r flag', 'data-anim': '', d: `M${fx},${fy} L${fx + 36},${fy + 6} L${fx + 36},${fy + 28} L${fx},${fy + 22} Z` }, p);

    // Rest-state geometry
    const union = (a, b) => { const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y); return { x, y, width: Math.max(a.x + a.width, b.x + b.width) - x, height: Math.max(a.y + a.height, b.y + b.height) - y }; };
    M.forEach(mm => {
      mm.groups = [mm.g, ...(mm.extra || [])];
      // A machine drawn in several groups (the Tests gate's back pillar) highlights as one
      mm.groups.forEach(g => {
        g.addEventListener('pointerenter', () => mm.groups.forEach(x => x.classList.add('hover')));
        g.addEventListener('pointerleave', () => mm.groups.forEach(x => x.classList.remove('hover')));
      });
      mm.bb = mm.groups.map(g => g.getBBox()).reduce(union);
      mm.maxLift = Math.max(...mm.parts.map(q => q.lift));
    });
    sceneBB = scene.getBBox();
    MAXLIFT = Math.max(...M.map(mm => mm.maxLift));

    // Portrait: packets drop down a short chute from each machine to the next
    if (PORT) {
      const chutes = add('g', { 'aria-hidden': 'true' }, scene), kinds = ['raw', 'landed', 'clean', 'clean', 'clean'];
      M.slice(1).forEach((mm, k) => {
        const a = M[k].bb, b = mm.bb, ax = a.x + a.width / 2, ay = a.y + a.height, bx = b.x + b.width / 2, by = b.y;
        add('path', { class: 'belt-line', d: `M${ax},${ay} L${bx},${by}` }, chutes);
        const dur = Math.max(1.2, (by - ay) / 24), n = 2;
        for (let i = 0; i < n; i++) {
          const p = add('g', { class: 'packet drop ' + kinds[k] }, chutes);
          const sz = kinds[k] === 'raw' ? [6, 5, 2] : [5, 5, 6];
          unwarped(() => box(p, -sz[0], -sz[1], sz[0], sz[1], sz[2], 0));
          p.style.cssText = `--x0:${ax}px;--y0:${ay}px;--x1:${bx}px;--y1:${by}px;--dur:${dur}s;--delay:${-dur * i / n}s`;
        }
      });
    }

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
      // A second tap on the open Tests gate cracks the egg too (touch screens have no reliable dblclick)
      const go = () => mm.id === 'tests' && Math.abs(cur - i - 1) < .05 ? crackEgg() : goTo(i + 1);
      t.addEventListener('click', go);
      t.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
      mm.groups.forEach(g => g.addEventListener('click', go));
      if (mm.id === 'tests') [t, ...mm.groups].forEach(el => el.addEventListener('dblclick', crackEgg));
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
      // Portrait: a trimmed burst, only the first three chips and a few packets
      DATA.chips[mm.id].slice(0, PORT ? 3 : undefined).forEach((label, k, all) => {
        // Chips with a link are real links while their machine is open
        const ln = (DATA.links[mm.id] || {})[label];
        const host = ln ? add('a', { ...ln, class: 'chip-link', tabindex: -1, style: 'pointer-events:none' }, g) : g;
        if (ln) (mm.links = mm.links || []).push(host);
        // Orange only when the chip does something
        const c = add('g', { class: 'chip' + (host !== g ? ' hot' : '') }, host);
        const w = label.length * 4.9 + 10; // same size in portrait: chips are seen at the column's scale
        add('rect', { x: -w / 2, y: -7, width: w, height: 14, rx: 2 }, c);
        add('text', { x: -w / 2 + 5, y: 3 }, c).textContent = label;
        // The first (highlighted) chip flies away, the rest fan out behind it
        const f = k / (all.length - 1), r = k % 2 ? 1 : 1.4;
        const ang = -Math.PI * (away > 0 ? .1 + .8 * f : .9 - .8 * f);
        const spread = PORT ? .5 : 1; // portrait: smaller bursts
        // Keep chips inside the scene horizontally so the end machines don't throw them off screen
        const dx = Math.max(sceneBB.x + w / 2 - ox, Math.min(sceneBB.x + sceneBB.width - w / 2 - ox, (Math.cos(ang) * 95 * r + away * 40) * spread));
        if (PORT) {
          // Portrait: a small staggered burst over the machine itself, inside the column
          const half = sceneBB.width / 2 - w / 2, mx = sceneBB.x + sceneBB.width / 2 - ox;
          const px = mx + Math.max(-half, Math.min(half, (k % 2 ? 1 : -1) * (14 + rnd() * 18)));
          mm.particles.push({ el: c, ox, oy, dx: px, dy: 24 + k * 20, rot: (rnd() - .5) * 10 });
        } else {
          mm.particles.push({ el: c, ox, oy, dx, dy: (Math.sin(ang) * 60 * r - 30) * spread, rot: (rnd() - .5) * 20 });
        }
      });
      for (let k = 0; k < (PORT ? 3 : 8); k++) {
        const c = add('g', { class: 'packet' }, g);
        unwarped(() => box(c, -4, -4, 4, 4, 7, 0));
        const ang = rnd() * Math.PI * 2;
        const ps = PORT ? .4 : 1;
        mm.particles.push({ el: c, ox, oy: oy + 30, dx: Math.cos(ang) * (40 + rnd() * 80) * ps, dy: (Math.sin(ang) * (30 + rnd() * 50) - 40) * ps, rot: (rnd() - .5) * 180 });
      }
      mm.pg = g;
    });

    cards.forEach((c, i) => { c.classList.remove('l', 'r'); c.classList.add(M[i].cardSide); });
  }

  const WORDS = ['pipeline', 'extract', 'ingest', 'stage', 'test', 'ship', 'serve'];
  const wordEls = WORDS.map(w => { const d = document.createElement('div'); d.className = 'word'; d.textContent = w; document.getElementById('words').appendChild(d); return d; });

  // ---------- Camera: frames the whole pipeline, centred together with the headline ----------
  const N = 7;
  const hero = document.getElementById('hero');
  let base, baseB;
  function computeCam() {
    const W = innerWidth, H = VH(), B = sceneBB;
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
    const vw = W / s, vh = H / s;
    base = [left + width / 2 - vw / 2, tagTop - tagTopPx / s, vw, vh];
    // Portrait, once scrolled: the pipeline (no tags) fills the height in a column on the left, cards to its right
    if (PORT) {
      // Headroom at the top so the first machine's exploded parts stay on screen
      const pad = 12, mB = H * .04;
      let sB = Math.min((H - 2 * mB) / (B.height + MAXLIFT), (W * .36 - 2 * pad) / B.width);
      document.documentElement.style.setProperty('--col', Math.round(B.width * sB + 2 * pad) + 'px');
      const topPx = Math.max(mB + MAXLIFT * sB, (H - B.height * sB) / 2);
      baseB = [B.x - pad / sB, B.y - topPx / sB, W / sB, H / sB];
    }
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
    const kB = PORT ? sstep(.05, .6, p) : 0;
    if (PORT) {
      // Portrait: from centred under the header (base) to the left column (baseB) as the header goes away
      const [qx, qy, qw, qh] = baseB;
      vx = bx + (qx - bx) * kB; vy = by + (qy - by) * kB; vw = bw + (qw - bw) * kB; vh = bh + (qh - bh) * kB;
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
      // Portrait column: tags would sit on the card, so they fade out with the header
      mm.tag.setAttribute('opacity', ((1 - .88 * Math.max(0, eMax - e)) * (1 - kB)).toFixed(3));
      mm.tag.style.pointerEvents = kB > .5 ? 'none' : '';
      const on = e > .5;
      mm.groups.forEach(g => g.classList.toggle('is-active', on)); mm.tag.classList.toggle('is-active', on);
      (mm.links || []).forEach(a => { a.style.pointerEvents = on && !reduce && !PORT ? 'auto' : 'none'; });
      if (!reduce) {
        mm.pg.setAttribute('opacity', ee.toFixed(3));
        mm.particles.forEach(q => q.el.setAttribute('transform', `translate(${(q.ox + q.dx * ee).toFixed(2)},${(q.oy + q.dy * ee - d * 30).toFixed(2)}) rotate(${(q.rot * ee).toFixed(1)}) scale(${(.4 + .6 * ee).toFixed(3)})`));
      }
      const c = cards[i];
      // The Tests card is an easter egg: hidden until the gate is double-clicked, closed again once you leave
      let ce = e;
      if (c.classList.contains('egg')) {
        if (e < .01 && c.classList.contains('cracked')) { c.classList.remove('cracked'); c.querySelectorAll('.ln').forEach(l => l.classList.remove('on')); }
        // Portrait has no tags once scrolled, so the uncracked card shows a hint instead of nothing
        if (!c.classList.contains('cracked') && !PORT) ce = 0;
      }
      c.style.opacity = ce;
      c.style.pointerEvents = on && ce ? 'auto' : 'none';
      c.style.visibility = ce > .01 ? 'visible' : 'hidden';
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
  const readScroll = () => { target = Math.max(0, Math.min(N - 1, (scrollY - scrolly.offsetTop) / VH())); };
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
  // Very short windows (heavy zoom, landscape phones) get the stacked layout from CSS. Keep the reader's place
  // when switching: the active machine's card in the stack, and the stack's card back as a machine.
  const stackedMQ = matchMedia('(max-height: 340px)');
  const stackEl = i => { const c = cards.slice(Math.max(0, i - 1)).find(x => !x.classList.contains('egg')); return i && c ? c : document.getElementById('hero'); };
  // Stages are one window-height each, so a resize (or zoom) must re-scroll to stay on the same machine
  let lastH = VH();
  addEventListener('resize', () => {
    if (isPortrait() !== PORT) build();
    if (VH() !== lastH && !stackedMQ.matches) {
      lastH = VH();
      jump = null;
      scrollTo({ top: scrolly.offsetTop + target * VH(), behavior: 'auto' });
    }
    computeCam(); render(cur);
  });
  let stackedIdx = 0;
  addEventListener('scroll', () => {
    if (!stackedMQ.matches) return;
    const k = cards.findIndex(c => c.offsetHeight && c.getBoundingClientRect().bottom > 40);
    stackedIdx = k < 0 ? 0 : k + 1;
  }, { passive: true });
  stackedMQ.addEventListener('change', e => {
    if (e.matches) { stackedIdx = Math.round(cur); stackEl(stackedIdx).scrollIntoView({ block: 'start' }); return; }
    requestAnimationFrame(() => {
      computeCam();
      scrollTo({ top: scrolly.offsetTop + stackedIdx * VH(), behavior: 'auto' });
      readScroll(); cur = target; render(cur);
    });
  });
  function crackEgg() {
    const egg = document.querySelector('.card.egg');
    if (!egg || egg.classList.contains('cracked')) return;
    // dbt prints one line at a time, so does this
    egg.querySelectorAll('.term .ln').forEach((l, k) => setTimeout(() => egg.classList.contains('cracked') && l.classList.add('on'), reduce ? 0 : k * 240));
    egg.classList.add('cracked');
    goTo(M.findIndex(mm => mm.id === 'tests') + 1);
    render(cur);
  }
  function goTo(i) {
    if (Math.abs(i - cur) < .01) return;
    const dist = Math.abs(i - cur);
    jump = { a: stateAt(cur), b: stateAt(i), fromP: cur, toP: i, t0: performance.now(), dur: reduce ? 0 : Math.min(1000, 520 + 120 * dist) };
    target = i;
    scrollTo({ top: scrolly.offsetTop + i * VH(), behavior: 'auto' });
    if (!raf) raf = requestAnimationFrame(tick);
  }
  addEventListener('keydown', e => {
    if (e.target.closest('input, textarea')) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); goTo(Math.min(N - 1, Math.round(cur) + 1)); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); goTo(Math.max(0, Math.round(cur) - 1)); }
  });

  build(); computeCam(); readScroll(); cur = target; render(cur);
  document.fonts.ready.then(() => { computeCam(); render(cur); }); // headline height changes once the fonts load
  document.addEventListener('visibilitychange', () => document.documentElement.classList.toggle('paused', document.hidden));
})();
