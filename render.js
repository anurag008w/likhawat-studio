// Canvas renderer: markdown -> wallpaper. Preview aur download dono isi se bante hain.
window.Render = (() => {
  const FONTS = ['Inter','Manrope','Space Grotesk','Instrument Serif','Cormorant Garamond','Fraunces','Caveat','JetBrains Mono','Tiro Devanagari Hindi','Noto Sans Devanagari','Poppins','Lora','Montserrat','Anton','Archivo Black','Bitter','Cardo','Crimson Text','DM Sans','Gelasio','Anonymous Pro','Comic Relief','Fira Sans','Open Sans','Roboto','Source Sans 3'];
  const SERIF = ['Lora','Bitter','Cardo','Crimson Text','Gelasio','Instrument Serif','Cormorant Garamond','Fraunces','Tiro Devanagari Hindi'];
  const stack = f => `"${f}", ${SERIF.includes(f) ? '"Tiro Devanagari Hindi", serif' : f === 'JetBrains Mono' ? '"Noto Sans Devanagari", monospace' : '"Noto Sans Devanagari", sans-serif'}`;

  const PALETTE = {
    dark:  { text:'#ecebe7', accent:'#8ea2ff' },
    light: { text:'#1b1c20', accent:'#2743d6' },
  };
  const CALLOUT = {
    NOTE:['Note','#4c8dff','#1f63d6'], TIP:['Tip','#3fbf7f','#16794a'], IMPORTANT:['Important','#a98bff','#6d45d0'],
    WARNING:['Warning','#e3a33b','#96630a'], CAUTION:['Caution','#f26d6d','#bd2c2c'],
  };

  const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n>>16&255},${n>>8&255},${n&255},${a})`; };

  const lum = hex => { const n = parseInt(hex.slice(1), 16); const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; return .2126 * f(n>>16&255) + .7152 * f(n>>8&255) + .0722 * f(n&255); };
  const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
  // page color ke hisaab se text ka rang: template ka apna rang tabhi jab dikh sake
  function colorsFor(cfg) {
    const tone = contrast(cfg.bgColor, '#ffffff') > contrast(cfg.bgColor, '#000000') ? 'dark' : 'light';
    const i = cfg.mode === 'dark' ? 0 : 1;
    const own = (list, fallback, min) => list && contrast(list[i], cfg.bgColor) >= min ? list[i] : fallback;
    return { tone, bg:cfg.bgColor, text:cfg.textColor || own(cfg.tc, PALETTE[tone].text, 1.7), accent:cfg.accent || own(cfg.ac, PALETTE[tone].accent, 1.7) };
  }

  // ---------- inline markdown ----------
  const INLINE = [
    [/`([^`\n]+)`/, 'code'],
    [/\*\*\*(?=\S)(.+?\S|\S)\*\*\*/, 'bi'],
    [/\*\*(?=\S)(.+?\S|\S)\*\*/, 'b'],
    [/~~(?=\S)(.+?\S|\S)~~/, 's'],
    [/==(?=\S)(.+?\S|\S)==/, 'hl'],
    [/(?<![\p{L}\p{N}_])__(?=\S)(.+?\S|\S)__(?![\p{L}\p{N}_])/u, 'b'],
    [/\*(?=[^\s*])(.+?[^\s*]|)\*/, 'i'],
    [/(?<![\p{L}\p{N}_])_(?=[^\s_])(.+?\S|)_(?![\p{L}\p{N}_])/u, 'i'],
    [/\{\{(.+?)\}\}/u, 'c'],
  ];
  function inline(str, flags = {}) {
    if (!str) return [];
    let best = null;
    for (const [re, kind] of INLINE) {
      const m = re.exec(str);
      if (m && (!best || m.index < best.m.index)) best = { m, kind };
    }
    if (!best) return [{ text: str, ...flags }];
    const { m, kind } = best;
    let inner = m[1] || m[0].slice(1, -1);
    const f = { ...flags };
    if (kind === 'bi') { f.b = true; f.i = true; } else f[kind] = true;
    const own = kind === 'c' && inner.match(/^(#[0-9a-fA-F]{6})\|(.+)$/);
    if (own) { f.c = own[1]; inner = own[2]; }
    return [
      ...(m.index ? [{ text: str.slice(0, m.index), ...flags }] : []),
      ...(kind === 'code' ? [{ text: inner, ...f }] : inline(inner, f)),
      ...inline(str.slice(m.index + m[0].length), flags),
    ];
  }

  // ---------- block markdown ----------
  function parse(src) {
    const lines = src.replace(/\r/g, '').split('\n'), out = [];
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      let m;
      if ((m = line.match(/^\s*```\s*([\w+#-]*)\s*$/))) {
        const code = [];
        while (++i < lines.length && !/^\s*```\s*$/.test(lines[i])) code.push(lines[i]);
        out.push({ type:'code', lang:m[1], lines:code });
      } else if (/^\s*>/.test(line)) {
        const inner = [line.replace(/^\s*>\s?/, '')];
        while (i + 1 < lines.length && /^\s*>/.test(lines[i+1]) && !/^\s*>\s*\[!/.test(lines[i+1])) inner.push(lines[++i].replace(/^\s*>\s?/, ''));
        const c = inner[0].match(/^\[!(NOTE|TIP|WARNING|IMPORTANT|CAUTION)\]\s*(.*)$/i);
        if (c) out.push({ type:'callout', kind:c[1].toUpperCase(), blocks:parse([c[2], ...inner.slice(1)].filter((x, n) => n || x).join('\n')) });
        else out.push({ type:'quote', blocks:parse(inner.join('\n')) });
      } else if (!line.trim()) out.push({ type:'gap' });
      else if ((m = line.match(/^(#{1,3})\s+(.*)$/))) out.push({ type:'h', level:m[1].length, runs:inline(m[2]) });
      else if (/^\s*(-{3,}|\*{3,})\s*$/.test(line)) out.push({ type:'hr' });
      else if ((m = line.match(/^\s*[-*+]\s+\[([ xX])\]\s+(.*)$/))) out.push({ type:'task', done:m[1] !== ' ', runs:inline(m[2]) });
      else if ((m = line.match(/^\s*[-*+]\s+(.*)$/))) out.push({ type:'li', mark:'•', runs:inline(m[1]) });
      else if ((m = line.match(/^\s*(\d+)[.)]\s+(.*)$/))) out.push({ type:'li', mark:m[1] + '.', runs:inline(m[2]) });
      else out.push({ type:'p', runs:inline(line) });
    }
    return out;
  }

  // ---------- code colouring ----------
  const KW = new Set(('const let var function return if else elif for while do switch case break continue new class extends import from export default async await try catch finally throw typeof instanceof this null undefined true false None True False def in is not and or with as lambda pass yield self print public private static void int float char bool string struct SELECT FROM WHERE INSERT UPDATE DELETE echo fi then done').split(' '));
  function highlight(line, lang, pal) {
    const hash = /^(py|python|sh|bash|shell|yaml|yml|rb|ruby|toml)$/i.test(lang);
    const re = new RegExp(`(${hash ? '#.*$' : '\\/\\/.*$|\\/\\*.*?\\*\\/|<!--.*?-->'})|("(?:\\\\.|[^"\\\\])*"|'(?:\\\\.|[^'\\\\])*'|\`(?:\\\\.|[^\`\\\\])*\`)|(\\b\\d+(?:\\.\\d+)?\\b)|([A-Za-z_$][\\w$]*)(?=\\s*\\()|([A-Za-z_$][\\w$]*)`, 'g');
    const out = []; let last = 0, m;
    while ((m = re.exec(line))) {
      if (m.index > last) out.push([line.slice(last, m.index), pal.plain]);
      const c = m[1] ? pal.com : m[2] ? pal.str : m[3] ? pal.num : m[4] ? (KW.has(m[4]) ? pal.kw : pal.fn) : (KW.has(m[5]) ? pal.kw : pal.plain);
      out.push([m[0], c]); last = re.lastIndex;
    }
    if (last < line.length) out.push([line.slice(last), pal.plain]);
    return out;
  }
  const CODE_PAL = {
    dark:  { plain:'#d8dce6', com:'#7d8597', str:'#9fd6a0', num:'#f0b072', kw:'#c79bf2', fn:'#82b5ff' },
    light: { plain:'#262a33', com:'#747b88', str:'#1d7a3a', num:'#a35200', kw:'#7b36b8', fn:'#1a5ac4' },
  };

  // ---------- measuring + wrapping ----------
  const seg = window.Intl && Intl.Segmenter ? new Intl.Segmenter() : null;
  const graphemes = s => seg ? Array.from(seg.segment(s), x => x.segment) : Array.from(s);

  function fontFor(run, st, size) {
    const italic = run.i ? (st.italic ? 'normal' : 'italic') : (st.italic ? 'italic' : 'normal');
    const weight = run.b ? (st.weight >= 700 ? 900 : 700) : st.weight;
    const fam = run.code ? 'JetBrains Mono' : st.font;
    return `${italic} ${weight} ${(run.code ? size * .86 : size).toFixed(2)}px ${stack(fam)}`;
  }
  function spacing(ctx, st, size, text) {
    if ('letterSpacing' in ctx) ctx.letterSpacing = (/[\u0900-\u097F]/.test(text) ? 0 : st.ls * size) + 'px';
  }
  function widthOf(ctx, run, text, st, size) {
    ctx.font = fontFor(run, st, size); spacing(ctx, st, size, text);
    return ctx.measureText(text).width;
  }
  // runs -> lines of pieces [{text, run, w}]
  function wrap(ctx, runs, st, size, max) {
    const words = []; let cur = null;
    for (const run of runs) {
      for (const part of run.text.split(/(\s+)/)) {
        if (!part) continue;
        if (/^\s+$/.test(part)) { words.push({ space:true, pieces:[{ text:' ', run, w:widthOf(ctx, run, ' ', st, size) }] }); cur = null; continue; }
        if (!cur) { cur = { pieces:[] }; words.push(cur); }
        cur.pieces.push({ text:part, run, w:widthOf(ctx, run, part, st, size) });
      }
    }
    const lines = [[]]; let x = 0;
    const push = p => { lines[lines.length-1].push(p); x += p.w; };
    const br = () => { const l = lines[lines.length-1]; while (l.length && l[l.length-1].text === ' ') l.pop(); lines.push([]); x = 0; };
    for (const word of words) {
      const w = word.pieces.reduce((a, p) => a + p.w, 0);
      if (word.space) { if (x > 0) push(word.pieces[0]); continue; }
      if (x + w > max && x > 0) br();
      if (w <= max) word.pieces.forEach(push);
      else for (const p of word.pieces) for (const g of graphemes(p.text)) {
        const gw = widthOf(ctx, p.run, g, st, size);
        if (x + gw > max && x > 0) br();
        push({ text:g, run:p.run, w:gw });
      }
    }
    return lines;
  }
  const lineWidth = l => l.reduce((a, p) => a + p.w, 0);

  // ---------- layout: har block ko {h, draw(x,y)} banao ----------
  function layout(ctx, blocks, st, size, max, env, depth = 0) {
    const items = [], C = env.colors;

    function textItem(runs, o = {}) {
      const s = o.size || size, sty = o.style || st, indent = o.indent || 0;
      let lines = wrap(ctx, runs, sty, s, max - indent);
      // 2-4 line wale text ko balance karo, taaki aakhri line mein akela shabd na bache
      if (depth === 0 && !indent && lines.length > 1 && lines.length < 8) {
        let lo = max * .5, hi = max;
        for (let i = 0; i < 8; i++) {
          const mid = (lo + hi) / 2, test = wrap(ctx, runs, sty, s, mid);
          if (test.length > lines.length) lo = mid; else hi = mid;
        }
        lines = wrap(ctx, runs, sty, s, hi);
      }
      const lh = s * (o.lh || sty.lh);
      const align = indent ? 'left' : (o.align || sty.align);
      return {
        h: lines.length * lh, kind:'text', lines, lh, size:s, align, indent,
        draw(x, y) {
          lines.forEach((l, n) => {
            const w = lineWidth(l);
            let cx = x + indent + (align === 'center' ? (max - indent - w) / 2 : align === 'right' ? max - indent - w : 0);
            const mid = y + n * lh + lh / 2;
            if (env.line && depth === 0 && w > 0) env.line(cx, mid, w, s, lh);
            ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
            const by = mid + s * .34;
            for (const p of l) {
              const r = p.run;
              if (r.hl) { ctx.fillStyle = rgba(C.accent, .28); ctx.fillRect(cx, mid - s * .55, p.w + .5, s * 1.14); }
              if (r.code) { ctx.fillStyle = rgba(C.text, .1); ctx.fillRect(cx, mid - s * .56, p.w + .5, s * 1.16); }
              ctx.font = fontFor(r, sty, s); spacing(ctx, sty, s, p.text);
              if (env.wall) { // ubhre hue akshar: pehle parchhai, phir motai
                const u = env.u;
                ctx.fillStyle = 'rgba(0,0,0,.05)';
                for (let k = 1; k <= 8; k++) ctx.fillText(p.text, cx + k * 1.5 * u, by + k * 2.6 * u);
                ctx.fillStyle = '#000';
                for (let k = 4; k >= 1; k--) ctx.fillText(p.text, cx + k * .7 * u, by + k * u);
              }
              ctx.fillStyle = r.c ? (r.c === true ? C.accent : r.c) : o.color || C.text;
              ctx.fillText(p.text, cx, by);
              if (r.s) { ctx.fillRect(cx, mid + s * .04, p.w + .5, Math.max(1, s * .06)); }
              cx += p.w;
            }
          });
        },
      };
    }

    function boxed(innerBlocks, color, header) {
      const pad = size * .8, bar = Math.max(2, size * .13);
      const sty = { ...st, align:'left', lh:Math.min(st.lh, 1.5), font: st.font === 'Caveat' ? 'Caveat' : st.font, ls:0 };
      const inner = layout(ctx, innerBlocks, sty, size, max - pad * 2 - bar, env, depth + 1);
      const headH = header ? size * 1.6 : 0;
      const h = pad * 1.6 + headH + inner.h;
      return { h, draw(x, y) {
        ctx.fillStyle = rgba(color, env.mode === 'dark' ? .11 : .08); ctx.fillRect(x, y, max, h);
        ctx.fillStyle = color; ctx.fillRect(x, y, bar, h);
        if (header) {
          const s = size * .82, cy = y + pad * .8 + s * .55, ix = x + bar + pad;
          ctx.strokeStyle = color; ctx.lineWidth = Math.max(1.5, s * .09);
          ctx.beginPath();
          if (/WARNING|CAUTION/.test(header)) { ctx.moveTo(ix + s * .5, cy - s * .48); ctx.lineTo(ix + s, cy + s * .42); ctx.lineTo(ix, cy + s * .42); ctx.closePath(); }
          else ctx.arc(ix + s * .5, cy, s * .46, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
          ctx.font = `700 ${s * .6}px ${stack('Inter')}`;
          ctx.fillText(header === 'TIP' ? '✓' : header === 'NOTE' ? 'i' : '!', ix + s * .5, cy + (/WARNING|CAUTION/.test(header) ? s * .1 : s * .02));
          ctx.textAlign = 'left'; ctx.font = `700 ${s}px ${stack(st.font)}`;
          ctx.fillText(CALLOUT[header][0], ix + s * 1.4, cy);
        }
        inner.draw(x + bar + pad, y + pad * .8 + headH);
      } };
    }

    function codeItem(b) {
      const s = size * (st.font === 'JetBrains Mono' ? .78 : .66), lh = s * 1.65, pad = s * 1.3, head = b.lang ? s * 1.8 : 0;
      const mono = { ...st, font:'JetBrains Mono', weight:st.weight >= 700 ? 700 : 400, italic:st.italic, ls:0 };
      ctx.font = fontFor({}, mono, s); spacing(ctx, mono, s, '');
      const cw = ctx.measureText('m').width, cols = Math.max(8, Math.floor((max - pad * 2) / cw));
      const pal = CODE_PAL[env.mode], rows = [];
      for (const line of b.lines) {
        const toks = highlight(line.replace(/\t/g, '  '), b.lang, pal);
        let row = [], n = 0;
        for (const [text, color] of toks) {
          let chars = graphemes(text);
          if (n + chars.length > cols && n > 0 && chars.length <= cols - 2) { rows.push(row); row = [['  ', color]]; n = 2; }
          while (n + chars.length > cols) { row.push([chars.slice(0, cols - n).join(''), color]); chars = chars.slice(cols - n); rows.push(row); row = []; n = 0; }
          row.push([chars.join(''), color]); n += chars.length;
        }
        rows.push(row);
      }
      const h = pad * 1.6 + head + rows.length * lh;
      return { h, draw(x, y) {
        ctx.fillStyle = rgba(C.text, env.mode === 'dark' ? .06 : .045);
        ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, max, h, s * .5) : ctx.rect(x, y, max, h); ctx.fill();
        ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.font = fontFor({}, mono, s); spacing(ctx, mono, s, '');
        if (b.lang) { ctx.fillStyle = pal.com; ctx.fillText(b.lang, x + pad, y + pad * .8 + s * .4); }
        rows.forEach((row, n) => {
          let cx = x + pad; const cy = y + pad * .8 + head + n * lh + lh / 2;
          for (const [text, color] of row) { ctx.fillStyle = color; ctx.fillText(text, cx, cy); cx += ctx.measureText(text).width; }
        });
      } };
    }

    let first = true;
    for (const b of blocks) {
      let it;
      if (b.type === 'gap') it = { h: size * .7, gap:true, draw() {} };
      else if (b.type === 'p') {
        const big = depth === 0 && first && st.decor === 'firstbig';
        it = textItem(b.runs, big ? { size:size * 1.85, lh:1.2 } : {});
        if (big) it.after = size * .6;
      } else if (b.type === 'h') {
        const k = [1.75, 1.4, 1.15][b.level - 1];
        it = textItem(b.runs, { size:size * k, lh:1.25, style:{ ...st, weight:700 } });
        it.after = size * .35;
      } else if (b.type === 'li' || b.type === 'task') {
        const indent = size * 1.45;
        const runs = b.type === 'task' && b.done ? b.runs.map(r => ({ ...r })) : b.runs;
        it = textItem(runs, { indent, color: b.done ? rgba(C.text, .55) : null });
        const draw = it.draw, lh = it.lh;
        it.draw = (x, y) => {
          draw(x, y);
          const cy = y + lh / 2;
          if (b.type === 'li') {
            ctx.fillStyle = C.accent; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.font = `700 ${size}px ${stack(st.font)}`;
            ctx.fillText(b.mark, x + size * .2, cy);
          } else {
            const q = size * .82, qx = x + size * .08, qy = cy - q / 2;
            ctx.lineWidth = Math.max(1.5, size * .07); ctx.strokeStyle = b.done ? C.accent : rgba(C.text, .5);
            ctx.strokeRect(qx, qy, q, q);
            if (b.done) { ctx.strokeStyle = C.accent; ctx.lineWidth = Math.max(2, size * .11); ctx.beginPath(); ctx.moveTo(qx + q * .2, qy + q * .52); ctx.lineTo(qx + q * .43, qy + q * .74); ctx.lineTo(qx + q * .82, qy + q * .26); ctx.stroke(); }
          }
        };
      } else if (b.type === 'hr') {
        it = { h:size * 1.2, draw(x, y) { ctx.fillStyle = rgba(C.text, .25); ctx.fillRect(x, y + size * .6, max, Math.max(1, size * .05)); } };
      } else if (b.type === 'code') it = codeItem(b);
      else if (b.type === 'callout') it = boxed(b.blocks, CALLOUT[b.kind][env.mode === 'dark' ? 1 : 2], b.kind);
      else it = boxed(b.blocks, C.accent, null);
      first = false;
      items.push(it);
    }
    let h = 0;
    items.forEach((it, n) => { it.y = h; h += it.h + (it.after || 0) + (n < items.length - 1 && /code|callout|quote/.test(blocks[n].type) ? size * .5 : 0); });
    return { h, items, draw(x, y) { items.forEach(it => it.draw(x, y + it.y)); } };
  }

  // ---------- background textures ----------
  let noise;
  function texture(ctx, kind, W, H, u, color) {
    if (kind === 'grain') {
      if (!noise) {
        noise = document.createElement('canvas'); noise.width = noise.height = 256;
        const n = noise.getContext('2d'), d = n.createImageData(256, 256);
        let seed = 7;
        for (let i = 0; i < d.data.length; i += 4) { seed = (seed * 16807) % 2147483647; const v = seed % 256; d.data[i] = d.data[i+1] = d.data[i+2] = v; d.data[i+3] = 22; }
        n.putImageData(d, 0, 0);
      }
      ctx.save(); ctx.fillStyle = ctx.createPattern(noise, 'repeat'); ctx.fillRect(0, 0, W, H); ctx.restore();
    } else if (kind === 'dots' || kind === 'grid') {
      const step = 44 * u;
      ctx.fillStyle = rgba(color, kind === 'dots' ? .14 : .055);
      if (kind === 'dots') { for (let x = step / 2; x < W; x += step) for (let y = step / 2; y < H; y += step) ctx.fillRect(x, y, 2.6 * u, 2.6 * u); }
      else { for (let x = step / 2; x < W; x += step) ctx.fillRect(x, 0, 1.3 * u, H); for (let y = step / 2; y < H; y += step) ctx.fillRect(0, y, W, 1.3 * u); }
    } else if (kind === 'lines') {
      ctx.fillStyle = rgba(color, .08);
      for (let y = 60 * u; y < H; y += 60 * u) ctx.fillRect(0, y, W, 1.4 * u);
    }
  }

  // ---------- extra textures and decorations ----------
  function extras(ctx, tex, decor, W, H, u, c, a) {
    const each = (step, fn) => { for (let y = step / 2, r = 0; y < H; y += step, r++) for (let x = step / 2 + (r % 2) * step / 2; x < W; x += step) fn(x, y); };
    const line = (pts) => { ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke(); };
    const ring = (x, y, r, fill) => { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); fill ? ctx.fill() : ctx.stroke(); };
    ctx.save(); ctx.strokeStyle = ctx.fillStyle = rgba(c, .1); ctx.lineWidth = 2 * u;
    if (tex === 'diagonal') for (let x = -H; x < W; x += 34 * u) line([[x, H], [x + H, 0]]);
    if (tex === 'checks') each(80 * u, (x, y) => { ctx.fillStyle = rgba(c, .045); ctx.fillRect(x, y, 40 * u, 40 * u); });
    if (tex === 'plus') each(70 * u, (x, y) => { line([[x - 8 * u, y], [x + 8 * u, y]]); line([[x, y - 8 * u], [x, y + 8 * u]]); });
    if (tex === 'waves') for (let y = 40 * u; y < H; y += 56 * u) line(Array.from({ length:121 }, (_, i) => [W * i / 120, y + Math.sin(i / 3) * 12 * u]));
    if (tex === 'stars') for (let i = 1; i < 240; i++) { ctx.fillStyle = rgba(c, .15 + (i % 5) * .1); ring((i * 7919 % 1009) / 1009 * W, (i * 6271 % 997) / 997 * H, (1 + i % 3) * u, true); }
    if (tex === 'circles') for (let r = 80 * u; r < Math.hypot(W, H); r += 80 * u) ring(W, H, r);
    if (tex === 'rays') for (let i = 0; i < 24; i += 2) { ctx.fillStyle = rgba(c, .04); ctx.beginPath(); ctx.moveTo(W / 2, H); ctx.arc(W / 2, H, Math.hypot(W, H), i * Math.PI / 24 + Math.PI, (i + 1) * Math.PI / 24 + Math.PI); ctx.fill(); }
    if (tex === 'glow' || tex === 'vignette') { const v = tex === 'vignette', g = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.hypot(W, H) / 1.7); g.addColorStop(0, v ? 'rgba(0,0,0,0)' : rgba(a, .32)); g.addColorStop(1, v ? 'rgba(0,0,0,.5)' : rgba(a, 0)); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
    if (tex === 'gradient') { const g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0, rgba(a, .35)); g.addColorStop(.6, rgba(a, 0)); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
    ctx.strokeStyle = ctx.fillStyle = a; ctx.lineWidth = 4 * u;
    const m = 45 * u, k = 110 * u;
    if (decor === 'corners') [[m, m, 1, 1], [W - m, m, -1, 1], [m, H - m, 1, -1], [W - m, H - m, -1, -1]].forEach(([x, y, i, j]) => line([[x + i * k, y], [x, y], [x, y + j * k]]));
    if (decor === 'dframe') [m, m + 16 * u].forEach(p => ctx.strokeRect(p, p, W - 2 * p, H - 2 * p));
    if (decor === 'bars') { ctx.fillRect(0, 0, W, 18 * u); ctx.fillRect(0, H - 18 * u, W, 18 * u); }
    if (decor === 'sun') { ctx.globalAlpha = .85; ring(W * .8, H * .84, 120 * u, true); }
    if (decor === 'moon') { ctx.beginPath(); ctx.arc(W * .82, H * .17, 70 * u, .5, 4.2); ctx.quadraticCurveTo(W * .82, H * .17 + 20 * u, W * .82 + 61 * u, H * .17 + 34 * u); ctx.fill(); }
    if (decor === 'rings') [130, 210, 290].forEach((r, i) => { ctx.globalAlpha = .7 - i * .2; ring(W, 0, r * u); });
    if (decor === 'band') { ctx.globalAlpha = .8; [0, 34, 68].forEach(o => line([[W - (260 - o) * u, H], [W, H - (260 - o) * u]])); }
    if (decor === 'mountains') [[.25, .18], [.45, .12]].forEach(([al, ht], i) => { ctx.globalAlpha = al; ctx.beginPath(); ctx.moveTo(0, H); [0, .2, .38, .6, .8, 1].forEach((x, j) => ctx.lineTo(W * x, H * (1 - ht * ((j + i) % 2 ? 1 : .35)))); ctx.lineTo(W, H); ctx.fill(); });
    ctx.restore();
  }

  function candle(ctx, W, H, u, mob) {
    const x = W * (mob ? .5 : .73), base = H * (mob ? .86 : .9), s = u * (mob ? 1.1 : 1);
    ctx.save();
    const oval = (cx, cy, rx, ry, fill) => { ctx.fillStyle = fill; ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, 7); ctx.fill(); };
    const glow = ctx.createRadialGradient(x, base - 230 * s, 0, x, base - 230 * s, 420 * s);
    glow.addColorStop(0, 'rgba(255,150,40,.28)'); glow.addColorStop(1, 'rgba(255,150,40,0)');
    ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
    const wax = ctx.createLinearGradient(0, base, 0, H);
    wax.addColorStop(0, '#e8c58a'); wax.addColorStop(1, '#120a04');
    ctx.fillStyle = wax; ctx.fillRect(x - 85 * s, base, 170 * s, H - base);
    oval(x, base, 85 * s, 20 * s, '#b98a4e'); oval(x, base, 55 * s, 11 * s, '#f4d9a0');
    ctx.fillStyle = '#1a0f08'; ctx.fillRect(x - 4 * s, base - 55 * s, 8 * s, 55 * s);
    const flame = (w, h, y, stops) => {
      const g = ctx.createLinearGradient(0, y - h, 0, y); stops.forEach(([o, c]) => g.addColorStop(o, c));
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x, y - h);
      ctx.bezierCurveTo(x + w * .35, y - h * .6, x + w, y - h * .32, x, y);
      ctx.bezierCurveTo(x - w, y - h * .32, x - w * .35, y - h * .6, x, y - h); ctx.fill();
    };
    ctx.shadowColor = '#ff9d2e'; ctx.shadowBlur = 60 * s;
    flame(78 * s, 380 * s, base - 40 * s, [[0, '#b4480c'], [.35, '#ffb338'], [.75, '#fff3c4'], [1, '#6a7cff']]);
    ctx.shadowBlur = 20 * s;
    flame(36 * s, 210 * s, base - 70 * s, [[0, '#ffe08a'], [.5, '#ffffff'], [1, '#ffd9a0']]);
    ctx.restore();
  }

  // ---------- grunge stamp: har line ek rough paint bar ----------
  function grunge(ctx, W, H, u, cfg, mob, colors) {
    let seed = 41;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const dot = (x, y, r) => { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); };
    const count = Math.round(W * H / (u * u) / 2200);
    for (let i = 0; i < count; i++) {
      ctx.globalAlpha = .12 + rnd() * .45;
      ctx.fillStyle = i % 40 ? colors.text : colors.accent;
      dot(rnd() * W, rnd() * H, (rnd() ** 4 * 5 + .7) * u);
    }
    ctx.globalAlpha = 1;
    const rows = cfg.text.split('\n').map(raw => {
      const own = raw.match(/\{\{(#[0-9a-fA-F]{6})\|/);
      const word = raw.replace(/\{\{(?:#[0-9a-fA-F]{6}\|)?|\}\}|\*\*|__|~~|==|`/g, '').replace(/^\s*(?:#+|>|[-*]\s)\s*/, '').trim();
      return { word:word.toUpperCase(), color:own ? own[1] : raw.includes('{{') ? colors.accent : null };
    }).filter(l => l.word);
    // lambi line ko khud todo: text jitna lamba, har patti mein utne zyada akshar (phone par kam)
    const chars = rows.reduce((n, l) => n + l.word.length, 0);
    const limit = Math.max(13, Math.round(Math.sqrt(chars * (mob ? 2.8 : 5.5))));
    const lines = rows.flatMap(l => {
      if (l.word.length <= limit + 2) return [l];
      const parts = [];
      let part = '';
      for (const w of l.word.split(/\s+/)) {
        if (part && (part + ' ' + w).length > limit) { parts.push(part); part = w; }
        else part = part ? part + ' ' + w : w;
      }
      parts.push(part);
      // aakhri patti par akela shabd na bache
      const n = parts.length;
      if (n > 1 && !parts[n - 1].includes(' ')) {
        const prev = parts[n - 2].split(' ');
        if (prev.length > 2) { parts[n - 1] = prev.pop() + ' ' + parts[n - 1]; parts[n - 2] = prev.join(' '); }
      }
      return parts.map(word => ({ word, color:l.color }));
    });
    if (!lines.length) return;
    // grunge bhi position follow kare (drag se text hilta hai), default par kuch nahi badalta
    const offG = (cfg.pos && cfg.pos[mob ? 'mobile' : 'laptop']) || { x:0, y:0 };
    const dx = (offG.x || 0) * W, dy = (offG.y || 0) * H;
    const weight = /[\u0900-\u097F]/.test(cfg.text) ? 800 : 400; // Hindi bhi mota dikhe
    const font = s => `${weight} ${s}px "Anton", "Noto Sans Devanagari", Impact, sans-serif`;
    ctx.font = font(100);
    const widest = Math.max(...lines.map(l => ctx.measureText(l.word).width));
    const maxW = W * Math.min(.86, (mob ? .76 : .42) * cfg.widthK);
    const s = Math.min(maxW / widest * 100 * cfg.sizeK, W * .86 / widest * 100, H * .66 / (lines.length * 1.2), u * 160 * cfg.sizeK);
    const step = s * 1.2, top = H * (mob ? .54 : .5) - step * lines.length / 2;
    const cycle = [colors.text, rgba(colors.text, .64), colors.accent];
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    lines.forEach((l, i) => {
      const color = l.color || (i === lines.length - 1 ? colors.accent : cycle[i % 2]);
      ctx.font = font(s);
      const w = ctx.measureText(l.word).width + s * .44, h = s * 1.14;
      ctx.save();
      ctx.translate(W / 2 + (i % 2 ? -1 : 1) * s * .09 + dx, top + step * (i + .5) + dy);
      ctx.rotate((rnd() - .5) * .035);
      ctx.fillStyle = color; ctx.beginPath();
      const n = 36, j = () => (rnd() - .5) * s * .09;
      for (let k = 0; k <= n; k++) ctx.lineTo(-w / 2 + w * k / n, -h / 2 + j());
      for (let k = n; k >= 0; k--) ctx.lineTo(-w / 2 + w * k / n + j(), h / 2 + j());
      ctx.fill();
      for (let k = 0; k < 150; k++) {
        const side = k % 2 ? -1 : 1;
        dot(side * w / 2 + (rnd() - .5) * s * .3, (rnd() - .5) * h, rnd() ** 3 * s * .03);
        dot((rnd() - .5) * w, side * h / 2 + (rnd() - .5) * s * .2, rnd() ** 3 * s * .03);
      }
      if (i === lines.length - 1) for (let k = 0; k < 3; k++) {
        const x = (rnd() - .5) * w * .8, len = s * (.2 + rnd() * .4), t = s * .035;
        ctx.fillRect(x - t / 2, h / 2 - t, t, len); dot(x, h / 2 + len - t, t * .9);
      }
      ctx.fillStyle = colors.bg; ctx.fillText(l.word, 0, s * .03);
      ctx.fillStyle = color;
      for (let k = 0; k < 420; k++) dot((rnd() - .5) * w, (rnd() - .5) * h * .86, rnd() ** 3 * s * .022);
      ctx.restore();
    });
    if (cfg.author) {
      let a = Math.max(26 * u, s * .4);
      const label = '— ' + cfg.author, fontAt = z => `700 ${z}px "Manrope", "Noto Sans Devanagari", sans-serif`;
      ctx.font = fontAt(a);
      const tw = ctx.measureText(label).width;   // lamba naam kinare se bahar na jaye
      if (tw > W * .9) { a = a * (W * .9 / tw); ctx.font = fontAt(a); }
      ctx.fillStyle = colors.text;
      ctx.fillText(label, W / 2 + dx, top + step * lines.length + Math.max(s * .55, a * 1.6) + dy);
    }
  }

  // ---------- main ----------
  // cfg: merged template + edits; device: 'laptop' | 'mobile'
  function wallpaper(ctx, W, H, cfg, device) {
    const mob = device === 'mobile', u = Math.min(W, H) / 1000, mode = cfg.mode;
    const g = mob ? cfg.m : cfg;
    const colors = colorsFor(cfg), tone = colors.tone;
    ctx.save();
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
    ctx.fillStyle = colors.bg; ctx.fillRect(0, 0, W, H);
    texture(ctx, cfg.tex, W, H, u, colors.text);
    if (cfg.photo && api.photo) { // apni photo, upar halka andhera taaki text padha jaye
      const p = api.photo, k = Math.max(W / p.width, H / p.height);
      ctx.drawImage(p, (W - p.width * k) / 2, (H - p.height * k) / 2, p.width * k, p.height * k);
      ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(0, 0, W, H);
    }
    if (cfg.decor === 'grunge') { grunge(ctx, W, H, u, cfg, mob, colors); ctx.restore(); return; }
    if (cfg.decor === 'candle') candle(ctx, W, H, u, mob);
    extras(ctx, cfg.tex, cfg.decor, W, H, u, colors.text, colors.accent);
    if (cfg.decor === 'wall') {
      const light = ctx.createRadialGradient(W * .56, H * (mob ? .4 : .34), 0, W * .56, H * (mob ? .4 : .34), Math.max(W, H) * .6);
      light.addColorStop(0, 'rgba(255,255,255,.22)'); light.addColorStop(.45, 'rgba(255,255,255,.04)'); light.addColorStop(1, `rgba(0,0,0,${tone === 'dark' ? .6 : .18})`);
      ctx.fillStyle = light; ctx.fillRect(0, 0, W, H);
      texture(ctx, 'grain', W, H, u, colors.text);
      // upar ek lamp
      const lw = 110 * u, lh = (mob ? 270 : 180) * u, lx = W - lw - (mob ? 70 : 170) * u;
      ctx.fillStyle = '#0c0c0d'; ctx.fillRect(lx, 0, lw, lh);
      ctx.beginPath(); ctx.ellipse(lx + lw / 2, lh, lw / 2, lw * .2, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,248,230,.6)'; ctx.beginPath(); ctx.ellipse(lx + lw / 2, lh, lw * .36, lw * .12, 0, 0, Math.PI * 2); ctx.fill();
    }

    const st = { font:cfg.font, weight:cfg.weight, italic:cfg.italic, lh:cfg.lh, ls:cfg.ls, align:cfg.align, decor:cfg.decor };
    let text = cfg.text;
    if (cfg.marks && text.trim()) text = '“' + text.trim() + '”';
    const blocks = parse(text);
    const max = W * Math.min(.94, g.w * cfg.widthK);
    const maxH = H * (mob ? .6 : .78);
    // phone par chhota text padha nahi jata, isliye chhote size ko zyada badhao
    const mobK = cfg.size <= 44 ? 1.28 : cfg.size <= 60 ? 1.14 : 1.03;
    let size = cfg.size * u * cfg.sizeK * (mob ? mobK * (g.k || 1) : 1);

    const env = { mode:tone, colors, u, wall:cfg.decor === 'wall' };
    if (cfg.decor === 'marker') env.line = (x, mid, w, s) => { ctx.fillStyle = rgba(colors.accent, tone === 'dark' ? .22 : .14); ctx.fillRect(x - s * .25, mid - s * .72, w + s * .5, s * 1.44); };
    if (cfg.decor === 'ruled') env.line = (x, mid, w, s, lh) => { ctx.fillStyle = rgba(colors.text, .16); ctx.fillRect(x - s, mid + s * .62, w + s * 2, Math.max(1, 1.6 * u)); };

    const authorSize = () => Math.max(28 * u, size * (cfg.size > 70 ? .42 : cfg.size > 45 ? .58 : .8));
    let body = layout(ctx, blocks, st, size, max, env);
    const total = () => body.h + (cfg.author ? authorSize() * 2.8 : 0);
    for (let i = 0; i < 40 && total() > maxH; i++) { size *= .94; body = layout(ctx, blocks, st, size, max, env); }

    const h = total();
    // anchor
    const ax = g.ax * W, ay = g.ay * H;
    const align = cfg.align;
    let x = align === 'center' ? ax - max / 2 : align === 'right' ? ax - max : ax;
    if (align !== cfg.baseAlign) x = align === 'center' ? (W - max) / 2 : align === 'right' ? W - max - W * (mob ? .09 : .08) : W * (mob ? .09 : .08);
    const v = g.v || cfg.v;
    let y = v === 'bottom' ? ay - h : v === 'top' ? ay : ay - h / 2;
    y = Math.max(H * .05, Math.min(y, H * .95 - h));
    const off = cfg.pos[device];
    x += off.x * W; y += off.y * H;

    // jitna text hai uski asli chaudai (decor ke liye)
    let x0 = x + max, x1 = x, lastLine = null;
    for (const it of body.items) {
      if (it.gap) continue;
      if (it.kind !== 'text') { x0 = x; x1 = x + max; continue; }
      it.lines.forEach((l, n) => {
        const w = lineWidth(l); if (!w) return;
        const lx = x + it.indent + (it.align === 'center' ? (max - w) / 2 : it.align === 'right' ? max - w : 0);
        x0 = Math.min(x0, it.indent ? x : lx); x1 = Math.max(x1, lx + w);
        lastLine = { x:lx, w, mid:y + it.y + n * it.lh + it.lh / 2, s:it.size };
      });
    }
    if (x1 < x0) { x0 = x; x1 = x + max; }
    const cx = (x0 + x1) / 2, acc = colors.accent, thin = Math.max(1, 2.2 * u);

    const d = cfg.decor;
    ctx.fillStyle = acc; ctx.strokeStyle = acc; ctx.lineCap = 'round';
    if (d === 'dot') { ctx.beginPath(); ctx.arc(x0 + 8 * u, y - 36 * u, 8 * u, 0, Math.PI * 2); ctx.fill(); }
    if (d === 'vrule') ctx.fillRect(x0 - 38 * u, y + size * .1, 6 * u, body.h - size * .2);
    if (d === 'ornament') { const oy = y - 52 * u; ctx.fillRect(cx - 36 * u, oy, 72 * u, thin); }
    if (d === 'margin') { ctx.fillStyle = rgba(tone === 'dark' ? '#e2767b' : '#c23b45', .55); ctx.fillRect(Math.max(20 * u, x - 40 * u), 0, thin, H); }
    if (d === 'frame') {
      const px = 62 * u, py = 70 * u;
      ctx.strokeStyle = rgba(colors.text, .4); ctx.lineWidth = thin;
      ctx.strokeRect(x0 - px, y - py, x1 - x0 + px * 2, h + py * 2 - 20 * u);
    }
    if (d === 'bigquote') {
      ctx.textAlign = align === 'right' ? 'right' : align === 'left' ? 'left' : 'center'; ctx.textBaseline = 'alphabetic';
      ctx.font = `400 ${size * 3.6}px ${stack('Fraunces')}`;
      ctx.fillText('“', align === 'right' ? x1 : align === 'left' ? x0 : cx, y + size * 1.1 - 40 * u);
    }

    if (d === 'goldquote') {
      ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.font = `700 ${size * 3}px ${stack('Fraunces')}`;
      ctx.fillText('“', Math.max(30 * u, x0 - size * .9), y + size * 1.15);
    }

    body.draw(x, y);

    ctx.fillStyle = acc; ctx.strokeStyle = acc;
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
    if (d === 'cursor' && lastLine) ctx.fillRect(lastLine.x + lastLine.w + lastLine.s * .2, lastLine.mid - lastLine.s * .55, lastLine.s * .55, lastLine.s * 1.1);
    if (d === 'underline' && lastLine) {
      const { x:lx, w, mid, s } = lastLine, uy = mid + s * .72;
      ctx.lineWidth = Math.max(2, s * .055); ctx.beginPath();
      ctx.moveTo(lx, uy + s * .06); ctx.bezierCurveTo(lx + w * .3, uy - s * .07, lx + w * .65, uy + s * .09, lx + w, uy - s * .05); ctx.stroke();
    }

    if (cfg.author) {
      let s = authorSize();
      const label = d === 'split' ? cfg.author : '— ' + cfg.author;
      const fontAt = z => `normal ${cfg.weight >= 700 ? 500 : 400} ${z}px ${stack(cfg.font === 'Instrument Serif' || cfg.font === 'Space Grotesk' ? 'Manrope' : cfg.font)}`;
      ctx.font = fontAt(s);
      let w = ctx.measureText(label).width;
      const wMax = Math.min(W * .9, Math.max(max, W * .55));
      if (w > wMax) { s = Math.max(W * .012, s * (wMax / w)); ctx.font = fontAt(s); w = ctx.measureText(label).width; }  // lamba naam fit karo
      const ay2 = y + body.h + s * 1.9;
      const lx = align === 'right' ? x + max - w : align === 'left' ? (d === 'margin' ? x + max - w : x) : cx - w / 2;
      if (d === 'split') { ctx.fillRect(lx, ay2 - s * 1.25, 90 * u, thin * 1.5); }
      ctx.fillStyle = rgba(colors.text, .68); ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(label, lx, ay2 + (d === 'split' ? s * .1 : 0));
    }
    ctx.restore();
  }

  const api = { wallpaper, parse, inline, colorsFor, FONTS, PALETTE, photo:null };
  return api;
})();
