(() => {
  const { CATS, TEMPLATES, ENGLISH, QUOTES, LINES } = window.DEEWAR;
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const KEY = 'deewar-v1';

  const SWATCH = {
    dark:  { textColor:['#ecebe7','#ffffff','#a9b0bc','#e8d5b0','#a8d5ba','#f2b8c6'], accent:['#8ea2ff','#6fd3a6','#f0b35c','#f2849e','#c4a1ff','#ecebe7'] },
    light: { textColor:['#1b1c20','#000000','#525866','#3d2f22','#1f3d30','#4a2334'], accent:['#2743d6','#16794a','#a45a08','#c02d55','#6d45d0','#1b1c20'] },
  };

  const PAGE = ['#000000','#151716','#2a0001','#0f1728','#0c1f17','#241433','#48484a','#ffffff','#f4ead6','#f4d9d9','#dce7f2','#dfe8da'];
  SWATCH.dark.bgColor = SWATCH.light.bgColor = PAGE;

  let S = { tpl:TEMPLATES[0].id, cat:'poster', mode:'dark', tab:'tpl', dev:'laptop', resL:'3840x2160', resM:'2160x4800', guides:false, view:'both', edits:{} };
  try { Object.assign(S, JSON.parse((localStorage.getItem(KEY) || '{}').replace(/(\[object HTMLCanvasElement\]\|)+/g, '')) || {}); } catch (e) {}
  if (!S.v4) { S.v4 = true; S.resL = '3840x2160'; S.resM = '2160x4800'; }
  if (!S.v2) { S.v2 = true; S.cat = 'poster'; S.tpl = TEMPLATES[0].id; }
  if (!TEMPLATES.some(t => t.id === S.tpl)) S.tpl = TEMPLATES[0].id;
  if (!['tpl','text','lib','design','color'].includes(S.tab)) S.tab = 'tpl';

  let saveTimer;
  const save = () => {
    clearTimeout(saveTimer); saveTimer = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }, 250);
    clearTimeout(histTimer); histTimer = setTimeout(commit, 450);
  };

  // ---------- undo / redo ----------
  let histTimer, past = [], future = [], current;
  const meaningful = edits => JSON.stringify(Object.entries(edits).filter(([, e]) => {
    const { colors, pos, ...rest } = e;
    return Object.keys(rest).length || Object.values(colors).some(c => Object.keys(c).length) || Object.values(pos).some(p => p.x || p.y);
  }).sort());
  const snap = () => ({ key:meaningful(S.edits) + S.mode, edits:JSON.stringify(S.edits), mode:S.mode, tpl:S.tpl, cat:S.cat });
  function commit() {
    clearTimeout(histTimer);
    const next = snap();
    if (current && next.key !== current.key) { past.push(current); if (past.length > 80) past.shift(); future = []; }
    current = next; histButtons();
  }
  function histButtons() { $('#undo').disabled = !past.length; $('#redo').disabled = !future.length; }
  function travel(from, to) {
    commit();
    if (!from.length) return;
    const target = from.pop(), where = from === past ? current : target;
    to.push(current);
    S.edits = JSON.parse(target.edits); S.mode = target.mode; S.tpl = where.tpl; S.cat = where.cat;
    current = { ...target, tpl:S.tpl, cat:S.cat };
    buildThumbs(); sync(); clearTimeout(histTimer); histButtons();
  }

  const tplById = id => TEMPLATES.find(t => t.id === id);
  const edit = (id = S.tpl) => S.edits[id] || (S.edits[id] = { colors:{ dark:{}, light:{} }, pos:{ laptop:{x:0,y:0}, mobile:{x:0,y:0} } });

  function config(id, mode = S.mode) {
    const t = tplById(id), e = S.edits[id] || {};
    const col = (e.colors && e.colors[mode]) || {};
    return {
      ...t, sizeK:1, widthK:1, ...e, mode, baseAlign:t.align,
      bgColor: col.bgColor || t.bg[mode === 'dark' ? 0 : 1], textColor: col.textColor, accent: col.accent,
      pos: e.pos || { laptop:{x:0,y:0}, mobile:{x:0,y:0} },
    };
  }
  const size = s => s.split('x').map(Number);

  // ---------- preview ----------
  function paint(canvas, W, H, cssW, cfg, device, scale = 1) {
    const base = Math.min(2, window.devicePixelRatio || 1);
    // zoom par bitmap bhi usi scale par dobara render hota hai, isliye type sharp rehti hai
    const cap = Math.max(base, Math.sqrt(16e6 / Math.max(1, cssW * cssW * H / W)));
    const dpr = Math.min(base * scale, cap);
    const pw = Math.max(1, Math.round(cssW * dpr)), ph = Math.round(pw * H / W);
    if (canvas.width !== pw || canvas.height !== ph) { canvas.width = pw; canvas.height = ph; }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(pw / W, 0, 0, ph / H, 0, 0);
    Render.wallpaper(ctx, W, H, cfg, device);
  }

  function fitStage() {
    const stage = $('#stage'), [lw, lh] = size(S.resL), [mw, mh] = size(S.resM);
    const narrow = window.innerWidth <= 900;
    const pad = narrow ? 18 : 40, gap = narrow ? 12 : 28, lapChrome = narrow ? 24 : 50, phChrome = narrow ? 6 : 10;
    const availW = stage.clientWidth - pad, availH = stage.clientHeight - pad - (narrow ? 46 : 100);
    const showL = S.view !== 'mobile', showM = S.view !== 'laptop';
    $('.laptop').hidden = !showL; $('.phone').hidden = !showM;
    let ph = Math.max(120, Math.min(availH, 720)), lapH = showM ? ph * (narrow ? .62 : .7) : Math.min(availH, 720);
    const need = (showL ? lapH * lw / lh + lapChrome : 0) + (showM ? ph * mw / mh + phChrome : 0) + (showL && showM ? gap : 0);
    if (need > availW) { const k = Math.max(.1, (availW - (showL ? lapChrome : 0) - (showM ? phChrome : 0) - (showL && showM ? gap : 0)) / (need - (showL ? lapChrome : 0) - (showM ? phChrome : 0) - (showL && showM ? gap : 0))); ph *= k; lapH *= k; }
    const L = $('.laptop .screen'), M = $('.phone .screen');
    L.style.width = lapH * lw / lh + 'px'; L.style.height = lapH + 'px';
    M.style.width = ph * mw / mh + 'px'; M.style.height = ph + 'px';
    $('#capL').textContent = S.resL.replace('x', ' × '); $('#capM').textContent = S.resM.replace('x', ' × ');
  }

  let raf;
  function draw() {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      const cfg = config(S.tpl);
      const [lw, lh] = size(S.resL), [mw, mh] = size(S.resM);
      paint($('#cvL'), lw, lh, parseFloat($('.laptop .screen').style.width), cfg, 'laptop', zoomOf($('#cvL')).z);
      paint($('#cvM'), mw, mh, parseFloat($('.phone .screen').style.width), cfg, 'mobile', zoomOf($('#cvM')).z);
      const t = $(`.thumb[data-id="${S.tpl}"] canvas`);
      if (t) thumb(t, cfg);
    });
  }

  // ---------- UI sync ----------
  function press(group, attr, val) { $$(`${group} button`).forEach(b => b.setAttribute('aria-pressed', b.dataset[attr] === val)); }

  // phone view mein thumbnails bhi phone jaise
  function thumb(c, cfg) {
    if (S.view === 'mobile') paint(c, 1080, 2160, 150, cfg, 'mobile'); else paint(c, 1920, 1200, 300, cfg, 'laptop');
  }
  function buildThumbs() {
    $('#thumbs').classList.toggle('tall', S.view === 'mobile');
    const box = $('#thumbs'); box.textContent = '';
    const q = $('#tsearch').value.trim().toLowerCase();
    const list = TEMPLATES.filter(t => q ? (t.name + ' ' + t.text + ' ' + t.font).toLowerCase().includes(q) : S.cat === 'all' || (S.cat === 'fav' ? (S.fav || []).includes(t.id) : t.cat === S.cat));
    $('#count').textContent = list.length + ' / ' + TEMPLATES.length;
    if (!list.length) { const p = document.createElement('p'); p.className = 'note empty'; p.textContent = q ? 'No templates found. Try another word.' : 'No favourites yet. Press ☆ under the preview.'; box.append(p); }
    list.forEach(t => {
      const b = document.createElement('button'); b.className = 'thumb'; b.dataset.id = t.id; b.setAttribute('aria-pressed', t.id === S.tpl);
      const c = document.createElement('canvas'), n = document.createElement('span'); n.textContent = t.name;
      b.append(c, n); box.append(b);
      const tall = S.view === 'mobile'; box.classList.toggle('tall', tall);
      if (tall) paint(c, 1080, 2400, 130, config(t.id), 'mobile'); else thumb(c, config(t.id));
      b.onclick = () => { S.tpl = t.id; $$('.thumb').forEach(x => x.setAttribute('aria-pressed', x === b)); sync(); };
    });
  }

  function swatches(key) {
    const box = $('#sw-' + key); box.textContent = '';
    const cfg = config(S.tpl), own = edit().colors[S.mode][key];
    const current = key === 'bgColor' ? cfg.bgColor : Render.colorsFor(cfg)[key === 'textColor' ? 'text' : 'accent'];
    const set = v => { const c = edit().colors[S.mode]; if (v) c[key] = v; else delete c[key]; save(); draw(); };
    const auto = document.createElement('button'); auto.className = 'auto'; auto.textContent = 'Auto'; auto.setAttribute('aria-pressed', !own);
    auto.onclick = () => { set(null); swatches(key); }; box.append(auto);
    SWATCH[S.mode][key].forEach(c => {
      const b = document.createElement('button'); b.style.background = c; b.setAttribute('aria-label', c); b.setAttribute('aria-pressed', own === c);
      b.onclick = () => { set(c); swatches(key); }; box.append(b);
    });
    const pick = document.createElement('input'); pick.type = 'color'; pick.value = current; pick.setAttribute('aria-label', 'Apna color chuno');
    pick.oninput = () => { set(pick.value); box.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', false)); };
    box.append(pick);
  }

  const RANGES = ['sizeK','lh','ls','widthK'];
  const fmt = { sizeK:v => Math.round(v * 100) + '%', widthK:v => Math.round(v * 100) + '%', lh:v => (+v).toFixed(2), ls:v => Math.round(v * 100) + '%' };

  function fill(r) { r.style.setProperty('--p', ((r.value - r.min) / (r.max - r.min)) * 100 + '%'); }
  function syncPlace() {
    press('#devSeg', 'dev', S.dev);
    const p = edit().pos[S.dev];
    ['x','y'].forEach(k => { $('#' + k).value = p[k]; $('#o-' + k).textContent = Math.round(p[k] * 100) + '%'; fill($('#' + k)); });
  }

  function sync() {
    const c = config(S.tpl);
    press('#modeSeg', 'mode', S.mode); $('#cats').value = S.cat; press('#tabs', 'tab', S.tab); press('#alignSeg', 'align', c.align); press('#viewSeg', 'view', S.view);
    $$('.pane').forEach(p => p.hidden = p.dataset.pane !== S.tab);
    $('#text').value = c.text; $('#author').value = c.author; $('#marks').checked = c.marks;
    $('#fonts').value = c.font; $('#tex').value = c.tex; $('#decor').value = c.decor;
    $('#bold').setAttribute('aria-pressed', c.weight >= 700); $('#italic').setAttribute('aria-pressed', c.italic);
    RANGES.forEach(k => { $('#' + k).value = c[k]; $('#o-' + k).textContent = fmt[k](c[k]); fill($('#' + k)); });
    ['textColor','bgColor','accent'].forEach(swatches);
    syncPlace(); syncFav();
    save(); draw();
  }

  const set = (k, v) => { edit()[k] = v; save(); draw(); };

  // ---------- events ----------
  CATS.forEach(([id, label]) => $('#cats').add(new Option(label, id)));
  $('#cats').onchange = e => { S.cat = e.target.value; $('#tsearch').value = ''; const first = TEMPLATES.find(t => t.cat === S.cat); if (first) S.tpl = first.id; buildThumbs(); sync(); };
  Render.FONTS.forEach(f => { const o = new Option(f, f); o.style.fontFamily = `"${f}"`; $('#fonts').add(o); });
  $('#fonts').onchange = e => set('font', e.target.value);
  addEventListener('click', e => { if (!e.target.closest('#dlMenu')) $('#dlMenu').open = false; });
  $$('#modeSeg button').forEach(b => b.onclick = () => { S.mode = b.dataset.mode; buildThumbs(); sync(); });
  $$('#tabs button').forEach(b => b.onclick = () => { S.tab = b.dataset.tab; sync(); });
  $$('#alignSeg button').forEach(b => b.onclick = () => { set('align', b.dataset.align); press('#alignSeg', 'align', b.dataset.align); });
  $$('#devSeg button').forEach(b => b.onclick = () => { S.dev = b.dataset.dev; syncPlace(); save(); });
  $('#text').oninput = e => set('text', e.target.value);
  $('#author').oninput = e => set('author', e.target.value);
  $('#marks').onchange = e => set('marks', e.target.checked);
  ['tex','decor'].forEach(k => $('#' + k).onchange = e => set(k, e.target.value));
  RANGES.forEach(k => $('#' + k).oninput = e => { $('#o-' + k).textContent = fmt[k](e.target.value); fill(e.target); set(k, +e.target.value); });
  $('#bold').onclick = e => { const on = config(S.tpl).weight < 700; set('weight', on ? 700 : 400); $('#bold').setAttribute('aria-pressed', on); };
  $('#italic').onclick = () => { const on = !config(S.tpl).italic; set('italic', on); $('#italic').setAttribute('aria-pressed', on); };
  ['x','y'].forEach(k => $('#' + k).oninput = e => { edit().pos[S.dev][k] = +e.target.value; syncPlace(); save(); draw(); });
  $('#centerPos').onclick = () => { edit().pos[S.dev] = { x:0, y:0 }; syncPlace(); save(); draw(); };
  $('#reset').onclick = () => { delete S.edits[S.tpl]; sync(); say('Template reset. Undo to bring it back.'); };

  // favourites, search, random, themes, focus
  function syncFav() { const on = (S.fav || []).includes(S.tpl), b = $('#favBtn'); b.setAttribute('aria-pressed', on); b.textContent = on ? '★ Favourited' : '☆ Favourite'; }
  function pick(id) { S.tpl = id; $$('.thumb').forEach(x => x.setAttribute('aria-pressed', x.dataset.id === id)); sync(); $(`.thumb[data-id="${id}"]`)?.scrollIntoView({ block:'nearest', inline:'nearest' }); }
  $('#favBtn').onclick = () => { const f = S.fav || []; S.fav = f.includes(S.tpl) ? f.filter(i => i !== S.tpl) : [...f, S.tpl]; if (S.cat === 'fav') buildThumbs(); syncFav(); save(); };
  $('#tsearch').oninput = buildThumbs;
  $('#surprise').onclick = () => { const o = TEMPLATES.filter(t => t.id !== S.tpl), t = o[Math.floor(Math.random() * o.length)]; S.cat = 'all'; $('#tsearch').value = ''; S.tpl = t.id; buildThumbs(); pick(t.id); say(t.name); };
  [['Night','#0f1728','#eef2ff','#8ea2ff'],['Jungle','#0c1f17','#eaf0dc','#9fd27a'],['Plum','#241433','#f4eaff','#d49bff'],['Clay','#3a1f14','#fbeadb','#f2a15f'],['Paper','#f4ead6','#2b2218','#b4532a'],['Rose','#f4d9d9','#3d1220','#c2315b'],['Sky','#dce7f2','#10233a','#2563c9'],['Black','#000000','#ffffff','#f5c542']].forEach(([name, bgColor, textColor, accent]) => {
    const b = document.createElement('button'); b.textContent = name; b.style.background = bgColor; b.style.color = textColor; b.style.borderColor = accent;
    b.onclick = () => { edit().colors[S.mode] = { bgColor, textColor, accent }; sync(); say(name + ' theme applied'); };
    $('#palettes').append(b);
  });
  function focusMode(on) { $('.app').classList.toggle('focus', on); $('#focusBtn').setAttribute('aria-pressed', on); $('#focusBtn').textContent = on ? 'Show editor' : 'Full preview'; }
  $('#focusBtn').onclick = () => focusMode(!$('.app').classList.contains('focus'));
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.matches('textarea, input, select')) return;
    if (e.key.toLowerCase() === 'f') focusMode(!$('.app').classList.contains('focus'));
    else if (e.key === 'Escape') focusMode(false);
    else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      const ids = $$('.thumb').map(x => x.dataset.id); if (!ids.length) return; e.preventDefault();
      pick(ids[(ids.indexOf(S.tpl) + (e.key === 'ArrowRight' ? 1 : -1) + ids.length) % ids.length]);
    }
  });
  $$('.pane[data-pane=design] .block h3').forEach(h => {
    const block = h.closest('.block'); h.tabIndex = 0; h.classList.add('fold'); h.setAttribute('role', 'button'); h.setAttribute('aria-expanded', true);
    const flip = () => h.setAttribute('aria-expanded', !block.classList.toggle('shut'));
    h.onclick = flip; h.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flip(); } };
  });

  $('.pagebar').prepend($('#undo'), $('#redo'));
  if (innerWidth <= 900 && !S.v5) S.view = 'mobile';
  S.v5 = true;

  $('#photo').onchange = e => {
    const f = e.target.files[0]; if (f) { $('#photoName').textContent = f.name; $('#noPhoto').hidden = false; }
    const file = e.target.files[0]; if (!file) return;
    const img = new Image(); img.onload = () => { Render.photo = img; set('photo', true); say('Photo added'); }; img.onerror = () => say('Could not open that image.'); img.src = URL.createObjectURL(file);
  };
  $('#noPhoto').onclick = () => { $('#photoName').textContent = 'Add a photo'; $('#noPhoto').hidden = true; $('#photo').value = ''; set('photo', false); };

  // formatting toolbar
  const ta = $('#text');
  function insert(before, after, placeholder) {
    const a = ta.selectionStart, b = ta.selectionEnd, sel = ta.value.slice(a, b) || placeholder;
    ta.setRangeText(before + sel + after, a, b, 'end');
    ta.focus(); ta.setSelectionRange(a + before.length, a + before.length + sel.length);
    set('text', ta.value);
  }
  function linePrefix(prefix) {
    const a = ta.value.lastIndexOf('\n', ta.selectionStart - 1) + 1;
    let b = ta.value.indexOf('\n', ta.selectionEnd); if (b < 0) b = ta.value.length;
    ta.setRangeText(ta.value.slice(a, b).split('\n').map(l => prefix + l).join('\n'), a, b, 'end');
    ta.focus(); set('text', ta.value);
  }
  // word colors: {{word}} = accent, {{#rrggbb|word}} = own color
  const WORD_COLORS = [['Yellow','#e5a50a'],['Orange','#f07a24'],['Pink','#f0506e'],['Green','#22a866'],['Blue','#3b8cf0'],['Purple','#9b6cf0']];
  const bar = $('#colorbar');
  function toggleColors(open = bar.hidden) { bar.hidden = !open; $('#colorBtn').setAttribute('aria-expanded', open); }
  function paintWords(color) {
    const v = ta.value; let a = ta.selectionStart, b = ta.selectionEnd;
    if (a === b) {
      while (a > 0 && !/\s/.test(v[a - 1])) a--;
      while (b < v.length && !/\s/.test(v[b])) b++;
    }
    for (const m of v.matchAll(/\{\{(?:#[0-9a-f]{6}\|)?.+?\}\}/gi)) {
      const end = m.index + m[0].length;
      if (a < end && b > m.index) { a = Math.min(a, m.index); b = Math.max(b, end); }
    }
    const clean = v.slice(a, b).replace(/\{\{(?:#[0-9a-f]{6}\|)?|\}\}/gi, '');
    if (!clean.trim()) return say('Select a word first.');
    const tag = color === 'accent' ? '{{' : color && '{{' + color + '|';
    const out = color === null ? clean : clean.split('\n').map(line => {
      const [, lead, body, tail] = line.match(/^(\s*(?:(?:#{1,6}|>|[-*+]|\d+\.)\s+(?:\[[ xX]\]\s+)?)?)(.*?)(\s*)$/);
      return body ? lead + tag + body + '}}' + tail : line;
    }).join('\n');
    ta.setRangeText(out, a, b, 'select'); set('text', ta.value);
  }
  function swatch(label, color, cls) {
    const el = document.createElement('button'); el.type = 'button'; el.className = cls || 'dot';
    el.setAttribute('aria-label', label); el.title = label;
    if (cls) el.textContent = label; else el.style.background = color;
    el.onclick = () => paintWords(color); bar.append(el);
  }
  WORD_COLORS.forEach(([n, c]) => swatch(n, c));
  const any = document.createElement('input'); any.type = 'color'; any.value = '#ff3b30'; any.title = 'Custom color';
  any.setAttribute('aria-label', 'Custom color'); any.onchange = () => paintWords(any.value); bar.append(any);
  swatch('Accent', 'accent', 'text'); swatch('Remove', null, 'text');

  $$('#toolbar button, #callouts button').forEach(btn => btn.onclick = () => {
    const { wrap, line, block } = btn.dataset;
    if (wrap === '{{}}') return toggleColors();
    if (wrap) return insert(wrap, wrap, 'text');
    if (line) return linePrefix(line);
    const nl = ta.selectionStart && ta.value[ta.selectionStart - 1] !== '\n' ? '\n' : '';
    if (block === 'code') return insert(nl + '```javascript\n', '\n```', 'console.log("hello");');
    const a = ta.selectionStart, b = ta.selectionEnd;
    const body = (ta.value.slice(a, b) || 'Yahan likho').split('\n').map(l => '> ' + l).join('\n');
    ta.setRangeText(`${nl}> [!${block}]\n${body}`, a, b, 'end'); ta.focus(); set('text', ta.value);
  });
  ta.addEventListener('keydown', e => {
    if (!(e.ctrlKey || e.metaKey)) return;
    const k = e.key.toLowerCase();
    if (k === 'b' || k === 'i') { e.preventDefault(); const m = k === 'b' ? '**' : '_'; insert(m, m, 'text'); }
  });

  // quote library: search + language filter
  const LIB = [
    ...ENGLISH.map(([text, author]) => ({ text, author, g:'en' })),
    ...QUOTES.map(([text, author]) => ({ text, author, g:/[\u0900-\u097F]/.test(text) ? 'hi' : 'en' })),
    ...LINES.map(text => ({ text, author:'', g:'line' })),
  ];
  let qgroup = 'en';
  function renderLib() {
    const q = $('#qsearch').value.trim().toLowerCase(), box = $('#qlist'); box.textContent = '';
    const hits = LIB.filter(i => (q || i.g === qgroup) && (i.text + ' ' + i.author).toLowerCase().includes(q));
    hits.forEach(({ text, author }) => {
      const b = document.createElement('button'); b.textContent = text;
      if (author) { const s = document.createElement('small'); s.textContent = author; b.append(s); }
      b.onclick = () => { const e = edit(); e.text = text; e.author = author; sync(); say('Applied to template'); };
      box.append(b);
    });
    if (!hits.length) { const p = document.createElement('p'); p.className = 'note'; p.textContent = 'Nothing found. Try an author or another word.'; box.append(p); }
  }
  [['en','English'], ['hi','Hindi / Urdu'], ['line','Plain lines']].forEach(([id, label]) => {
    const b = document.createElement('button'); b.dataset.g = id; b.textContent = label; $('#qchips').append(b);
    b.onclick = () => { qgroup = id; $('#qsearch').value = ''; press('#qchips', 'g', id); renderLib(); };
  });
  $('#qsearch').oninput = renderLib;
  press('#qchips', 'g', qgroup); renderLib();
  $('#nextQuote').onclick = () => {
    S.quote = ((S.quote ?? -1) + 1) % ENGLISH.length;
    const e = edit(); [e.text, e.author] = ENGLISH[S.quote]; sync(); say(`Quote ${S.quote + 1} / ${ENGLISH.length}`);
  };


  // view + history
  $$('#viewSeg button').forEach(b => b.onclick = () => { S.view = b.dataset.view; press('#viewSeg', 'view', S.view); save(); fitStage(); buildThumbs(); draw(); });
  $('#undo').onclick = () => travel(past, future);
  $('#redo').onclick = () => travel(future, past);
  addEventListener('keydown', e => {
    if (!(e.ctrlKey || e.metaKey) || e.target.matches('textarea, input[type=text], input[type=search]')) return;
    const k = e.key.toLowerCase();
    if (k === 'z' || k === 'y') { e.preventDefault(); (k === 'y' || e.shiftKey) ? travel(future, past) : travel(past, future); }
  });

  // ---------- zoom / pan ----------
  const ZOOM = new WeakMap(), MAXZ = 5;
  const zoomOf = cv => { let s = ZOOM.get(cv); if (!s) { s = { z:1, x:0, y:0 }; ZOOM.set(cv, s); } return s; };
  let sharpTimer;
  const sharpSoon = () => { clearTimeout(sharpTimer); sharpTimer = setTimeout(draw, 90); };
  function applyZoom(cv) {
    const s = zoomOf(cv), w = cv.clientWidth, h = cv.clientHeight;
    if (s.z <= 1.001) { s.z = 1; s.x = 0; s.y = 0; }
    else { s.x = Math.min(0, Math.max(w - w * s.z, s.x)); s.y = Math.min(0, Math.max(h - h * s.z, s.y)); }
    cv.style.transform = s.z === 1 ? '' : `translate(${s.x}px,${s.y}px) scale(${s.z})`;
    // screen guides bhi saath zoom hon, warna lines galat jagah dikhti hain
    const ov = cv.parentElement.querySelector('.overlay');
    if (ov) { ov.style.transform = cv.style.transform; ov.style.transformOrigin = '0 0'; }
    cv.classList.toggle('zoomed', s.z > 1.001);
    $('#zoomReset').hidden = !['#cvL','#cvM'].some(sel => zoomOf($(sel)).z > 1.001);
  }
  function zoomAt(cv, factor, sx, sy) {
    const s = zoomOf(cv), z0 = s.z, z1 = Math.max(1, Math.min(MAXZ, z0 * factor));
    if (Math.abs(z1 - z0) < 1e-4) return;
    const lx = (sx - s.x) / z0, ly = (sy - s.y) / z0;
    s.z = z1; s.x = sx - lx * z1; s.y = sy - ly * z1;
    applyZoom(cv); sharpSoon();
  }
  function resetZoom(cv) { const s = zoomOf(cv); s.z = 1; s.x = 0; s.y = 0; applyZoom(cv); sharpSoon(); }
  function resetAllZoom() { ['#cvL','#cvM'].forEach(sel => resetZoom($(sel))); }
  $('#zoomReset').onclick = resetAllZoom;

  // drag: fit par text move, zoom par pan; touch par pinch
  [['#cvL','laptop'], ['#cvM','mobile']].forEach(([sel, dev]) => {
    const c = $(sel), pts = new Map();
    let drag = null, pinch = null;
    const box = () => c.parentElement.getBoundingClientRect();
    c.addEventListener('wheel', e => {
      e.preventDefault();
      const r = box();
      zoomAt(c, Math.exp(-e.deltaY * (e.ctrlKey ? 0.012 : 0.0022)), e.clientX - r.left, e.clientY - r.top);
    }, { passive:false });
    c.addEventListener('dblclick', e => { e.preventDefault(); resetZoom(c); });
    c.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      try { c.setPointerCapture(e.pointerId); } catch (err) { /* capture optional */ }
      pts.set(e.pointerId, { x:e.clientX, y:e.clientY });
      const s = zoomOf(c);
      if (pts.size === 1) {
        if (s.z > 1.001) drag = { x:e.clientX, y:e.clientY, sx:s.x, sy:s.y };
        else { const p = edit().pos[dev]; drag = { x:e.clientX, y:e.clientY, px:p.x, py:p.y, text:true }; S.dev = dev; }
      } else if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
        drag = null;
      }
    });
    c.addEventListener('pointermove', e => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, { x:e.clientX, y:e.clientY });
      const s = zoomOf(c), r = box();
      if (pinch && pts.size >= 2) {
        const [a, b] = [...pts.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        if (pinch.d > 0) zoomAt(c, d / pinch.d, mx - r.left, my - r.top);
        s.x += mx - pinch.mx; s.y += my - pinch.my; applyZoom(c);
        pinch = { d, mx, my };
        return;
      }
      if (!drag) return;
      if (drag.text) {
        const rr = c.getBoundingClientRect(), clamp = v => Math.max(-.45, Math.min(.45, v));
        edit().pos[dev] = { x:clamp(drag.px + (e.clientX - drag.x) / rr.width), y:clamp(drag.py + (e.clientY - drag.y) / rr.height) };
        syncPlace(); save(); draw();
      } else {
        s.x = drag.sx + (e.clientX - drag.x); s.y = drag.sy + (e.clientY - drag.y);
        applyZoom(c);
      }
    });
    ['pointerup','pointercancel','pointerleave'].forEach(n => c.addEventListener(n, e => {
      pts.delete(e.pointerId);
      if (!pts.size) { drag = null; pinch = null; sharpSoon(); }
      else if (pts.size === 1) {
        pinch = null;
        const p = [...pts.values()][0], s = zoomOf(c);
        drag = { x:p.x, y:p.y, sx:s.x, sy:s.y };
      }
    }));
  });
  addEventListener('resize', resetAllZoom);

  $('#guides').checked = S.guides; $('#stage').classList.toggle('guides', S.guides);
  $('#guides').onchange = e => { S.guides = e.target.checked; $('#stage').classList.toggle('guides', S.guides); save(); };
  $('#resL').value = S.resL; $('#resM').value = S.resM;
  $('#resL').onchange = e => { S.resL = e.target.value; save(); fitStage(); draw(); };
  $('#resM').onchange = e => { S.resM = e.target.value; save(); fitStage(); draw(); };

  // ---------- download ----------
  let toastTimer;
  function say(msg, sticky) {
    const t = $('#toast'); t.textContent = msg; t.classList.add('on');
    clearTimeout(toastTimer); if (!sticky) toastTimer = setTimeout(() => t.classList.remove('on'), 3200);
  }
  // Claude ke andar downloads capability; kahin aur khola ho toh seedha <a download>
  const inClaude = !!(window.claude && window.claude.use);
  const dlReady = inClaude ? window.claude.use('downloads').catch(() => null) : Promise.resolve(null);

  async function render(device) {
    const res = device === 'laptop' ? S.resL : S.resM, [W, H] = size(res);
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    Render.wallpaper(c.getContext('2d'), W, H, config(S.tpl), device);
    const blob = await new Promise(r => c.toBlob(r, 'image/png'));
    if (!blob) throw new Error('image nahi ban payi');
    return { blob, name:`likhawat-${S.tpl}-${S.mode}-${device}-${res}.png` };
  }
  function showImage(blob) {
    const img = $('#mImg'); if (img.src) URL.revokeObjectURL(img.src);
    img.src = URL.createObjectURL(blob); $('#modal').hidden = false; $('#mClose').focus();
  }
  async function deliver({ blob, name }) {
    if (!inClaude) {
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
      document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      return true;
    }
    const dl = await dlReady;
    if (!dl) { showImage(blob); say('Direct download is off here. Save the image instead.'); return false; }
    try { await dl.save({ filename:name, data:blob }); return true; }
    catch (err) {
      if (err && err.code === 'declined') say('Download cancelled.');
      else if (err && err.code === 'rate_limited') say('A download is already open. Try again in a moment.');
      else { showImage(blob); say('Download failed. Long-press the image to save it.'); }
      return false;
    }
  }
  async function download(devices) {
    const btns = ['#dlL','#dlM','#dlBoth'].map($); btns.forEach(b => b.disabled = true);
    $('#dlMenu').open = false; say('Creating image…', true);
    try {
      const files = [];
      for (const d of devices) files.push(await render(d));
      let done = 0;
      for (const f of files) { if (await deliver(f)) done++; else break; }
      if (done === files.length) say(done === 2 ? 'Both wallpapers saved.' : 'Wallpaper saved.');
    } catch (e) { say('Could not create the image. Try a smaller size.'); }
    finally { btns.forEach(b => b.disabled = false); }
  }
  $('#dlL').onclick = () => download(['laptop']);
  $('#dlM').onclick = () => download(['mobile']);
  // download sheet: tiles are built once, then only toggled
  let dlDev = 'mobile';
  const groups = [['mobile','Phone size','#resM'], ['laptop','Laptop size','#resL']].map(([dev, title, id]) => {
    const sel = $(id), box = document.createElement('div'); box.className = 'sizes';
    box.innerHTML = '<h4>' + title + '</h4>';
    [...sel.options].forEach(o => {
      const [w, h] = o.value.split('x'), name = (o.text.match(/^(.*?) \(/) || [])[1], dims = w + ' × ' + h;
      const b = document.createElement('button'); b.type = 'button'; b.dataset.v = o.value;
      b.innerHTML = '<i style="aspect-ratio:' + w + '/' + h + '"></i><span><b>' + (name || dims) + '</b>' + (name ? '<small>' + dims + '</small>' : '') + '</span>';
      b.onclick = () => { sel.value = o.value; sel.onchange({ target:sel }); sheet(); };
      box.append(b);
    });
    $('#dlSizes').append(box);
    return { dev, sel, box };
  });
  function sheet() {
    groups.forEach(g => {
      g.box.hidden = dlDev !== 'both' && dlDev !== g.dev;
      g.box.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === g.sel.value));
    });
    $$('#dlPick button').forEach(b => b.setAttribute('aria-pressed', b.dataset.dev === dlDev));
    $('#dlGo span').textContent = dlDev === 'both' ? 'Download both wallpapers' : 'Download ' + (dlDev === 'mobile' ? 'phone' : 'laptop') + ' wallpaper';
  }
  $$('#dlPick button').forEach(b => b.onclick = () => { dlDev = b.dataset.dev; sheet(); });
  $('#dlGo').onclick = () => $({ mobile:'#dlM', laptop:'#dlL', both:'#dlBoth' }[dlDev]).click();
  $('#dlMenu').addEventListener('toggle', () => { if ($('#dlMenu').open) { dlDev = S.view; sheet(); } });
  $('#dlClose').onclick = () => $('#dlMenu').open = false;
  $('#dlBoth').onclick = () => download(['laptop','mobile']);
  $('#mClose').onclick = () => $('#modal').hidden = true;
  addEventListener('keydown', e => { if (e.key === 'Escape') $('#modal').hidden = true; });

  // ---------- start ----------
  // reload ke baad photo memory me nahi hoti, to purana flag saaf kar do
  if (!Render.photo) Object.values(S.edits).forEach(e => { if (e && e.photo) delete e.photo; });
  const redrawAll = () => { fitStage(); buildThumbs(); draw(); };
  buildThumbs(); sync(); fitStage(); draw(); commit();
  new ResizeObserver(() => { fitStage(); ['#cvL','#cvM'].forEach(sel => applyZoom($(sel))); draw(); }).observe($('#stage'));
  Promise.all([...document.fonts].map(f => f.load().catch(() => {}))).then(redrawAll);
  document.fonts.addEventListener('loadingdone', () => draw());
})();
