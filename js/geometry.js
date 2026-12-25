/* 平面幾何：輪廓、參數形、切口、平滑
   座標 y 朝上。輪廓由節點組成：{x, y, i:[dx,dy]|0, o:[dx,dy]|0}
   card.rings[0] 是外輪廓（逆時針），其餘是孔洞（順時針），材料永遠在行進方向左側。 */
const Geo = (() => {
  const pc = window.polygonClipping, STEP = 26;
  const N = (x, y, i = 0, o = 0) => ({ x, y, i, o });
  const hyp = Math.hypot, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const cp = o => JSON.parse(JSON.stringify(o));
  const uid = () => Math.random().toString(36).slice(2, 9);
  const env = { T: 9, clear: 0 };

  const isLine = (a, b) => !a.o && !b.i;
  const ctrl = (a, b) => [[a.x, a.y], [a.x + (a.o ? a.o[0] : 0), a.y + (a.o ? a.o[1] : 0)], [b.x + (b.i ? b.i[0] : 0), b.y + (b.i ? b.i[1] : 0)], [b.x, b.y]];
  function ev(ring, k, u) {
    const a = ring[k], b = ring[(k + 1) % ring.length], v = 1 - u;
    if (isLine(a, b)) return { p: [a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u], t: [b.x - a.x, b.y - a.y] };
    const P = ctrl(a, b), at = i => v * v * v * P[0][i] + 3 * v * v * u * P[1][i] + 3 * v * u * u * P[2][i] + u * u * u * P[3][i];
    const d = i => v * v * (P[1][i] - P[0][i]) + 2 * v * u * (P[2][i] - P[1][i]) + u * u * (P[3][i] - P[2][i]);
    let t = [d(0), d(1)];
    if (hyp(...t) < 1e-6) t = u < .5 ? [P[2][0] - P[0][0], P[2][1] - P[0][1]] : [P[3][0] - P[1][0], P[3][1] - P[1][1]];
    return { p: [at(0), at(1)], t };
  }
  function flat(ring) {
    const o = [];
    ring.forEach((a, k) => {
      const n = isLine(a, ring[(k + 1) % ring.length]) ? 1 : STEP;
      for (let j = 0; j < n; j++) o.push({ p: ev(ring, k, j / n).p, k, u: j / n, e: (j + 1) / n });
    });
    return o;
  }
  const area = r => { let s = 0; for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; s += p[0] * q[1] - q[0] * p[1]; } return s / 2; };
  const ringArea = r => area(flat(r).map(q => q.p));
  function reverse(ring) { ring.reverse(); ring.forEach(p => { [p.i, p.o] = [p.o, p.i]; }); return ring; }
  /* 前 outs 圈是外輪廓，其餘是孔洞。群組匯入的卡片可以有多塊外輪廓 */
  function orient(rings, outs = 1) { rings.forEach((r, i) => { if ((ringArea(r) > 0) !== (i < outs)) reverse(r); }); return rings; }
  const round4 = r => r.map(p => [Math.round(p[0] * 1e4) / 1e4, Math.round(p[1] * 1e4) / 1e4]), outsOf = c => c.outs || 1;
  const norm = polys => polys.filter(p => Math.abs(area(p[0])) > .02).map(p => p.map((r, i) => { r = r.slice(); const a = r[0], b = r[r.length - 1]; if (a[0] === b[0] && a[1] === b[1]) r.pop(); if ((area(r) > 0) !== (i === 0)) r.reverse(); return r; }));
  function region(rings, outs) { const f = rings.map(r => round4(flat(r).map(q => q.p))); try { return pc.difference(f.slice(0, outs).map(r => [r]), ...f.slice(outs).map(r => [r])); } catch (e) { return f.slice(0, outs).map(r => [r]); } }
  function bbox(rings) {
    let b = [1e9, 1e9, -1e9, -1e9];
    for (const r of rings) for (const { p } of flat(r)) b = [Math.min(b[0], p[0]), Math.min(b[1], p[1]), Math.max(b[2], p[0]), Math.max(b[3], p[1])];
    return b;
  }
  const size = rings => { const b = bbox(rings); return [b[2] - b[0], b[3] - b[1]]; };
  function transform(rings, f, lin) { rings.forEach(r => r.forEach(p => { [p.x, p.y] = f([p.x, p.y]); for (const k of ['i', 'o']) if (p[k]) p[k] = lin(p[k]); })); return rings; }
  const scale = (rings, sx, sy) => transform(rings, p => [p[0] * sx, p[1] * sy], v => [v[0] * sx, v[1] * sy]);
  function centre(rings) { const b = bbox(rings), x = (b[0] + b[2]) / 2, y = (b[1] + b[3]) / 2; return transform(rings, p => [p[0] - x, p[1] - y], v => v); }

  function nearest(rings, p) {
    let best = { d: 1e9 };
    rings.forEach((ring, c) => {
      const f = flat(ring);
      f.forEach((q, i) => {
        const n = f[(i + 1) % f.length].p, dx = n[0] - q.p[0], dy = n[1] - q.p[1], L = dx * dx + dy * dy || 1;
        const s = clamp(((p[0] - q.p[0]) * dx + (p[1] - q.p[1]) * dy) / L, 0, 1), d = hyp(q.p[0] + dx * s - p[0], q.p[1] + dy * s - p[1]);
        if (d < best.d - 1e-9) best = { d, c, k: q.k, u: q.u + (q.e - q.u) * s };
      });
    });
    if (best.u > .9995) { best.u = 0; best.k = (best.k + 1) % rings[best.c].length; } else if (best.u < .0005) best.u = 0;
    return best;
  }
  /* 在線段 k 的 u 處插入節點，外形不變 */
  function split(ring, k, u) {
    u = clamp(u, .002, .998);
    const a = ring[k], b = ring[(k + 1) % ring.length]; let n;
    if (isLine(a, b)) n = N(a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u);
    else {
      const L = (p, q) => [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u], [p0, p1, p2, p3] = ctrl(a, b);
      const q0 = L(p0, p1), q1 = L(p1, p2), q2 = L(p2, p3), r0 = L(q0, q1), r = L(q1, q2), m = L(r0, r);
      a.o = [q0[0] - a.x, q0[1] - a.y]; b.i = [q2[0] - b.x, q2[1] - b.y];
      n = N(m[0], m[1], [r0[0] - m[0], r0[1] - m[1]], [r[0] - m[0], r[1] - m[1]]);
    }
    ring.splice(k + 1, 0, n); return n;
  }

  /* ---------- 參數形 ---------- */
  const DEF = {
    circle: { w: 120, h: 120, sq: 0 },
    square: { w: 120, h: 120, r: 16, r4: null, skew: 0, taper: 100 },
    triangle: { w: 124, h: 112, r: 10, apex: 0 },
    polygon: { sides: 5, w: 118, h: 112, r: 8, inner: 0 }
  };
  function rounded(P, R) {
    const n = P.length, ring = [], sides = [], verts = [];
    P.forEach((p, j) => {
      const a = P[(j + n - 1) % n], b = P[(j + 1) % n], la = hyp(a[0] - p[0], a[1] - p[1]), lb = hyp(b[0] - p[0], b[1] - p[1]);
      const u = [(a[0] - p[0]) / la, (a[1] - p[1]) / la], v = [(b[0] - p[0]) / lb, (b[1] - p[1]) / lb];
      const th = Math.acos(clamp(u[0] * v[0] + u[1] * v[1], -1, 1)), tn = Math.tan(th / 2), d = Math.min((R[j] || 0) / tn, la * .46, lb * .46);
      if (d < .05 || th > 3.1) { verts.push({ k: ring.length, u: 0 }); ring.push(N(p[0], p[1])); }
      else {
        const h = 4 / 3 * Math.tan((Math.PI - th) / 4) * d * tn;
        verts.push({ k: ring.length, u: .5 });
        ring.push(N(p[0] + u[0] * d, p[1] + u[1] * d, 0, [-u[0] * h, -u[1] * h]), N(p[0] + v[0] * d, p[1] + v[1] * d, [-v[0] * h, -v[1] * h], 0));
      }
      sides.push(ring.length - 1);
    });
    return { ring, sides, verts };
  }
  function make(shape, q) {
    const a = q.w / 2, b = q.h / 2;
    if (shape === 'circle') {
      const s = q.sq / 100, K = .5523;
      if (s >= .995) return { ring: rounded([[-a, -b], [a, -b], [a, b], [-a, b]], []).ring };
      const x = a * (1 - s), y = b * (1 - s), hx = K * x, hy = K * y;
      if (s < .005) return { ring: [N(a, 0, [0, -hy], [0, hy]), N(0, b, [hx, 0], [-hx, 0]), N(-a, 0, [0, hy], [0, -hy]), N(0, -b, [-hx, 0], [hx, 0])] };
      return { ring: [N(a, -b + y, [0, -hy], 0), N(a, b - y, 0, [0, hy]), N(a - x, b, [hx, 0], 0), N(-a + x, b, 0, [-hx, 0]), N(-a, b - y, [0, hy], 0), N(-a, -b + y, 0, [0, -hy]), N(-a + x, -b, [-hx, 0], 0), N(a - x, -b, 0, [hx, 0])] };
    }
    if (shape === 'square') {
      const t = q.taper / 100, top = a * clamp(t, .04, 1), bot = a * clamp(2 - t, .04, 1), k = Math.tan(q.skew * Math.PI / 180) * b;
      return rounded([[-bot - k, -b], [bot - k, -b], [top + k, b], [-top + k, b]], q.r4 || [q.r, q.r, q.r, q.r]);
    }
    if (shape === 'triangle') return rounded([[-a, -b], [a, -b], [a * q.apex / 100, b]], [q.r, q.r, q.r]);
    const n = q.sides, P = [];
    for (let j = 0; j < n; j++) {
      const at = t => [Math.cos(t), Math.sin(t)], t = -Math.PI / 2 - Math.PI / n + j * 2 * Math.PI / n;
      P.push(at(t));
      if (q.inner > 0) { const m = Math.cos(Math.PI / n) * (1 - q.inner / 100), w = at(t + Math.PI / n); P.push([w[0] * m, w[1] * m]); }
    }
    const X = P.map(p => p[0]), Y = P.map(p => p[1]), x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y);
    return rounded(P.map(p => [(p[0] - (x0 + x1) / 2) * q.w / (x1 - x0), (p[1] - (y0 + y1) / 2) * q.h / (y1 - y0)]), P.map(() => q.r));
  }
  function rayHit(ring, d) {
    let best = { s: 1e9 }; const f = flat(ring);
    f.forEach((q, i) => {
      const n = f[(i + 1) % f.length].p, ex = n[0] - q.p[0], ey = n[1] - q.p[1], D = d[0] * ey - d[1] * ex; if (Math.abs(D) < 1e-9) return;
      const s = (q.p[0] * ey - q.p[1] * ex) / D, v = (q.p[0] * d[1] - q.p[1] * d[0]) / D;
      if (s > 0 && v >= -1e-6 && v <= 1 + 1e-6 && s < best.s) best = { s, p: [d[0] * s, d[1] * s] };
    });
    return best.p;
  }
  const newSlot = (c, k, u, depth) => ({ id: uid(), c, k, u, depth, a: 0, w: null });
  /* 切口長度上限：避免多個切口在中心相交，把卡片切斷 */
  function cap(c, n) {
    const [w, h] = size(c.rings); let R = Math.min(w, h) / 2;
    if (c.shape === 'triangle') R *= .667; if (c.shape === 'polygon') R *= Math.cos(Math.PI / c.par.sides) * (1 - c.par.inner / 100);
    return n < 5 && !(c.par?.inner > 0) ? 1e9 : Math.max(4, Math.floor(R - n * (env.T + env.clear) / 6.28 - 5));
  }
  const defDepth = c => { const [w, h] = size(c.rings), d = Math.round(.28 * Math.min(w, h)); return c.edited ? d : Math.min(d, cap(c, defCount(c.shape, c.par))); };
  const defCount = (shape, q) => shape === 'circle' ? 4 : shape === 'square' ? 4 : shape === 'triangle' ? 3 : shape === 'polygon' ? q.sides : 0;
  function spread(c, n) { // 平均分配 n 個切口
    const g = make(c.shape, c.par), old = c.slots.map(s => ({ id: s.id, w: s.w, m: c.rings[s.c] ? slotGeo(c, s).m : [0, 0] })), done = () => { inherit(old, c); return c; }, d = Math.min(c.slots[0]?.depth || defDepth(c), cap(c, n)); c.slots = [];
    if (c.shape === 'circle') { for (let i = 0; i < n; i++) { const t = Math.PI / 2 + i * 2 * Math.PI / n, h = nearest([g.ring], rayHit(g.ring, [Math.cos(t) * c.par.w, Math.sin(t) * c.par.h])); c.slots.push(newSlot(0, h.k, h.u, d)); } return done(); }
    const star = c.shape === 'polygon' && c.par.inner > 0, S = star ? c.par.sides : g.sides.length, cnt = Array(S).fill(Math.floor(n / S)), r = n % S;
    for (let i = 0; i < r; i++) cnt[Math.round(i * S / r) % S]++;
    cnt.forEach((m, j) => { for (let i = 0; i < m; i++) { if (star) { if (i === 0) { const v = g.verts[2 * j + 1]; c.slots.push(newSlot(0, v.k, v.u, d)); } else c.slots.push(newSlot(0, g.sides[2 * j + (i % 2)], .5, d)); } else c.slots.push(newSlot(0, g.sides[j], (i + 1) / (m + 1), d)); } });
    return done();
  }
  /* 切口重新產生時，沿用方位最接近的舊切口身分，插接關係才不會斷 */
  function inherit(old, c) {
    const an = m => Math.atan2(m[1], m[0]), P = [], I = new Set(), J = new Set();
    c.slots.forEach((s, i) => { const a = an(slotGeo(c, s).m); old.forEach((o, j) => { let d = Math.abs(a - an(o.m)); if (d > Math.PI) d = 2 * Math.PI - d; if (d < 1.2) P.push([d, i, j]); }); });
    P.sort((a, b) => a[0] - b[0]).forEach(([, i, j]) => { if (I.has(i) || J.has(j)) return; I.add(i); J.add(j); c.slots[i].id = old[j].id; c.slots[i].w = old[j].w; });
  }
  /* 改參數：重建輪廓，切口留在原本的邊或角上 */
  function setPar(c, ch) {
    const old = { ...c.par }, q = { ...old, ...ch }, om = make(c.shape, old), nm = make(c.shape, q), o0 = Math.min(old.w, old.h), n0 = Math.min(q.w, q.h);
    const reset = c.shape === 'polygon' && (old.sides !== q.sides || (old.inner > 0) !== (q.inner > 0));
    const kept = c.slots, was = kept.map(s => ({ id: s.id, w: s.w, m: slotGeo(c, s).m })); c.par = q; c.rings = [nm.ring, ...c.rings.slice(1)];
    if (reset) { c.slots = []; spread(c, kept.length === old.sides ? q.sides : kept.length); inherit(was, c); return c; }
    if (ch.inner != null) kept.forEach(s => { s.depth = Math.min(s.depth, defDepth(c)); });
    for (const s of kept) {
      s.depth = Math.round(s.depth * n0 / o0 * 100) / 100; if (s.c) continue;
      if (c.shape === 'circle') { const p = ev(om.ring, s.k, s.u).p, h = nearest([nm.ring], rayHit(nm.ring, [p[0] / old.w * q.w, p[1] / old.h * q.h])); s.k = h.k; s.u = h.u; continue; }
      const j = om.sides.indexOf(s.k), v = om.verts.findIndex(t => t.k === s.k && (t.u === .5 || s.u === 0));
      if (v >= 0) { s.k = nm.verts[v].k; s.u = nm.verts[v].u; } else if (j >= 0) s.k = nm.sides[j];
    }
    return c;
  }
  function card(shape, o = {}) {
    const c = { id: uid(), name: o.name || '卡片', shape, par: null, edited: shape === 'custom', lock: shape === 'custom', rings: o.rings || [], slots: [], colors: o.colors.slice() };
    if (shape !== 'custom') { c.par = { ...cp(DEF[shape]), ...o.par }; c.rings = [make(shape, c.par).ring]; spread(c, defCount(shape, c.par)); }
    return c;
  }

  /* ---------- 切口 ---------- */
  const slotW = s => s.w == null ? env.T + env.clear : s.w;
  function slotGeo(c, s) {
    const r = c.rings[s.c] || c.rings[0], k = s.k % r.length, e = ev(r, k, s.u), nrm = t => { const L = hyp(...t) || 1; return [t[0] / L, t[1] / L]; };
    let t = nrm(e.t);
    if (s.u === 0) { const q = nrm(ev(r, (k + r.length - 1) % r.length, 1).t), m = [t[0] + q[0], t[1] + q[1]]; if (hyp(...m) > .05) t = nrm(m); }
    const b = Math.atan2(t[0], -t[1]) + s.a * Math.PI / 180;
    let d = [Math.cos(b), Math.sin(b)]; d = d.map(v => Math.abs(v) < 1e-7 ? 0 : v);
    return { id: s.id, m: e.p, d, depth: s.depth, w: slotW(s) };
  }
  function slotRect(g) {
    const x = g.w * 1.5 + 1, q = [-g.d[1] * g.w / 2, g.d[0] * g.w / 2], a = [g.m[0] - g.d[0] * x, g.m[1] - g.d[1] * x], b = [g.m[0] + g.d[0] * g.depth, g.m[1] + g.d[1] * g.depth];
    return [[a[0] + q[0], a[1] + q[1]], [a[0] - q[0], a[1] - q[1]], [b[0] - q[0], b[1] - q[1]], [b[0] + q[0], b[1] + q[1]]];
  }
  const cache = new Map();
  function geom(c) {
    const key = JSON.stringify([c.rings, c.outs, c.art, c.slots, env.T, env.clear]); let g = cache.get(key); if (g) return g;
    const slots = c.slots.map(s => slotGeo(c, s)), base = region(c.rings, outsOf(c));
    let polys; try { polys = slots.length ? pc.difference(base, ...slots.map(s => [round4(slotRect(s))])) : base; } catch (e) { polys = base; }
    polys = norm(polys).filter(p => Math.abs(area(p[0])) > .5);
    const art = (c.art || []).map(a => { let q = []; try { q = norm(pc.intersection(region(a.rings, a.outs || 1), polys)); } catch (e) { /* 略過無法裁切的色塊 */ } return { color: a.color, polys: q }; }).filter(a => a.polys.length);
    g = { polys, slots, art, box: bbox(c.rings) }; if (cache.size > 500) cache.clear(); cache.set(key, g); return g;
  }
  /* 輪廓拓撲改變時，切口依位置重新依附 */
  function reattach(c, fn, far = 45) {
    const pts = c.slots.map(s => slotGeo(c, s).m), old = c.slots; fn();
    c.slots = old.filter((s, i) => { const n = nearest(c.rings, pts[i]); s.c = n.c; s.k = n.k; s.u = n.u; return n.d < far; });
  }
  function crossing(ring, p, d) {
    let b = { s: 1e9 }; const f = flat(ring);
    f.forEach((q, i) => {
      const n = f[(i + 1) % f.length].p, ex = n[0] - q.p[0], ey = n[1] - q.p[1], D = d[0] * ey - d[1] * ex; if (Math.abs(D) < 1e-9) return;
      const rx = q.p[0] - p[0], ry = q.p[1] - p[1], s = (rx * ey - ry * ex) / D, v = (rx * d[1] - ry * d[0]) / D;
      if (v >= -1e-6 && v < 1 - 1e-6 && Math.abs(s) < Math.abs(b.s)) b = { s, k: q.k, u: q.u + (q.e - q.u) * v };
    });
    return b;
  }
  /* 切口寫入節點：去掉開口之間的輪廓，補上開口與槽底各兩個節點 */
  function bake(c, ids) {
    for (const s of c.slots.filter(s => !ids || ids.includes(s.id))) {
      const g = slotGeo(c, s); c.slots = c.slots.filter(x => x !== s); const ring = c.rings[s.c];
      reattach(c, () => {
        const q = [g.d[1] * g.w / 2, -g.d[0] * g.w / 2], A = [g.m[0] - q[0], g.m[1] - q[1]], B = [g.m[0] + q[0], g.m[1] + q[1]];
        const x = crossing(ring, A, g.d); if (x.s > 1e8) return; const n1 = split(ring, x.k, x.u), y = crossing(ring, B, g.d); if (y.s > 1e8) return; const n2 = split(ring, y.k, y.u);
        const L = ring.length, end = ring.indexOf(n1), keep = []; for (let k = ring.indexOf(n2); ; k = (k + 1) % L) { keep.push(ring[k]); if (k === end) break; }
        n1.o = 0; n2.i = 0; keep.push(N(A[0] + g.d[0] * g.depth, A[1] + g.d[1] * g.depth), N(B[0] + g.d[0] * g.depth, B[1] + g.d[1] * g.depth)); c.rings[s.c] = keep;
      }, 1);
    }
    c.edited = true; return c;
  }

  /* 讓切口朝指定的本地方向 */
  function aim(c, s, rad) {
    const g = slotGeo(c, { ...s, a: 0 }); let a = (rad - Math.atan2(g.d[1], g.d[0])) * 180 / Math.PI; a = ((a % 360) + 540) % 360 - 180;
    if (Math.abs(a) > 82) return false; s.a = Math.abs(a) < 1e-6 ? 0 : a; return true;
  }

  /* ---------- 對稱：ax 0 為左右（鏡射 x），1 為上下（鏡射 y），m 是對稱軸位置 ---------- */
  const refl = (p, ax, m) => ax ? [p[0], 2 * m - p[1]] : [2 * m - p[0], p[1]], rv = (v, ax) => v ? (ax ? [v[0], -v[1]] : [-v[0], v[1]]) : 0;
  const mirNode = (p, ax, m) => { const q = refl([p.x, p.y], ax, m); return N(q[0], q[1], rv(p.o, ax), rv(p.i, ax)); };
  function within(p, poly) { let s = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) if ((poly[i][1] > p[1]) !== (poly[j][1] > p[1]) && p[0] < (poly[j][0] - poly[i][0]) * (p[1] - poly[i][1]) / (poly[j][1] - poly[i][1]) + poly[i][0]) s = !s; return s; }
  /* 保留 side 那一半（+1 右或上，-1 左或下），鏡射成對稱 */
  function mirror(c, ax, m, side) {
    const old = c.slots.map(s => ({ s, g: slotGeo(c, s).m })), co = p => (ax ? p[1] : p[0]) - m, key = ax ? 'y' : 'x', outer = [], holes = [];
    c.rings.forEach((r0, ri) => {
      const r = cp(r0), to = ri >= outsOf(c) ? holes : outer; r.forEach(p => { if (Math.abs(p[key] - m) < .6) p[key] = m; });
      for (let k = 0; k < r.length; k++) { // 在對稱軸上插入節點
        let pu = 0, pv = co(ev(r, k, 0).p);
        for (let j = 1; j <= STEP; j++) {
          const u = j / STEP, v = co(ev(r, k, u).p);
          if (pv * v < 0 && Math.abs(pv) > 1e-6 && Math.abs(v) > 1e-6) { let a = pu, b = u; for (let t = 0; t < 40; t++) { const z = (a + b) / 2; if (co(ev(r, k, z).p) * pv > 0) a = z; else b = z; } const n = split(r, k, (a + b) / 2); n[key] = m; break; }
          if (Math.abs(v) > 1e-6) { pu = u; pv = v; } // 取樣點剛好落在軸上時，留給下一點判斷
        }
      }
      const on = r.map((p, i) => Math.abs(p[key] - m) < 1e-9 ? i : -1).filter(i => i >= 0);
      if (on.length < 2) { const q = flat(r).map(z => co(z.p)).reduce((a, b) => Math.abs(b) > Math.abs(a) ? b : a, 0); if (Math.sign(q) === side) to.push(r, r.map(p => mirNode(p, ax, m)).reverse()); return; }
      on.forEach((a, i) => {
        const b = on[(i + 1) % on.length], arc = []; for (let k = a; ; k = (k + 1) % r.length) { arc.push(cp(r[k])); if (k === b && arc.length > 1) break; }
        const mid = arc.length > 2 ? co([arc[1].x, arc[1].y]) : co(ev(r, a, .5).p); if (Math.abs(mid) < 1e-6 || Math.sign(mid) !== side) return;
        const f = arc[0], l = arc[arc.length - 1]; f.i = rv(f.o, ax); l.o = rv(l.i, ax); to.push([...arc, ...arc.slice(1, -1).reverse().map(p => mirNode(p, ax, m))]);
      });
    });
    if (!outer.length) return false;
    outer.sort((a, b) => Math.abs(ringArea(b)) - Math.abs(ringArea(a))); const tops = [], inner = holes.slice(), hit = r => tops.some(t => within(flat(r)[0].p, flat(t).map(q => q.p)));
    for (const r of outer) (hit(r) ? inner : tops).push(r);
    c.rings = orient([...tops, ...inner.filter(hit)], tops.length); c.outs = tops.length; c.edited = true;
    const spare = [], keep = []; for (const o of old) { const d = co(o.g); if (Math.abs(d) < 1) keep.push({ ...o, axis: true }); else (Math.sign(d) === side ? keep : spare).push(o); }
    const at = (s, p) => { const n = nearest(c.rings, p); return { ...s, c: n.c, k: n.k, u: n.u }; }; c.slots = [];
    for (const o of keep) {
      c.slots.push(at(o.axis ? { ...o.s, a: 0 } : o.s, o.g)); if (o.axis) continue;
      const p = refl(o.g, ax, m); let j = -1, bd = 50; spare.forEach((q, i) => { const d = hyp(q.g[0] - p[0], q.g[1] - p[1]); if (d < bd) { bd = d; j = i; } });
      c.slots.push(at({ ...o.s, id: j >= 0 ? spare.splice(j, 1)[0].s.id : uid(), a: -o.s.a }, p));
    }
    return true;
  }

  /* ---------- 平滑：Schneider 曲線擬合，保留尖角 ---------- */
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], len = v => hyp(v[0], v[1]), unit = v => { const l = len(v) || 1; return [v[0] / l, v[1] / l]; }, dt = (a, b) => a[0] * b[0] + a[1] * b[1];
  function rdp(P, tol) {
    if (P.length < 3) return P; const a = P[0], b = P[P.length - 1], ab = sub(b, a), L = len(ab); let m = 0, at = 0;
    for (let i = 1; i < P.length - 1; i++) { const v = sub(P[i], a), d = L < 1e-9 ? len(v) : Math.abs(ab[0] * v[1] - ab[1] * v[0]) / L; if (d > m) { m = d; at = i; } }
    return m > tol ? [...rdp(P.slice(0, at + 1), tol).slice(0, -1), ...rdp(P.slice(at), tol)] : [a, b];
  }
  function rdpClosed(P, tol) { let f = 0, m = 0; P.forEach((p, i) => { const d = len(sub(p, P[0])); if (d > m) { m = d; f = i; } }); return [...rdp(P.slice(0, f + 1), tol).slice(0, -1), ...rdp([...P.slice(f), P[0]], tol).slice(0, -1)]; }
  function fit(P, t1, t2, err, depth = 0) {
    const n = P.length - 1, d = len(sub(P[n], P[0])); if (n < 2) return [[P[0], [P[0][0] + t1[0] * d / 3, P[0][1] + t1[1] * d / 3], [P[n][0] + t2[0] * d / 3, P[n][1] + t2[1] * d / 3], P[n]]];
    let U = [0]; for (let i = 1; i <= n; i++) U.push(U[i - 1] + len(sub(P[i], P[i - 1]))); U = U.map(u => u / U[n]);
    const B = u => { const v = 1 - u; return [v * v * v, 3 * v * v * u, 3 * v * u * u, u * u * u]; }, at = (b, u) => { const q = B(u); return [0, 1].map(i => q[0] * b[0][i] + q[1] * b[1][i] + q[2] * b[2][i] + q[3] * b[3][i]); };
    let bez, worst, wi;
    for (let it = 0; it < 5; it++) {
      let c00 = 0, c01 = 0, c11 = 0, x0 = 0, x1 = 0;
      P.forEach((p, i) => { const q = B(U[i]), A1 = [t1[0] * q[1], t1[1] * q[1]], A2 = [t2[0] * q[2], t2[1] * q[2]], r = [0, 1].map(k => p[k] - P[0][k] * (q[0] + q[1]) - P[n][k] * (q[2] + q[3])); c00 += dt(A1, A1); c01 += dt(A1, A2); c11 += dt(A2, A2); x0 += dt(A1, r); x1 += dt(A2, r); });
      const D = c00 * c11 - c01 * c01; let a1 = Math.abs(D) > 1e-12 ? (x0 * c11 - x1 * c01) / D : 0, a2 = Math.abs(D) > 1e-12 ? (c00 * x1 - c01 * x0) / D : 0; if (a1 < d * .02 || a2 < d * .02 || a1 > d * 4 || a2 > d * 4) a1 = a2 = d / 3;
      bez = [P[0], [P[0][0] + t1[0] * a1, P[0][1] + t1[1] * a1], [P[n][0] + t2[0] * a2, P[n][1] + t2[1] * a2], P[n]]; worst = 0; wi = n >> 1;
      P.forEach((p, i) => { const e = len(sub(at(bez, U[i]), p)); if (e > worst && i && i < n) { worst = e; wi = i; } });
      if (worst < err) return [bez]; if (worst > err * 5) break;
      U = U.map((u, i) => { if (!i || i === n) return u; const v = 1 - u, q = at(bez, u), r = sub(q, P[i]), d1 = [0, 1].map(k => 3 * (v * v * (bez[1][k] - bez[0][k]) + 2 * v * u * (bez[2][k] - bez[1][k]) + u * u * (bez[3][k] - bez[2][k]))), d2 = [0, 1].map(k => 6 * (v * (bez[2][k] - 2 * bez[1][k] + bez[0][k]) + u * (bez[3][k] - 2 * bez[2][k] + bez[1][k]))), den = dt(d1, d1) + dt(r, d2); return Math.abs(den) < 1e-9 ? u : clamp(u - dt(r, d1) / den, 0, 1); });
    }
    if (depth > 12) return [bez];
    wi = clamp(wi, 1, n - 1); const w = Math.min(3, wi, n - wi), t = unit(sub(P[wi - w], P[wi + w]));
    return [...fit(P.slice(0, wi + 1), t1, t, err, depth + 1), ...fit(P.slice(wi), [-t[0], -t[1]], t2, err, depth + 1)];
  }
  function resample(P, step) { const o = []; let acc = 0; P.forEach((p, i) => { const q = P[(i + 1) % P.length], L = len(sub(q, p)); let s = acc; while (s < L) { o.push([p[0] + (q[0] - p[0]) * s / L, p[1] + (q[1] - p[1]) * s / L]); s += step; } acc = s - L; }); return o; }
  function smoothRing(ring, err = 1.6, cornerDeg = 62) {
    const raw = flat(ring).map(q => q.p); let per = 0; raw.forEach((p, i) => per += len(sub(raw[(i + 1) % raw.length], p)));
    const P = resample(raw, clamp(per / 200, .4, 3)), n = P.length; if (n < 12) return ring; const W = 6, ang = P.map((p, i) => { const a = unit(sub(p, P[(i + n - W) % n])), b = unit(sub(P[(i + W) % n], p)); return Math.acos(clamp(dt(a, b), -1, 1)) * 180 / Math.PI; });
    const cor = []; ang.forEach((a, i) => { if (a < cornerDeg) return; for (let k = -W; k <= W; k++) { const b = ang[(i + k + n) % n]; if (b > a || (b === a && k < 0)) return; } cor.push(i); });
    // 角點取附近最接近原節點的位置
    cor.forEach(i => { let b = null, m = 1e9; ring.forEach(q => { const d = len(sub([q.x, q.y], P[i])); if (d < m) { m = d; b = q; } }); if (m < 4) P[i] = [b.x, b.y]; });
    // 尖角之外先整平手的抖動
    const fix = new Set(cor); for (let t = 0; t < 10; t++) { const Q = P.map((p, i) => fix.has(i) ? p : [0, 1].map(k => (P[(i + n - 1) % n][k] + 2 * p[k] + P[(i + 1) % n][k]) / 4)); Q.forEach((q, i) => { P[i] = q; }); }
    const cuts = cor.length ? cor : [0], segs = [];
    cuts.forEach((s, j) => { const e = cuts[(j + 1) % cuts.length], pts = []; for (let i = s; ; i = (i + 1) % n) { pts.push(P[i]); if (i === e && pts.length > 1) break; } const m = pts.length - 1, w = Math.min(3, m); let t1 = unit(sub(pts[w], pts[0])), t2 = unit(sub(pts[m - w], pts[m])); if (!cor.length) { const t = unit(sub(P[2], P[n - 2])); t1 = t; t2 = [-t[0], -t[1]]; } segs.push(...fit(pts, t1, t2, err)); });
    return segs.map((b, i) => { const a = segs[(i + segs.length - 1) % segs.length]; return N(b[0][0], b[0][1], sub(a[2], a[3]), sub(b[1], b[0])); });
  }
  function toggleNode(ring, k) {
    const p = ring[k], n = ring.length, a = ring[(k + n - 1) % n], b = ring[(k + 1) % n]; if (p.i || p.o) { p.i = p.o = 0; return; }
    const t = unit([b.x - a.x, b.y - a.y]), l1 = hyp(p.x - a.x, p.y - a.y) * .36, l2 = hyp(b.x - p.x, b.y - p.y) * .36; p.i = [-t[0] * l1, -t[1] * l1]; p.o = [t[0] * l2, t[1] * l2];
  }
  const fromStroke = pts => rdpClosed(pts, .7).map(p => N(p[0], p[1]));

  /* ---------- 路徑字串 ---------- */
  const f3 = v => +v.toFixed(3);
  const ringPath = ring => ring.map((a, k) => { const b = ring[(k + 1) % ring.length], P = ctrl(a, b); return (k ? '' : `M${f3(a.x)} ${f3(-a.y)}`) + (isLine(a, b) ? `L${f3(b.x)} ${f3(-b.y)}` : `C${f3(P[1][0])} ${f3(-P[1][1])} ${f3(P[2][0])} ${f3(-P[2][1])} ${f3(b.x)} ${f3(-b.y)}`); }).join('') + 'Z';
  const polyPath = polys => polys.map(p => p.map(r => 'M' + r.map(q => f3(q[0]) + ' ' + f3(-q[1])).join('L') + 'Z').join('')).join('');
  function flatPath(c) { // 單張平面輸出，能用曲線就用曲線
    const g = geom(c), sum = g.polys.reduce((s, p) => s + p.reduce((t, r) => t + area(r), 0), 0);
    try { const k = bake(cp(c)), a = k.rings.reduce((s, r) => s + ringArea(r), 0); if (Math.abs(a - sum) < sum * .004) return k.rings.map(ringPath).join(''); } catch (e) { /* 改用折線 */ }
    return polyPath(g.polys);
  }
  /* 依面向把聯集邊界還原成來源的貝茲線段，曲線不會變成折線。src 是來源輪廓，poly 是聯集後的一圈點 */
  function trace(poly, src) {
    const E = src.flatMap((r, ri) => { const f = flat(r); return f.map((q, i) => { const n = f[(i + 1) % f.length].p; return { ri, k: q.k, u: q.u, e: q.e, a: q.p, b: n, x0: Math.min(q.p[0], n[0]) - .01, x1: Math.max(q.p[0], n[0]) + .01, y0: Math.min(q.p[1], n[1]) - .01, y1: Math.max(q.p[1], n[1]) + .01 }; }); });
    const par = (e, p) => { const dx = e.b[0] - e.a[0], dy = e.b[1] - e.a[1], L = dx * dx + dy * dy || 1, s = ((p[0] - e.a[0]) * dx + (p[1] - e.a[1]) * dy) / L; return [s, hyp(e.a[0] + dx * s - p[0], e.a[1] + dy * s - p[1])]; };
    const runs = [];
    poly.forEach((p, i) => {
      const q = poly[(i + 1) % poly.length]; let best = null, m = .02;
      for (const e of E) { if (p[0] < e.x0 || p[0] > e.x1 || p[1] < e.y0 || p[1] > e.y1 || q[0] < e.x0 || q[0] > e.x1 || q[1] < e.y0 || q[1] > e.y1) continue; const [s, d] = par(e, p), [t, g] = par(e, q); if (d + g < m) { m = d + g; best = { ri: e.ri, k: e.k, u0: clamp(e.u + (e.e - e.u) * s, 0, 1), u1: clamp(e.u + (e.e - e.u) * t, 0, 1), p, q }; } }
      if (!best) best = { ri: -1, p, q }; const l = runs[runs.length - 1];
      if (l && best.ri >= 0 && l.ri === best.ri && l.k === best.k && Math.abs(l.u1 - best.u0) < .004 && (l.u1 - l.u0) * (best.u1 - best.u0) > 0) { l.u1 = best.u1; l.q = q; } else runs.push(best);
    });
    if (runs.length > 2) { const a = runs[0], l = runs[runs.length - 1]; if (a.ri >= 0 && a.ri === l.ri && a.k === l.k && Math.abs(l.u1 - a.u0) < .004 && (l.u1 - l.u0) * (a.u1 - a.u0) > 0) { a.u0 = l.u0; a.p = l.p; runs.pop(); } }
    const cut = r => { // 取出 u0 到 u1 的一段，回傳兩個控制向量
      const s = src[r.ri]; if (r.ri < 0 || isLine(s[r.k], s[(r.k + 1) % s.length])) return [0, 0];
      const A = ev(s, r.k, r.u0), B = ev(s, r.k, r.u1), h = r.u1 - r.u0; return [[A.t[0] * h, A.t[1] * h], [-B.t[0] * h, -B.t[1] * h]];
    }, C = runs.map(cut);
    return runs.map((r, i) => N(r.p[0], r.p[1], C[(i + C.length - 1) % C.length][1], C[i][0]));
  }
  return { region, norm, trace, within, outsOf, N, env, cp, uid, clamp, ev, flat, area, ringArea, reverse, orient, bbox, size, transform, scale, centre, nearest, split, DEF, make, spread, setPar, card, newSlot, defDepth, slotW, slotGeo, slotRect, geom, reattach, bake, aim, inherit, refl, rv, mirNode, mirror, smoothRing, toggleNode, fromStroke, ringPath, polyPath, flatPath };
})();
