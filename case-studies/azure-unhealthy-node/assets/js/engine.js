/* Artifact Archives — replay engine
 * Generic: everything incident-specific comes from a case file in /cases.
 */
(function () {
  'use strict';

  var AA = window.ArtifactArchives = window.ArtifactArchives || { cases: [] };
  AA.registerCase = function (c) { AA.cases.push(c); };

  var NS = 'http://www.w3.org/2000/svg';
  var STATUS = {
    idle: { glyph: '•', cls: 'st-idle' },
    ok: { glyph: '✓', cls: 'st-ok' },
    active: { glyph: '▸', cls: 'st-active' },
    checking: { glyph: '?', cls: 'st-check' },
    warn: { glyph: '!', cls: 'st-warn' },
    restarting: { glyph: '↻', cls: 'st-warn' },
    down: { glyph: '×', cls: 'st-down' }
  };

  /* ---------------- helpers ---------------- */
  function $(id) { return document.getElementById(id); }
  function el(tag, attrs, parent) {
    var n = document.createElementNS(NS, tag);
    if (attrs) for (var k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  }
  function h(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function merge(target, src) {
    for (var k in src) {
      if (src[k] && typeof src[k] === 'object' && !Array.isArray(src[k])) {
        if (!target[k] || typeof target[k] !== 'object') target[k] = {};
        merge(target[k], src[k]);
      } else target[k] = clone(src[k]);
    }
    return target;
  }
  function ease(t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }

  /* ---------------- cancellable run tokens ---------------- */
  var CANCELLED = { cancelled: true };
  function Token() { this.dead = false; this.timers = []; this.frames = []; this.rejects = []; }
  Token.prototype.cancel = function () {
    this.dead = true;
    this.timers.forEach(clearTimeout);
    this.frames.forEach(cancelAnimationFrame);
    this.rejects.forEach(function (r) { r(CANCELLED); });
    this.rejects = [];
  };
  Token.prototype.sleep = function (ms) {
    var self = this;
    return new Promise(function (res, rej) {
      if (self.dead) return rej(CANCELLED);
      self.rejects.push(rej);
      self.timers.push(setTimeout(res, ms));
    });
  };
  Token.prototype.frame = function (fn) { if (!this.dead) this.frames.push(requestAnimationFrame(fn)); };

  /* ---------------- app ---------------- */
  var C, map, svg, layers = {}, nodeEls = {}, edgeEls = {}, tileEls = [], tiles = [];
  var states = [], current = -1, active = null, reduced = false;
  var chapterIndex = {};
  var viewNow = null, viewRAF = null;

  function init() {
    if (!AA.cases.length) return;
    var want = new URLSearchParams(location.search).get('case');
    C = AA.cases.filter(function (c) { return c.id === want; })[0] || AA.cases[0];
    map = C.map;

    var mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    reduced = mq.matches;
    document.documentElement.classList.toggle('reduced', reduced);
    if (mq.addEventListener) mq.addEventListener('change', function (e) { setReduced(e.matches); });

    C.chapters.forEach(function (ch, i) { chapterIndex[ch.id] = i; });
    buildTiles();
    buildStates();
    renderHeader();
    renderChapters();
    buildMap();
    renderRetro();
    bindControls();
    reset();
    if (document.fonts && document.fonts.ready) { document.fonts.ready.then(function () { refitAll(); }); }
    window.addEventListener('resize', function () { setView(fitBox(stateAt(current)), false); });
  }

  function setReduced(v) {
    reduced = v;
    document.documentElement.classList.toggle('reduced', v);
    if (current >= 0) { drawStaticTrace(current); }
  }

  /* ---------- tiles (VMs) ---------- */
  function buildTiles() {
    var t = map.tiles, list = [];
    ['affected', 'others'].forEach(function (g) {
      var spec = t[g];
      for (var i = 0; i < spec.count; i++) {
        var n = spec.names[i % spec.names.length];
        var num = ('0' + (i + 1)).slice(-2);
        list.push({ group: g, gi: i, name: spec.prefix + n + '-' + num, rg: spec.rg });
      }
    });
    // deterministic interleave for the "scattered" first view
    var seed = 7;
    function rnd() { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; }
    var order = list.map(function (_, i) { return i; });
    for (var i = order.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)); var tmp = order[i]; order[i] = order[j]; order[j] = tmp; }
    order.forEach(function (idx, pos) { list[idx].scatterPos = pos; });
    tiles = list;
  }
  function setIndices(name) {
    var s = map.tileSets[name];
    if (!s) return [];
    var out = [];
    tiles.forEach(function (t, i) {
      if (t.group !== s.group) return;
      if (s.from != null && (t.gi < s.from || t.gi > s.to)) return;
      out.push(i);
    });
    return out;
  }
  function tilePos(i, layout) {
    var t = tiles[i], L = map.tiles;
    if (layout === 'grouped') {
      var g = L.grouped[t.group];
      return { x: g.x + (t.gi % g.cols) * g.px, y: g.y + Math.floor(t.gi / g.cols) * g.py };
    }
    var s = L.scatter;
    return { x: s.x + (t.scatterPos % s.cols) * s.px, y: s.y + Math.floor(t.scatterPos / s.cols) * s.py };
  }

  /* ---------- states ---------- */
  function buildStates() {
    var s0 = clone(C.initialState);
    s0.tiles = tiles.map(function () { return 'online'; });
    var arr = [s0];
    C.events.forEach(function (ev) {
      var s = clone(arr[arr.length - 1]);
      var fx = ev.effects || {};
      Object.keys(fx).forEach(function (k) {
        if (k === 'tiles') {
          fx.tiles.forEach(function (op) { setIndices(op.set).forEach(function (i) { s.tiles[i] = op.status; }); });
        } else if (k === 'nodes') merge(s.nodes, fx.nodes);
        else s[k] = clone(fx[k]);
      });
      arr.push(s);
    });
    states = arr; // states[i+1] is the state after event i; states[0] is initial
  }
  function stateAt(i) { return states[i + 1]; }

  /* ---------- header, chapters, table ---------- */
  function renderHeader() {
    $('case-title').textContent = C.title;
    $('case-summary').textContent = C.summary;
    $('disclaimer').textContent = C.disclaimer;
    var dl = $('case-meta');
    (C.meta || []).forEach(function (m) { dl.appendChild(h('dt', null, m[0])); dl.appendChild(h('dd', null, m[1])); });
  }

  function renderChapters() {
    var ol = $('chapter-list');
    C.chapters.forEach(function (ch) {
      var li = h('li', 'ch-item'); li.dataset.chapter = ch.id;
      var b = h('button', 'chapter');
      b.type = 'button';
      b.dataset.chapter = ch.id;
      b.setAttribute('aria-expanded', 'false');
      b.appendChild(h('span', 'ch-num', String(ch.n)));
      var txt = h('span', 'ch-text');
      txt.appendChild(h('span', 'ch-title', ch.title));
      txt.appendChild(h('span', 'ch-blurb', ch.blurb));
      b.appendChild(txt);
      b.appendChild(h('span', 'ch-caret'));
      b.addEventListener('click', function () { playChapter(ch.id); });
      li.appendChild(b);
      var steps = h('ol', 'ch-steps');
      C.events.forEach(function (ev, i) {
        if (ev.chapter !== ch.id) return;
        var sli = h('li');
        var sb = h('button', 'step'); sb.type = 'button'; sb.dataset.index = i;
        sb.setAttribute('aria-label', 'Event ' + (i + 1) + ': ' + ev.title);
        sb.appendChild(h('span', 'st-n', String(i + 1)));
        sb.appendChild(h('span', 'st-t', ev.title));
        sb.appendChild(h('span', 'st-time', ev.time));
        sb.addEventListener('click', function () { showMap(); goTo(i, {}); });
        sli.appendChild(sb); steps.appendChild(sli);
      });
      li.appendChild(steps);
      ol.appendChild(li);
    });
  }

  /* ---------- map ---------- */
  function buildMap() {
    svg = $('map');
    var vb = map.viewBox;
    svg.setAttribute('viewBox', vb.join(' '));
    var defs = el('defs', null, svg);
    [['arrow-hot', 'hot'], ['arrow-cool', 'cool'], ['arrow-base', 'base']].forEach(function (a) {
      var m = el('marker', { id: a[0], viewBox: '0 0 10 10', refX: '8.5', refY: '5', markerWidth: '7', markerHeight: '7', orient: 'auto-start-reverse', markerUnits: 'userSpaceOnUse' }, defs);
      el('path', { d: 'M0,0 L10,5 L0,10 z', 'class': 'arrowhead ' + a[1] }, m);
    });
    var grid = el('pattern', { id: 'grid', width: '20', height: '20', patternUnits: 'userSpaceOnUse' }, defs);
    el('path', { d: 'M20 0H0V20', 'class': 'gridline' }, grid);
    var grid2 = el('pattern', { id: 'grid-lg', width: '100', height: '100', patternUnits: 'userSpaceOnUse' }, defs);
    el('rect', { width: '100', height: '100', fill: 'url(#grid)' }, grid2);
    el('path', { d: 'M100 0H0V100', 'class': 'gridline lg' }, grid2);
    var hatch = el('pattern', { id: 'hatch', width: '6', height: '6', patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, defs);
    el('line', { x1: '0', y1: '0', x2: '0', y2: '6', 'class': 'hatchline' }, hatch);

    el('rect', { x: vb[0], y: vb[1], width: vb[2], height: vb[3], fill: 'url(#grid-lg)', 'class': 'grid-bg' }, svg);

    ['zones', 'edges', 'trace', 'tiles', 'nodes', 'markers', 'banner'].forEach(function (k) { layers[k] = el('g', { 'class': 'layer-' + k }, svg); });

    // logical boxes
    var T = map.tiles;
    layers.rg = zoneBox(T.rgBox, 'rg');
    layers.others = zoneBox(T.othersBox, 'others');

    // placeholder hints
    layers.hints = (map.hints || []).map(function (hs) {
      var g = el('g', { 'class': 'hint' }, layers.zones);
      el('rect', { x: hs.x, y: hs.y, width: hs.w, height: hs.h, rx: '14', 'class': 'hint-rect' }, g);
      var t = el('text', { x: hs.x + hs.w / 2, y: hs.y + hs.h / 2 - 2, 'text-anchor': 'middle', 'class': 'hint-label' }, g); t.textContent = hs.label;
      var u = el('text', { x: hs.x + hs.w / 2, y: hs.y + hs.h / 2 + 18, 'text-anchor': 'middle', 'class': 'hint-sub' }, g); u.textContent = hs.sub;
      return { g: g, def: hs };
    });

    // edges
    map.edges.forEach(function (e) {
      var g = el('g', { 'class': 'edge', 'data-edge': e.id }, layers.edges);
      var p = el('path', { 'class': 'edge-path', 'marker-end': 'url(#arrow-base)' }, g);
      edgeEls[e.id] = { g: g, path: p, def: e };
    });

    // tiles
    tiles.forEach(function (t, i) {
      var g = el('g', { 'class': 'tile', 'data-i': i }, layers.tiles);
      var inner = el('g', { 'class': 'tile-inner' }, g);
      inner.innerHTML = window.ArtifactArchivesIcons.vm();
      var x = el('text', { 'class': 'tile-x', x: '0', y: '3', 'text-anchor': 'middle', 'aria-hidden': 'true' }, inner);
      x.textContent = '×';
      var title = el('title', null, g); title.textContent = t.name + ' · ' + t.rg;
      tileEls.push(g);
    });

    // nodes
    map.nodes.forEach(function (n) { nodeEls[n.id] = buildNode(n); });

    // banner
    var b = el('g', { 'class': 'banner-g', transform: 'translate(500,186)' }, layers.banner);
    el('rect', { x: '-150', y: '-20', width: '300', height: '40', rx: '20', 'class': 'banner-rect' }, b);
    var bt = el('text', { 'class': 'banner-text', 'text-anchor': 'middle', y: '6' }, b);
    layers.bannerG = b; layers.bannerText = bt;
  }

  function zoneBox(spec, cls) {
    var g = el('g', { 'class': 'zone zone-' + cls }, layers.zones);
    el('rect', { x: spec.x, y: spec.y, width: spec.w, height: spec.h, rx: '14', 'class': 'zone-rect' }, g);
    var t = el('text', { x: spec.x + 16, y: spec.y + 24, 'class': 'zone-label' }, g); t.textContent = spec.label;
    var s = el('text', { x: spec.x + spec.w - 14, y: spec.y + 24, 'class': 'zone-sub', 'text-anchor': 'end' }, g); s.textContent = spec.sub;
    return g;
  }

  function buildNode(n) {
    var g = el('g', { 'class': 'node node-' + n.id + (n.kind ? ' kind-' + n.kind : ''), transform: 'translate(' + n.x + ',' + n.y + ')', tabindex: '0', role: 'button', 'data-node': n.id }, layers.nodes);
    var t = el('title', null, g); t.textContent = n.label;
    el('rect', { x: '3', y: '5', width: n.w, height: n.h, rx: '10', 'class': 'node-shadow' }, g);
    el('rect', { width: n.w, height: n.h, rx: '10', 'class': 'node-card' }, g);
    var itsm = n.kind === 'itsm';
    var tx = itsm ? 62 : (n.w >= 220 ? 74 : 64);     // text column, clear of the icon
    var ic = el('g', { 'class': 'node-icon', transform: itsm ? 'translate(31,44) scale(0.86)' : 'translate(30,26) scale(0.66)' }, g);
    ic.innerHTML = window.ArtifactArchivesIcons[n.icon]();
    var lbl = el('text', { x: tx, y: itsm ? 32 : 26, 'class': 'node-label' }, g); lbl.textContent = n.label;
    var sub = el('text', { x: tx, y: itsm ? 50 : 43, 'class': 'node-sub' }, g); sub.textContent = n.sub;
    // the badge sits on its own line, so long words cannot run past the card
    var bx = itsm ? 62 : 12;
    var badge = el('g', { 'class': 'badge', transform: 'translate(' + bx + ',' + (itsm ? 60 : n.h - 30) + ')' }, g);
    var br = el('rect', { height: '20', rx: '10', 'class': 'badge-rect' }, badge);
    var bt = el('text', { x: '9', y: '14', 'class': 'badge-text' }, badge);
    var refs = { g: g, def: n, badgeRect: br, badgeText: bt, badgeMax: n.w - bx - 10 };
    fitText(lbl, n.w - tx - 10);
    fitText(sub, n.w - tx - 10);
    if (itsm) {
      var cnt = el('text', { x: n.w - 12, y: '36', 'class': 'count', 'text-anchor': 'end' }, g);
      var cl = el('text', { x: n.w - 12, y: '52', 'class': 'count-label', 'text-anchor': 'end' }, g); cl.textContent = 'open';
      refs.count = cnt;
      refs.countNote = el('text', { x: n.w - 12, y: '86', 'class': 'count-note', 'text-anchor': 'end' }, g);
      el('line', { x1: '12', x2: n.w - 12, y1: '92', y2: '92', 'class': 'feed-rule' }, g);
      refs.feed = [0, 1, 2].map(function (k) { return el('text', { x: '12', y: String(108 + k * 14), 'class': 'feed' }, g); });
    }
    g.addEventListener('click', function () { nodeClick(n.id); });
    g.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); nodeClick(n.id); } });
    return refs;
  }

  // Measure the drawn text; squeeze it only if it would overflow its box.
  function textWidth(t) {
    try { return t.getComputedTextLength(); } catch (e) { return (t.textContent || '').length * 6.6; }
  }
  function fitText(t, max) {
    t.removeAttribute('textLength');
    if (!t.textContent) return 0;
    var w = textWidth(t);
    if (w > max) { t.setAttribute('textLength', String(Math.max(10, max))); t.setAttribute('lengthAdjust', 'spacingAndGlyphs'); return max; }
    return w;
  }
  function fitBadge(r) {
    var avail = r.badgeMax - 18;
    var w = fitText(r.badgeText, avail);
    r.badgeRect.setAttribute('width', String(Math.max(44, Math.min(r.badgeMax, w + 18))));
  }
  function refitAll() {
    Object.keys(nodeEls).forEach(function (id) { fitBadge(nodeEls[id]); });
  }

  /* ---------- geometry ---------- */
  function rectOf(id, s) {
    if (id === 'vms') {
      var layout = s ? s.layout : 'scatter';
      if (layout === 'grouped') { var r = map.tiles.rgBox; return { x: r.x, y: r.y, w: r.w, h: r.h }; }
      var xs = [], ys = [];
      tiles.forEach(function (t, i) { if (t.group === 'affected') { var p = tilePos(i, layout); xs.push(p.x); ys.push(p.y); } });
      var x0 = Math.min.apply(null, xs) - 14, y0 = Math.min.apply(null, ys) - 14;
      return { x: x0, y: y0, w: Math.max.apply(null, xs) + 14 - x0, h: Math.max.apply(null, ys) + 14 - y0 };
    }
    var n = nodeEls[id].def;
    return { x: n.x, y: n.y, w: n.w, h: n.h };
  }
  function edgeD(e, s) {
    var A = rectOf(e.from, s), B = rectOf(e.to, s);
    var ac = { x: A.x + A.w / 2, y: A.y + A.h / 2 }, bc = { x: B.x + B.w / 2, y: B.y + B.h / 2 };
    var p, q;
    if (e.route === 'over') {
      p = { x: ac.x, y: A.y }; q = { x: bc.x, y: B.y };
      var top = Math.min(p.y, q.y) - (e.lift || 40);
      return 'M' + p.x + ',' + p.y + ' C' + p.x + ',' + top + ' ' + q.x + ',' + top + ' ' + q.x + ',' + (q.y - 2);
    }
    if (e.route === 'custom') {
      p = sidePoint(A, e.fromSide); q = sidePoint(B, e.toSide);
      return 'M' + p.x + ',' + p.y + ' C' + e.c1[0] + ',' + e.c1[1] + ' ' + e.c2[0] + ',' + e.c2[1] + ' ' + q.x + ',' + q.y;
    }
    var dx = bc.x - ac.x, dy = bc.y - ac.y;
    if (Math.abs(dy) > Math.abs(dx) * 0.45) {
      p = { x: ac.x + (e.from === 'vms' ? -A.w * 0.25 : 0), y: dy > 0 ? A.y + A.h : A.y };
      q = { x: bc.x, y: dy > 0 ? B.y : B.y + B.h };
      var my = (p.y + q.y) / 2;
      return 'M' + p.x + ',' + p.y + ' C' + p.x + ',' + my + ' ' + q.x + ',' + my + ' ' + q.x + ',' + q.y;
    }
    p = { x: dx > 0 ? A.x + A.w : A.x, y: ac.y }; q = { x: dx > 0 ? B.x : B.x + B.w, y: bc.y };
    var mx = (p.x + q.x) / 2;
    return 'M' + p.x + ',' + p.y + ' C' + mx + ',' + p.y + ' ' + mx + ',' + q.y + ' ' + q.x + ',' + q.y;
  }
  function sidePoint(r, side) {
    if (side === 'top') return { x: r.x + r.w / 2, y: r.y };
    if (side === 'bottom') return { x: r.x + r.w / 2, y: r.y + r.h };
    if (side === 'left') return { x: r.x, y: r.y + r.h / 2 };
    return { x: r.x + r.w, y: r.y + r.h / 2 };
  }
  function nodeAnchor(id, toward) {
    var r = rectOf(id, stateAt(current));
    var c = { x: r.x + r.w / 2, y: r.y + r.h / 2 };
    if (!toward) return c;
    if (Math.abs(toward.y - c.y) > Math.abs(toward.x - c.x) * 0.45) return { x: c.x, y: toward.y < c.y ? r.y : r.y + r.h };
    return { x: toward.x < c.x ? r.x : r.x + r.w, y: c.y };
  }

  /* ---------- render a state ---------- */
  function render(s, animate) {
    if (!animate || reduced) {
      svg.classList.add('no-anim');
    }
    // nodes
    Object.keys(nodeEls).forEach(function (id) {
      var ns = s.nodes[id] || { visible: true, status: 'idle' }, r = nodeEls[id];
      r.g.classList.toggle('is-hidden', !ns.visible);
      r.g.setAttribute('aria-hidden', ns.visible ? 'false' : 'true');
      r.g.setAttribute('tabindex', ns.visible ? '0' : '-1');
      var st = STATUS[ns.status] || STATUS.idle;
      r.g.setAttribute('data-status', ns.status);
      r.badgeText.textContent = st.glyph + ' ' + (ns.note || ns.status);
      fitBadge(r);
      r.g.setAttribute('aria-label', r.def.label + ', status: ' + (ns.note || ns.status));
      if (r.count) {
        r.count.textContent = s.ticketLabel;
        r.countNote.textContent = s.ticketNote || '';
        r.feed.forEach(function (f, k) { f.textContent = (s.feed && s.feed[k]) || ''; });
      }
    });
    // tiles
    tileEls.forEach(function (g, i) {
      var p = tilePos(i, s.layout);
      g.style.transform = 'translate(' + p.x + 'px,' + p.y + 'px)';
      g.setAttribute('data-status', s.tiles[i]);
    });
    layers.hints.forEach(function (H) { var n = s.nodes[H.def.hideWhen]; H.g.classList.toggle('is-hidden', !!(n && n.visible)); });
    layers.rg.classList.toggle('is-hidden', !s.rgVisible);
    layers.others.classList.toggle('is-hidden', !s.rgVisible);
    // edges
    Object.keys(edgeEls).forEach(function (id) {
      var E = edgeEls[id], e = E.def;
      var vis = endpointVisible(e.from, s) && endpointVisible(e.to, s);
      if (vis && e.showIf) Object.keys(e.showIf).forEach(function (k) { if (s[k] !== e.showIf[k]) vis = false; });
      E.g.classList.toggle('is-hidden', !vis);
      E.path.setAttribute('d', edgeD(e, s));
    });
    // banner
    layers.bannerG.classList.toggle('is-hidden', !s.banner);
    layers.bannerText.textContent = s.banner || '';
    setView(fitBox(s), animate);
    if (!animate || reduced) {
      void svg.getBoundingClientRect();
      requestAnimationFrame(function () { svg.classList.remove('no-anim'); });
    }
  }
  /* ---------- view box: fit what is actually on the map ---------- */
  function fitBox(s) {
    if (!fitEnabled()) return map.viewBox.slice();
    var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, got = false;
    function add(x, y, w, h) {
      if (!isFinite(x) || !isFinite(y)) return;
      got = true;
      if (x < x0) x0 = x; if (y < y0) y0 = y;
      if (x + w > x1) x1 = x + w; if (y + h > y1) y1 = y + h;
    }
    map.nodes.forEach(function (n) { var ns = s.nodes[n.id]; if (ns && ns.visible) add(n.x - 3, n.y - 3, n.w + 9, n.h + 11); });
    if (s.rgVisible) { [map.tiles.rgBox, map.tiles.othersBox].forEach(function (r) { add(r.x, r.y, r.w, r.h); }); }
    tiles.forEach(function (t, i) { var p = tilePos(i, s.layout); add(p.x - 16, p.y - 16, 32, 32); });
    (map.hints || []).forEach(function (H) { var n = s.nodes[H.hideWhen]; if (!(n && n.visible)) add(H.x, H.y, H.w, H.h); });
    if (s.banner) add(350, 166, 300, 40);
    Object.keys(edgeEls).forEach(function (id) {
      var E = edgeEls[id];
      if (E.g.classList.contains('is-hidden')) return;
      try { var bb = E.path.getBBox(); add(bb.x, bb.y, bb.width, bb.height); } catch (e) { /* not rendered */ }
    });
    if (!got) return map.viewBox.slice();
    var pad = 16;
    x0 -= pad; y0 -= pad; x1 += pad; y1 += pad;
    var minW = 760;                       // never zoom in past a readable scale
    if (x1 - x0 < minW) { var cx = (x0 + x1) / 2; x0 = cx - minW / 2; x1 = cx + minW / 2; }
    return [x0, y0, x1 - x0, y1 - y0];
  }
  function fitEnabled() { return !window.matchMedia('(max-width: 820px)').matches; }
  function applyView(b) {
    svg.setAttribute('viewBox', b.map(function (v) { return Math.round(v * 10) / 10; }).join(' '));
  }
  function setView(box, animate) {
    if (viewRAF) { cancelAnimationFrame(viewRAF); viewRAF = null; }
    if (!viewNow || !animate || reduced) { viewNow = box; applyView(box); return; }
    var same = viewNow.every(function (v, i) { return Math.abs(v - box[i]) < 6; });
    if (same) return;
    var from = viewNow.slice(), t0 = performance.now(), dur = 450;
    viewRAF = requestAnimationFrame(function step(t) {
      var k = Math.min(1, (t - t0) / dur);
      var e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      applyView(from.map(function (v, i) { return v + (box[i] - v) * e; }));
      if (k < 1) { viewRAF = requestAnimationFrame(step); } else { viewNow = box; viewRAF = null; }
    });
  }

  function endpointVisible(id, s) { return id === 'vms' ? true : !!(s.nodes[id] && s.nodes[id].visible); }

  /* ---------- motion ---------- */
  function clearTrace() {
    layers.trace.textContent = '';
    layers.markers.textContent = '';
    Object.keys(edgeEls).forEach(function (id) { edgeEls[id].g.classList.remove('hot', 'focus'); edgeEls[id].path.setAttribute('marker-end', 'url(#arrow-base)'); edgeEls[id].path.removeAttribute('marker-start'); });
    Object.keys(nodeEls).forEach(function (id) { nodeEls[id].g.classList.remove('pulse', 'focus'); });
  }

  function stepPaths(step) {
    // returns [{d, edge?}] in motion direction
    var out = [];
    var s = stateAt(current);
    if (step.type === 'edge') {
      var E = edgeEls[step.edge];
      var d = edgeD(E.def, s);
      out.push({ d: d, edge: step.edge, reverse: !!step.reverse, count: step.count || 1 });
    } else if (step.type === 'fan' || step.type === 'gather') {
      var idx = setIndices(step.set);
      var nodeId = step.type === 'fan' ? step.from : step.to;
      var centroid = { x: 0, y: 0 };
      idx.forEach(function (i) { var p = tilePos(i, s.layout); centroid.x += p.x / idx.length; centroid.y += p.y / idx.length; });
      var a = nodeAnchor(nodeId, centroid);
      idx.forEach(function (i) {
        var p = tilePos(i, s.layout);
        var mid = { x: (a.x + p.x) / 2, y: (a.y + p.y) / 2 };
        var d1 = 'M' + a.x + ',' + a.y + ' Q' + mid.x + ',' + (a.y + (p.y - a.y) * 0.15) + ' ' + p.x + ',' + p.y;
        var d2 = 'M' + p.x + ',' + p.y + ' Q' + mid.x + ',' + (a.y + (p.y - a.y) * 0.15) + ' ' + a.x + ',' + a.y;
        out.push({ d: step.type === 'fan' ? d1 : d2, count: 1, tile: i });
      });
    }
    return out;
  }

  function markTrace(step, paths) {
    if (step.type === 'edge') {
      var E = edgeEls[step.edge];
      E.g.classList.add('hot');
      if (step.reverse) { E.path.setAttribute('marker-start', 'url(#arrow-hot)'); E.path.removeAttribute('marker-end'); }
      else { E.path.setAttribute('marker-end', 'url(#arrow-hot)'); E.path.removeAttribute('marker-start'); }
    } else if (step.type === 'fan' || step.type === 'gather') {
      paths.forEach(function (p) { el('path', { d: p.d, 'class': 'trace-path', 'marker-end': 'url(#arrow-hot)' }, layers.trace); });
    } else if (step.type === 'pulse') {
      nodeEls[step.node].g.classList.add('pulse');
    }
  }

  function runStep(step, token, dur) {
    if (step.type === 'layout') {
      render(stateAt(current), true);
      return reduced ? Promise.resolve() : token.sleep(1250);
    }
    var paths = stepPaths(step);
    markTrace(step, paths);
    if (step.type === 'pulse') return reduced ? Promise.resolve() : token.sleep(dur * 0.9);
    if (reduced) return Promise.resolve();

    var live = [];
    paths.forEach(function (p, k) {
      var tmp = el('path', { d: p.d, 'class': 'motion-path' }, layers.markers);
      var len = tmp.getTotalLength();
      for (var c = 0; c < p.count; c++) {
        var m = el('circle', { r: paths.length > 6 ? '4' : '6.5', 'class': 'marker' + (paths.length > 6 ? ' small' : '') }, layers.markers);
        var delay = paths.length > 6 ? (k / paths.length) * dur * 0.45 : c * dur * 0.18;
        live.push({ m: m, tmp: tmp, len: len, delay: delay, rev: p.reverse });
      }
    });
    var total = dur + (live.length ? Math.max.apply(null, live.map(function (l) { return l.delay; })) : 0);
    return new Promise(function (res, rej) {
      token.rejects.push(rej);
      var t0 = performance.now();
      function tick(now) {
        if (token.dead) return;
        var el0 = now - t0;
        live.forEach(function (l) {
          var t = Math.min(1, Math.max(0, (el0 - l.delay) / dur));
          var e = ease(t);
          var pt = l.tmp.getPointAtLength(l.len * (l.rev ? 1 - e : e));
          l.m.setAttribute('cx', pt.x); l.m.setAttribute('cy', pt.y);
          l.m.setAttribute('opacity', t <= 0 ? '0' : (t >= 1 ? '0' : '1'));
        });
        if (el0 < total) token.frame(tick);
        else { layers.markers.textContent = ''; res(); }
      }
      token.frame(tick);
    });
  }

  function drawStaticTrace(i) {
    clearTrace();
    if (i < 0) return;
    (C.events[i].motion || []).forEach(function (step) {
      if (step.type === 'layout') return;
      markTrace(step, stepPaths(step));
    });
  }

  /* ---------- navigation ---------- */
  function begin() { if (active) active.cancel(); active = new Token(); return active; }

  async function goTo(i, opts, token) {
    opts = opts || {};
    token = token || begin();
    if (i < 0) { reset(); return; }
    current = i;
    var ev = C.events[i];
    clearTrace();
    render(stateAt(i - 1), false);       // state just before this event
    sync(i, opts);
    var dur = (opts.fast ? 850 : 1150);
    if (ev.revealFirst) {                 // newly revealed parts appear before the motion
      render(stateAt(i), true);
      if (!reduced) await token.sleep(450);
    }
    for (var k = 0; k < (ev.motion || []).length; k++) {
      if (k > 0) clearMarkersOnly();
      await runStep(ev.motion[k], token, dur);
    }
    render(stateAt(i), true);             // resulting state stays visible
  }
  function clearMarkersOnly() { layers.markers.textContent = ''; }

  function sync(i, opts) {
    var ev = C.events[i];
    // steps
    document.querySelectorAll('.step').forEach(function (sb) {
      var n = Number(sb.dataset.index), on = n === i;
      sb.classList.toggle('is-active', on);
      sb.classList.toggle('is-past', n < i);
      if (on) sb.setAttribute('aria-current', 'step'); else sb.removeAttribute('aria-current');
    });
    // chapters
    setChapter(ev.chapter);
    var act = document.querySelector('.step.is-active');
    if (act && !opts.noScroll) scrollIntoViewIfNeeded(act, $('chapters'));
    // caption + position
    $('caption').innerHTML = '';
    var t = h('span', 'cap-time', ev.time); $('caption').appendChild(t);
    $('caption').appendChild(document.createTextNode(ev.title));
    $('position').textContent = 'Event ' + (i + 1) + ' / ' + C.events.length;
    $('btn-prev').disabled = i <= 0;
    $('btn-next').disabled = i >= C.events.length - 1;
    // evidence
    if (!opts.keepEvidence) showEventEvidence(i);
    focusMap(ev);
  }

  function setChapter(id) {
    document.querySelectorAll('.chapter').forEach(function (b) {
      var on = b.dataset.chapter === id;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-expanded', on ? 'true' : 'false');
      b.parentNode.classList.toggle('is-open', on);
      if (on) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
    });
  }

  function scrollIntoViewIfNeeded(row, box) {
    if (!box) return;
    var r = row.getBoundingClientRect(), b = box.getBoundingClientRect();
    if (box.scrollHeight > box.clientHeight + 4 && (r.top < b.top || r.bottom > b.bottom)) {
      box.scrollTop += (r.top - b.top) - b.height / 2 + r.height / 2;
    }
  }

  // If the map is mostly off screen (e.g. a row clicked far below on mobile), bring it into view.
  function showMap() {
    var r = svg.getBoundingClientRect();
    var vis = Math.min(r.bottom, innerHeight) - Math.max(r.top, 0);
    if (vis < Math.min(r.height, innerHeight) * 0.6) {
      $('replay').querySelector('.map-card').scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
    }
  }
  function focusMap(ev) {
    var sc = $('map-scroll');
    if (sc.scrollWidth <= sc.clientWidth + 4) return;
    var ids = (ev.nodes && ev.nodes.length) ? ev.nodes : ['vms'];
    var xs = ids.map(function (id) { var r = rectOf(id, stateAt(current)); return r.x + r.w / 2; });
    var cx = (Math.min.apply(null, xs) + Math.max.apply(null, xs)) / 2;
    var scale = svg.getBoundingClientRect().width / map.viewBox[2];
    var target = cx * scale - sc.clientWidth / 2;
    sc.scrollTo({ left: Math.max(0, target), behavior: reduced ? 'auto' : 'smooth' });
  }

  function reset() {
    begin();
    current = -1;
    clearTrace();
    render(states[0], false);
    document.querySelectorAll('.step').forEach(function (sb) { sb.classList.remove('is-active', 'is-past'); sb.removeAttribute('aria-current'); });
    setChapter(null);
    $('caption').textContent = 'At the start. Press Next, or pick a chapter.';
    $('position').textContent = 'Event 0 / ' + C.events.length;
    $('btn-prev').disabled = true;
    $('btn-next').disabled = false;
    $('chapters').scrollTop = 0;
    renderRecords(null);
    showIntro();
  }

  async function playChapter(id) {
    var token = begin();
    var idx = [];
    C.events.forEach(function (e, i) { if (e.chapter === id) idx.push(i); });
    try {
      for (var k = 0; k < idx.length; k++) {
        await goTo(idx[k], { fast: true }, token);
        if (k < idx.length - 1) await token.sleep(reduced ? 650 : 420);
      }
    } catch (e) { if (e !== CANCELLED) console.error(e); }
  }

  function bindControls() {
    $('btn-prev').addEventListener('click', function () { if (current > 0) goTo(current - 1).catch(noop); });
    $('btn-next').addEventListener('click', function () { if (current < C.events.length - 1) goTo(current + 1).catch(noop); });
    $('btn-replay').addEventListener('click', function () { if (current >= 0) goTo(current).catch(noop); else goTo(0).catch(noop); });
    $('btn-reset').addEventListener('click', reset);
    document.addEventListener('keydown', function (e) {
      var tag = (e.target.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'button' || tag === 'tr' || e.target.getAttribute('role') === 'button') return;
      if (e.key === 'ArrowRight') { e.preventDefault(); $('btn-next').click(); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); $('btn-prev').click(); }
    });
    // make row clicks swallow rejections from cancelled runs
    window.addEventListener('unhandledrejection', function (e) { if (e.reason === CANCELLED) e.preventDefault(); });
  }
  function noop() {}

  /* ---------- node clicks ---------- */
  function nodeClick(id) {
    var s = current >= 0 ? stateAt(current) : states[0];
    if (!s.nodes[id] || !s.nodes[id].visible) return;
    showNodeEvidence(id, s);
    // highlight its connections
    Object.keys(edgeEls).forEach(function (eid) {
      var e = edgeEls[eid].def;
      edgeEls[eid].g.classList.toggle('focus', e.from === id || e.to === id);
    });
    Object.keys(nodeEls).forEach(function (k) { nodeEls[k].g.classList.toggle('focus', k === id); });
    var ev = C.events[current];
    if (ev && ev.nodes && ev.nodes.indexOf(id) !== -1) {
      goTo(current, { keepEvidence: true }).then(function () {
        Object.keys(edgeEls).forEach(function (eid) { var e = edgeEls[eid].def; edgeEls[eid].g.classList.toggle('focus', e.from === id || e.to === id); });
        nodeEls[id].g.classList.add('focus');
      }).catch(noop);
    }
  }

  /* ---------- evidence panel ---------- */
  function evBlock(label, glyph, text, cls) {
    var d = h('div', 'ev-block ' + (cls || ''));
    var l = h('p', 'ev-label'); l.appendChild(h('span', 'ev-glyph', glyph)); l.appendChild(document.createTextNode(label));
    d.appendChild(l); d.appendChild(h('p', 'ev-text', text));
    return d;
  }
  function chapterStrip(chId) {
    var ch = C.chapters[chapterIndex[chId]];
    var d = h('div', 'ev-chapter');
    d.appendChild(h('span', 'ev-ch-n', 'Chapter ' + ch.n));
    d.appendChild(h('span', 'ev-ch-t', ch.title));
    return d;
  }
  function renderRecords(list) {
    // The strip keeps its height when empty, so the buttons above never shift.
    var box = $('records'); box.textContent = '';
    box.classList.toggle('is-empty', !(list && list.length));
    var head = h('p', 'ev-label'); head.appendChild(h('span', 'ev-glyph', '≡')); head.appendChild(document.createTextNode('Records ')); head.appendChild(h('span', 'tag', 'illustrative'));
    box.appendChild(head);
    var pre = h('pre', 'mono'); pre.textContent = (list && list.length) ? list.join('\n') : '';
    box.appendChild(pre);
  }
  function showIntro() {
    renderRecords(null);
    var b = $('evidence-body'); b.textContent = '';
    var I = C.intro;
    b.appendChild(h('p', 'ev-kicker', 'Start here'));
    b.appendChild(h('h3', 'ev-title', I.title));
    b.appendChild(evBlock('What you see', '◉', I.observed));
    b.appendChild(evBlock('How it works', '◆', I.concluded));
    b.appendChild(evBlock('Try it', '▸', I.action));
  }
  function showEventEvidence(i) {
    var ev = C.events[i], E = ev.evidence || {};
    var b = $('evidence-body'); b.textContent = '';
    b.appendChild(chapterStrip(ev.chapter));
    b.appendChild(h('p', 'ev-kicker', 'Event ' + (i + 1) + ' of ' + C.events.length));
    b.appendChild(h('h3', 'ev-title', ev.title));
    var m = h('p', 'ev-meta'); m.appendChild(h('span', 'mono', ev.time)); m.appendChild(document.createTextNode(' · ' + ev.component)); b.appendChild(m);
    if (E.observed) b.appendChild(evBlock('What was observed', '◉', E.observed, 'obs'));
    if (E.concluded) b.appendChild(evBlock('What the team concluded', '◆', E.concluded, 'con'));
    if (E.action) b.appendChild(evBlock('Action taken', '▸', E.action, 'act'));
    renderRecords(E.records);
    if (ev.note) b.appendChild(h('p', 'ev-note', ev.note));
  }
  function showNodeEvidence(id, s) {
    renderRecords(null);
    var n = nodeEls[id].def, ns = s.nodes[id];
    var b = $('evidence-body'); b.textContent = '';
    b.appendChild(h('p', 'ev-kicker', 'Component'));
    b.appendChild(h('h3', 'ev-title', n.label));
    var st = STATUS[ns.status] || STATUS.idle;
    var m = h('p', 'ev-meta'); m.appendChild(h('span', 'mono', n.sub)); b.appendChild(m);
    var sp = h('p', 'ev-status ' + st.cls); sp.textContent = st.glyph + ' ' + (ns.note || ns.status) + (current >= 0 ? ' — at event ' + (current + 1) : ' — at start');
    b.appendChild(sp);
    b.appendChild(evBlock('What it is', '◉', n.info.what));
    b.appendChild(evBlock('Role in this incident', '◆', n.info.role));
    var rel = [];
    C.events.forEach(function (e, i) { if (e.nodes && e.nodes.indexOf(id) !== -1) rel.push(i); });
    if (rel.length) {
      var wrap = h('div', 'ev-related');
      wrap.appendChild(h('p', 'ev-label', 'Events involving this component'));
      var ul = h('ul');
      rel.forEach(function (i) {
        var li = h('li'); var btn = h('button', 'linkish', (i + 1) + '. ' + C.events[i].title);
        btn.type = 'button';
        btn.addEventListener('click', function () { showMap(); goTo(i).catch(noop); });
        li.appendChild(btn); ul.appendChild(li);
      });
      wrap.appendChild(ul); b.appendChild(wrap);
    }
  }

  /* ---------- retrospective ---------- */
  function renderRetro() {
    var R = C.retrospective, root = $('retro');
    if (!R) { root.hidden = true; return; }
    var inner = h('div', 'retro-inner');
    inner.appendChild(h('p', 'retro-kicker', R.kicker));
    var t = h('h2', 'retro-title', R.title); t.id = 'retro-title'; inner.appendChild(t);
    inner.appendChild(h('p', 'retro-intro', R.intro));

    var cols = h('div', 'retro-cols');
    [R.before, R.after].forEach(function (col, k) {
      var c = h('div', 'retro-col ' + (k ? 'after' : 'before'));
      c.appendChild(h('h3', null, col.label));
      var ul = h('ul'); col.items.forEach(function (it) { ul.appendChild(h('li', null, it)); }); c.appendChild(ul);
      cols.appendChild(c);
    });
    inner.appendChild(cols);

    root.appendChild(inner);
  }

  document.addEventListener('DOMContentLoaded', init);
})();
