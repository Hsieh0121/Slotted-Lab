/* 介面、狀態與互動 */
(() => {
  const $ = i => document.getElementById(i), KEY = 'slotted-lab-v1', { cp, uid, clamp, geom, env, bbox } = Geo, { dot, add, mul, ISO, I3, esc } = Solid;
  const r1 = v => Math.round(v * 10) / 10, NAME = { circle: '圓形', square: '方形', triangle: '三角形', polygon: '多邊形', custom: '自由形' };
  const ICON = { circle: 'M13 3a10 10 0 1 0 0 20 10 10 0 0 0 0-20Z', square: 'M4 4H22V22H4Z', triangle: 'M13 4 23 22H3Z', polygon: 'M13 3 23 10.5 19 22H7L3 10.5Z', custom: 'M3 15C7 5 14 3 16 8 19 3 24 7 21 11 18 14 23 18 20 21 13 18 7 23 3 15Z' };
  const COL = { circle: ['#F6ECFC', '#DCC2EA', '#BC9AD2'], square: ['#DDEAFF', '#FEDDD2', '#8DB8FF'], triangle: ['#FBFFE6', '#F0FDB0', '#D3E667'], polygon: ['#FFE8F5', '#FFC4E4', '#FF9BD0'], custom: ['#EBFFFC', '#CFFCF6', '#96D9CE'] };
  let S, sel = null, slotId = null, node = null, picked = [], tool = 'sel', view = 'both', mode = 'new', drag = null, ghost = null, mateOn = false, mateA = null, hits = new Set(), L = [], D = {}, sym = { on: false, ax: 1, m: 0 }, flash = null, nHit = 0;
  const card = () => S.cards.find(c => c.id === sel) || S.cards[0], itemCard = it => it.own || S.cards.find(c => c.id === it.card), slot = () => card().slots.find(s => s.id === slotId);
  Asm.use(itemCard);
  const nextName = b => { let n = b, i = 2; while (S.cards.some(c => c.name === n)) n = b + ' ' + i++; return n; };
  const sync = () => { env.T = S.T; env.clear = S.clear; Solid.opt.rule = S.rule; };
  function tones(h) { // 由主色配出亮部與暗部
    const n = parseInt(h.slice(1), 16), c = [n >> 16, n >> 8 & 255, n & 255], to = f => '#' + c.map(f).map(v => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join(''), m = Math.max(...c); return [to(v => v + (255 - v) * .62), h, to(v => (v - (m - v) * .35) * .82)];
  }

  /* ---------- 範例 ---------- */
  function sample() {
    S = { v: 1, T: 9, clear: 0, line: 1.5, rule: 'part', snap: true, step: 5, cards: [], items: [] }; sync();
    const mk = (s, name, par, o = {}) => Geo.card(s, { name, par, colors: COL[s], ...o }), N = Geo.N;
    const sq = mk('square', '圓角方形'), el = mk('circle', '橢圓', { w: 96, h: 132 }), tr = mk('triangle', '三角形'), pe = mk('polygon', '五邊形'), st = mk('square', '長方形', { w: 96, h: 120, r: 0 }, { colors: ['#D3E3FD', '#9CC4FF', '#6B9FF2'] });
    el.slots.forEach(s => s.depth = 22); sq.slots.forEach(s => s.depth = 34); st.slots.forEach(s => s.depth = 30); pe.slots.forEach(s => s.depth = 30);
    const le = Geo.card('custom', { name: '葉形', colors: COL.custom, rings: Geo.orient([[N(-85, -18, [8, 14], [22, -6]), N(-18, -48, [-24, 0], [30, 0]), N(62, -32, [-26, 18], [2, 10]), N(40, 14, [18, -20], [-6, 10]), N(78, 26, [-22, -6], [22, 8]), N(80, 62, [14, -4], [-22, 10]), N(24, 48, [16, -18], [-34, 22]), N(-44, 26, [24, 18], [-18, -14])]]) });
    { const h = Geo.nearest(le.rings, [-15, -48]); le.slots.push(Geo.newSlot(0, h.k, h.u, 34)); }
    S.cards = [sq, el, tr, pe, st, le]; sel = sq.id;
    const it = c => { const x = { id: uid(), card: c.id, own: null, p: [0, 0, 0], M: cp(I3) }; S.items.push(x); return x; };
    const at = (c, d) => { let b = 0; const s = geom(c).slots; s.forEach((q, i) => { if (q.d[0] * d[0] + q.d[1] * d[1] > s[b].d[0] * d[0] + s[b].d[1] * d[1]) b = i; }); return b; }, up = [0, 1], dn = [0, -1], rt = [1, 0], lf = [-1, 0];
    const a = it(st); a.p = [0, 60, 0]; const b = it(el); Asm.mate(b, at(el, up), a, at(st, dn)); const c = it(sq); Asm.mate(c, at(sq, rt), b, at(el, lf)); const d = it(tr); Asm.mate(d, at(tr, up), c, at(sq, lf)); const e = it(pe); Asm.mate(e, at(pe, up), a, at(st, lf));
    S.items.forEach(i => { i.p = [i.p[0] + 10, i.p[1], i.p[2] - 10]; });
  }
  let hist = [], fut = [], last = '';
  const save = () => { try { localStorage.setItem(KEY, last); } catch (e) { /* 無法儲存時仍可繼續使用 */ } };
  function check() { L = Asm.links(S.items); D = Asm.angles(S.items, L); hits = new Set(); nHit = 0; S.items.forEach((a, i) => S.items.slice(i + 1).forEach(b => { if (Asm.clash(a, b)) { hits.add(a.id); hits.add(b.id); nHit++; } })); }
  const jk = l => [l.a, l.sa, l.b, l.sb].join();
  /* fresh：剛換成新形狀的卡片。切口回到標準角度，空間中的卡片轉正，插在上面的卡片跟著轉 */
  function commit(re, fresh) { sync(); const was = L; if (fresh) { S.items.forEach(i => { if (itemCard(i) === fresh) { i.M = Asm.level(i, true); for (const k in D) if (k.startsWith(i.id + '|')) delete D[k]; } }); } if (re) Asm.relink(S.items, L, D); const j = JSON.stringify(S); if (j !== last) { hist.push(last); if (hist.length > 150) hist.shift(); fut = []; last = j; save(); } check(); draw(); if (re) { const now = new Set(L.map(jk)), n = was.filter(l => !now.has(jk(l))).length; if (n) tell(`有 ${n} 處插接無法維持，已鬆開`); } }
  function travel(a, b) { if (!a.length) return; b.push(last); last = a.pop(); S = JSON.parse(last); sync(); save(); picked = picked.filter(i => S.items.some(x => x.id === i)); node = null; mateA = null; check(); draw(); }
  const okRing = r => Array.isArray(r) && r.length > 1 && r.every(n => isFinite(n.x) && isFinite(n.y)), okCard = c => c && Array.isArray(c.rings) && c.rings.length && c.rings.every(okRing) && Array.isArray(c.slots) && c.slots.every(s => isFinite(s.k) && isFinite(s.u) && isFinite(s.depth) && isFinite(s.a) && c.rings[s.c]) && Array.isArray(c.colors) && c.colors.length === 3 && c.colors.every(x => /^#[0-9a-f]{6}$/i.test(x)) && NAME[c.shape];
  const valid = o => o && o.v === 1 && Array.isArray(o.cards) && o.cards.length && o.cards.every(okCard) && isFinite(o.T) && Array.isArray(o.items) && o.items.every(i => (i.own ? okCard(i.own) : o.cards.some(c => c.id === i.card)) && i.p?.length === 3 && i.p.every(isFinite) && i.M?.length === 3);
  function load(o) { S = { clear: 0, line: 1.5, rule: 'part', snap: true, step: 5, ...o }; sel = S.cards[0].id; picked = []; node = slotId = null; auto = true; sync(); }

  /* ---------- 平面編輯 ---------- */
  const ed = $('ed'); let vw = null, zoom = 1, evTimer = 0;
  const TIP = { sel: '拖曳節點或切口，滾輪縮放', cut: '點輪廓或節點即切', add: '點輪廓新增節點', free: '按住拖曳畫出輪廓，放開自動封閉' };
  const say = t => { flash = t; clearTimeout(evTimer); evTimer = setTimeout(() => { flash = null; drawTip(); }, 5000); drawTip(); };
  function drawTip() { $('tip').textContent = flash || (tool === 'free' && mode === 'hole' ? '在卡片內部畫一圈，挖出孔洞' : TIP[tool]); $('tip').classList.toggle('bad', false); }
  const blank = () => tool === 'free' && mode === 'new';
  function drawEd() {
    const c = card(), W = ed.clientWidth || 400, H = ed.clientHeight || 280;
    if (!drag || !vw) { const b = blank() ? [-70, -70, 70, 70] : bbox(c.rings), low = tool === 'free' || sym.on ? 44 : 0, s = Math.max((b[2] - b[0]) / (W - 60), (b[3] - b[1]) / (H - 76 - low)) / zoom; vw = { s, x: (b[0] + b[2]) / 2 - W * s / 2, y: -(b[1] + b[3]) / 2 - (H - low * .6) * s / 2, w: W * s, h: H * s }; }
    const v = vw, s = v.s; ed.setAttribute('viewBox', `${v.x} ${v.y} ${v.w} ${v.h}`); ed.dataset.tool = tool; let o = '', g = ''; if (!drag) { const b = bbox([c.rings[0]]); sym.m = sym.ax ? (b[1] + b[3]) / 2 : (b[0] + b[2]) / 2; }
    for (let i = Math.ceil(v.x / 10) * 10; i < v.x + v.w; i += 10) g += `M${i} ${v.y}v${v.h}`; for (let i = Math.ceil(v.y / 10) * 10; i < v.y + v.h; i += 10) g += `M${v.x} ${i}h${v.w}`;
    o += `<path d="${g}" stroke="#EDEDED" stroke-width="${s}"/>`;
    const lw = Math.max(S.line, 1.2 * s), sq = (x, y, a, on) => `<rect x="${x - 4.5 * s}" y="${-y - 4.5 * s}" width="${9 * s}" height="${9 * s}" fill="${on ? '#2F6BDB' : '#fff'}" stroke="#111" stroke-width="${1.3 * s}" pointer-events="none"/><circle cx="${x}" cy="${-y}" r="${11 * s}" fill="transparent" ${a}/>`, dt = (x, y, a, f = '#fff') => `<circle cx="${x}" cy="${-y}" r="${5 * s}" fill="${f}" stroke="#111" stroke-width="${1.3 * s}" pointer-events="none"/><circle cx="${x}" cy="${-y}" r="${11 * s}" fill="transparent" ${a}/>`;
    if (!blank()) {
      const q = geom(c), soft = tool === 'free' ? ' opacity=".45"' : '';
      o += `<path d="${Geo.polyPath(q.polys)}" fill="${c.colors[1]}" fill-rule="evenodd" stroke="#111" stroke-width="${lw}" stroke-linejoin="round"${soft}/>`;
      if (tool !== 'free') {
        q.slots.forEach(z => { const on = z.id === slotId, f = [z.m[0] + z.d[0] * z.depth, z.m[1] + z.d[1] * z.depth]; o += `<path d="${Geo.polyPath([[Geo.slotRect(z)]])}" fill="${on ? '#2F6BDB33' : 'transparent'}" data-sr="${z.id}" ${on ? `stroke="#2F6BDB" stroke-width="${2 * s}"` : ''} style="cursor:pointer"/>`; if (on && tool === 'sel') o += dt(f[0], f[1], `data-sf="${z.id}" style="cursor:move"`) + dt(z.m[0], z.m[1], `data-sm="${z.id}" style="cursor:move"`, '#8CF594'); });
        if (tool === 'sel' && node) { const p = c.rings[node.c]?.[node.k]; if (p) for (const k of ['i', 'o']) if (p[k]) o += `<path d="M${p.x} ${-p.y}l${p[k][0]} ${-p[k][1]}" stroke="#2F6BDB" stroke-width="${1.3 * s}"/>` + dt(p.x + p[k][0], p.y + p[k][1], `data-h="${k}"`); }
        const many = c.rings.reduce((t, r) => t + r.length, 0) > 90; if (tool !== 'add' || !many) c.rings.forEach((r, ci) => r.forEach((p, k) => { const on = node && node.c === ci && node.k === k; o += many && !on ? `<circle cx="${p.x}" cy="${-p.y}" r="${2.6 * s}" fill="#fff" stroke="#111" stroke-width="${s}" pointer-events="none"/><circle cx="${p.x}" cy="${-p.y}" r="${7 * s}" fill="transparent" data-n="${ci}|${k}"/>` : sq(p.x, p.y, `data-n="${ci}|${k}"`, on); }));
      }
      if (ghost && (tool === 'cut' || tool === 'add')) { const e = tool === 'cut' ? Geo.slotGeo(c, ghost) : { m: Geo.ev(c.rings[ghost.c], ghost.k, ghost.u).p }; if (sym.on) { const w = R(e.m); if (Math.hypot(w[0] - e.m[0], w[1] - e.m[1]) > 1) o += dt(w[0], w[1], 'pointer-events="none"', '#CFFCF6'); } if (tool === 'cut') o += `<path d="${Geo.polyPath([[Geo.slotRect(e)]])}" fill="#fffc" stroke="#2F6BDB" stroke-width="${1.6 * s}" stroke-dasharray="${4 * s} ${3 * s}" pointer-events="none"/>`; o += dt(e.m[0], e.m[1], 'pointer-events="none"', '#8CF594'); }
    }
    if (sym.on && tool !== 'free') o += `<path d="${sym.ax ? `M${v.x} ${-sym.m}h${v.w}` : `M${sym.m} ${v.y}v${v.h}`}" stroke="#2F6BDB" stroke-width="${1.3 * s}" stroke-dasharray="${7 * s} ${5 * s}" pointer-events="none"/>`;
    if (drag && drag.t === 'free' && drag.pts.length > 1) o += `<path d="M${drag.pts.map(p => p[0].toFixed(2) + ' ' + (-p[1]).toFixed(2)).join('L')}" fill="none" stroke="#111" stroke-width="${1.8 * s}" stroke-linejoin="round" stroke-linecap="round"/>`;
    ed.innerHTML = o; drawTip();
    const p = node && c.rings[node.c]?.[node.k]; $('chips').innerHTML = (sym.on && tool !== 'free' ? `<button data-m="ax1" class="${sym.ax ? 'on' : ''}">上下</button><button data-m="ax0" class="${sym.ax ? '' : 'on'}">左右</button>` + (sym.ax ? '<button data-m="m1">上半鏡射到下</button><button data-m="m-1">下半鏡射到上</button>' : '<button data-m="m-1">左半鏡射到右</button><button data-m="m1">右半鏡射到左</button>') : '') + (tool === 'free' ? `<button data-m="new" class="${mode === 'new' ? 'on' : ''}">畫新卡片</button><button data-m="hole" class="${mode === 'hole' ? 'on' : ''}">挖孔洞</button>` : p && tool === 'sel' ? `<button data-m="tog">${p.i || p.o ? '改為轉角' : '改為平滑'}</button><button data-m="nd">刪除節點</button>${node.c ? '<button data-m="rh">移除孔洞</button>' : ''}` : '');
  }
  const pt = e => { const r = ed.getBoundingClientRect(); return [vw.x + (e.clientX - r.left) * vw.s, -(vw.y + (e.clientY - r.top) * vw.s)]; }, near = (e, t) => { const p = pt(e), c = card(); let best = null, m = 10 * vw.s; c.rings.forEach((r, ci) => r.forEach((n, k) => { const d = Math.hypot(n.x - p[0], n.y - p[1]); if (d < m) { m = d; best = { c: ci, k, u: 0 }; } })); if (best && t === 'cut') return best; const n = Geo.nearest(c.rings, p); if (n.d > 18 * vw.s) return null; const q = Geo.ev(c.rings[n.c], n.k, .5).p, z = Geo.ev(c.rings[n.c], n.k, n.u).p; if (t === 'cut' && Math.hypot(q[0] - z[0], q[1] - z[1]) < 8 * vw.s) n.u = .5; return n; };
  const free = c => { c.edited = true; };
  /* 對稱：找出鏡像節點與鏡像切口。節點回傳自己，代表它位在對稱軸上 */
  const R = p => Geo.refl(p, sym.ax, sym.m), tol = () => Math.max(...Geo.size([card().rings[0]])) * .07;
  function pairNode(n) { if (!sym.on || !n) return null; const p = R([n.x, n.y]); if (Math.hypot(p[0] - n.x, p[1] - n.y) < 3) return n; let best = null, m = tol(); card().rings.forEach(r => r.forEach(q => { const d = Math.hypot(q.x - p[0], q.y - p[1]); if (q !== n && d < m) { m = d; best = q; } })); return best; }
  function symNode(n, q) { if (!q) return; if (q === n) n[sym.ax ? 'y' : 'x'] = sym.m; else Object.assign(q, Geo.mirNode(n, sym.ax, sym.m)); }
  function pairSlot(s) { if (!sym.on || !s) return null; const c = card(), G = geom(c).slots, g = G.find(x => x.id === s.id), p = R(g.m); if (Math.hypot(p[0] - g.m[0], p[1] - g.m[1]) < 2) return null; let best = null, m = tol(); G.forEach(q => { const d = Math.hypot(q.m[0] - p[0], q.m[1] - p[1]); if (q.id !== s.id && d < m) { m = d; best = q.id; } }); return c.slots.find(x => x.id === best); }
  function symSlot(s, q) { if (!q) return; const c = card(), n = Geo.nearest(c.rings, R(Geo.slotGeo(c, s).m)); Object.assign(q, { c: n.c, k: n.k, u: n.u, depth: s.depth, w: s.w, a: -s.a }); }
  function doMirror(side) { const c = card(); if (!Geo.mirror(c, sym.ax, sym.m, side)) return say('這一半沒有可以鏡射的輪廓'); node = null; if (!slot()) slotId = null; commit(true); }
  function setSym(v) { sym.on = v; if (tool === 'free' && v) setTool('sel'); $('sym').classList.toggle('on', v); $('sym').setAttribute('aria-pressed', v); drawEd(); if (v) say('調整節點或切口，另一側會跟著動'); }
  ed.addEventListener('pointerdown', e => {
    if (e.button) return; ed.focus({ preventScroll: true }); ed.setPointerCapture(e.pointerId); const d = e.target.dataset || {}, c = card();
    if (tool === 'free') { drag = { t: 'free', pts: [pt(e)] }; return; }
    if (tool === 'cut') {
      if (d.sr) { slotId = d.sr; node = null; return draw(); }
      const n = near(e, 'cut'); if (!n) return; const m = Geo.ev(c.rings[n.c], n.k, n.u).p, dup = geom(c).slots.find(s => Math.hypot(s.m[0] - m[0], s.m[1] - m[1]) < 1); if (dup) slotId = dup.id; else { const s = Geo.newSlot(n.c, n.k, n.u, Geo.defDepth(c)); c.slots.push(s); slotId = s.id; if (sym.on) { const q = R(m), w = Geo.nearest(c.rings, q); if (Math.hypot(q[0] - m[0], q[1] - m[1]) > 2 && w.d < tol() && !geom(c).slots.some(z => Math.hypot(z.m[0] - q[0], z.m[1] - q[1]) < 2)) c.slots.push(Geo.newSlot(w.c, w.k, w.u, s.depth)); } } node = null; ghost = null; return commit(true);
    }
    if (tool === 'add') { const n = near(e, 'add'); if (!n || n.u === 0) return; reNode(c, () => { const x = Geo.split(c.rings[n.c], n.k, n.u); if (sym.on) { const q = R([x.x, x.y]), w = Geo.nearest(c.rings, q); if (Math.hypot(q[0] - x.x, q[1] - x.y) > 3 && w.d < tol() && w.u > .02 && w.u < .98) Geo.split(c.rings[w.c], w.k, w.u); } node = { c: n.c, k: c.rings[n.c].indexOf(x) }; }); slotId = null; free(c); ghost = null; setTool('sel'); return commit(true); }
    if (d.h) drag = { t: 'h', k: d.h }; else if (d.n) { const [a, k] = d.n.split('|').map(Number); node = { c: a, k }; slotId = null; drag = { t: 'n', o: pt(e) }; } else if (d.sf) drag = { t: 'sf' }; else if (d.sm) drag = { t: 'sm' }; else if (d.sr) { slotId = d.sr; node = null; } else { node = null; slotId = null; } if (drag) { drag.pn = pairNode(node && c.rings[node.c][node.k]); drag.ps = pairSlot(slot()); } draw(); if (drag && sym.on && node && !drag.pn) say('這個節點沒有鏡像節點，可先用下方的鏡射');
  });
  const reNode = (c, fn) => Geo.reattach(c, fn);
  ed.addEventListener('pointermove', e => {
    if (!drag) { if (tool === 'cut' || tool === 'add') { const n = near(e, tool); ghost = n && (tool === 'add' ? n : { ...n, id: 'g', depth: Geo.defDepth(card()), a: 0, w: null }); drawEd(); } return; }
    const p = pt(e), c = card(), n = node && c.rings[node.c]?.[node.k], s = slot();
    if (drag.t === 'free') { const l = drag.pts[drag.pts.length - 1]; for (const x of e.getCoalescedEvents?.() || [e]) { const q = pt(x); if (Math.hypot(q[0] - l[0], q[1] - l[1]) > .4) drag.pts.push(q); } return drawEd(); }
    if (drag.t === 'n') { if (!drag.go && Math.hypot(p[0] - drag.o[0], p[1] - drag.o[1]) < 3 * vw.s) return; drag.go = true; n.x = e.altKey ? p[0] : Math.round(p[0]); n.y = e.altKey ? p[1] : Math.round(p[1]); free(c); }
    if (drag.t === 'h') { const v = [p[0] - n.x, p[1] - n.y], o = drag.k === 'i' ? 'o' : 'i'; n[drag.k] = v; if (n[o] && !e.altKey) { const a = Math.hypot(...n[o]), b = Math.hypot(...v) || 1; n[o] = [-v[0] / b * a, -v[1] / b * a]; } free(c); }
    if (drag.t === 'sf') { const g = Geo.slotGeo(c, s), v = [p[0] - g.m[0], p[1] - g.m[1]]; if (e.shiftKey) { let a = (Math.atan2(v[1], v[0]) - Math.atan2(g.d[1], g.d[0])) * 180 / Math.PI + s.a; a = ((a + 540) % 360) - 180; s.a = clamp(Math.round(a), -60, 60); } s.depth = Math.max(1, Math.round((v[0] * g.d[0] + v[1] * g.d[1]) * 2) / 2); }
    if (drag.t === 'sm') { const q = near(e, 'cut') || Geo.nearest(c.rings, p); s.c = q.c; s.k = q.k; s.u = q.u; }
    if (drag.t === 'n' || drag.t === 'h') { if (drag.pn === n && drag.t === 'h') n[drag.k === 'i' ? 'o' : 'i'] = Geo.rv(n[drag.k], sym.ax); symNode(n, drag.pn); } else symSlot(s, drag.ps);
    live(true);
  });
  ed.addEventListener('pointerleave', () => { if (ghost && !drag) { ghost = null; drawEd(); } });
  function edUp() {
    if (!drag || !['free', 'n', 'h', 'sf', 'sm'].includes(drag.t)) return; const d = drag; drag = null;
    if (d.t !== 'free') return d.t === 'n' && !d.go ? drawEd() : commit(true);
    let len = 0; d.pts.forEach((p, i) => { if (i) len += Math.hypot(p[0] - d.pts[i - 1][0], p[1] - d.pts[i - 1][1]); }); if (len < 20) return drawEd(); const ring = Geo.fromStroke(d.pts); if (ring.length < 3 || Math.abs(Geo.ringArea(ring)) < 30) { drawEd(); return say('範圍太小，請再畫一次'); }
    if (mode === 'hole') { const c = card(), out = Geo.flat(c.rings[0]).map(q => q.p); let ok = true; try { const v = polygonClipping.difference([ring.map(p => [p.x, p.y])], [out]); ok = !v.length; } catch (x) { ok = false; } if (!ok) { drawEd(); return say('孔洞要完全落在卡片內部'); } c.rings.push(ring); Geo.orient(c.rings); node = { c: c.rings.length - 1, k: 0 }; slotId = null; setTool('sel'); commit(true); return say('按「平滑」整理孔洞線條'); }
    const c = Geo.card('custom', { name: nextName('自由形'), colors: COL.custom, rings: Geo.centre(Geo.orient([ring])) }); S.cards.push(c); pick(c.id); setTool('sel'); commit(); libEnd(); say('按「平滑」整理線條');
  }
  ed.addEventListener('pointerup', edUp); ed.addEventListener('pointercancel', edUp);
  ed.addEventListener('wheel', e => { e.preventDefault(); zoom = clamp(zoom * Math.exp(-e.deltaY * .0015), .4, 10); drawEd(); }, { passive: false });
  $('chips').onclick = e => { const m = e.target.dataset.m, c = card(); if (m === 'new' || m === 'hole') { mode = m; zoom = 1; drawEd(); } if (m === 'ax0' || m === 'ax1') { sym.ax = +m[2]; drawEd(); } if (m === 'm1' || m === 'm-1') doMirror(+m.slice(1)); if (m === 'tog') { const n = c.rings[node.c][node.k], q = pairNode(n); Geo.toggleNode(c.rings[node.c], node.k); symNode(n, q); free(c); commit(true); } if (m === 'nd') delNode(); if (m === 'rh') { const h = node.c; c.slots = c.slots.filter(s => s.c !== h); c.slots.forEach(s => { if (s.c > h) s.c--; }); c.rings.splice(h, 1); node = null; commit(true); } };
  function delNode() { const c = card(), r = node && c.rings[node.c]; if (!r || r.length < 4) return; const q = pairNode(r[node.k]); reNode(c, () => { r.splice(node.k, 1); if (q) c.rings.forEach(x => { const i = x.indexOf(q); if (i >= 0 && x.length > 3) x.splice(i, 1); }); }); node = null; free(c); commit(true); }
  function smooth() { const c = card(); if (tool === 'free' || tool === 'cut') setTool('sel'); reNode(c, () => { if (node && node.c) c.rings[node.c] = Geo.smoothRing(c.rings[node.c]); else c.rings = c.rings.map(r => Geo.smoothRing(r)); Geo.orient(c.rings); }); node = null; free(c); if (sym.on) Geo.mirror(c, sym.ax, sym.m, sym.ax ? 1 : -1); commit(true); }
  function setTool(t) { tool = t; ghost = null; flash = null; if (t === 'free') { zoom = 1; node = slotId = null; } if (t === 'cut') node = null; document.querySelectorAll('[data-t]').forEach(b => { b.classList.toggle('on', b.dataset.t === t); b.setAttribute('aria-pressed', b.dataset.t === t); }); if (S) { drawEd(); drawPanel(); } }
  function pick(id) { if (id !== sel) { zoom = 1; } sel = id; node = slotId = null; ghost = null; flash = null; }

  /* ---------- 三維 ---------- */
  let gl = true, auto = true; const mkR = el => { try { const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); el.prepend(r.domElement); return r; } catch (e) { gl = false; return null; } };
  const pR = mkR($('pv')), iso = $('iso'), over = $('over'), iR = mkR(iso); if (iR) iso.insertBefore($('grid'), iR.domElement);
  const pS = new THREE.Scene(), iS = new THREE.Scene(), pG = new THREE.Group(), iG = new THREE.Group(); pS.add(pG); iS.add(iG); const pC = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 8000), iC = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 20000); pC.position.set(0, 0, 4000);
  const qIso = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().set(...ISO.R, 0, ...ISO.U, 0, ...ISO.V, 0, 0, 0, 0, 1)); pG.quaternion.copy(qIso); let pz = 1;
  const wipe = g => { while (g.children.length) { const o = g.children[0]; g.remove(o); o.traverse(x => { x.geometry?.dispose(); x.material?.dispose(); }); } }, m4 = (M, p) => new THREE.Matrix4().set(M[0][0], M[1][0], M[2][0], p[0], M[0][1], M[1][1], M[2][1], p[1], M[0][2], M[1][2], M[2][2], p[2], 0, 0, 0, 1);
  const size = (r, el) => { const w = el.clientWidth, h = el.clientHeight; if (r && w && h) { const s = r.getSize(new THREE.Vector2()); if (s.x !== w || s.y !== h) r.setSize(w, h, false); } return [w || 1, h || 1]; };
  const tune = (g, w, h, z) => g.traverse(o => { if (o.material?.isLineMaterial) { o.material.resolution.set(w, h); o.material.linewidth = Math.max(o.userData.min || 1, S.line * z); } else if (o.isMesh && o.material) o.material.polygonOffsetFactor = 1 + S.line * z * .75; });
  function drawPv(re = true) {
    if (!pR) return; const c = card(), [w, h] = size(pR, $('pv')), b = geom(c).box; if (re) { wipe(pG); pG.add(Solid.mesh(c, I3)); }
    pG.children.filter(x => x.isLineSegments2).forEach(x => { pG.remove(x); x.geometry.dispose(); x.material.dispose(); }); if (S.line > 0) { const V = new THREE.Vector3(0, 0, 1).applyQuaternion(pG.quaternion.clone().invert()).toArray(); pG.add(Solid.lines(c, I3, V, 0x111111)); }
    const z = Math.min(w - 20, h - 50) * .92 / (Math.hypot(Math.max(-b[0], b[2]), Math.max(-b[1], b[3])) * 2) * pz; Object.assign(pC, { left: -w / 2 / z, right: w / 2 / z, top: h / 2 / z, bottom: -h / 2 / z }); pC.updateProjectionMatrix(); tune(pG, w, h, z); pR.render(pS, pC);
  }
  if (pR) { const el = pR.domElement; let d = null; el.addEventListener('pointerdown', e => { d = [e.clientX, e.clientY]; el.setPointerCapture(e.pointerId); }); el.addEventListener('pointermove', e => { if (!d) return; const x = e.clientX - d[0], y = e.clientY - d[1]; d = [e.clientX, e.clientY]; pG.quaternion.premultiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(y * .01, x * .01, 0))); drawPv(false); }); ['pointerup', 'pointercancel'].forEach(t => el.addEventListener(t, () => { d = null; })); el.addEventListener('wheel', e => { e.preventDefault(); pz = clamp(pz * Math.exp(-e.deltaY * .0015), .4, 6); drawPv(false); }, { passive: false }); }
  document.querySelectorAll('[data-pv]').forEach(b => { b.onclick = () => { b.dataset.pv === 'iso' ? pG.quaternion.copy(qIso) : pG.quaternion.identity(); pz = 1; drawPv(false); }; });

  let cam = { x: 0, y: 40, z: 1.4 }; const scr = p => [iso.clientWidth / 2 + (dot(p, ISO.R) - cam.x) * cam.z, iso.clientHeight / 2 - (dot(p, ISO.U) - cam.y) * cam.z];
  function bounds() { let b = [1e9, 1e9, -1e9, -1e9]; for (const it of S.items) for (const f of Solid.faces(itemCard(it), it.M, it.p)) if (f.face) for (const p of f.rings[0]) { const x = dot(p, ISO.R), y = dot(p, ISO.U); b = [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)]; } return b; }
  function fit() { const w = iso.clientWidth, h = iso.clientHeight; if (!w) return; if (!S.items.length) { cam = { x: 0, y: 30, z: Math.min(w / 560, h / 420) }; return; } const b = bounds(); cam = { x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2 - 14, z: clamp(Math.min((w - 330) / (b[2] - b[0]), (h - 130) / (b[3] - b[1])), .15, Math.max(w / 480, 1.2)) }; }
  function isoCam(w, h) { Object.assign(iC, { left: -w / 2 / cam.z, right: w / 2 / cam.z, top: h / 2 / cam.z, bottom: -h / 2 / cam.z }); const p = add(add(mul(ISO.V, 6000), ISO.R, cam.x), ISO.U, cam.y); iC.position.set(...p); iC.lookAt(...add(p, ISO.V, -1)); iC.updateProjectionMatrix(); iC.updateMatrixWorld(); }
  function build() { wipe(iG); for (const it of S.items) { const c = itemCard(it), g = new THREE.Group(), V = [0, 1, 2].map(i => dot(it.M[i], ISO.V)), on = picked.includes(it.id), bad = hits.has(it.id); g.matrixAutoUpdate = false; g.matrix.copy(m4(it.M, it.p)); g.userData.id = it.id; const m = Solid.mesh(c, it.M); m.userData.id = it.id; g.add(m); if (S.line > 0 || on || bad) { const l = Solid.lines(c, it.M, V, on ? 0x2F6BDB : bad ? 0xE5383B : 0x111111); l.userData.min = on || bad ? 2.4 : 0; g.add(l); } iG.add(g); } }
  function drawIso(re = true) {
    const [w, h] = size(iR, iso); if (auto && iso.clientWidth) { fit(); auto = false; }
    if (iR) { if (re) build(); else iG.children.forEach(g => { const it = S.items.find(i => i.id === g.userData.id); if (it) g.matrix.copy(m4(it.M, it.p)); }); isoCam(w, h); tune(iG, w, h, cam.z); iR.render(iS, iC); }
    const R = 180, d = []; const ln = (p, q) => { const a = scr(p), b = scr(q); return `M${a.map(r1)}L${b.map(r1)}`; }; for (let i = -R; i <= R; i += 20) d.push(ln([i, 0, -R], [i, 0, R]), ln([-R, 0, i], [R, 0, i]));
    $('grid').innerHTML = `<path d="${d.join('')}" stroke="#D2D2D2" stroke-width="1"/><path d="${[[-R, -R], [-R, R], [R, -R]].map(([x, z]) => scr([x, 0, z]).map(r1)).filter(p => p[1] > 0).map(p => `M${p}V-20`).join('')}" stroke="#E2E2E2" stroke-width="1.2"/>`; drawOver();
  }
  const prim = () => S.items.find(i => i.id === picked[picked.length - 1]); let isoMsg = null, isoT = 0; const tell = t => { isoMsg = t; clearTimeout(isoT); isoT = setTimeout(() => { isoMsg = null; drawOver(); }, 5000); drawOver(); };
  function drawOver() {
    let o = ''; const it = prim();
    if (it && !mateOn) { const c = scr(it.p), f = scr([it.p[0], 0, it.p[2]]); o += `<path d="M${c}L${f}" stroke="#111" stroke-dasharray="3 4" opacity=".5"/><circle cx="${f[0]}" cy="${f[1]}" r="3"/>`; [['X', [1, 0, 0], '#FF9A94'], ['Y', [0, 1, 0], '#8CF594'], ['Z', [0, 0, 1], '#9CC4FF']].forEach(([n, v, k], i) => { const e = scr(add(it.p, v, 78 / cam.z)); o += `<g data-ax="${i}"><path d="M${c}L${e}" stroke="transparent" stroke-width="16"/><path d="M${c}L${e}" stroke="#111" stroke-width="1.6"/><circle cx="${e[0]}" cy="${e[1]}" r="11" fill="${k}" stroke="#111" stroke-width="1.3"/><text x="${e[0]}" y="${e[1] + 4.5}" text-anchor="middle" font-size="13" font-weight="900">${n}</text></g>`; }); }
    if (mateOn) for (const x of S.items) Asm.slots(x).forEach(s => { const p = scr(add(s.m, s.d, s.depth / 2)), on = mateA && mateA.id === x.id && mateA.k === s.k; if (mateA && mateA.id === x.id && !on) return; o += `<g data-slot="${esc(x.id)}|${s.k}"><circle cx="${p[0]}" cy="${p[1]}" r="14" fill="transparent"/><circle cx="${p[0]}" cy="${p[1]}" r="7.5" fill="${on ? '#2F6BDB' : '#8CF594'}" stroke="#111" stroke-width="1.4"/></g>`; });
    over.innerHTML = o; const m = $('msg'); m.classList.toggle('bad', !!isoMsg || (!mateOn && nHit > 0)); m.textContent = !gl ? '這個瀏覽器無法顯示三維畫面，SVG 匯出仍可使用' : isoMsg || (mateOn ? mateA ? '再點目標卡片的切口' : '先點要移動的卡片上的切口' : !S.items.length ? '從卡片庫把卡片拖進來' : nHit ? `有 ${nHit} 處卡片互相穿過` : '拖曳移動，按住 Shift 升降');
  }
  const ray = new THREE.Raycaster(); function hit(e) { const r = iso.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), iC); iG.updateMatrixWorld(true); return ray.intersectObjects(iG.children.map(g => g.children[0])).find(h => h.object.userData.id)?.object.userData.id; }
  /* 拖曳：嵌合優先。靠近開口時，移動中的卡片自動轉向並插入；離開後回到等角方向 */
  function moveTo(raw, q, e) {
    const mv = S.items.filter(i => picked.includes(i.id)), lead = mv.find(i => i.id === drag.id) || mv[0], inMv = new Set(mv.map(i => i.id));
    if (!drag.base) { // 整組以抓住的卡片為準轉正
      const linked = L.some(l => inMv.has(l.a) !== inMv.has(l.b)), M = Asm.level({ ...lead, M: drag.M0[lead.id] }), R = v => [0, 1, 2].reduce((t, k) => add(t, M[k], dot(drag.M0[lead.id][k], v)), [0, 0, 0]);
      drag.base = Object.fromEntries(mv.map(i => [i.id, { M: Asm.clean(drag.M0[i.id].map(R)), p: add(drag.start[lead.id], R(add(drag.start[i.id], drag.start[lead.id], -1))) }]));
      drag.used = new Set(L.filter(l => inMv.has(l.a) === inMv.has(l.b)).flatMap(l => [l.a + '|' + l.sa, l.b + '|' + l.sb])); drag.was = linked;
    }
    const pose = (i, d) => ({ ...i, M: drag.base[i.id].M, p: add(drag.base[i.id].p, d) }); let best = null;
    if (S.snap) {
      const r = iso.getBoundingClientRect(), cur = [e.clientX - r.left, e.clientY - r.top], near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), rest = S.items.filter(i => !inMv.has(i.id)), T = rest.flatMap(i => Asm.slots(i).filter(s => !drag.used.has(i.id + '|' + s.id)).map(s => ({ it: i, s, f: scr(s.f), c: scr(add(s.m, s.d, s.depth / 2)) }))), lim = clamp(16 * cam.z, 16, 34);
      for (const i of mv) for (const a of Asm.slots(pose(i, raw))) {
        if (drag.used.has(i.id + '|' + a.id)) continue; const f = scr(a.f), c = scr(add(a.m, a.d, a.depth / 2));
        for (const b of T) { const d = Math.min(near(f, b.f), near(c, b.c), near(cur, b.c) + 6); if (d > lim) continue; const off = Math.acos(clamp(-dot(a.d, b.s.d), -1, 1)) + Math.abs(dot(a.n, b.s.n)), sc = d + off * 9; if (!best || sc < best.sc - .01) best = { sc, i, a, b }; }
      }
      if (best) {
        const tryIt = flip => { const x = cp({ ...pose(best.i, raw) }); if (best.i.own) x.own = best.i.own; Asm.mate(x, best.a.k, best.b.it, best.b.s.k, flip); return x; }, bad = x => rest.some(o => Asm.clash(x, o)); let x = tryIt(false); if (bad(x)) { const y = tryIt(true); if (!bad(y)) x = y; }
        const B = pose(best.i, raw), R = v => [0, 1, 2].reduce((t, k) => add(t, x.M[k], dot(B.M[k], v)), [0, 0, 0]);
        for (const i of mv) { const P = pose(i, raw), M = Asm.clean(P.M.map(R)); if (JSON.stringify(M) !== JSON.stringify(i.M)) drag.turned = true; i.M = M; i.p = add(x.p, R(add(P.p, B.p, -1))); }
        return;
      }
    }
    for (const i of mv) { const P = pose(i, raw.map(q)); if (JSON.stringify(P.M) !== JSON.stringify(i.M)) drag.turned = true; i.M = cp(P.M); i.p = P.p; }
  }
  iso.addEventListener('pointerdown', e => {
    if (e.button || e.target.closest('button,#item')) return; iso.focus({ preventScroll: true }); const sl = e.target.closest('[data-slot]'), ax = e.target.closest('[data-ax]');
    if (sl) { const [id, k] = sl.dataset.slot.split('|'); if (!mateA || mateA.id === id) { mateA = { id, k: +k }; return drawOver(); } const A = S.items.find(i => i.id === mateA.id), er = Asm.mate(A, mateA.k, S.items.find(i => i.id === id), +k); mateA = null; if (er) return tell(er); picked = [A.id]; return commit(); }
    const id = ax || mateOn ? null : hit(e); if (id) { if (e.ctrlKey || e.metaKey) picked = picked.includes(id) ? picked.filter(i => i !== id) : [...picked, id]; else picked = picked.includes(id) ? [...picked.filter(i => i !== id), id] : [id]; } else if (!ax && !mateOn) picked = [];
    iso.setPointerCapture(e.pointerId); drag = { t: id && picked.includes(id) ? 'move' : ax ? 'axis' : 'pan', id, M0: Object.fromEntries(S.items.map(i => [i.id, cp(i.M)])), ax: ax ? +ax.dataset.ax : 0, x: e.clientX, y: e.clientY, cam: { ...cam }, start: Object.fromEntries(S.items.map(i => [i.id, i.p.slice()])) }; drawIso(); drawItem();
  });
  iso.addEventListener('pointermove', e => {
    if (!drag || !drag.start) return; const dx = (e.clientX - drag.x) / cam.z, dy = (e.clientY - drag.y) / cam.z; if (!drag.go && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 3) return; drag.go = true;
    if (drag.t === 'pan') { cam.x = drag.cam.x - dx; cam.y = drag.cam.y + dy; return drawIso(false); }
    const q = v => Math.round(v / S.step) * S.step; let raw; if (drag.t === 'axis') { const v = [0, 0, 0]; v[drag.ax] = 1; const a = dot(v, ISO.R), b = -dot(v, ISO.U); raw = mul(v, (dx * a + dy * b) / (a * a + b * b)); } else if (e.shiftKey) raw = [0, -dy / ISO.U[1], 0]; else { const a = dx * Math.SQRT2, b = -dy * Math.sqrt(6); raw = [(a - b) / 2, 0, (-a - b) / 2]; }
    if (drag.t === 'axis') S.items.forEach(i => { if (picked.includes(i.id)) i.p = add(drag.start[i.id], raw.map(q)); }); else moveTo(raw, q, e);
    drawIso(drag.turned); drag.turned = false;
  });
  const isoUp = () => { if (!drag || !drag.start) return; const g = drag.go && drag.t !== 'pan'; drag = null; g ? commit() : drawIso(false); }; iso.addEventListener('pointerup', isoUp); iso.addEventListener('pointercancel', isoUp);
  iso.addEventListener('wheel', e => { e.preventDefault(); const r = iso.getBoundingClientRect(), mx = e.clientX - r.left - r.width / 2, my = r.height / 2 - (e.clientY - r.top), z = clamp(cam.z * Math.exp(-e.deltaY * .0015), .15, 8); cam.x += mx / cam.z - mx / z; cam.y += my / cam.z - my / z; cam.z = z; drawIso(false); }, { passive: false });
  function place(id, p) { const c = S.cards.find(c => c.id === id); if (!c) return; const y = -geom(c).box[1]; if (!p) { p = [0, y, 60]; while (S.items.some(i => Math.hypot(i.p[0] - p[0], i.p[2] - p[2]) < 30)) p = [p[0], y, p[2] + 40]; } const it = { id: uid(), card: id, own: null, p, M: cp(I3) }; S.items.push(it); picked = [it.id]; if (view === 'card' || (view === 'both' && innerWidth < 1001)) setView(innerWidth < 1001 ? 'space' : 'both'); commit(); const s = scr(it.p); if (s[0] < 60 || s[1] < 60 || s[0] > iso.clientWidth - 60 || s[1] > iso.clientHeight - 60) { fit(); drawIso(false); } }
  iso.addEventListener('dragover', e => { if (e.dataTransfer.types.includes('text/card')) e.preventDefault(); });
  iso.addEventListener('drop', e => { const id = e.dataTransfer.getData('text/card'), c = S.cards.find(c => c.id === id); if (!c) return; e.preventDefault(); const r = iso.getBoundingClientRect(), y = -geom(c).box[1], a = ((e.clientX - r.left - r.width / 2) / cam.z + cam.x) * Math.SQRT2, g = ((r.height / 2 - (e.clientY - r.top)) / cam.z + cam.y - y * ISO.U[1]) * Math.sqrt(6), q = v => Math.round(v / S.step) * S.step; place(id, [q((a - g) / 2), y, q((-a - g) / 2)]); });
  function flip(k) {
    const it = prim(); if (!it) return tell('先選取一張卡片'); if (k === 'side') return Asm.side(it) ? commit() : tell('這張卡片沒有切口');
    const pv = it.p.slice(); let ax, s; if (k === 'roll') { const i = it.M[2].map(Math.abs).indexOf(Math.max(...it.M[2].map(Math.abs))); ax = 'xyz'[i]; s = -1; } else { ax = k === 'up' || k === 'down' ? 'x' : 'y'; s = k === 'down' || k === 'right' ? 1 : -1; }
    for (const i of S.items) if (picked.includes(i.id)) { i.M = Asm.clean(i.M.map(v => Asm.rot[ax](v, s))); i.p = add(pv, Asm.rot[ax](add(i.p, pv, -1), s)); } commit();
  }
  const dup = () => { const n = S.items.filter(i => picked.includes(i.id)).map(i => ({ ...cp(i), id: uid(), p: add(i.p, [0, 0, 60]) })); S.items.push(...n); picked = n.map(i => i.id); commit(); }, del = () => { S.items = S.items.filter(i => !picked.includes(i.id)); picked = []; commit(); };
  const box = $('item');
  function drawItem() { const it = prim(); box.hidden = !it; if (!it) return; if (box.contains(document.activeElement) && document.activeElement.tagName === 'INPUT') document.activeElement.blur(); const c = itemCard(it), n = L.filter(l => l.a === it.id || l.b === it.id).length; box.innerHTML = `<h3>${esc(c.name)}${picked.length > 1 ? ` 等 ${picked.length} 張` : ''}</h3><p>${it.own ? '已脫離卡片庫' : '連動卡片庫'}，已插接 ${n} 處</p><div class="xyz">${['X', 'Y', 'Z'].map((k, i) => `<label>${k}<input class="box" type="number" data-p="${i}" step="${S.step}" value="${r1(it.p[i])}"></label>`).join('')}</div><div class="acts"><button data-i="dup">複製</button><button data-i="del">移除</button>${it.own ? '<button data-i="save">另存卡片</button><button data-i="link">恢復連動</button>' : '<button data-i="edit">編輯卡片</button><button data-i="link">脫離連動</button>'}</div>`; }
  box.addEventListener('change', e => { const i = +e.target.dataset.p, v = parseFloat(e.target.value), it = prim(); if (!it || !isFinite(v)) return; const d = v - it.p[i]; S.items.forEach(x => { if (picked.includes(x.id)) x.p[i] += d; }); commit(); });
  box.addEventListener('click', e => { const k = e.target.dataset.i, it = prim(); if (!k || !it) return; if (k === 'dup') return dup(); if (k === 'del') return del(); if (k === 'link') { if (!it.own) it.own = cp(itemCard(it)); else if (S.cards.some(c => c.id === it.card)) it.own = null; else return tell('原卡片已刪除，無法恢復連動'); return commit(true); } if (k === 'save') { const c = cp(it.own); c.id = uid(); c.name = nextName(c.name); S.cards.push(c); it.card = c.id; it.own = null; pick(c.id); commit(); return libEnd(); } pick(it.card); if (view === 'space') setView('card'); setTool('sel'); draw(); });

  /* ---------- 參數面板 ---------- */
  const P = { w: ['寬度', 10, 240], h: ['高度', 10, 240], sq: ['方圓度', 0, 100], r: ['圓角', 0, 60], skew: ['傾斜', -45, 45], taper: ['上下邊比', 0, 200], apex: ['頂點偏移', -150, 150], sides: ['邊數', 3, 16], inner: ['內凹', 0, 75], r0: ['左下圓角', 0, 60], r1: ['右下圓角', 0, 60], r2: ['右上圓角', 0, 60], r3: ['左上圓角', 0, 60], n: ['切口數', 0, 16] };
  const LIST = { circle: ['w', 'h', 'sq', 'n'], square: ['w', 'h', 'r', 'skew', 'taper', 'n'], triangle: ['w', 'h', 'r', 'apex', 'n'], polygon: ['sides', 'w', 'h', 'r', 'inner', 'n'] }; let sig = '';
  const val = (c, k) => { if (k === 'n') return c.slots.length; if (k === 'w' || k === 'h') return c.edited ? r1(Geo.size([c.rings[0]])[k === 'w' ? 0 : 1]) : c.par[k]; if (/^r\d$/.test(k)) return c.par.r4[+k[1]]; return c.par[k]; };
  function drawPanel() {
    const c = card(), keys = c.edited ? ['w', 'h'] : LIST[c.shape].flatMap(k => k === 'r' && c.par.r4 ? ['r0', 'r1', 'r2', 'r3'] : [k]), sg = [c.id, c.shape, c.edited, keys].join();
    if (sg !== sig) { sig = sg; $('params').innerHTML = `<label><span>名稱</span><input class="name" id="name" maxlength="30"></label>` + (c.edited ? `<p class="note">${c.shape === 'custom' ? '自由輪廓，用節點調整' : '已改為自由節點'}${c.par ? '<button id="back">恢復形狀參數</button>' : ''}</p>` : '') + keys.map(k => `<label><span>${P[k][0]}</span><input type="range" data-k="${k}" min="${P[k][1]}" max="${P[k][2]}"><input type="number" class="v" data-k="${k}" min="${P[k][1]}" max="${/^[wh]$/.test(k) ? 600 : P[k][2]}" step="any" aria-label="${P[k][0]}數值"></label>`).join('') + `<div class="opts"><label><input type="checkbox" id="lock">鎖定寬高比例</label>${!c.edited && c.shape === 'square' ? '<label><input type="checkbox" id="r4">四角分開</label>' : ''}</div>`; }
    const act = document.activeElement; $('params').querySelectorAll('[data-k]').forEach(e => { if (e !== act || e.type === 'range') e.value = r1(val(c, e.dataset.k)); }); if ($('name') !== act) $('name').value = c.name; $('lock').checked = c.lock; if ($('r4')) $('r4').checked = !!c.par.r4;
    $('shapes').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.s === c.shape));
    const s = slot(), i = c.slots.indexOf(s), set = (id, v) => { if ($(id) !== act || $(id).type === 'range') $(id).value = v; }; $('cutT').textContent = s ? `切口 ${i + 1}／${c.slots.length}` : `切口 ${c.slots.length} 個`; $('cutP').hidden = !s; $('cutE').hidden = !!s;
    if (s) { const [w, h] = Geo.size([c.rings[0]]); $('sD').max = Math.ceil(Math.max(w, h) * .8); set('sU', Math.round(s.u * 100)); set('sUn', Math.round(s.u * 100)); set('sD', s.depth); set('sDn', r1(s.depth)); set('sA', s.a); set('sAn', Math.round(s.a)); const held = L.some(l => [[l.a, l.sa], [l.b, l.sb]].some(([i, k]) => { const it = S.items.find(x => x.id === i); return k === s.id && it && itemCard(it) === c; })); $('sA').disabled = $('sAn').disabled = held; $('sHeld').hidden = !held; $('sL').checked = s.w == null; set('sW', r1(Geo.slotW(s))); $('sW').hidden = s.w == null; }
    c.colors.forEach((x, i) => { $('c' + i).value = x; }); set('T', S.T); set('Tn', S.T); set('line', S.line); set('linen', S.line); set('clear', S.clear); $('rule').value = S.rule; $('step').value = S.step; $('snap').setAttribute('aria-pressed', S.snap); $('undo').disabled = !hist.length; $('redo').disabled = !fut.length;
    const n = geom(c).polys.length; if (n !== 1) { $('tip').textContent = n ? `切口相交，卡片斷成 ${n} 片` : '切口把整張卡片切掉了'; $('tip').classList.add('bad'); }
  }
  $('params').addEventListener('input', e => {
    const t = e.target, k = t.dataset.k, c = card(); if (t.id === 'name') { c.name = t.value; return drawLib(); } if (!k) return; let v = parseFloat(t.value); if (!isFinite(v) || v < +t.min || v > +t.max) return; if (k === 'n' || k === 'sides') v = Math.round(v);
    if (k === 'w' || k === 'h') { const [w, h] = c.edited ? Geo.size([c.rings[0]]) : [c.par.w, c.par.h], q = v / (k === 'w' ? w : h), sx = c.lock || k === 'w' ? q : 1, sy = c.lock || k === 'h' ? q : 1; if (c.edited) { Geo.scale(c.rings, sx, sy); const m = Math.min(w * sx, h * sy) / Math.min(w, h); c.slots.forEach(s => { s.depth = Math.round(s.depth * m * 100) / 100; }); } else { Geo.setPar(c, { w: w * sx, h: h * sy }); if (c.rings.length > 1) Geo.scale(c.rings.slice(1), sx, sy); } }
    else if (k === 'n') { Geo.spread(c, v); slotId = null; } else if (/^r\d$/.test(k)) { const a = c.par.r4.slice(); a[+k[1]] = v; Geo.setPar(c, { r4: a }); } else Geo.setPar(c, { [k]: v });
    if (!c.slots.some(s => s.id === slotId)) slotId = null; node = null; live(true);
  });
  $('params').addEventListener('change', e => { const c = card(); if (e.target.id === 'lock') c.lock = e.target.checked; if (e.target.id === 'r4') Geo.setPar(c, { r4: e.target.checked ? Array(4).fill(c.par.r) : null }); if (e.target.id === 'name' && !c.name.trim()) c.name = NAME[c.shape]; if (e.target.type === 'number' || e.target.id === 'name') e.target.blur(); commit(true); });
  $('params').addEventListener('click', e => { if (e.target.id !== 'back') return; const c = card(), old = idents(c), n = c.slots.length; c.edited = false; c.rings = [Geo.make(c.shape, c.par).ring]; c.slots = []; Geo.spread(c, n); Geo.inherit(old, c); node = slotId = null; commit(true, c); });
  const idents = c => geom(c).slots.map(g => ({ id: g.id, m: g.m, w: c.slots.find(s => s.id === g.id).w }));
  $('shapes').innerHTML = Object.keys(ICON).map(k => `<button data-s="${k}" aria-label="${NAME[k]}" title="${k === 'custom' ? '徒手畫自由形' : '改成' + NAME[k]}"><svg viewBox="0 0 26 26"><path d="${ICON[k]}"/></svg></button>`).join('');
  $('shapes').onclick = e => { const k = e.target.closest('button')?.dataset.s, c = card(); if (!k) return; if (k === 'custom') { mode = 'new'; return setTool('free'); } if (k === c.shape && !c.edited) return; const [w, h] = Geo.size([c.rings[0]]), n = Geo.card(k, { colors: c.colors, par: { w: Math.round(w), h: Math.round(h) } }); Geo.inherit(idents(c), n); Object.assign(c, { shape: k, par: n.par, rings: n.rings, slots: n.slots, edited: false, lock: false }); node = slotId = null; setTool('sel'); commit(true, c); };
  $('newM').innerHTML = Object.keys(ICON).map(k => `<button data-new="${k}"><svg viewBox="0 0 26 26"><path d="${ICON[k]}"/></svg>${k === 'custom' ? '徒手畫' : NAME[k]}</button>`).join('');
  $('newM').onclick = e => { const k = e.target.closest('button')?.dataset.new; if (!k) return; shut(); if (view === 'space') setView(innerWidth < 1001 ? 'card' : 'both'); if (k === 'custom') { mode = 'new'; return setTool('free'); } const c = Geo.card(k, { name: nextName(NAME[k]), colors: COL[k] }); S.cards.push(c); pick(c.id); setTool('sel'); commit(); libEnd(); };
  const bind = (ids, fn, re) => ids.forEach(i => { const e = $(i); e.addEventListener('input', () => { const v = e.type === 'checkbox' ? e.checked : e.type === 'number' || e.type === 'range' ? parseFloat(e.value) : e.value; if (typeof v === 'number' && (!isFinite(v) || v < +e.min || v > +e.max)) return; fn(v); live(re); }); e.addEventListener('change', () => { if (e.type === 'number') e.blur(); commit(re); }); });
  const sl = fn => v => { const s = slot(); if (!s) return; const q = pairSlot(s); fn(s, v); symSlot(s, q); };
  bind(['T', 'Tn'], v => { S.T = v; }, true); bind(['clear'], v => { S.clear = v; }, true); bind(['line', 'linen'], v => { S.line = v; }); bind(['rule'], v => { S.rule = v; }); bind(['step'], v => { S.step = +v; }); [0, 1, 2].forEach(i => bind(['c' + i], v => { card().colors[i] = v; }));
  bind(['sU', 'sUn'], sl((s, v) => { s.u = Math.min(v / 100, .999); }), true); bind(['sD', 'sDn'], sl((s, v) => { s.depth = v; }), true); bind(['sA', 'sAn'], sl((s, v) => { s.a = v; }), true); bind(['sL'], sl((s, v) => { s.w = v ? null : r1(S.T + S.clear); }), true); bind(['sW'], sl((s, v) => { s.w = v; }), true);
  $('sAll').onclick = () => { const s = slot(); card().slots.forEach(x => { x.depth = s.depth; x.a = s.a; x.w = s.w; }); commit(true); }; const delSlot = () => { const c = card(), q = pairSlot(slot()); c.slots = c.slots.filter(s => s.id !== slotId && s !== q); slotId = null; commit(true); }; $('sDel').onclick = delSlot; $('sBake').onclick = () => { Geo.bake(card(), [slotId]); slotId = null; setTool('sel'); commit(true); say('已轉成節點，不再跟隨厚度，也不能插接'); };

  /* ---------- 卡片庫 ---------- */
  const thumbs = new Map(), side = k => [1, 2, 3, 4, 5, 6].map(i => `${i}px ${i}px 0 ${k}`).concat([1, 2, 3, 4, 5, 6].map(i => `${i}px ${i}px 0 1.3px #111`)).join();
  function thumb(c) { const k = JSON.stringify([c.rings, c.slots, c.colors, S.T, S.clear, S.rule, S.line]); let t = thumbs.get(k); if (!t) { t = Solid.svgDoc(Solid.vector([{ name: c.name, cols: c.colors, faces: Solid.faces(c, I3, [0, 0, 0]) }], ISO), S.line && Math.max(S.line, 1.8)); if (thumbs.size > 200) thumbs.clear(); thumbs.set(k, t); } return t; }
  function drawLib() { $('libN').textContent = S.cards.length + ' 張'; const x = $('cards').scrollLeft; $('cards').innerHTML = S.cards.map(c => { const [w, h] = Geo.size([c.rings[0]]); return `<article class="c" draggable="true" tabindex="0" data-c="${esc(c.id)}" aria-current="${c === card()}" title="拖進等角空間，或雙擊放入"><div class="tab" style="background:${c.colors[1]}"></div><div class="bd" style="box-shadow:${side(c.colors[2])}"><div class="th">${thumb(c)}</div><div class="tx"><b>${esc(c.name)}</b><span>${Math.round(w)} × ${Math.round(h)}</span><span>切口 ${c.slots.length}</span><div class="sw">${c.colors.map(k => `<i style="background:${k}"></i>`).join('')}</div></div></div><div class="act"><button data-a="put">放入</button><button data-a="dup">複製</button><button data-a="del" ${S.cards.length < 2 ? 'disabled' : ''}>刪除</button></div></article>`; }).join(''); $('cards').scrollLeft = x; }
  const libEnd = () => { $('cards').scrollLeft = 1e6; };
  $('cards').addEventListener('click', e => { const el = e.target.closest('[data-c]'); if (!el) return; const id = el.dataset.c, a = e.target.dataset.a, i = S.cards.findIndex(c => c.id === id), c = S.cards[i]; if (a === 'put') return place(id); if (a === 'dup') { const n = cp(c); n.id = uid(); n.slots.forEach(s => { s.id = uid(); }); n.name = nextName(c.name); S.cards.splice(i + 1, 0, n); pick(n.id); return commit(); } if (a === 'del') { if (S.cards.length < 2) return; S.items.forEach(t => { if (t.card === id && !t.own) t.own = cp(c); }); S.cards.splice(i, 1); if (sel === id) pick(S.cards[Math.max(0, i - 1)].id); return commit(); } if (e.detail > 1) return; if (sel === id) return; pick(id); if (tool === 'free') setTool('sel'); draw(); });
  $('cards').addEventListener('dblclick', e => { const el = e.target.closest('[data-c]'); if (el && !e.target.dataset.a) place(el.dataset.c); });
  $('cards').addEventListener('keydown', e => { if (e.target.dataset.c && e.key === 'Enter') { const id = e.target.dataset.c; pick(id); draw(); $('cards').querySelector(`[data-c="${id}"]`)?.focus(); } });
  $('cards').addEventListener('dragstart', e => { const el = e.target.closest('[data-c]'); if (el) { e.dataTransfer.setData('text/card', el.dataset.c); e.dataTransfer.effectAllowed = 'copy'; } });
  $('cards').addEventListener('wheel', e => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) $('cards').scrollLeft += e.deltaY; }, { passive: true });

  /* ---------- 繪製 ---------- */
  function draw() { drawEd(); drawPv(); drawPanel(); drawLib(); drawIso(); drawItem(); }
  let raf = 0, reL = false; function live(re) { reL = reL || re; if (!raf) raf = requestAnimationFrame(() => { raf = 0; sync(); if (reL) Asm.relink(S.items, L, D); reL = false; drawEd(); drawPv(); drawPanel(); drawIso(); }); }
  function setView(v) { view = v; $('app').dataset.view = v; document.querySelectorAll('[data-ex]').forEach(b => { b.classList.toggle('on', b.dataset.ex === v); b.setAttribute('aria-pressed', b.dataset.ex === v); b.title = b.dataset.ex === v ? '恢復並列' : '放大'; }); }
  document.querySelectorAll('[data-ex]').forEach(b => { b.onclick = () => { const v = b.dataset.ex; setView(innerWidth < 1001 ? (v === 'card' ? 'space' : 'card') : view === v ? 'both' : v); draw(); }; });
  document.querySelectorAll('[data-t]').forEach(b => { b.onclick = () => setTool(b.dataset.t); }); $('smooth').onclick = smooth; $('sym').onclick = () => setSym(!sym.on); $('undo').onclick = () => travel(hist, fut); $('redo').onclick = () => travel(fut, hist); $('fit').onclick = () => { fit(); drawIso(false); };
  const setMate = v => { mateOn = v; mateA = null; $('mate').setAttribute('aria-pressed', v); drawOver(); }; $('mate').onclick = () => setMate(!mateOn); $('snap').onclick = () => { S.snap = !S.snap; commit(); }; $('flip').onclick = e => { const f = e.target.closest('[data-f]')?.dataset.f; if (f) flip(f); };
  const shut = () => document.querySelectorAll('.menu').forEach(m => { m.hidden = true; m.previousElementSibling.setAttribute('aria-expanded', false); }); document.querySelectorAll('.pop').forEach(p => { const [b, m] = p.children; b.onclick = () => { const h = m.hidden; shut(); m.hidden = !h; b.setAttribute('aria-expanded', h); }; }); document.addEventListener('pointerdown', e => { if (!e.target.closest('.pop')) shut(); });
  document.addEventListener('keydown', e => {
    const t = e.target; if ($('dlg').open || (/INPUT|SELECT|TEXTAREA/.test(t.tagName) && !/range|checkbox|color/.test(t.type))) return; const k = e.key.toLowerCase(), m = e.ctrlKey || e.metaKey; if (m && k === 'z') { e.preventDefault(); return e.shiftKey ? travel(fut, hist) : travel(hist, fut); } if (m && k === 'y') { e.preventDefault(); return travel(fut, hist); }
    const inI = iso.contains(t); if (inI && m && k === 'd' && picked.length) { e.preventDefault(); return dup(); } if (inI && m && k === 'a') { e.preventDefault(); picked = S.items.map(i => i.id); return draw(); } if (m || e.altKey) return;
    if (k === 'escape') { shut(); if (mateOn) return setMate(false); if (tool !== 'sel') return setTool('sel'); picked = []; node = slotId = null; return draw(); }
    if (inI) { const f = { arrowup: 'up', arrowdown: 'down', arrowleft: 'left', arrowright: 'right', q: 'roll', r: 'side' }[k]; if (f) { e.preventDefault(); return flip(f); } if ((k === 'delete' || k === 'backspace') && picked.length) return del(); } if (k === 'm') return setMate(!mateOn); if (k === 'f') { fit(); return drawIso(false); }
    if (t.type === 'range') return; if ((k === 'delete' || k === 'backspace') && !inI) return node ? delNode() : slotId ? delSlot() : undefined; const d = { arrowup: [0, 1], arrowdown: [0, -1], arrowleft: [-1, 0], arrowright: [1, 0] }[k]; if (t === ed && node && d) { e.preventDefault(); const c = card(), p = c.rings[node.c][node.k]; const q = pairNode(p); p.x += d[0]; p.y += d[1]; symNode(p, q); free(c); return commit(true); } if (k === 's') return smooth(); if (k === 'x') return setSym(!sym.on); const q = { v: 'sel', a: 'add', k: 'cut', p: 'free' }[k]; if (q) setTool(q);
  });

  /* ---------- 檔案 ---------- */
  const dlg = h => { $('dlgB').innerHTML = h; if (!$('dlg').open) $('dlg').showModal(); }; $('dlgO').onclick = () => $('dlg').close();
  function down(name, data, type) { const u = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type })), a = document.createElement('a'); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); }
  const fn = s => s.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'card', X = {
    json: () => JSON.stringify(S), isoSvg: () => Solid.svgDoc(Solid.vector(S.items.map(i => { const c = itemCard(i); return { name: c.name, cols: c.colors, faces: Solid.faces(c, i.M, i.p) }; }), ISO), S.line),
    flatSvg: () => { const c = card(), b = geom(c).box, p = S.line / 2 + .5; return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${r1(b[0] - p)} ${r1(-b[3] - p)} ${r1(b[2] - b[0] + 2 * p)} ${r1(b[3] - b[1] + 2 * p)}" width="${r1(b[2] - b[0] + 2 * p)}" height="${r1(b[3] - b[1] + 2 * p)}"><path fill="${c.colors[1]}" fill-rule="evenodd"${S.line ? ` stroke="#111" stroke-width="${S.line}" stroke-linejoin="round"` : ''} d="${Geo.flatPath(c)}"/></svg>`; },
    viewSvg: () => { const q = pG.quaternion.clone().invert(), v = (x, y, z) => new THREE.Vector3(x, y, z).applyQuaternion(q).toArray(), c = card(); return Solid.svgDoc(Solid.vector([{ name: c.name, cols: c.colors, faces: Solid.faces(c, I3, [0, 0, 0]) }], { R: v(1, 0, 0), U: v(0, 1, 0), V: v(0, 0, 1) }), S.line); },
    isoPng: () => new Promise((ok, no) => { // 由向量結果轉成點陣，邊緣才乾淨
      let v = X.isoSvg(); if (!S.line) v = v.replace(/fill="(#\w+)"/g, 'fill="$1" stroke="$1" stroke-width=".2"');
      const [w, h] = v.match(/ width="([\d.]+)" height="([\d.]+)"/).slice(1).map(Number), k = Math.min(3200 / Math.max(w, h), 16), W = Math.round(w * k), H = Math.round(h * k), im = new Image(), u = URL.createObjectURL(new Blob([v.replace(/ width="[\d.]+" height="[\d.]+"/, ` width="${W}" height="${H}"`)], { type: 'image/svg+xml' }));
      im.onload = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; c.getContext('2d').drawImage(im, 0, 0, W, H); URL.revokeObjectURL(u); c.toBlob(b => b ? ok(b) : no(new Error('png')), 'image/png'); }; im.onerror = no; im.src = u;
    })
  };
  document.querySelectorAll('[data-x]').forEach(b => { b.onclick = async () => { shut(); const k = b.dataset.x, c = fn(card().name); if (k.startsWith('iso') && !S.items.length) return tell('空間裡還沒有卡片'); let data; try { data = await X[k](); } catch (e) { return tell('輸出失敗，請改用 SVG'); } down({ json: 'slotted-cards.json', isoSvg: 'assembly.svg', isoPng: 'assembly.png', flatSvg: c + '-flat.svg', viewSvg: c + '-3d.svg' }[k], data, k === 'json' ? 'application/json' : 'image/svg+xml'); }; });
  async function take(files) {
    const msg = []; let added = 0; for (const f of files) { try { const t = await f.text(); if (/\.json$/i.test(f.name)) { let o = null; try { o = JSON.parse(t); } catch (e) { /* 下方回報 */ } if (!valid(o)) throw new Error('不是 Slotted Cards 專案檔'); load(o); setTool('sel'); commit(); continue; }
      const r = ImportSVG.read(t), base = f.name.replace(/\.svg$/i, '').slice(0, 24); r.shapes.forEach((s, i) => { const c = Geo.card('custom', { name: nextName(r.shapes.length > 1 ? `${base} ${i + 1}` : base), colors: s.color ? tones(s.color) : COL.custom, rings: s.rings }); S.cards.push(c); if (!i) pick(c.id); added++; }); const n = []; if (r.opened) n.push(`${r.opened} 個沒有封閉的線已自動接起來，請檢查輪廓`); if (r.lines) n.push(`${r.lines} 個只有筆畫的圖形，以線條中心路徑當輪廓`); if (r.skipped.length) n.push('略過：' + r.skipped.join('、')); if (n.length) msg.push([f.name, n]); } catch (e) { msg.push([f.name, [e.message]]); } }
    if (added) { setTool('sel'); if (view === 'space') setView(innerWidth < 1001 ? 'card' : 'both'); commit(); libEnd(); say(`已匯入 ${added} 張，用刀點輪廓加切口`); } if (msg.length) dlg('<h3>匯入結果</h3>' + msg.map(([f, n]) => `<p><strong>${esc(f)}</strong><br>${n.map(esc).join('<br>')}</p>`).join(''));
  }
  $('imp').onclick = () => $('svgF').click(); $('open').onclick = () => { shut(); $('jsonF').click(); }; for (const i of ['svgF', 'jsonF']) $(i).onchange = e => { const f = [...e.target.files]; e.target.value = ''; take(f); };
  let dn = 0; const isF = e => e.dataTransfer?.types.includes('Files'); addEventListener('dragenter', e => { if (isF(e)) { dn++; $('drop').hidden = false; } }); addEventListener('dragleave', e => { if (isF(e) && --dn <= 0) { dn = 0; $('drop').hidden = true; } }); addEventListener('dragover', e => { if (isF(e)) e.preventDefault(); }); addEventListener('drop', e => { if (!isF(e)) return; e.preventDefault(); dn = 0; $('drop').hidden = true; take([...e.dataTransfer.files]); });
  $('reset').onclick = () => { shut(); sample(); picked = []; node = slotId = null; auto = true; setTool('sel'); commit(); };
  $('help').onclick = () => { shut(); dlg('<h3>操作說明</h3><table>' + [['刀 K', '點輪廓或節點，切到預設長度。旁邊的參數可再調整'], ['徒手畫 P', '按住拖曳，放開封閉。可選畫新卡片或挖孔洞'], ['平滑 S', '整理線條並保留尖角'], ['對稱 X', '調整節點、控制桿或切口時，另一側同步。也可以把一半鏡射到另一半'], ['選取 V', '拖曳節點、控制桿、切口。Alt 不對齊整數'], ['放入空間', '從卡片庫拖入，或雙擊卡片'], ['移動', '拖曳沿地面移動，Shift 升降，X／Y／Z 把手沿單軸'], ['多選', '⌘ 或 Ctrl 點選。⌘A 全選，⌘D 複製'], ['翻轉', '左下箭頭或方向鍵，Q 平面內轉 90°'], ['換邊 R', '轉到下一個切口對齊軸線'], ['點槽插接 M', '依序點兩個切口，自動轉向對位'], ['畫面', '拖曳空白處平移，滾輪縮放，F 全部入鏡'], ['復原', '⌘Z，重做 ⇧⌘Z']].map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('') + '</table>'); };

  let o = null; try { o = JSON.parse(localStorage.getItem(KEY)); } catch (e) { /* 首次使用 */ } if (valid(o)) load(o); else sample(); last = JSON.stringify(S); check(); setTool('sel'); setView('both'); draw();
  let rt = 0; const ro = new ResizeObserver(() => { cancelAnimationFrame(rt); rt = requestAnimationFrame(() => { drawEd(); drawPv(false); drawIso(false); }); }); [iso, ed, $('pv')].forEach(e => ro.observe(e)); document.fonts?.ready.then(() => drawOver());
  window.slotted = { get state() { return S; }, get clashes() { return nHit; }, get links() { return L.length; }, X, scr };
})();
