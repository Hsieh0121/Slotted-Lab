/* SVG 匯入：讀取封閉輪廓、孔洞與填色 */
const ImportSVG = (() => {
  const { N, flat, area, ringArea, bbox, transform, orient, smoothRing } = Geo;
  const mulM = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
  function matrix(s) {
    let m = [1, 0, 0, 1, 0, 0]; if (!s) return m;
    for (const [, f, a] of s.matchAll(/(\w+)\s*\(([^)]*)\)/g)) {
      const v = (a.match(/[-+]?(?:\d*\.\d+|\d+\.?)(?:e[-+]?\d+)?/gi) || []).map(Number), r = x => x * Math.PI / 180, R = t => [Math.cos(t), Math.sin(t), -Math.sin(t), Math.cos(t), 0, 0]; let t = null;
      if (f === 'matrix' && v.length === 6) t = v; else if (f === 'translate') t = [1, 0, 0, 1, v[0] || 0, v[1] || 0]; else if (f === 'scale') t = [v[0], 0, 0, v[1] ?? v[0], 0, 0];
      else if (f === 'rotate') t = mulM(mulM([1, 0, 0, 1, v[1] || 0, v[2] || 0], R(r(v[0]))), [1, 0, 0, 1, -(v[1] || 0), -(v[2] || 0)]); else if (f === 'skewX') t = [1, 0, Math.tan(r(v[0])), 1, 0, 0]; else if (f === 'skewY') t = [1, Math.tan(r(v[0])), 0, 1, 0, 0];
      if (t) m = mulM(m, t);
    }
    return m;
  }
  function arc(x1, y1, rx, ry, phi, fa, fs, x2, y2) {
    if (!rx || !ry) return [[x1, y1, x2, y2, x2, y2]]; rx = Math.abs(rx); ry = Math.abs(ry); const p = phi * Math.PI / 180, c = Math.cos(p), s = Math.sin(p), dx = (x1 - x2) / 2, dy = (y1 - y2) / 2, x = c * dx + s * dy, y = -s * dx + c * dy, l = x * x / rx / rx + y * y / ry / ry; if (l > 1) { rx *= Math.sqrt(l); ry *= Math.sqrt(l); }
    const k = (fa === fs ? -1 : 1) * Math.sqrt(Math.max(0, (rx * rx * ry * ry - rx * rx * y * y - ry * ry * x * x) / (rx * rx * y * y + ry * ry * x * x || 1))), cx = k * rx * y / ry, cy = -k * ry * x / rx, X = c * cx - s * cy + (x1 + x2) / 2, Y = s * cx + c * cy + (y1 + y2) / 2;
    const t1 = Math.atan2((y - cy) / ry, (x - cx) / rx); let d = Math.atan2((-y - cy) / ry, (-x - cx) / rx) - t1; if (fs && d < 0) d += 2 * Math.PI; if (!fs && d > 0) d -= 2 * Math.PI;
    const n = Math.max(1, Math.ceil(Math.abs(d) / (Math.PI / 2) - 1e-6)), q = d / n, a = 4 / 3 * Math.tan(q / 4), pt = (u, v) => [X + rx * u * c - ry * v * s, Y + rx * u * s + ry * v * c], out = [];
    for (let i = 0; i < n; i++) { const a0 = t1 + i * q, b0 = a0 + q; out.push([...pt(Math.cos(a0) - a * Math.sin(a0), Math.sin(a0) + a * Math.cos(a0)), ...pt(Math.cos(b0) + a * Math.sin(b0), Math.sin(b0) - a * Math.cos(b0)), ...pt(Math.cos(b0), Math.sin(b0))]); } return out;
  }
  function parsePath(d) { // 回傳 [{closed, nodes}]
    const subs = []; let cur = null, x = 0, y = 0, sx = 0, sy = 0, px = 0, py = 0, prev = '';
    const need = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };
    const start = () => { if (!cur) { cur = { closed: false, nodes: [N(x, y)] }; subs.push(cur); } };
    const line = (a, b) => { start(); if (Math.hypot(a - x, b - y) > 1e-7) cur.nodes.push(N(a, b)); x = a; y = b; };
    const curve = (a, b, c, e, f, g) => { start(); const l = cur.nodes[cur.nodes.length - 1]; if (Math.hypot(a - x, b - y) + Math.hypot(c - x, e - y) + Math.hypot(f - x, g - y) < 1e-7) return; l.o = [a - x, b - y]; cur.nodes.push(N(f, g, [c - f, e - g])); x = f; y = g; };
    for (const [, cmd, rest] of d.matchAll(/([MLHVCSQTAZ])([^MLHVCSQTAZ]*)/gi)) {
      let C = cmd.toUpperCase(); const rel = cmd !== C, v = []; let s = rest;
      if (C === 'A') { const re = /[\s,]*([-+]?(?:\d*\.\d+|\d+\.?)(?:e[-+]?\d+)?)/iy, fl = /[\s,]*([01])/y; let i = 0; for (;;) { const r = v.length % 7 === 3 || v.length % 7 === 4 ? fl : re; r.lastIndex = i; const m = r.exec(s); if (!m) break; v.push(+m[1]); i = r.lastIndex; } } else v.push(...(s.match(/[-+]?(?:\d*\.\d+|\d+\.?)(?:e[-+]?\d+)?/gi) || []).map(Number));
      if (C === 'Z') { if (cur) cur.closed = true; x = sx; y = sy; cur = null; prev = 'Z'; continue; }
      const n = need[C];
      for (let i = 0; i + n <= v.length; i += n) {
        const a = v.slice(i, i + n), X = rel ? x : 0, Y = rel ? y : 0;
        if (C === 'M') { x = X + a[0]; y = Y + a[1]; sx = x; sy = y; cur = null; C = 'L'; prev = 'M'; start(); continue; }
        if (C === 'L') line(X + a[0], Y + a[1]); else if (C === 'H') line(X + a[0], y); else if (C === 'V') line(x, Y + a[0]);
        else if (C === 'C') { px = X + a[2]; py = Y + a[3]; curve(X + a[0], Y + a[1], px, py, X + a[4], Y + a[5]); }
        else if (C === 'S') { const c1 = /[CS]/.test(prev) ? [2 * x - px, 2 * y - py] : [x, y]; px = X + a[0]; py = Y + a[1]; curve(...c1, px, py, X + a[2], Y + a[3]); }
        else if (C === 'Q' || C === 'T') { const q = C === 'Q' ? [X + a[0], Y + a[1]] : /[QT]/.test(prev) ? [2 * x - px, 2 * y - py] : [x, y], e = C === 'Q' ? [X + a[2], Y + a[3]] : [X + a[0], Y + a[1]]; curve(x + (q[0] - x) * 2 / 3, y + (q[1] - y) * 2 / 3, e[0] + (q[0] - e[0]) * 2 / 3, e[1] + (q[1] - e[1]) * 2 / 3, ...e); [px, py] = q; }
        else if (C === 'A') for (const b of arc(x, y, a[0], a[1], a[2], a[3], a[4], X + a[5], Y + a[6])) curve(...b);
        prev = C;
      }
    }
    for (const s of subs) { const f = s.nodes[0], l = s.nodes[s.nodes.length - 1]; if (s.nodes.length > 1 && Math.hypot(f.x - l.x, f.y - l.y) < 1e-3) { f.i = l.i; s.nodes.pop(); s.closed = true; } }
    return subs;
  }
  const num = (e, a, d = 0) => { const v = parseFloat(e.getAttribute(a)); return isFinite(v) ? v : d; };
  function toPath(e) {
    const t = e.localName;
    if (t === 'path') return e.getAttribute('d') || '';
    if (t === 'polygon' || t === 'polyline') { const v = (e.getAttribute('points') || '').match(/[-+]?(?:\d*\.\d+|\d+\.?)(?:e[-+]?\d+)?/gi) || []; return v.length > 5 ? 'M' + v.join(' ') + (t === 'polygon' ? 'Z' : '') : ''; }
    if (t === 'rect') { const x = num(e, 'x'), y = num(e, 'y'), w = num(e, 'width'), h = num(e, 'height'); let a = num(e, 'rx', num(e, 'ry')), b = num(e, 'ry', a); a = Math.min(a, w / 2); b = Math.min(b, h / 2); if (!w || !h) return ''; return a && b ? `M${x + a} ${y}H${x + w - a}A${a} ${b} 0 0 1 ${x + w} ${y + b}V${y + h - b}A${a} ${b} 0 0 1 ${x + w - a} ${y + h}H${x + a}A${a} ${b} 0 0 1 ${x} ${y + h - b}V${y + b}A${a} ${b} 0 0 1 ${x + a} ${y}Z` : `M${x} ${y}H${x + w}V${y + h}H${x}Z`; }
    if (t === 'circle' || t === 'ellipse') { const x = num(e, 'cx'), y = num(e, 'cy'), a = num(e, t === 'circle' ? 'r' : 'rx'), b = num(e, t === 'circle' ? 'r' : 'ry'); return a && b ? `M${x + a} ${y}A${a} ${b} 0 0 1 ${x} ${y + b}A${a} ${b} 0 0 1 ${x - a} ${y}A${a} ${b} 0 0 1 ${x} ${y - b}A${a} ${b} 0 0 1 ${x + a} ${y}Z` : ''; }
    return '';
  }
  const cv = document.createElement('canvas').getContext('2d');
  function hex(c) { if (!c || !CSS.supports('color', c)) return null; cv.fillStyle = '#000'; cv.fillStyle = c; const s = cv.fillStyle; if (s[0] === '#') return s; const m = s.match(/[\d.]+/g); return m ? '#' + m.slice(0, 3).map(v => Math.round(+v).toString(16).padStart(2, '0')).join('') : null; }
  function inside(p, r) { let s = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > p[1]) !== (r[j][1] > p[1]) && p[0] < (r[j][0] - r[i][0]) * (p[1] - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) s = !s; return s; }

  function read(text) {
    const doc = new DOMParser().parseFromString(text, 'image/svg+xml'), svg = doc.documentElement, note = new Set(), found = [];
    if (doc.querySelector('parsererror') || svg.localName !== 'svg') throw new Error('這個檔案不是有效的 SVG');
    const rules = []; doc.querySelectorAll('style').forEach(s => { for (const [, sel, body] of s.textContent.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^}]*)\}/g)) rules.push([sel.trim(), body]); });
    const decl = b => Object.fromEntries((b || '').split(';').map(x => { const i = x.indexOf(':'); return [x.slice(0, i).trim(), x.slice(i + 1).replace('!important', '').trim()]; }).filter(x => x[0]));
    const style = (e, up) => { const st = { ...up }, keys = ['fill', 'stroke', 'stroke-width', 'fill-rule', 'display', 'visibility']; for (const k of keys) if (e.hasAttribute(k)) st[k] = e.getAttribute(k); for (const [sel, body] of rules) { let m = false; try { m = e.matches(sel); } catch (x) { /* 不支援的選擇器 */ } if (m) Object.assign(st, decl(body)); } Object.assign(st, decl(e.getAttribute('style'))); if (st.fill === 'inherit') st.fill = up.fill; if (st.fill === 'currentColor') st.fill = '#111'; return st; };
    const skip = new Set(['defs', 'clipPath', 'mask', 'symbol', 'marker', 'pattern', 'linearGradient', 'radialGradient', 'filter', 'style', 'title', 'desc', 'metadata', 'script', 'foreignObject']);
    /* 圖層、畫板這類外框不算群組，往內再找一層 */
    const wrap = e => { const label = (e.getAttribute('data-name') || e.getAttribute('id') || '').trim(), cls = e.getAttribute('class') || ''; return /^(layer|圖層|图层|ebene|calque|artboard|page|工作區域)[\s_\-\d]*/i.test(label) || e.getAttributeNS('http://www.inkscape.org/namespaces/inkscape', 'groupmode') === 'layer' || /\bframe-|frame-container/.test(cls) || !!e.querySelector(':scope > .frame-children, :scope > g > .frame-children') || /^url\(["']?#clip\d+_/.test(e.getAttribute('clip-path') || ''); };
    const title = e => { const s = (e.getAttribute('data-name') || e.getAttributeNS('http://www.inkscape.org/namespaces/inkscape', 'label') || e.getAttribute('id') || '').replace(/_x([0-9A-F]{2,4})_/gi, (_, h) => String.fromCharCode(parseInt(h, 16))).replace(/_/g, ' ').trim(); return !s || s.length > 24 || /^(shape-|g\d|path\d|rect\d|svg|vector|union|group \d*$|群組|群组|[0-9a-f-]{8,}$)/i.test(s) ? '' : s; };
    let units = 0;
    (function walk(e, m, up, depth, unit) {
      const t = e.localName; if (skip.has(t) && depth) { if (t === 'foreignObject') note.add('嵌入內容'); return; }
      const st = style(e, up); if (st.display === 'none') return; if (e.hasAttribute('mask') || e.hasAttribute('clip-path')) note.add('遮罩'); if (e.hasAttribute('filter')) note.add('特效');
      m = mulM(m, matrix(e.getAttribute('transform')));
      if (!unit && depth && (t === 'use' || (t === 'g' && !wrap(e)) || toPath(e))) unit = { id: units++, name: title(e) };
      if (t === 'use') { const id = (e.getAttribute('href') || e.getAttributeNS('http://www.w3.org/1999/xlink', 'href') || '').slice(1), r = id && doc.getElementById(id); if (r && depth < 12) { m = mulM(m, [1, 0, 0, 1, num(e, 'x'), num(e, 'y')]); if (r.localName === 'symbol') [...r.children].forEach(k => walk(k, m, st, depth + 1, unit)); else walk(r, m, st, depth + 1, unit); } return; }
      if (t === 'image') { note.add('點陣圖'); return; } if (t === 'text') { note.add('文字，請先轉外框'); return; }
      const d = toPath(e);
      if (d && st.visibility !== 'hidden') {
        const none = st.fill === 'none' || st.fill === 'transparent', line = none && st.stroke && st.stroke !== 'none'; if (none && !line) return;
        let color = none ? hex(st.stroke) : hex(st.fill ?? '#000'); if (!none && /url\(/.test(st.fill || '')) { note.add('漸層'); color = null; }
        const subs = parsePath(d).filter(s => s.nodes.length > 2 || (s.nodes.length === 2 && s.nodes.some(n => n.i || n.o))); if (!subs.length && !line) return;
        const thin = line ? parsePath(d) : []; [...subs, ...thin].forEach(s => transform([s.nodes], p => [m[0] * p[0] + m[2] * p[1] + m[4], -(m[1] * p[0] + m[3] * p[1] + m[5])], v => [m[0] * v[0] + m[2] * v[1], -(m[1] * v[0] + m[3] * v[1])]));
        const open = subs.some(s => !s.closed), R = subs.map(s => ({ n: s.nodes, f: flat(s.nodes).map(q => q.p), a: ringArea(s.nodes) })).filter(r => Math.abs(r.a) > 1e-6).sort((a, b) => Math.abs(b.a) - Math.abs(a.a)), tops = [];
        const eo = st['fill-rule'] === 'evenodd';
        R.forEach((r, i) => { const par = R.slice(0, i).filter(o => inside(r.f[0], o.f)), w = par.reduce((s, o) => s + Math.sign(o.a), 0), solidOut = eo ? par.length % 2 === 1 : w !== 0, solidIn = eo ? par.length % 2 === 0 : w + Math.sign(r.a) !== 0; if (!solidOut && solidIn) { r.holes = []; tops.push(r); } else if (solidOut && !solidIn) { const o = par.reverse().find(o => o.holes); if (o) o.holes.push(r.n); } });
        const el = {}, sw = parseFloat(st['stroke-width'] ?? 1) * Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])) || 1; if (line) el.stroke = { subs: thin, w: sw };
        tops.forEach(r => found.push({ rings: [r.n, ...r.holes], color, open, line, el, unit, rect: t === 'rect' }));
        if (line && !tops.length) found.push({ rings: null, color, open, line, el, unit });
      }
      [...e.children].forEach(k => walk(k, m, st, depth + 1, unit));
    })(svg, [1, 0, 0, 1, 0, 0], {}, 0, null);
    /* 略過鋪滿畫板的背景矩形 */
    const vb = (svg.getAttribute('viewBox') || `0 0 ${num(svg, 'width')} ${num(svg, 'height')}`).split(/[\s,]+/).map(Number);
    if (found.length > 1 && found[0].rect && found[0].rings) { const b = bbox(found[0].rings); if (Math.abs(b[2] - b[0] - vb[2]) < vb[2] * .01 && Math.abs(b[3] - b[1] - vb[3]) < vb[3] * .01) { found.shift(); note.add('畫板背景'); } }
    const solo = found.filter(s => s.rings); if (!solo.length) throw new Error('沒有找到可用的封閉圖形' + (note.size ? '。略過了：' + [...note].join('、') : ''));
    const by = new Map(); found.forEach(s => { const k = s.unit?.id ?? -1; if (!by.has(k)) by.set(k, []); by.get(k).push(s); });
    const groups = [...by.values()].filter(g => g.some(s => s.rings));
    return { count: { split: solo.length, group: groups.length }, make: mode => finish(mode === 'group' ? groups : mode === 'one' ? [found] : solo.map(s => [s]), new Set(note), mode) };
  }
  const dims = g => { const b = bbox(g.flatMap(s => s.rings || s.el.stroke.subs.map(x => x.nodes))); return Math.max(b[2] - b[0], b[3] - b[1]); };
  function finish(sets, note, mode) {
    if (sets.length > 40) { note.add(`第 41 張之後的 ${sets.length - 40} 張`); sets = sets.slice(0, 40); }
    sets = sets.map(g => g.map(s => ({ ...s, rings: s.rings && Geo.cp(s.rings), el: s.el.stroke ? { key: s.el, stroke: { w: s.el.stroke.w, subs: Geo.cp(s.el.stroke.subs) } } : { key: s.el } })));
    const k = 120 / Math.max(...sets.map(dims)), shapes = sets.map(g => { const seen = new Set(); g.forEach(s => { if (s.rings) Geo.scale(s.rings, k, k); const st = s.el.stroke; if (st) { Geo.scale(st.subs.map(x => x.nodes), k, k); st.w *= k; } }); return merge(g, mode); }).filter(Boolean), all = sets.flat();
    return { shapes, skipped: [...note], opened: mode === 'split' ? all.filter(s => s.open).length : 0, lines: mode === 'split' ? all.filter(s => s.line).length : 0 };
  }
  const tidy = rings => rings.map(r => r.length > 260 ? smoothRing(r, .5) : r);
  /* 筆畫轉成有寬度的色塊 */
  function ribbon({ subs, w }) {
    const q = v => Math.round(v * 1e3) / 1e3, h = Math.max(w, .4) / 2, bits = [];
    for (const s of subs) {
      const f = flat(s.nodes).map(z => z.p), P = s.closed ? [...f, f[0]] : f.filter((_, i, a) => i <= a.length - 1).slice(0, lastOpen(s.nodes));
      P.forEach((a, i) => { const b = P[i + 1]; if (b) { const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L > 1e-6) { const n = [-(b[1] - a[1]) / L * h, (b[0] - a[0]) / L * h]; bits.push([[[a[0] + n[0], a[1] + n[1]], [a[0] - n[0], a[1] - n[1]], [b[0] - n[0], b[1] - n[1]], [b[0] + n[0], b[1] + n[1]]].map(p => p.map(q))]); } } if (i && b) bits.push([Array.from({ length: 10 }, (_, t) => [q(a[0] + h * Math.cos(t * .6283)), q(a[1] + h * Math.sin(t * .6283))])]); });
    }
    if (!bits.length) return []; try { return Geo.norm(polygonClipping.union(...bits)); } catch (e) { return []; }
  }
  /* 沒有封閉的線：flat 會把尾端接回起點，這裡去掉那一段 */
  const lastOpen = nodes => flat(nodes).findIndex(z => z.k === nodes.length - 1) + 1;
  const lineRings = polys => ({ rings: [...polys.map(p => p[0]), ...polys.flatMap(p => p.slice(1))].map(r => r.map(p => N(p[0], p[1]))), outs: polys.length });
  /* 一組圖形合成一張卡片：外形取聯集，其餘圖形成為表面的色塊 */
  function merge(g, mode) {
    const name = mode === 'group' ? g[0].unit?.name || '' : '', fills = g.filter(s => s.rings && !s.line);
    if (g.length === 1 && g[0].rings) { const s = g[0]; Geo.centre(s.rings); const rings = tidy(orient(s.rings)); return Math.abs(ringArea(rings[0])) > 1 ? { rings, outs: 1, color: s.color, name } : null; }
    const layers = [], done = new Set();
    for (const s of g) {
      if (s.line && fills.length) { if (done.has(s.el.key)) continue; done.add(s.el.key); const p = ribbon(s.el.stroke); if (p.length) layers.push({ ...lineRings(p), color: s.color, polys: p, thin: true }); }
      else if (s.rings) { orient(s.rings); layers.push({ rings: s.rings, outs: 1, color: s.color, polys: Geo.norm(Geo.region(s.rings, 1)) }); }
    }
    const A = ps => ps.reduce((t, p) => t + p.reduce((u, r) => u + area(r), 0), 0), solid = layers.filter(l => !l.thin && l.polys.length); if (!solid.length) return null;
    let U; try { U = Geo.norm(polygonClipping.union(...solid.map(l => l.polys))); } catch (e) { return null; }
    for (const l of layers) if (l.thin) try { if (A(Geo.norm(polygonClipping.difference(l.polys, U))) > A(l.polys) * .6) { l.out = true; U = Geo.norm(polygonClipping.union(U, l.polys)); } } catch (e) { /* 只當作色塊 */ }
    const total = A(U), big = solid.reduce((a, b) => A(b.polys) > A(a.polys) ? b : a); let rings, outs;
    if (Math.abs(total - A(big.polys)) < total * .002) { rings = Geo.cp(big.rings); outs = 1; }
    else {
      const src = layers.filter(l => !l.thin || l.out).flatMap(l => l.rings), list = [...U.map(p => p[0]), ...U.flatMap(p => p.slice(1))]; outs = U.length;
      rings = list.map(r => { let t = null; try { t = Geo.trace(r, src); } catch (e) { /* 改用折線 */ } return t && t.length > 1 && Math.abs(Math.abs(ringArea(t)) - Math.abs(area(r))) < Math.abs(area(r)) * .01 + .05 ? t : r.map(p => N(p[0], p[1])); });
    }
    const main = big.color, art = layers.filter((l, i) => !(i === 0 && l === big)).map(l => ({ rings: l.rings, outs: l.outs, color: l.color || '#111111' }));
    const plain = art.every(a => a.color === main), b = bbox(rings), cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2, mv = R => transform(R, p => [p[0] - cx, p[1] - cy], v => v);
    mv(rings); art.forEach(a => mv(a.rings)); return total > 1 ? { rings: tidy(orient(rings, outs)), outs, color: main, name, art: plain ? [] : art } : null;
  }
  return { read };
})();
