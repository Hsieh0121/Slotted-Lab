/* 等角組裝：翻轉、換邊、插接、連動、碰撞 */
const Asm = (() => {
  const { geom, env, area } = Geo, { dot, add, mul, cross, app } = Solid;
  const rot = { x: (v, s) => [v[0], -s * v[2], s * v[1]], y: (v, s) => [s * v[2], v[1], -s * v[0]], z: (v, s) => [-s * v[1], s * v[0], v[2]] };
  const clean = M => M.map(v => v.map(x => Math.abs(x - Math.round(x)) < 1e-6 ? Math.round(x) : x));
  const spin = (M, a) => { const c = Math.cos(a), s = Math.sin(a); return clean([add(mul(M[0], c), M[1], s), add(mul(M[1], c), M[0], -s), M[2]]); };
  const axial = v => Math.max(...v.map(Math.abs)) > .9999;
  let cardOf = () => null, baseOf = cardOf; // cardOf：縮放後的卡片；baseOf：原卡片
  const slots = it => geom(cardOf(it)).slots.map((s, k) => { const m = add(app(it.M, [...s.m, 0]), it.p), d = app(it.M, [...s.d, 0]); return { k, id: s.id, m, d, n: it.M[2], f: add(m, d, s.depth), depth: s.depth }; });
  /* 讓 A 的切口插入 B 的切口：槽口相對、兩面垂直、槽底相接 */
  function mate(A, ka, B, kb, flip) {
    const b = slots(B)[kb], a = geom(cardOf(A)).slots[ka]; if (!a || !b) return '找不到切口';
    let n = cross(b.n, b.d); if ((dot(n, A.M[2]) < -1e-6) !== !!flip) n = mul(n, -1); const D = mul(b.d, -1), P = cross(n, D), [c, s] = a.d;
    A.M = clean([add(mul(D, c), P, -s), add(mul(D, s), P, c), n]); A.p = [0, 0, 0]; A.p = add(b.f, slots(A)[ka].f, -1); return '';
  }

  const toAxis = v => { const q = v.map(Math.abs), i = q.indexOf(Math.max(...q)), a = [0, 0, 0]; a[i] = Math.sign(v[i]); return a; };
  /* 以最小轉動把 M 的第 k 軸對到 to */
  function turn(M, k, to) { const v = M[k], x = cross(v, to), s = Math.hypot(...x), c = dot(v, to); if (s < 1e-6) return M; const u = mul(x, 1 / s); return clean(M.map(w => add(add(mul(w, c), cross(u, w), s), u, dot(u, w) * (1 - c)))); }
  /* 沒有插接時回到等角方向：卡片平面對齊空間軸；沒有任何切口對齊時，輪廓也轉正 */
  function level(it, full) { let M = turn(it.M, 2, toAxis(it.M[2])); if (full || !slots({ ...it, M }).some(s => axial(s.d))) M = turn(M, 0, toAxis(M[0])); return M; }
  /* 插接中的切口方向。卡片變形時，切口隨輪廓移動，方向保持不變 */
  function angles(items, L) { const D = {}; for (const l of L) for (const [i, s] of [[l.a, l.sa], [l.b, l.sb]]) { const it = items.find(x => x.id === i), g = it && geom(cardOf(it)).slots.find(x => x.id === s); if (g) D[i + '|' + s] = Math.atan2(g.d[1], g.d[0]); } return D; }
  /* 換邊：在卡片自己的平面內轉到下一個切口對齊軸線 */
  function side(it) {
    const a = geom(cardOf(it)).slots.map(s => Math.atan2(s.d[1], s.d[0])); if (!a.length) return false;
    it.M = turn(it.M, 2, toAxis(it.M[2]));
    const T2 = Math.PI * 2, mod = x => ((x % T2) + T2) % T2, ax = [0, 1, 2].map(i => [it.M[0][i], it.M[1][i]]).filter(v => Math.hypot(...v) > .9).map(v => Math.atan2(v[1], v[0]))[0] ?? 0;
    let best = 1e9; for (const x of a) for (let q = 0; q < 4; q++) { const e = mod(x - (ax + q * Math.PI / 2)); if (e > 1e-3 && e < T2 - 1e-3 && e < best) best = e; }
    it.M = spin(it.M, best > 9 ? 0 : -best); return true;
  }
  function links(items) { // 目前真正插在一起的切口
    const all = items.map(slots), out = [];
    for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) for (const a of all[i]) for (const b of all[j]) if (dot(a.d, b.d) < -.9999 && Math.abs(dot(a.n, b.n)) < .01) { // 沿插接軸可以部分抽出：t 是抽出的距離，0 為插到底
      const v = add(a.f, b.f, -1), t = -dot(v, b.d), max = a.depth + b.depth; if (t > -.05 && t < max - .2 && Math.hypot(...add(v, b.d, t)) < .05) out.push({ a: items[i].id, sa: a.id, b: items[j].id, sb: b.id, t: Math.max(0, t), max });
    }
    return out;
  }
  /* 拿掉這個插接後，仍和 id 連在一起的卡片。若繞一圈又連回對方，回傳 null */
  function branch(L, link, id) { const seen = new Set([id]), q = [id], other = link.a === id ? link.b : link.a; while (q.length) { const x = q.pop(); for (const l of L) if (l !== link) { const y = l.a === x ? l.b : l.b === x ? l.a : null; if (y && !seen.has(y)) { seen.add(y); q.push(y); } } } return seen.has(other) ? null : seen; }
  function relink(items, L, D) { // 卡片或厚度改變後，沿插接關係重新對位
    const by = Object.fromEntries(items.map(i => [i.id, i])), done = new Set();
    for (const k in D) { const [i, id] = k.split('|'), c = by[i] && baseOf(by[i]), s = c?.slots.find(s => s.id === id); if (s) Geo.aim(c, s, D[k]); }
    for (const root of items) {
      if (done.has(root.id)) continue; done.add(root.id); const q = [root.id];
      while (q.length) { const id = q.shift(); for (const l of L) { const [me, ms, ot, os] = l.a === id ? [l.a, l.sa, l.b, l.sb] : l.b === id ? [l.b, l.sb, l.a, l.sa] : []; if (!me || done.has(ot) || !by[ot]) continue; const B = by[me], A = by[ot], kb = geom(cardOf(B)).slots.findIndex(s => s.id === ms), ka = geom(cardOf(A)).slots.findIndex(s => s.id === os); if (ka < 0 || kb < 0) continue; mate(A, ka, B, kb); if (l.t > .05) A.p = add(A.p, slots(B)[kb].d, -Math.min(l.t, slots(A)[ka].depth + slots(B)[kb].depth - 1)); done.add(ot); q.push(ot); } }
    }
  }
  function sect(it, axis, val, e) { const x = []; for (const p of geom(cardOf(it)).polys) for (const r of p) { const w = r.map(q => add(app(it.M, [q[0], q[1], 0]), it.p)).map(q => [dot(q, axis), dot(q, e)]); w.forEach((a, i) => { const b = w[(i + 1) % w.length]; if ((a[0] > val) !== (b[0] > val)) x.push(a[1] + (b[1] - a[1]) * (val - a[0]) / (b[0] - a[0])); }); } return x.sort((a, b) => a - b); }
  function clash(A, B) {
    const na = A.M[2], nb = B.M[2], h = env.T / 2, R = it => { const b = geom(cardOf(it)).box; return Math.hypot(Math.max(-b[0], b[2]), Math.max(-b[1], b[3])) + h; }; if (Math.hypot(...add(A.p, B.p, -1)) > R(A) + R(B)) return false;
    if (Math.abs(dot(na, nb)) > .998) { if (Math.abs(dot(add(A.p, B.p, -1), na)) > env.T - .05) return false; const pr = it => geom(cardOf(it)).polys.map(p => p.map(r => r.map(q => { const w = add(app(it.M, [q[0], q[1], 0]), it.p); return [dot(w, A.M[0]), dot(w, A.M[1])].map(v => Math.round(v * 1e3) / 1e3); }))); try { return polygonClipping.intersection(pr(A), pr(B)).reduce((s, p) => s + Math.abs(area(p[0])), 0) > .5; } catch (e) { return false; } }
    const e0 = cross(na, nb), e = mul(e0, 1 / Math.hypot(...e0)), off = [-h + .06, 0, h - .06], cb = dot(B.p, nb), ca = dot(A.p, na), ia = off.map(o => sect(A, nb, cb + o, e)), ib = off.map(o => sect(B, na, ca + o, e));
    for (const a of ia) for (const b of ib) for (let i = 0; i + 1 < a.length; i += 2) for (let j = 0; j + 1 < b.length; j += 2) if (Math.min(a[i + 1], b[j + 1]) - Math.max(a[i], b[j]) > .1) return true;
    return false;
  }
  return { rot, clean, axial, slots, mate, toAxis, level, angles, branch, side, links, relink, clash, use: (f, g) => { cardOf = f; baseOf = g; } };
})();
