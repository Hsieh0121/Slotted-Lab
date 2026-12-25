/* 立體化、配色、向量輸出 */
const Solid = (() => {
  const pc = window.polygonClipping, { geom, env, area, polyPath } = Geo;
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], mul = (a, k) => a.map(v => v * k);
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  /* M 是三個欄向量：卡片本地 X、Y、Z 軸在空間中的方向 */
  const app = (M, p) => [0, 1, 2].map(i => M[0][i] * p[0] + M[1][i] * p[1] + M[2][i] * (p[2] || 0));
  const S2 = Math.SQRT1_2, S6 = 1 / Math.sqrt(6), S3 = 1 / Math.sqrt(3);
  const ISO = { R: [S2, 0, -S2], U: [-S6, 2 * S6, -S6], V: [S3, S3, S3] }, I3 = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const opt = { rule: 'part' };
  /* 0 亮部、1 主色、2 暗部 */
  function tone(n, face) {
    if (opt.rule === 'part') return face ? 1 : n[1] > .01 ? 0 : 2;
    const a = n.map(Math.abs), m = Math.max(...a); return a[1] > m - 1e-6 ? (n[1] > 0 ? 0 : 2) : a[2] > m - 1e-6 ? 1 : 2;
  }
  function faces(c, M, pos) {
    const h = env.T / 2, out = [], W = (x, y, z) => add(app(M, [x, y, z]), pos), push = (rings, n, face) => out.push({ rings, n, d: dot(n, rings[0][0]), tone: tone(n, face), face });
    for (const p of geom(c).polys) {
      push(p.map(r => r.map(q => W(q[0], q[1], h))), M[2], true); if (geom(c).art.length) out[out.length - 1].art = [h, W]; push(p.map(r => r.map(q => W(q[0], q[1], -h)).reverse()), mul(M[2], -1), true); if (geom(c).art.length) out[out.length - 1].art = [-h, W];
      for (const r of p) r.forEach((a, i) => { const b = r[(i + 1) % r.length], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy); if (L < 1e-4) return; push([[W(a[0], a[1], -h), W(b[0], b[1], -h), W(b[0], b[1], h), W(a[0], a[1], h)]], app(M, [dy / L, -dx / L, 0]), false); });
    }
    for (const f of out) if (f.art) { const [z, W] = f.art; f.art = geom(c).art.map(a => ({ color: a.color, polys: a.polys.map(p => p.map(r => r.map(q => W(q[0], q[1], z)))) })); }
    return out;
  }
  function mesh(c, M) {
    const h = env.T / 2, P = [], C = [], rgb = x => { const n = parseInt(x.slice(1), 16); return [(n >> 16) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; }, col = c.colors.map(rgb);
    const tri = (a, b, d, k) => { P.push(...a, ...b, ...d); C.push(...k, ...k, ...k); }, cf = col[tone(M[2], true)], cb = col[tone(mul(M[2], -1), true)];
    for (const p of geom(c).polys) {
      const v = p.map(r => r.map(q => new THREE.Vector2(q[0], q[1]))), all = p.flat();
      for (const t of THREE.ShapeUtils.triangulateShape(v[0], v.slice(1))) { const [a, b, d] = t.map(i => all[i]); tri([...a, h], [...b, h], [...d, h], cf); tri([...a, -h], [...d, -h], [...b, -h], cb); }
      for (const r of p) r.forEach((a, i) => { const b = r[(i + 1) % r.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1e-4) return; const k = col[tone(app(M, [(b[1] - a[1]) / L, (a[0] - b[0]) / L, 0]), false)]; tri([...a, -h], [...b, -h], [...b, h], k); tri([...a, -h], [...b, h], [...a, h], k); });
    }
    geom(c).art.forEach((a, i) => { const z = h + .05 * (i + 1), k = rgb(a.color); for (const p of a.polys) { const v = p.map(r => r.map(q => new THREE.Vector2(q[0], q[1]))), all = p.flat(); for (const t of THREE.ShapeUtils.triangulateShape(v[0], v.slice(1))) { const [x, y, d] = t.map(j => all[j]); tri([...x, z], [...y, z], [...d, z], k); tri([...x, -z], [...d, -z], [...y, -z], k); } } });
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    return new THREE.Mesh(G, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }));
  }
  /* 輪廓線：前後緣，加上轉折、側影與換色處的厚度線。V 是本地座標中的視線方向 */
  function lines(c, M, V, color) {
    const h = env.T / 2 + (geom(c).art.length ? .05 * (geom(c).art.length + 1) : 0), P = [], cos = Math.cos(24 * Math.PI / 180);
    for (const p of geom(c).polys) for (const r0 of p) {
      const r = r0.filter((a, i) => { const b = r0[(i + 1) % r0.length]; return Math.hypot(a[0] - b[0], a[1] - b[1]) > 1e-4; }), n = r.map((a, i) => { const b = r[(i + 1) % r.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[1] - a[1]) / L, (a[0] - b[0]) / L, 0]; });
      r.forEach((a, i) => { const b = r[(i + 1) % r.length], n1 = n[(i + n.length - 1) % n.length], n2 = n[i], v1 = dot(n1, V) > 1e-6, v2 = dot(n2, V) > 1e-6; P.push(...a, h, ...b, h, ...a, -h, ...b, -h); if (dot(n1, n2) < cos || v1 !== v2 || tone(app(M, n1), false) !== tone(app(M, n2), false)) P.push(...a, -h, ...a, h); });
    }
    return new THREE.LineSegments2(new THREE.LineSegmentsGeometry().setPositions(P), new THREE.LineMaterial({ color, linewidth: 1 }));
  }

  function merge(vs) { // 合併同色面，數值退化時逐步降低精度重試
    for (const k of [0, 1e3, 1e2]) try { return pc.union(...(k ? vs.map(v => v.map(p => p.map(r => r.map(q => q.map(x => Math.round(x * k) / k))))) : vs)); } catch (e) { /* 換下一個精度 */ }
    let u = []; for (const v of vs) try { u = pc.union(u, v); } catch (e) { u = [...u, ...v]; } return u;
  }
  /* 向量輸出：每個面扣掉前方遮住它的部分，得到乾淨可編輯的色塊 */
  function vector(list, B) {
    const q = v => Math.round(v * 1e3) / 1e3, all = [], BIG = 1e4;
    list.forEach((o, oi) => o.faces.forEach(f => {
      const nv = dot(f.n, B.V); if (nv < 1e-4) return; const P = f.rings.map(r => r.map(p => [q(dot(p, B.R)), q(dot(p, B.U))])), x = P[0].map(p => p[0]), y = P[0].map(p => p[1]);
      all.push({ ...f, P, oi, bb: [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)], gR: dot(f.n, B.R), gU: dot(f.n, B.U), gV: nv });
    }));
    for (const F of all) {
      const cut = [];
      for (const G of all) {
        if (G === F || G.bb[0] >= F.bb[2] - .001 || G.bb[2] <= F.bb[0] + .001 || G.bb[1] >= F.bb[3] - .001 || G.bb[3] <= F.bb[1] + .001) continue;
        let mn = 1e9, mx = -1e9; for (const p of G.rings[0]) { const v = dot(F.n, p) - F.d; mn = Math.min(mn, v); mx = Math.max(mx, v); }
        if (mx < .005) continue; if (mn > -.005) { cut.push(G.P); continue; }
        const a = F.gR - F.gV * G.gR / G.gV, b = F.gU - F.gV * G.gU / G.gV, c = F.gV * G.d / G.gV - F.d, L = Math.hypot(a, b); if (L < 1e-9) continue;
        const n = [a / L, b / L], o = [-n[0] * c / L, -n[1] * c / L], t = [-n[1], n[0]];
        try { const h = pc.intersection(G.P, [[[o[0] + t[0] * BIG, o[1] + t[1] * BIG], [o[0] - t[0] * BIG, o[1] - t[1] * BIG], [o[0] - t[0] * BIG + n[0] * BIG, o[1] - t[1] * BIG + n[1] * BIG], [o[0] + t[0] * BIG + n[0] * BIG, o[1] + t[1] * BIG + n[1] * BIG]].map(p => p.map(q))]); if (h.length) cut.push(h); } catch (e) { /* 略過退化面 */ }
      }
      try { F.vis = cut.length ? pc.difference(F.P, ...cut) : [F.P]; } catch (e) { F.vis = [F.P]; for (const k of cut) try { F.vis = pc.difference(F.vis, k); } catch (_) { /* 保留目前結果 */ } }
    }
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    const groups = list.map((o, oi) => {
      const sets = {}; all.filter(f => f.oi === oi).forEach(f => (sets[(f.face ? 'f' : 's') + f.tone] ??= []).push(f));
      return { name: o.name, paths: Object.keys(sets).sort().reverse().map(k => {
        const vs = sets[k].map(f => f.vis).filter(v => v.length); if (!vs.length) return null; let u = merge(vs);
        u = u.filter(p => Math.abs(area(p[0])) > .02).map(p => p.filter(r => Math.abs(area(r)) > .02)); for (const p of u) for (const [a, b] of p[0]) { x0 = Math.min(x0, a); x1 = Math.max(x1, a); y0 = Math.min(y0, b); y1 = Math.max(y1, b); }
        return u.length ? { d: polyPath(u), fill: o.cols[+k[1]] } : null;
      }).filter(Boolean).concat(all.filter(f => f.oi === oi && f.art && f.vis.length).flatMap(f => { // 群組內部的色塊，裁到看得見的範圍
        const out = f.art.map(a => { let v = []; try { v = pc.intersection(a.polys.map(p => p.map(r => r.map(z => [q(dot(z, B.R)), q(dot(z, B.U))]))), f.vis).filter(p => Math.abs(area(p[0])) > .02); } catch (e) { /* 略過 */ } return v.length ? { d: polyPath(v), fill: a.color, bare: true } : null; }).filter(Boolean);
        return out.length ? [...out, { d: polyPath(f.vis), fill: 'none' }] : [];
      })) };
    });
    return { groups, box: [x0, y0, x1, y1] };
  }
  const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'), r2 = v => Math.round(v * 100) / 100;
  function svgDoc(v, line, pad = line / 2 + .5) {
    const [x0, y0, x1, y1] = v.box, w = x1 - x0 + pad * 2, h = y1 - y0 + pad * 2, st = line > 0 ? ` stroke="#111" stroke-width="${line}" stroke-linejoin="round"` : '';
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${r2(x0 - pad)} ${r2(-y1 - pad)} ${r2(w)} ${r2(h)}" width="${r2(w)}" height="${r2(h)}">` + v.groups.map(g => `<g><title>${esc(g.name)}</title>${g.paths.map(p => `<path fill="${p.fill}" fill-rule="evenodd"${p.bare ? '' : st} d="${p.d}"/>`).join('')}</g>`).join('') + '</svg>';
  }
  return { dot, add, mul, cross, app, ISO, I3, opt, tone, faces, mesh, lines, vector, svgDoc, esc };
})();
