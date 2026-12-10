(() => {
  // Everything data-driven comes from the build: chips, test counts, the contribution heatmap
  const DATA = JSON.parse(document.getElementById('engine-data').textContent);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.getElementById('engine');

  // Oblique projection: model x runs almost horizontally, y recedes down-left, z is up.
  const PX = [1, .16], PY = [-.62, .38];
  const P = (x, y, z) => [x * PX[0] + y * PY[0], x * PX[1] + y * PY[1] - z];
  const pts = a => a.map(p => p[0].toFixed(2) + ',' + p[1].toFixed(2)).join(' L');
  const add = (tag, attrs, parent = svg) => {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    parent.appendChild(e); return e;
  };
  const poly = (parent, cls, a, extra = {}) => add('path', { class: cls, d: 'M' + pts(a) + 'Z', ...extra }, parent);
  const scene = add('g', {});

  // Box: visible faces are top, +y (front) and +x (right)
  function box(parent, x0, y0, x1, y1, h, z = 0) {
    const z1 = z + h;
    poly(parent, 'face-l', [P(x0,y1,z), P(x1,y1,z), P(x1,y1,z1), P(x0,y1,z1)]);
    poly(parent, 'face-r', [P(x1,y0,z), P(x1,y1,z), P(x1,y1,z1), P(x1,y0,z1)]);
    poly(parent, 'face-top', [P(x0,y0,z1), P(x1,y0,z1), P(x1,y1,z1), P(x0,y1,z1)]);
  }
  // Cylinder: sample the projected circle; the silhouette runs between the two screen-x extremes
  const T0 = Math.atan2(PY[0], PX[0]);
  const ring = (cx, cy, r, z, a, b, n = 28) => Array.from({ length: n + 1 }, (_, i) => { const t = a + (b - a) * i / n; return P(cx + r * Math.cos(t), cy + r * Math.sin(t), z); });
  const FRONT = (() => { const t = T0 + Math.PI / 2; return (Math.cos(t) * PX[1] + Math.sin(t) * PY[1]) > 0 ? T0 : T0 + Math.PI; })();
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

  // Plate and conveyor
  const [px0, py0, px1, py1, TH] = [-30, -14, XEND, 78, 7];
  poly(scene, 'plate-side', [P(px0,py1,0), P(px1,py1,0), P(px1,py1,-TH), P(px0,py1,-TH)]);
  poly(scene, 'plate-side', [P(px1,py0,0), P(px1,py1,0), P(px1,py1,-TH), P(px1,py0,-TH)], { style: 'filter:brightness(.92)' });
  poly(scene, 'plate-top', [P(px0,py0,0), P(px1,py0,0), P(px1,py1,0), P(px0,py1,0)]);
  // Factory floor: one tile per week of GitHub contributions, along the front edge of the plate
  const weeks = DATA.activity, HY0 = 64, HY1 = 74;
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
    return { xa: xa + 7, xb: xb + 8, dur, period: dur / n };
  }

  // Machines are built from parts; each part flies to (dx, -lift) when its machine explodes
  const M = [];
  function machine(id) { const g = add('g', { class: 'machine', 'data-stage': id }, scene); const m = { id, g, parts: [] }; M.push(m); return m; }
  function part(m, lift, dx = 0) { const g = add('g', {}, m.g); m.parts.push({ g, lift, dx }); return g; }

  let m = machine('sources');
  box(part(m, 70, -46), 0, 0, 44, 18, 26); box(part(m, 120, 0), 0, 21, 44, 39, 36); mouth(part(m, 0), 44); box(part(m, 56, 44), 0, 42, 44, 60, 20);
  segment(44, 104, 'raw');

  m = machine('ingest');
  let p = part(m, 0);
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
  segment(180, 240, 'landed');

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
  const seg3 = segment(312, 410, 'clean');

  m = machine('tests');
  const GX = 361;
  p = part(m, 0);
  box(p, 356, -2, 366, 8, 56);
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
  segment(496, 556, 'clean');

  m = machine('serve');
  box(part(m, 0), 556, 8, 620, 52, 12);
  p = part(m, 90);
  box(p, 584, 26, 590, 32, 86, 12);
  const [fx, fy] = P(590, 29, 98);
  add('path', { class: 'face-r flag', 'data-anim': '', d: `M${fx},${fy} L${fx + 36},${fy + 6} L${fx + 36},${fy + 28} L${fx},${fy + 22} Z` }, p);

  // Rest-state geometry
  M.forEach(mm => { mm.bb = mm.g.getBBox(); mm.maxLift = Math.max(...mm.parts.map(q => q.lift)); });
  const sceneBB = scene.getBBox();
  const MAXLIFT = Math.max(...M.map(mm => mm.maxLift));

  // Tags stay visible and clickable; the active one rides up with its exploded machine
  const NAMES = { sources: ['Sources', 'cv · experience'], ingest: ['Ingest', 'stack'], staging: ['Staging', 'right now'], tests: ['Tests', 'how I work'], marts: ['Marts', 'projects shipped'], serve: ['Serve', 'say hi'] };
  const tagLayer = add('g', {});
  M.forEach((mm, i) => {
    const [name, sub] = NAMES[mm.id];
    const sx = mm.bb.x + mm.bb.width / 2, sy = mm.bb.y;
    const w = Math.ceil(Math.max(name.length * 7.4, sub.length * 5.6) / 4) * 4 + 20, h = 32, x = sx - w / 2, y = sy - h - 16;
    const t = add('g', { class: 'tag', tabindex: 0, role: 'button', 'aria-label': `Open ${name}: ${sub}` }, tagLayer);
    add('line', { x1: sx, y1: y + h, x2: sx, y2: sy - 3 }, t);
    add('rect', { x, y, width: w, height: h, rx: 2 }, t);
    add('text', { class: 't-name', x: x + 10, y: y + 14 }, t).textContent = name;
    add('text', { class: 't-sub', x: x + 10, y: y + 25 }, t).textContent = sub;
    const go = () => goTo(i + 1);
    t.addEventListener('click', go);
    t.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
    mm.g.addEventListener('click', go);
    mm.tag = t;
  });

  // Particles: data chips and loose rows that burst out of a machine as it explodes
  const CHIPS = DATA.chips;
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const partLayer = add('g', { 'aria-hidden': 'true', style: 'pointer-events:none' });
  const sceneMid = sceneBB.x + sceneBB.width / 2;
  M.forEach(mm => {
    const g = add('g', { opacity: 0 }, partLayer);
    const ox = mm.bb.x + mm.bb.width / 2, oy = mm.bb.y - 20;
    mm.cardSide = ox < sceneMid ? 'r' : 'l';
    const away = mm.cardSide === 'r' ? -1 : 1; // chips drift away from the card
    mm.particles = [];
    CHIPS[mm.id].forEach((label, k) => {
      const c = add('g', { class: 'chip' + (k === 0 ? ' hot' : '') }, g);
      const w = label.length * 4.9 + 10;
      add('rect', { x: -w / 2, y: -7, width: w, height: 14, rx: 2 }, c);
      add('text', { x: -w / 2 + 5, y: 3 }, c).textContent = label;
      // The first (highlighted) chip flies away from the card, the rest fan out behind it
      const n = CHIPS[mm.id].length, f = k / (n - 1), ang = -Math.PI * (away > 0 ? .1 + .8 * f : .9 - .8 * f), r = k % 2 ? 1 : 1.4;
      // Keep chips inside the scene horizontally so the leftmost and rightmost machines don't throw them off screen
      const dx = Math.max(sceneBB.x + w / 2 - ox, Math.min(sceneBB.x + sceneBB.width - w / 2 - ox, Math.cos(ang) * 95 * r + away * 40));
      mm.particles.push({ el: c, ox, oy, dx, dy: Math.sin(ang) * 60 * r - 30, rot: (rnd() - .5) * 20 });
    });
    for (let k = 0; k < 8; k++) {
      const c = add('g', { class: 'packet' }, g);
      box(c, -4, -4, 4, 4, 7, 0);
      const ang = rnd() * Math.PI * 2;
      mm.particles.push({ el: c, ox, oy: oy + 30, dx: Math.cos(ang) * (40 + rnd() * 80), dy: Math.sin(ang) * (30 + rnd() * 50) - 40, rot: (rnd() - .5) * 180 });
    }
    mm.pg = g;
  });

  const cards = [...document.querySelectorAll('.card')];
  cards.forEach((c, i) => c.classList.add(M[i].cardSide));

  const WORDS = ['pipeline', 'extract', 'ingest', 'stage', 'test', 'ship', 'serve'];
  const wordEls = WORDS.map(w => { const d = document.createElement('div'); d.className = 'word'; d.textContent = w; document.getElementById('words').appendChild(d); return d; });

  // ---------- Camera: frames the whole pipeline, centred together with the headline ----------
  const N = 7;
  const hero = document.getElementById('hero');
  let base;
  function computeCam() {
    const W = innerWidth, H = innerHeight, port = W < H, B = sceneBB;
    const tagTop = tagLayer.getBBox().y, sceneBottom = B.y + B.height, Hs = sceneBottom - tagTop;
    const hh = hero.offsetHeight, gap = Math.max(20, H * .04), margin = H * .05;
    // As wide as the screen allows, but headline + pipeline must fit, and exploded parts need headroom above the labels
    let s = Math.min(W * (port ? .96 : .88) / B.width, (H - hh - gap - 2 * margin) / Hs), top, tagTopPx;
    for (let k = 0; k < 3; k++) {
      top = Math.max(margin, (H - (hh + gap + Hs * s)) / 2);
      tagTopPx = top + hh + gap;
      if (tagTopPx - MAXLIFT * s >= 8) break;
      s = (tagTopPx - 8) / MAXLIFT;
    }
    hero.style.top = top + 'px';
    const vw = W / s, vh = H / s;
    base = [B.x + B.width / 2 - vw / 2, tagTop - tagTopPx / s, vw, vh];
  }

  const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const clamp1 = x => Math.max(-1, Math.min(1, x));
  // Visual state at a scroll position: how visible each background word is, and how exploded each machine is
  const stateAt = p => ({ w: WORDS.map((_, k) => 1 - sstep(.2, .8, Math.abs(p - k))), e: M.map((_, i) => 1 - sstep(.18, .72, Math.abs(p - i - 1))) });

  function render(p, st = stateAt(p)) {
    hero.classList.toggle('gone', p > .15);
    const es = st.e, eMax = Math.max(...es);

    // Small drift and zoom toward the active machine; the whole pipeline stays in frame
    let wx = 0, wsum = 0;
    M.forEach((mm, i) => { wx += es[i] * (mm.bb.x + mm.bb.width / 2); wsum += es[i]; });
    const focus = wsum ? wx / wsum : sceneBB.x + sceneBB.width / 2, z = 1 - .03 * eMax;
    const [bx, by, bw, bh] = base, cx = bx + bw / 2 + (focus - (bx + bw / 2)) * .04 * eMax;
    svg.setAttribute('viewBox', `${(cx - bw * z / 2).toFixed(2)} ${(by + bh * (1 - z) * .5).toFixed(2)} ${(bw * z).toFixed(2)} ${(bh * z).toFixed(2)}`);

    M.forEach((mm, i) => {
      const d = clamp1(p - i - 1), e = es[i], ee = 1 - (1 - e) ** 3;
      mm.g.setAttribute('opacity', (1 - .6 * Math.max(0, eMax - e)).toFixed(3));
      mm.parts.forEach(q => q.g.setAttribute('transform', q.lift || q.dx ? `translate(${(q.dx * ee).toFixed(2)},${(-q.lift * ee).toFixed(2)})` : ''));
      mm.tag.setAttribute('transform', `translate(0,${(-mm.maxLift * ee).toFixed(2)})`);
      mm.tag.setAttribute('opacity', (1 - .88 * Math.max(0, eMax - e)).toFixed(3));
      const on = e > .5;
      mm.g.classList.toggle('is-active', on); mm.tag.classList.toggle('is-active', on);
      if (!reduce) {
        mm.pg.setAttribute('opacity', ee.toFixed(3));
        mm.particles.forEach(q => q.el.setAttribute('transform', `translate(${(q.ox + q.dx * ee).toFixed(2)},${(q.oy + q.dy * ee - d * 30).toFixed(2)}) rotate(${(q.rot * ee).toFixed(1)}) scale(${(.4 + .6 * ee).toFixed(3)})`));
      }
      const c = cards[i];
      c.style.opacity = e;
      c.style.pointerEvents = on ? 'auto' : 'none';
      c.style.visibility = e > .01 ? 'visible' : 'hidden';
      c.style.transform = `translateY(${(-d * 90).toFixed(1)}px)`;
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
  addEventListener('resize', () => { computeCam(); render(cur); });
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

  computeCam(); readScroll(); cur = target; render(cur);
  document.fonts.ready.then(() => { computeCam(); render(cur); }); // headline height changes once the fonts load
  document.addEventListener('visibilitychange', () => document.documentElement.classList.toggle('paused', document.hidden));
})();
