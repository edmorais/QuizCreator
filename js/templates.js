'use strict';

// ---------------------------------------------------------------------------
// Templates de PowerPoint
//
// Coordenadas e tamanhos em px num quadro de 1280×720 (1 px = 1/96 pol.).
// Cada template define as cores, as fontes, os fundos (desenhados em canvas e
// guardados em slide masters) e como desenha as peças de cada slide.
// ---------------------------------------------------------------------------

const DEFAULT_TEMPLATE = 'atlantico';
const SLIDE_W = 1280;
const SLIDE_H = 720;
const ART_SCALE = 1.5;

const ANSWER_GREEN = '#4ade80'; // destaque das respostas, legível em todos os fundos

const hex = c => c.replace('#', '').toUpperCase();

// Luminância relativa (0 = preto, 1 = branco).
function luminance(color) {
  const n = parseInt(color.slice(1), 16);
  const lin = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * lin(n >> 16) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
}

// Clareia as cores escuras dos temas para se lerem bem sobre fundos escuros.
// As cores já claras (como as da paleta BoldKit) ficam quase como estão,
// para não perderem o tom.
function bright(color, amount = 0.38) {
  const k = amount * Math.max(0, Math.min(1, (0.4 - luminance(color)) / 0.3));
  const n = parseInt(color.slice(1), 16);
  const mix = v => Math.round(v + (255 - v) * k).toString(16).padStart(2, '0');
  return `#${mix(n >> 16)}${mix((n >> 8) & 255)}${mix(n & 255)}`;
}

// ---------------------------------------------------------------------------
// Medir texto (para escolher o tamanho de letra)
// ---------------------------------------------------------------------------

const measureCtx = document.createElement('canvas').getContext('2d');
const SAFETY = 0.95; // o PowerPoint nem sempre parte as linhas como o browser

function textWidth(text, style, size) {
  const family = style.font.replace(/ (SemiBold|Semibold|Condensed)/g, '');
  measureCtx.font = `${style.italic ? 'italic ' : ''}${style.bold ? '700 ' : ''}${size}px "${family}", sans-serif`;
  const shown = style.upper ? text.toLocaleUpperCase('pt-PT') : text;
  return measureCtx.measureText(shown).width * (/Condensed/.test(style.font) ? 0.8 : 1)
    + (style.spacing || 0) * shown.length;
}

function lineCount(text, style, size, width) {
  const limit = width * SAFETY;
  const space = textWidth(' ', style, size);
  let lines = 1;
  let cur = 0;
  for (const word of String(text).split(/\s+/)) {
    const w = textWidth(word, style, size);
    if (cur && cur + space + w > limit) { lines++; cur = 0; }
    cur += (cur ? space : 0) + w;
    if (cur > limit) { lines += Math.floor(cur / limit); cur %= limit; }
  }
  return lines;
}

// Cabe na caixa sem partir palavras ao meio?
function fitsBox(text, style, w, h, size) {
  return lineCount(text, style, size, w) * size * 1.22 <= h
    && String(text).split(/\s+/).every(word => textWidth(word, style, size) <= w * SAFETY);
}

function fitSize(text, style, w, h, max, min = 20) {
  for (let s = max; s >= min; s -= 2) if (fitsBox(text, style, w, h, s)) return s;
  return Math.min(min, max);
}

const MEDIA_GAP = 40;   // entre a imagem e o texto
const PROMPT_MIN = 32;  // tamanho mínimo da pergunta, antes da escala
// Escala de base: os tamanhos dos templates são os máximos de um slide só com texto grande.
const PROMPT_BASE = 0.72;
const ANSWER_BASE = 0.78;

// ---------------------------------------------------------------------------
// Pintor: escreve e desenha num slide, em px
// ---------------------------------------------------------------------------

class Painter {
  constructor(pptx, slide, T) {
    this.pptx = pptx;
    this.s = slide;
    this.T = T;
  }

  text(t, [x, y, w, h], o = {}) {
    const str = o.upper && typeof t === 'string' ? t.toLocaleUpperCase('pt-PT') : t;
    this.s.addText(str, {
      x: x / 96, y: y / 96, w: w / 96, h: h / 96, margin: 0,
      fontFace: o.font || this.T.fonts.text, fontSize: Math.round((o.size || 40) * 0.75 * 2) / 2,
      color: hex(o.color || this.T.c.ink), bold: !!o.bold, italic: !!o.italic,
      align: o.align || 'left', valign: o.valign || 'top',
      ...(o.spacing ? { charSpacing: o.spacing * 0.75 } : {}),
      ...(o.glow ? { glow: { size: o.glow.size, opacity: o.glow.opacity, color: hex(o.glow.color) } } : {}),
      ...(o.paraSpace ? { paraSpaceAfter: o.paraSpace } : {}),
    });
  }

  shape(type, [x, y, w, h], o = {}) {
    this.s.addShape(type, {
      x: x / 96, y: y / 96, w: w / 96, h: h / 96,
      ...(o.fill ? { fill: { color: hex(o.fill), ...(o.alpha !== undefined ? { transparency: Math.round((1 - o.alpha) * 100) } : {}) } } : {}),
      ...(o.line ? { line: { color: hex(o.line), width: (o.lineW || 1) * 0.75 } } : {}),
      ...(o.radius ? { rectRadius: o.radius / 96 } : {}),
      ...(o.glow ? { shadow: { type: 'outer', color: hex(o.glow), blur: 12, offset: 0, angle: 0, opacity: 0.65 } } : {}),
    });
  }

  rect(box, o) { this.shape(this.pptx.ShapeType.rect, box, o); }
  round(box, o) { this.shape(this.pptx.ShapeType.roundRect, box, o); }
  oval(box, o) { this.shape(this.pptx.ShapeType.ellipse, box, o); }
}

// ---------------------------------------------------------------------------
// Fundos (canvas)
// ---------------------------------------------------------------------------

function renderArt(T, art) {
  const canvas = document.createElement('canvas');
  canvas.width = SLIDE_W * ART_SCALE;
  canvas.height = SLIDE_H * ART_SCALE;
  const ctx = canvas.getContext('2d');
  ctx.scale(ART_SCALE, ART_SCALE);
  ctx.fillStyle = T.c.bg;
  ctx.fillRect(0, 0, SLIDE_W, SLIDE_H);
  if (art) art(ctx);
  return canvas;
}

function circle(ctx, x, y, r, { fill, stroke, width = 2, alpha = 1 }) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke(); }
  ctx.restore();
}

function vGradient(ctx, stops) {
  const g = ctx.createLinearGradient(0, 0, 0, SLIDE_H);
  stops.forEach(([at, c]) => g.addColorStop(at, c));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, SLIDE_W, SLIDE_H);
}

// Gerador determinístico: os fundos ficam sempre iguais.
function seeded(seed) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

function stars(ctx, seed, n) {
  const r = seeded(seed);
  for (let i = 0; i < n; i++) circle(ctx, r() * SLIDE_W, r() * SLIDE_H, 0.8 + r() * 1.8, { fill: '#fff', alpha: 0.3 + r() * 0.6 });
}

function contours(ctx, cx, cy, n, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.5;
  for (let i = 0; i < n; i++) {
    ctx.beginPath();
    ctx.ellipse(cx + i * 7, cy - i * 5, 90 + i * 62, 60 + i * 50, -18 * Math.PI / 180, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function fadoStrings(ctx, x0, x1, spread) {
  ctx.strokeStyle = '#c7273a';
  ctx.lineWidth = 1.5;
  ctx.globalAlpha = 0.75;
  for (let i = 0; i < 12; i++) {
    const o = (i - 5.5) * spread;
    ctx.beginPath();
    ctx.moveTo(x0 + o, 760);
    ctx.lineTo(x1 + o * 0.28, -40);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

const VINIL = ['#e8622a', '#e9a820', '#d9405e', '#2a9d8f'];
function vinylRings(ctx, cx, cy, base, step) {
  VINIL.forEach((c, i) => circle(ctx, cx, cy, (base - i * step) / 2, { fill: c }));
  circle(ctx, cx, cy, (base - 4 * step) / 2, { fill: '#1d1410' });
}

function stainedGlass(ctx, x0, w, seed) {
  const COLORS = ['#b3202f', '#1f4fa8', '#d9921a', '#1c7a55', '#5b2c8a'];
  const r = seeded(seed);
  const size = 120;
  ctx.strokeStyle = '#0c0c10';
  ctx.lineWidth = 6;
  for (let y = 0; y < SLIDE_H; y += size) for (let x = x0; x < x0 + w; x += size) {
    const up = ((x - x0) + y) % (size * 2) === 0;
    const tris = up
      ? [[[x, y], [x + size, y], [x, y + size]], [[x + size, y], [x + size, y + size], [x, y + size]]]
      : [[[x, y], [x + size, y], [x + size, y + size]], [[x, y], [x + size, y + size], [x, y + size]]];
    tris.forEach(t => {
      ctx.fillStyle = COLORS[Math.floor(r() * COLORS.length)];
      ctx.beginPath();
      t.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    });
  }
}

const CONFETTI = ['#ff4f9a', '#ffd23c', '#24d1c4'];
function confetti(ctx, spots) {
  spots.forEach(([kind, x, y, c, rot = 0]) => {
    const color = CONFETTI[c];
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot * Math.PI / 180);
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    if (kind === 'z') {
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      for (let i = 0; i < 4; i++) ctx.quadraticCurveTo(20 + i * 40, i % 2 ? 34 : -34, 40 + i * 40, 0);
      ctx.stroke();
    } else if (kind === 't') {
      ctx.beginPath();
      ctx.moveTo(0, -34);
      ctx.lineTo(32, 24);
      ctx.lineTo(-32, 24);
      ctx.closePath();
      ctx.fill();
    } else if (kind === 'd') {
      ctx.beginPath();
      ctx.arc(0, 0, 20, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.arc(0, 0, 26, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  });
}
const SPOTS_BIG = [['z', 90, 90, 0, 8], ['t', 1130, 110, 1, 20], ['o', 1020, 70, 2], ['d', 1210, 240, 0], ['t', 130, 620, 2, -15], ['z', 900, 640, 1, -6], ['d', 60, 420, 1], ['o', 1180, 560, 0], ['d', 300, 660, 0]];
const SPOTS_SMALL = [['z', 1060, 60, 0, 6], ['d', 1236, 130, 1], ['t', 1246, 690, 2, 15], ['o', 34, 690, 1]];

function auroraBlob(ctx, cx, cy, rx, ry, color, alpha) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(rx, ry);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, color + Math.round(alpha * 255).toString(16).padStart(2, '0'));
  g.addColorStop(1, color + '00');
  ctx.fillStyle = g;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}
function aurora(ctx, k) {
  auroraBlob(ctx, 280, 90, 620, 330, '#19e0a0', 0.8 * k);
  auroraBlob(ctx, 740, 0, 560, 360, '#17a9c9', 0.73 * k);
  auroraBlob(ctx, 1180, 100, 520, 360, '#8a4be0', 0.73 * k);
}

// ---------------------------------------------------------------------------
// Peças por omissão (cada template substitui o que precisar)
// ---------------------------------------------------------------------------

const BASE = {
  promptMax: 62,
  optSize: 54,
  optIndent: 78,
  optH: 96,
  optGap: 22,
  wordSize: 58,
  wordH: 170,
  guilPrompt: 46,
  answerSize: 42,
  prompt: {},       // estilo da pergunta
  letter: {},       // estilo das letras A, B, C…
  // Moldura das imagens, quando as outras peças do template também a têm:
  // {line, w} contorno, {shadow, off} sombra dura, {radius} cantos (fração do lado menor).
  frame: null,

  // Escolhas do diálogo de exportação (1 = 100 %).
  scale: { prompt: 1, answer: 1 },
  pSize(v) { return Math.round(v * PROMPT_BASE * this.scale.prompt); },
  aSize(v) { return Math.round(v * ANSWER_BASE * this.scale.answer); },

  promptStyle() { return { font: this.fonts.text, ...this.prompt }; },

  option(p, b, i, txt, size) {
    this.optionLetter(p, b, i, size);
    p.text(txt, [b.x + this.optIndent, b.y, b.w - this.optIndent, b.h], { size, valign: 'middle' });
  },
  optionLetter(p, b, i, size) {
    p.text(LETTERS[i], [b.x, b.y, this.optIndent - 10, b.h], { size, valign: 'middle', font: this.fonts.title, color: this.c.accent, ...this.letter });
  },

  word(p, b, w, size) {
    p.text(w, [b.x, b.y, b.w, b.h], { size, align: 'center', valign: 'middle', font: this.fonts.title });
  },

  guilhotina(p, q) {
    const A = this.guilArea || this.area;
    const align = this.prompt.align || 'left';
    p.text(promptOf(q), [A.x, A.y, A.w, 70], { ...this.promptStyle(), size: Math.min(56, this.pSize(this.guilPrompt * 1.15)), align });
    const gap = 26;
    const top = A.y + 92;
    const w = (A.w - gap) / 2;
    const h = Math.min(this.wordH, (A.y + A.h - top - gap) / 2);
    const size = Math.min(...q.words.map(word => fitSize(word || '?', this.wordStyle(), w - 30, h, this.aSize(this.wordSize), 20)));
    q.words.forEach((word, i) => this.word(p, { x: A.x + (i % 2) * (w + gap), y: top + Math.floor(i / 2) * (h + gap), w, h }, word.trim() || '?', size, i));
  },
  wordStyle() { return { font: this.fonts.title }; },

  // Slide só com a resposta, em destaque (apresentação de respostas).
  answerBlock(p, q) {
    const A = this.area;
    const bold = this.answerBold;
    if (q.type === 'match' && q.pairs.length) {
      const n = q.pairs.length;
      const h = Math.min(90, (A.h - 12 * (n - 1)) / n);
      const leftW = A.w * 0.54;
      const rightW = A.w - leftW - 30;
      const style = { font: this.fonts.text, bold };
      const size = Math.min(...q.pairs.flatMap(pair => [
        fitSize(pair.left, { font: this.fonts.text }, leftW - 66, h, this.aSize(48), 18),
        fitSize(pair.right, style, rightW - 66, h, this.aSize(48), 18),
      ]));
      const top = A.y + breathing(A.h, n * h + (n - 1) * 12);
      q.pairs.forEach((pair, i) => {
        const y = top + i * (h + 12);
        const right = A.x + leftW + 30;
        p.text(LETTERS[i], [A.x, y, 56, h], { size, font: this.fonts.title, color: this.c.accent, valign: 'middle' });
        p.text(pair.left, [A.x + 62, y, leftW - 62, h], { size, valign: 'middle' });
        p.text(String(matchNumber(q, i)), [right, y, 56, h], { size, bold, font: this.fonts.title, color: ANSWER_GREEN, valign: 'middle' });
        p.text(pair.right, [right + 62, y, rightW - 62, h], { size, bold, color: ANSWER_GREEN, valign: 'middle' });
      });
      return;
    }
    const answer = answerOf(q) || '?';
    const size = fitSize(answer, { font: this.fonts.title, bold }, A.w, A.h - 40, this.aSize(120), 26);
    p.text(answer, [A.x, A.y, A.w, A.h - 40], { font: this.fonts.title, size, bold, color: ANSWER_GREEN, align: 'center', valign: 'middle' });
  },
  answerBold: true,

  reveal(p, q) {
    const A = this.area;
    const answer = answerOf(q) || '?';
    p.text(q.question, [A.x, A.y, A.w, 130], { size: fitSize(q.question, { font: this.fonts.text }, A.w, 130, this.pSize(44), 20), color: this.c.muted, align: 'center', valign: 'middle' });
    const size = fitSize(answer, { font: this.fonts.title }, A.w, 280, this.aSize(130), 30);
    p.text(answer, [A.x, A.y + 150, A.w, 300], { font: this.fonts.title, size, color: this.c.accent, align: 'center', valign: 'middle' });
  },
};

// ---------------------------------------------------------------------------
// BoldKit (claro e escuro): o estilo da pré-visualização. Cartão com contorno
// grosso e sombra dura, faixa na cor do tema, etiqueta do tema, número numa
// caixa amarela e resposta numa caixa verde.
// ---------------------------------------------------------------------------

const BK_DARK_TEXT = '#1f1919';
const BK_CARD = { x: 40, y: 30, w: 1188, h: 636 };
const BK_SHADOW = 12;

function mixColor(a, b, t) {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = s => Math.round(((pa >> s) & 255) * t + ((pb >> s) & 255) * (1 - t)).toString(16).padStart(2, '0');
  return `#${ch(16)}${ch(8)}${ch(0)}`;
}
const onColor = color => (luminance(color) > 0.3 ? BK_DARK_TEXT : '#ffffff');

function bkCardArt(c, fill) {
  return ctx => {
    const { x, y, w, h } = BK_CARD;
    ctx.fillStyle = c.shadow;
    ctx.fillRect(x + BK_SHADOW, y + BK_SHADOW, w, h);
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = c.line;
    ctx.lineWidth = 4;
    ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
  };
}

function boldkitTemplate(dark) {
  const c = dark
    ? { bg: '#1d1616', panel: '#202027', ink: '#f8f6f6', muted: '#b3a9a9', accent: '#f37373', line: '#f8f6f6', shadow: '#000000' }
    : { bg: '#f8f6f6', panel: '#ffffff', ink: BK_DARK_TEXT, muted: '#685a5a', accent: '#c93a3a', line: BK_DARK_TEXT, shadow: BK_DARK_TEXT };
  Object.assign(c, { primary: '#f37373', pop: '#ffe46b', success: '#7ae6b4' });
  const box = (p, b, fill, lineW = 3, shadow = 6) => {
    if (shadow) p.rect([b.x + shadow, b.y + shadow, b.w, b.h], { fill: c.shadow });
    p.rect([b.x, b.y, b.w, b.h], { fill, line: c.line, lineW });
  };
  return {
    id: dark ? 'boldkit-escuro' : 'boldkit-claro',
    name: dark ? 'BoldKit escuro' : 'BoldKit claro',
    blurb: dark ? 'Como a pré-visualização, em modo escuro: cartões, contornos e sombras duras'
      : 'Como a pré-visualização: cartões brancos, contornos grossos e sombras duras',
    fonts: { title: 'Segoe UI', text: 'Segoe UI', label: 'Segoe UI' },
    c,
    area: { x: 96, y: 156, w: 1088, h: 484 },
    prompt: { bold: true }, promptMax: 56, optSize: 42, optIndent: 92, optH: 92, optGap: 16,
    wordSize: 56, wordH: 140, guilPrompt: 42, answerSize: 38,
    wordStyle() { return { font: this.fonts.title, bold: true }; },
    letter: { bold: true },
    thumb: { x: 110, y: 420, size: 116, align: 'left', bold: true, color: BK_DARK_TEXT },
    art: {
      cover: bkCardArt(c, c.primary),
      question: bkCardArt(c, c.panel),
    },
    frame: { line: c.line, w: 4, shadow: c.shadow, off: 8, on: c.panel },
    cur: c.primary, // cor do tema da pergunta atual (o cabeçalho guarda-a para as opções e as palavras)

    cover(p, { title, sub }) {
      const style = { font: this.fonts.title, bold: true };
      if (sub) p.text(sub, [100, 150, 1060, 40], { size: 26, bold: true, upper: true, spacing: 3, color: BK_DARK_TEXT });
      p.text(title, [94, 200, 1080, 400], { ...style, size: fitSize(title, style, 1080, 400, 150, 56), color: BK_DARK_TEXT, valign: 'middle' });
    },
    section(p, { kicker, title, extra, color }) {
      const col = color || c.primary;
      const { x, y, w, h } = BK_CARD;
      box(p, { x, y, w, h }, mixColor(col, c.panel, 0.26), 4, BK_SHADOW);
      p.rect([x + 2, y + 2, w - 4, 14], { fill: col });
      const style = { font: this.fonts.title, bold: true };
      p.text(kicker, [96, 220, 1088, 44], { size: 28, bold: true, upper: true, spacing: 4, color: c.muted });
      p.text(title, [92, 268, 1092, 190], { ...style, size: fitSize(title, style, 1092, 190, 116, 44), valign: 'middle' });
      if (extra) p.text(extra, [96, 470, 1088, 50], { size: 30, color: c.muted });
    },
    header(p, i) {
      const col = i.color || c.primary;
      this.cur = col;
      p.rect([BK_CARD.x + 2, BK_CARD.y + 2, BK_CARD.w - 4, 14], { fill: col });
      const label = String(i.kick || '');
      const chip = { font: this.fonts.label, bold: true, upper: true, spacing: 1.5 };
      const cw = Math.min(860, textWidth(label, chip, 26) + 44);
      box(p, { x: 96, y: 66, w: cw, h: 54 }, col, 3, 0);
      p.text(label, [96, 66, cw, 54], { ...chip, size: 26, color: onColor(col), align: 'center', valign: 'middle' });
      if (i.n) {
        const n = String(i.n);
        const nw = Math.max(92, textWidth(n, { font: this.fonts.title, bold: true }, 46) + 44);
        box(p, { x: 1184 - nw, y: 60, w: nw, h: 68 }, c.pop, 4, 6);
        p.text(n, [1184 - nw, 60, nw, 68], { font: this.fonts.title, size: 46, bold: true, color: BK_DARK_TEXT, align: 'center', valign: 'middle' });
      }
    },
    option(p, b, i, txt, size) {
      box(p, b, c.panel, 3, 6);
      const d = Math.min(56, b.h - 24);
      const ly = b.y + (b.h - d) / 2;
      box(p, { x: b.x + 18, y: ly, w: d, h: d }, this.cur, 2, 0);
      p.text(LETTERS[i], [b.x + 18, ly, d, d], { font: this.fonts.title, size: d * 0.52, bold: true, color: onColor(this.cur), align: 'center', valign: 'middle' });
      p.text(txt, [b.x + this.optIndent, b.y, b.w - this.optIndent - 16, b.h], { size, valign: 'middle' });
    },
    word(p, b, w, size) {
      box(p, b, mixColor(this.cur, c.panel, 0.3), 4, 8);
      p.text(w, [b.x, b.y, b.w, b.h], { font: this.fonts.title, size, bold: true, align: 'center', valign: 'middle' });
    },
    answerBlock(p, q) {
      const A = this.area;
      if (q.type === 'match' && q.pairs.length) {
        const n = q.pairs.length;
        const h = Math.min(84, (A.h - 12 * (n - 1)) / n);
        const leftW = A.w * 0.52;
        const rightW = A.w - leftW - 30;
        const size = Math.min(...q.pairs.flatMap(pair => [
          fitSize(pair.left, { font: this.fonts.text }, leftW - 76, h, this.aSize(44), 18),
          fitSize(pair.right, { font: this.fonts.text, bold: true }, rightW - 76, h, this.aSize(44), 18),
        ]));
        const top = A.y + breathing(A.h, n * h + (n - 1) * 12);
        q.pairs.forEach((pair, i) => {
          const y = top + i * (h + 12);
          const d = Math.min(56, h - 8);
          const right = A.x + leftW + 30;
          p.text(LETTERS[i], [A.x, y, 56, h], { size, font: this.fonts.title, bold: true, color: c.accent, valign: 'middle' });
          p.text(pair.left, [A.x + 64, y, leftW - 64, h], { size, valign: 'middle' });
          box(p, { x: right, y: y + (h - d) / 2, w: d, h: d }, c.success, 2, 0);
          p.text(String(matchNumber(q, i)), [right, y + (h - d) / 2, d, d], { size: d * 0.5, bold: true, color: BK_DARK_TEXT, align: 'center', valign: 'middle' });
          p.text(pair.right, [right + d + 16, y, rightW - d - 16, h], { size, bold: true, valign: 'middle' });
        });
        return;
      }
      this.greenBox(p, answerOf(q) || '?', { x: A.x, y: A.y + 40, w: A.w, h: A.h - 90 });
    },
    greenBox(p, answer, b) {
      box(p, b, c.success, 4, 10);
      p.text('RESPOSTA', [b.x + 34, b.y + 22, b.w - 68, 34], { size: 22, bold: true, spacing: 4, color: BK_DARK_TEXT });
      const style = { font: this.fonts.title, bold: true };
      const size = fitSize(answer, style, b.w - 68, b.h - 90, this.aSize(120), 26);
      p.text(answer, [b.x + 34, b.y + 62, b.w - 68, b.h - 84], { ...style, size, color: BK_DARK_TEXT, valign: 'middle' });
    },
    reveal(p, q) {
      const A = this.area;
      p.text(q.question, [A.x, A.y, A.w, 110], { size: fitSize(q.question, { font: this.fonts.text, bold: true }, A.w, 110, this.pSize(40), 20), bold: true, color: c.muted, valign: 'middle' });
      this.greenBox(p, answerOf(q) || '?', { x: A.x, y: A.y + 140, w: A.w, h: 300 });
    },
  };
}

const BK_TEMPLATES = [boldkitTemplate(false), boldkitTemplate(true)];

// ---------------------------------------------------------------------------
// Os templates
// ---------------------------------------------------------------------------

const TEMPLATE_LIST = [
  ...BK_TEMPLATES,
  {
    id: 'atlantico', name: 'Atlântico', blurb: 'Azul-noite e areia, sóbrio e editorial',
    fonts: { title: 'Palatino Linotype', text: 'Palatino Linotype', label: 'Segoe UI Semibold' },
    c: { bg: '#0b1a29', ink: '#f3efe6', muted: '#a9b8c6', accent: '#e8c98f', line: '#38506a' },
    area: { x: 110, y: 160, w: 1060, h: 500 },
    letter: { italic: true },
    thumb: { x: 104, y: 400, size: 130, align: 'left' },
    frame: { line: '#4b6783', w: 2 },
    art: {
      cover(ctx) {
        circle(ctx, 1120, 240, 320, { stroke: '#e8c98f', alpha: 0.55 });
        circle(ctx, 1120, 240, 200, { stroke: '#e8c98f', alpha: 0.55 });
        ctx.fillStyle = '#38506a';
        ctx.fillRect(110, 470, 560, 1);
      },
      section(ctx) { ctx.fillStyle = '#38506a'; ctx.fillRect(110, 450, 560, 1); },
    },
    kick(p, t, box, color) { p.text(t, box, { font: this.fonts.label, size: 27, spacing: 5, upper: true, color: color || this.c.accent }); },
    cover(p, { title, sub }) {
      if (sub) this.kick(p, sub, [110, 226, 900, 40]);
      p.text(title, [104, 268, 760, 190], { font: this.fonts.title, size: fitSize(title, { font: this.fonts.title }, 760, 190, 150, 60) });
    },
    section(p, { kicker, title, big, extra }) {
      if (big) p.text(String(big), [700, 0, 540, 720], { font: this.fonts.title, size: 560, color: '#12283d', align: 'right', valign: 'middle' });
      this.kick(p, kicker, [110, 266, 900, 40]);
      p.text(title, [106, 312, 1060, 130], { font: this.fonts.title, size: fitSize(title, { font: this.fonts.title }, 1060, 130, 100, 44) });
      if (extra) p.text(extra, [110, 470, 1060, 50], { size: 30, color: this.c.muted });
    },
    header(p, i) {
      this.kick(p, i.kick, [110, 66, 860, 40], i.color);
      if (i.n) p.text(i.n, [980, 46, 190, 84], { font: this.fonts.title, size: 70, color: this.c.accent, align: 'right' });
    },
    option(p, b, i, txt, size) {
      p.rect([b.x, b.y, b.w, 1], { fill: this.c.line });
      BASE.option.call(this, p, { ...b, y: b.y + 6, h: b.h - 6 }, i, txt, size);
    },
    word(p, b, w, size) {
      p.rect([b.x, b.y, b.w, b.h], { line: '#4b6783' });
      BASE.word.call(this, p, b, w, size);
    },
  },

  {
    id: 'neon', name: 'Néon', blurb: 'Letreiro magenta e ciano sobre preto',
    fonts: { title: 'Bahnschrift Condensed', text: 'Bahnschrift Condensed', label: 'Bahnschrift Condensed' },
    c: { bg: '#09090f', ink: '#f2f2f8', muted: '#b9b9c9', accent: '#ff3b8f', cyan: '#2ee6e6' },
    area: { x: 80, y: 150, w: 1120, h: 530 },
    promptMax: 72, optSize: 58, wordSize: 66,
    wordStyle() { return { font: this.fonts.title, upper: true }; },
    thumb: { x: 640, y: 400, size: 170, align: 'center', color: '#2ee6e6', upper: true },
    frame: { line: '#2ee6e6', w: 3, radius: 0.04, glow: '#2ee6e6' },
    art: {},
    neon(p, t, box, o) {
      const color = o.color;
      p.text(t, box, { ...o, font: this.fonts.title, upper: true, glow: { size: 11, opacity: 0.45, color } });
    },
    cover(p, { title, sub }) {
      const words = title.split(/\s+/);
      const mid = Math.max(1, Math.floor(words.length / 2));
      const [a, b] = [words.slice(0, mid).join(' '), words.slice(mid).join(' ')];
      const style = { font: this.fonts.title, upper: true };
      if (b) {
        const size = Math.min(fitSize(a, style, 1100, 260, 210, 60), fitSize(b, style, 1100, 260, 210, 60));
        this.neon(p, a, [90, 90, 1100, 260], { size, color: this.c.accent, align: 'center', valign: 'middle', spacing: 10 });
        this.neon(p, b, [90, 290, 1100, 260], { size, color: this.c.cyan, align: 'center', valign: 'middle', spacing: 10 });
      } else {
        this.neon(p, a, [90, 200, 1100, 240], { size: fitSize(a, style, 1100, 240, 210, 60), color: this.c.cyan, align: 'center', valign: 'middle', spacing: 10 });
      }
      if (sub) p.text(sub, [90, 560, 1100, 50], { size: 34, spacing: 5, upper: true, color: this.c.muted, align: 'center' });
    },
    section(p, { kicker, title, extra }) {
      this.neon(p, kicker, [90, 190, 1100, 90], { size: 64, color: this.c.accent, align: 'center', valign: 'middle', spacing: 12 });
      this.neon(p, title, [60, 290, 1160, 170], { size: fitSize(title, { font: this.fonts.title, upper: true }, 1160, 170, 130, 50), color: this.c.cyan, align: 'center', valign: 'middle' });
      if (extra) p.text(extra, [90, 490, 1100, 50], { size: 32, color: this.c.muted, align: 'center' });
    },
    header(p, i) {
      const label = i.n ? `PERGUNTA ${i.n}` : i.kick.toLocaleUpperCase('pt-PT');
      const w = textWidth(label, { font: this.fonts.label }, 32) + 56;
      p.round([80, 54, w, 58], { line: this.c.accent, lineW: 2, radius: 29, glow: this.c.accent });
      p.text(label, [80, 54, w, 58], { size: 32, color: this.c.accent, align: 'center', valign: 'middle' });
      if (i.n) p.text(i.kick, [80 + w + 30, 60, 1120 - w - 30, 46], { size: 32, spacing: 3, upper: true, color: this.c.cyan, align: 'right', valign: 'middle' });
    },
    option(p, b, i, txt, size) {
      p.round([b.x, b.y, b.w, b.h], { line: this.c.cyan, lineW: 2, radius: 14, glow: this.c.cyan });
      p.text(LETTERS[i], [b.x + 30, b.y, 50, b.h], { size, color: this.c.accent, valign: 'middle' });
      p.text(txt, [b.x + 92, b.y, b.w - 106, b.h], { size, valign: 'middle' });
    },
    optIndent: 106, optH: 112,
    word(p, b, w, size) {
      p.round([b.x, b.y, b.w, b.h], { line: this.c.cyan, lineW: 2, radius: 14, glow: this.c.cyan });
      p.text(w, [b.x, b.y, b.w, b.h], { size, upper: true, spacing: 2, align: 'center', valign: 'middle' });
    },
  },

  {
    id: 'laurissilva', name: 'Laurissilva', blurb: 'Verde-floresta com curvas de nível',
    fonts: { title: 'Constantia', text: 'Constantia', label: 'Corbel' },
    c: { bg: '#0e2119', ink: '#f2eddf', muted: '#b4c2ae', accent: '#a9c86e', panel: '#17352a' },
    area: { x: 300, y: 145, w: 880, h: 525 },
    optIndent: 66, letter: { italic: true },
    thumb: { x: 104, y: 400, size: 130, align: 'left' },
    art: {
      cover(ctx) { contours(ctx, 1020, 560, 11, '#2c5240'); },
      section(ctx) { contours(ctx, 1100, 120, 9, '#2c5240'); },
    },
    kick(p, t, box) { p.text(t, box, { font: this.fonts.label, bold: true, size: 27, spacing: 3.5, upper: true, color: this.c.accent }); },
    cover(p, { title, sub }) {
      if (sub) this.kick(p, sub, [110, 216, 900, 40]);
      p.text(title, [104, 262, 860, 190], { font: this.fonts.title, size: fitSize(title, { font: this.fonts.title }, 860, 190, 150, 60) });
    },
    section(p, { kicker, title, extra }) {
      this.kick(p, kicker, [110, 266, 900, 40]);
      p.text(title, [106, 312, 1000, 130], { font: this.fonts.title, size: fitSize(title, { font: this.fonts.title }, 1000, 130, 104, 44) });
      if (extra) p.text(extra, [110, 460, 1000, 50], { size: 30, color: this.c.muted });
    },
    header(p, i) {
      if (i.n) p.text(i.n, [50, 78, 220, 140], { font: this.fonts.title, size: i.n.length > 2 ? 90 : 118, color: this.c.accent, align: 'right' });
      this.kick(p, i.kick, [300, 88, 880, 40]);
    },
    word(p, b, w, size) {
      p.rect([b.x, b.y, b.w, b.h], { fill: this.c.panel });
      p.rect([b.x, b.y + b.h - 3, b.w, 3], { fill: this.c.accent });
      BASE.word.call(this, p, b, w, size);
    },
  },

  {
    id: 'constelacao', name: 'Constelação', blurb: 'Céu violeta com estrelas',
    fonts: { title: 'Century Gothic', text: 'Century Gothic', label: 'Century Gothic' },
    c: { bg: '#120f35', ink: '#ffffff', muted: '#c6c1e6', accent: '#ffe08a' },
    area: { x: 90, y: 125, w: 1100, h: 555 },
    prompt: { bold: true }, promptMax: 56, optSize: 48, optIndent: 96,
    wordStyle() { return { font: this.fonts.title, bold: true }; },
    thumb: { x: 96, y: 410, size: 92, align: 'left', bold: true },
    frame: { line: '#ffe08a', w: 3 },
    art: {
      cover(ctx) {
        skyViolet(ctx);
        stars(ctx, 11, 150);
        const pts = [[760, 110], [880, 190], [1010, 150], [1120, 270], [1050, 390], [900, 340]];
        ctx.strokeStyle = '#ffe08a';
        ctx.globalAlpha = 0.7;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.lineTo(880, 190);
        ctx.stroke();
        ctx.globalAlpha = 1;
        pts.forEach(([x, y]) => circle(ctx, x, y, 6, { fill: '#ffe08a' }));
      },
      section(ctx) { skyViolet(ctx); stars(ctx, 23, 150); },
      question(ctx) { skyViolet(ctx); stars(ctx, 37, 90); },
      guil(ctx) {
        skyViolet(ctx);
        stars(ctx, 41, 90);
        ctx.strokeStyle = '#ffe08a';
        ctx.globalAlpha = 0.6;
        ctx.lineWidth = 1.5;
        [[280, 300], [1000, 300], [280, 590], [1000, 590]].forEach(([x, y]) => {
          ctx.beginPath();
          ctx.moveTo(640, 445);
          ctx.lineTo(x, y);
          ctx.stroke();
        });
        ctx.globalAlpha = 1;
        circle(ctx, 640, 445, 9, { fill: '#ffe08a' });
      },
    },
    kick(p, t, box, align) { p.text(t, box, { size: 26, spacing: 4.5, upper: true, color: this.c.accent, align: align || 'left' }); },
    cover(p, { title, sub }) {
      if (sub) this.kick(p, sub, [100, 286, 700, 40]);
      p.text(title, [96, 330, 700, 300], { bold: true, size: fitSize(title, { font: this.fonts.title, bold: true }, 700, 300, 124, 50) });
    },
    section(p, { kicker, title, extra }) {
      this.kick(p, kicker, [100, 262, 1080, 40], 'center');
      p.text(title, [100, 312, 1080, 130], { bold: true, align: 'center', size: fitSize(title, { font: this.fonts.title, bold: true }, 1080, 130, 92, 40) });
      if (extra) p.text(extra, [100, 460, 1080, 50], { size: 28, color: this.c.muted, align: 'center' });
    },
    header(p, i) {
      this.kick(p, i.kick, [90, 60, 900, 40]);
      if (i.n) p.text(i.n, [1000, 40, 190, 74], { size: 58, bold: true, color: this.c.accent, align: 'right' });
    },
    option(p, b, i, txt, size) {
      const d = Math.min(72, b.h - 8);
      const y = b.y + (b.h - d) / 2;
      p.oval([b.x, y, d, d], { line: this.c.accent, lineW: 2 });
      p.text(LETTERS[i], [b.x, y, d, d], { size: d * 0.47, color: this.c.accent, align: 'center', valign: 'middle' });
      p.text(txt, [b.x + this.optIndent, b.y, b.w - this.optIndent, b.h], { size, valign: 'middle' });
    },
    guilhotina(p, q) {
      p.text(promptOf(q), [90, 116, 1100, 70], { size: Math.min(50, this.pSize(50)), align: 'center' });
      const spots = [[60, 240], [800, 240], [60, 540], [800, 540]];
      const size = Math.min(...q.words.map(w => fitSize(w || '?', this.wordStyle(), 420, 90, this.aSize(60), 20)));
      q.words.forEach((w, i) => p.text(w.trim() || '?', [spots[i][0], spots[i][1], 420, 90], { size, bold: true, align: 'center', valign: 'middle' }));
    },
  },

  {
    id: 'vinil', name: 'Vinil', blurb: 'Anos 70, faixas curvas e letra redonda',
    fonts: { title: 'Cooper Black', text: 'Cooper Black', label: 'Century Gothic' },
    c: { bg: '#1d1410', ink: '#f8e9cf', muted: '#d8c6a8', accent: '#e9a820' },
    area: { x: 90, y: 130, w: 1030, h: 550 },
    promptMax: 58, optSize: 50, optIndent: 100, wordSize: 60,
    answerBold: false, // a Cooper Black já é pesada; o negrito falso borra-a
    guilArea: { x: 90, y: 124, w: 1100, h: 556 },
    thumb: { x: 90, y: 300, size: 130, align: 'left' },
    frame: { radius: 0.06 },
    art: {
      cover(ctx) { vinylRings(ctx, 1130, 640, 1000, 120); },
      section(ctx) { vinylRings(ctx, 1180, 100, 760, 90); },
      question(ctx) { vinylRings(ctx, 1250, 30, 240, 30); },
    },
    kick(p, t, box) { p.text(t, box, { font: this.fonts.label, bold: true, size: 27, spacing: 4, upper: true, color: this.c.accent }); },
    cover(p, { title, sub }) {
      p.text(title, [90, 120, 640, 360], { font: this.fonts.title, size: fitSize(title, { font: this.fonts.title }, 640, 360, 170, 60) });
      if (sub) this.kick(p, sub, [96, 490, 640, 40]);
    },
    section(p, { kicker, title, extra }) {
      this.kick(p, kicker, [90, 266, 800, 40]);
      p.text(title, [86, 312, 760, 230], { size: fitSize(title, { font: this.fonts.title }, 760, 230, 96, 40) });
      if (extra) p.text(extra, [90, 560, 760, 90], { font: this.fonts.label, size: 28, color: this.c.muted });
    },
    header(p, i) {
      const w = i.n ? textWidth(i.n, { font: this.fonts.title }, 60) + 22 : 0;
      if (i.n) p.text(i.n, [90, 40, w, 76], { font: this.fonts.title, size: 60, color: this.c.accent });
      this.kick(p, i.kick, [90 + w, 62, 960 - w, 40]);
    },
    option(p, b, i, txt, size) {
      const d = Math.min(78, b.h - 6);
      const y = b.y + (b.h - d) / 2;
      p.oval([b.x, y, d, d], { fill: VINIL[i % 4] });
      p.text(LETTERS[i], [b.x, y, d, d], { size: d * 0.5, color: '#1d1410', align: 'center', valign: 'middle' });
      p.text(txt, [b.x + this.optIndent, b.y, b.w - this.optIndent, b.h], { size, valign: 'middle' });
    },
    word(p, b, w, size, i) {
      p.round([b.x, b.y, b.w, b.h], { fill: VINIL[i % 4], radius: 26 });
      p.text(w, [b.x, b.y, b.w, b.h], { size, color: '#1d1410', align: 'center', valign: 'middle' });
    },
  },

  {
    id: 'fado', name: 'Fado', blurb: 'Preto e carmim, com as cordas da guitarra',
    fonts: { title: 'Palatino Linotype', text: 'Palatino Linotype', label: 'Palatino Linotype' },
    c: { bg: '#0d0a0b', ink: '#f4ece4', muted: '#bfb2a8', accent: '#e0525f', line: '#4a2a2e', crimson: '#c7273a' },
    area: { x: 100, y: 150, w: 1050, h: 520 },
    promptMax: 64, letter: { italic: true }, guilPrompt: 50,
    thumb: { x: 104, y: 400, size: 120, align: 'left', italic: true },
    art: {
      cover(ctx) { fadoStrings(ctx, 1010, 1100, 26); },
      section(ctx) { fadoStrings(ctx, 1120, 1180, 16); },
      question(ctx) { fadoStrings(ctx, 1222, 1240, 9); },
    },
    wordStyle() { return { font: this.fonts.title, italic: true }; },
    kick(p, t, box) { p.text(t, box, { size: 40, italic: true, color: this.c.accent }); },
    cover(p, { title, sub }) {
      if (sub) this.kick(p, sub, [110, 226, 860, 56]);
      p.text(title, [104, 284, 860, 190], { italic: true, font: this.fonts.title, size: fitSize(title, { font: this.fonts.title, italic: true }, 860, 190, 150, 60) });
    },
    section(p, { kicker, title, extra }) {
      this.kick(p, kicker, [110, 250, 900, 56]);
      p.text(title, [104, 312, 960, 130], { italic: true, size: fitSize(title, { font: this.fonts.title, italic: true }, 960, 130, 112, 44) });
      if (extra) p.text(extra, [110, 460, 960, 50], { size: 30, color: this.c.muted });
    },
    header(p, i) {
      this.kick(p, i.kick, [100, 54, 860, 56]);
      if (i.n) p.text(i.n, [960, 40, 200, 100], { size: 76, italic: true, color: this.c.accent, align: 'right' });
    },
    option(p, b, i, txt, size) {
      BASE.option.call(this, p, { ...b, h: b.h - 8 }, i, txt, size);
      p.rect([b.x, b.y + b.h - 4, b.w, 1], { fill: this.c.line });
    },
    word(p, b, w, size) {
      p.text(w, [b.x, b.y, b.w, b.h - 6], { size, italic: true, valign: 'middle' });
      p.rect([b.x, b.y + b.h - 3, b.w, 2], { fill: this.c.crimson });
    },
  },

  {
    id: 'madrugada', name: 'Madrugada', blurb: 'O céu antes do nascer do sol',
    fonts: { title: 'Palatino Linotype', text: 'Palatino Linotype', label: 'Palatino Linotype' },
    c: { bg: '#140d29', ink: '#fbf1e6', muted: '#dcc6c4', accent: '#f9c9a0' },
    area: { x: 110, y: 130, w: 1060, h: 540 },
    prompt: { align: 'center' }, letter: { italic: true }, wordH: 150, wordSize: 56, guilPrompt: 50,
    wordStyle() { return { font: this.fonts.title, italic: true }; },
    thumb: { x: 640, y: 300, size: 130, align: 'center' },
    frame: { line: '#7d6a8a', w: 2, radius: 0.06 },
    art: {
      cover(ctx) { dawn(ctx); circle(ctx, 640, 740, 180, { fill: '#f7c68c' }); },
      section(ctx) { dawn(ctx); circle(ctx, 640, 750, 110, { fill: '#f7c68c' }); },
      question(ctx) { vGradient(ctx, [[0, '#140d29'], [0.62, '#2a1540'], [1, '#54224e']]); },
    },
    kick(p, t, box) { p.text(t, box, { size: 26, spacing: 5, upper: true, color: this.c.accent, align: 'center' }); },
    cover(p, { title, sub }) {
      if (sub) this.kick(p, sub, [90, 126, 1100, 40]);
      p.text(title, [90, 174, 1100, 190], { font: this.fonts.title, align: 'center', size: fitSize(title, { font: this.fonts.title }, 1100, 190, 160, 60) });
    },
    section(p, { kicker, title, extra }) {
      this.kick(p, kicker, [90, 186, 1100, 40]);
      p.text(title, [90, 236, 1100, 130], { italic: true, align: 'center', size: fitSize(title, { font: this.fonts.title, italic: true }, 1100, 130, 108, 44) });
      if (extra) p.text(extra, [90, 384, 1100, 50], { size: 30, color: this.c.muted, align: 'center' });
    },
    header(p, i) {
      this.kick(p, i.kick, [190, 62, 900, 40]);
      if (i.n) p.text(i.n, [1000, 40, 170, 76], { size: 60, color: this.c.accent, align: 'right' });
    },
    option(p, b, i, txt, size) {
      p.text([
        { text: `${LETTERS[i]}  `, options: { italic: true, color: hex(this.c.accent) } },
        { text: txt },
      ], [b.x, b.y, b.w, b.h], { size, align: 'center', valign: 'middle' });
    },
    optIndent: 0,
    word(p, b, w, size) {
      p.round([b.x, b.y, b.w, b.h], { fill: '#ffffff', alpha: 0.08, line: '#7d6a8a', radius: b.h / 2 });
      p.text(w, [b.x, b.y, b.w, b.h], { size, italic: true, align: 'center', valign: 'middle' });
    },
  },

  {
    id: 'vitral', name: 'Vitral', blurb: 'Painel de vitral sobre preto',
    fonts: { title: 'Gill Sans MT', text: 'Gill Sans MT', label: 'Gill Sans MT' },
    c: { bg: '#0c0c10', ink: '#f5efe2', muted: '#bdb6a8', accent: '#e8ae3c' },
    area: { x: 90, y: 118, w: 1010, h: 562 },
    prompt: { bold: true }, letter: { bold: true }, optIndent: 72, wordSize: 60, guilPrompt: 50,
    wordStyle() { return { font: this.fonts.title, bold: true }; },
    thumb: { x: 96, y: 400, size: 110, align: 'left', bold: true },
    frame: { line: '#e8ae3c', w: 4 },
    art: {
      cover(ctx) { stainedGlass(ctx, 880, 400, 7); },
      section(ctx) { stainedGlass(ctx, 1000, 280, 19); },
      question(ctx) { stainedGlass(ctx, 1160, 120, 31); },
    },
    kick(p, t, box) { p.text(t, box, { size: 28, spacing: 4, upper: true, color: this.c.accent }); },
    cover(p, { title, sub }) {
      if (sub) this.kick(p, sub, [100, 236, 740, 40]);
      p.text(title, [96, 282, 740, 300], { bold: true, size: fitSize(title, { font: this.fonts.title, bold: true }, 740, 300, 150, 60) });
    },
    section(p, { kicker, title, extra }) {
      this.kick(p, kicker, [100, 262, 860, 40]);
      p.text(title, [96, 312, 870, 130], { bold: true, size: fitSize(title, { font: this.fonts.title, bold: true }, 870, 130, 110, 44) });
      if (extra) p.text(extra, [100, 460, 860, 50], { size: 30, color: this.c.muted });
    },
    header(p, i) {
      this.kick(p, i.kick, [90, 56, 840, 40]);
      if (i.n) p.text(i.n, [940, 34, 160, 76], { size: 60, bold: true, color: this.c.accent, align: 'right' });
    },
    word(p, b, w, size) {
      p.rect([b.x, b.y, b.w, b.h], { line: this.c.accent, lineW: 4 });
      p.text(w, [b.x, b.y, b.w, b.h], { size, bold: true, align: 'center', valign: 'middle' });
    },
  },

  {
    id: 'confetes', name: 'Confetes', blurb: 'Anos 80, rabiscos e sombras duras',
    fonts: { title: 'Century Gothic', text: 'Century Gothic', label: 'Century Gothic' },
    c: { bg: '#141318', ink: '#ffffff', muted: '#c9c6d2', accent: '#ffd23c' },
    area: { x: 80, y: 112, w: 1120, h: 568 },
    prompt: { bold: true }, promptMax: 56, optSize: 48, optIndent: 84, optH: 100, optGap: 30, guilPrompt: 44,
    wordStyle() { return { font: this.fonts.title, bold: true }; },
    thumb: { x: 640, y: 390, size: 150, align: 'center', bold: true, lower: true },
    frame: { line: '#ffffff', w: 4, shadow: '#ff4f9a', off: 9 },
    art: {
      cover(ctx) { confetti(ctx, SPOTS_BIG); },
      section(ctx) { confetti(ctx, SPOTS_BIG); },
      question(ctx) { confetti(ctx, SPOTS_SMALL); },
    },
    kick(p, t, box, align) { p.text(t, box, { size: 28, bold: true, color: this.c.accent, align: align || 'left' }); },
    shadowed(p, t, box, size, color, off, align = 'center') {
      const [x, y, w, h] = box;
      p.text(t, [x + off, y + off, w, h], { size, bold: true, color, align, valign: 'middle' });
      p.text(t, box, { size, bold: true, align, valign: 'middle' });
    },
    cover(p, { title, sub }) {
      const t = title.toLocaleLowerCase('pt-PT');
      this.shadowed(p, t, [120, 200, 1040, 210], fitSize(t, { font: this.fonts.title, bold: true }, 1040, 210, 170, 60), '#ff4f9a', 7);
      if (sub) this.kick(p, sub, [120, 424, 1040, 40], 'center');
    },
    section(p, { kicker, title, extra }) {
      this.kick(p, kicker.toLocaleLowerCase('pt-PT'), [120, 236, 1040, 40], 'center');
      this.shadowed(p, title, [120, 286, 1040, 130], fitSize(title, { font: this.fonts.title, bold: true }, 1040, 130, 96, 40), '#24d1c4', 5);
      if (extra) p.text(extra, [120, 440, 1040, 50], { size: 28, color: this.c.muted, align: 'center' });
    },
    header(p, i) {
      this.kick(p, i.kick, [80, 54, 800, 40]);
      if (i.n) p.text(i.n, [880, 32, 160, 76], { size: 60, bold: true, color: this.c.accent, align: 'right' });
    },
    shadowBox(p, b, color) {
      p.rect([b.x + 9, b.y + 9, b.w, b.h], { fill: color });
      p.rect([b.x, b.y, b.w, b.h], { fill: this.c.bg, line: '#ffffff', lineW: 4 });
    },
    option(p, b, i, txt, size) {
      const color = CONFETTI[i % 3];
      this.shadowBox(p, b, color);
      p.text(LETTERS[i], [b.x + 26, b.y, 50, b.h], { size, bold: true, color, valign: 'middle' });
      p.text(txt, [b.x + this.optIndent, b.y, b.w - this.optIndent - 12, b.h], { size, bold: true, valign: 'middle' });
    },
    word(p, b, w, size, i) {
      this.shadowBox(p, b, CONFETTI[i % 3]);
      p.text(w, [b.x, b.y, b.w, b.h], { size, bold: true, align: 'center', valign: 'middle' });
    },
  },

  {
    id: 'aurora', name: 'Aurora', blurb: 'Aurora boreal sobre noite profunda',
    fonts: { title: 'Century Gothic', text: 'Century Gothic', label: 'Century Gothic' },
    c: { bg: '#06121b', ink: '#f2fbf8', muted: '#b7d2cc', accent: '#8ff0cb' },
    area: { x: 90, y: 130, w: 1100, h: 550 },
    prompt: { align: 'center' }, promptMax: 56, optSize: 48, optIndent: 96, optH: 100, wordSize: 58, wordH: 160, guilPrompt: 46,
    thumb: { x: 640, y: 440, size: 124, align: 'center' },
    frame: { radius: 0.06 },
    art: {
      cover(ctx) { aurora(ctx, 1); },
      section(ctx) { aurora(ctx, 1); },
      question(ctx) { aurora(ctx, 0.5); },
    },
    kick(p, t, box) { p.text(t, box, { size: 26, spacing: 5, upper: true, color: '#eafff6', align: 'center' }); },
    cover(p, { title, sub }) {
      p.text(title, [90, 290, 1100, 170], { align: 'center', size: fitSize(title, { font: this.fonts.title }, 1100, 170, 136, 56) });
      if (sub) this.kick(p, sub, [90, 484, 1100, 40]);
    },
    section(p, { kicker, title, extra }) {
      this.kick(p, kicker, [90, 296, 1100, 40]);
      p.text(title, [90, 344, 1100, 130], { align: 'center', size: fitSize(title, { font: this.fonts.title }, 1100, 130, 96, 40) });
      if (extra) p.text(extra, [90, 490, 1100, 50], { size: 28, color: this.c.muted, align: 'center' });
    },
    header(p, i) {
      this.kick(p, i.kick, [190, 62, 900, 40]);
      if (i.n) p.text(i.n, [1030, 40, 160, 76], { size: 60, color: this.c.accent, align: 'right' });
    },
    option(p, b, i, txt, size) {
      p.round([b.x, b.y, b.w, b.h], { fill: '#ffffff', alpha: 0.08, radius: b.h / 2 });
      p.text(LETTERS[i], [b.x + 36, b.y, 50, b.h], { size, color: this.c.accent, valign: 'middle' });
      p.text(txt, [b.x + this.optIndent, b.y, b.w - this.optIndent - 24, b.h], { size, valign: 'middle' });
    },
    word(p, b, w, size) {
      p.round([b.x, b.y, b.w, b.h], { fill: '#ffffff', alpha: 0.08, radius: b.h / 2 });
      p.text(w, [b.x, b.y, b.w, b.h], { size, align: 'center', valign: 'middle' });
    },
  },
].map(t => ({ ...BASE, ...t }));

function skyViolet(ctx) {
  const g = ctx.createLinearGradient(0, 0, SLIDE_W, SLIDE_H);
  g.addColorStop(0, '#0c0f2e');
  g.addColorStop(0.7, '#1c1449');
  g.addColorStop(1, '#2a1a5c');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, SLIDE_W, SLIDE_H);
}

function dawn(ctx) {
  vGradient(ctx, [[0, '#140d29'], [0.42, '#2a1540'], [0.74, '#7c2d55'], [0.94, '#e0795a'], [1, '#f3ad72']]);
}

const TEMPLATES = Object.fromEntries(TEMPLATE_LIST.map(t => [t.id, t]));
const TEMPLATE_IDS = TEMPLATE_LIST.map(t => t.id);

// ---------------------------------------------------------------------------
// Baralho: cria os slides a partir de um template
// ---------------------------------------------------------------------------

// Desce um bloco no espaço que sobra, para não ficar colado à pergunta.
function breathing(available, used) { return Math.max(0, (available - used) * 0.4); }

class Deck {
  constructor(T, pptx, scale = {}) {
    // Uma cópia do template, com os tamanhos de letra escolhidos na exportação.
    this.T = { ...T, scale: { ...T.scale, ...scale } };
    pptx.qcFrame = T.frame; // usada por writeDeck() para pôr a moldura nas imagens
    this.pptx = pptx;
    this.masters = new Set();
  }

  // Cada tipo de slide tem um master com o fundo: a imagem fica uma só vez no ficheiro.
  slide(kind) {
    const T = this.T;
    const art = T.art[kind] || (kind === 'guil' ? T.art.question : null) || null;
    const title = `${T.id}-${art ? kind : 'plain'}`;
    if (!this.masters.has(title)) {
      this.masters.add(title);
      const background = art
        ? { data: renderArt(T, art).toDataURL('image/png').replace(/^data:/, '') }
        : { color: hex(T.c.bg) };
      this.pptx.defineSlideMaster({ title, background });
    }
    return new Painter(this.pptx, this.pptx.addSlide({ masterName: title }), T);
  }

  cover(title, sub) { this.T.cover(this.slide('cover'), { title, sub }); }

  section(info) { this.T.section(this.slide('section'), info); }

  async question(info, withNotes) {
    const T = this.T;
    const q = info.q;
    const p = this.slide(q.type === 'guilhotina' ? 'guil' : 'question');
    T.header(p, info);
    if (q.type === 'guilhotina') T.guilhotina(p, q, info);
    else await this.body(p, q);
    if (withNotes) p.s.addNotes(noteLines(q).join('\n'));
  }

  async body(p, q) {
    const T = this.T;
    const A = T.area;
    const text = promptOf(q) || '(pergunta em falta)';
    const list = q.type === 'choice' || q.type === 'match';
    const media = q.media ? await prepareMedia(q.media, T) : null;
    const unit = q.unit ? `(resposta em ${q.unit})` : '';

    if (!list && !media) {
      this.prompt(p, text, A, { max: T.promptMax * 1.25, unit });
      return;
    }
    if (!list) {
      const L = this.mediaLayout(text, media, unit);
      this.prompt(p, text, L.text, { unit, top: !L.beside });
      placeMedia(p, media, L.media);
      return;
    }

    // Imagem ao alto com opções: ocupa a coluna da direita, a toda a altura.
    if (media && media.ratio < 0.95 && q.type === 'choice') {
      const w = Math.min(A.h * media.ratio, A.w * 0.42);
      placeMedia(p, media, { x: A.x + A.w - w, y: A.y, w, h: A.h });
      const left = { ...A, w: A.w - w - MEDIA_GAP };
      const used = this.prompt(p, text, left, { top: true, maxH: A.h * 0.45 });
      this.lists(p, q, { ...left, y: A.y + used + 24, h: A.h - used - 24 });
      return;
    }
    const used = this.prompt(p, text, A, { top: true, maxH: A.h * 0.42 });
    const zone = { x: A.x, y: A.y + used + 24, w: A.w, h: A.h - used - 24 };
    if (!media) { this.lists(p, q, zone); return; }
    if (media.ratio > 2.2) {
      // Tiras (p. ex. uma fila de logótipos): a toda a largura, com a lista por baixo.
      const h = Math.min(zone.w / media.ratio, zone.h * 0.46);
      placeMedia(p, media, { ...zone, h });
      this.lists(p, q, { ...zone, y: zone.y + h + 20, h: zone.h - h - 20 });
      return;
    }
    const w = Math.min(zone.h * media.ratio, zone.w * (q.type === 'match' ? 0.42 : 0.55));
    placeMedia(p, media, { x: zone.x + zone.w - w, y: zone.y, w, h: zone.h });
    this.lists(p, q, { ...zone, w: zone.w - w - MEDIA_GAP });
  }

  // Escreve a pergunta (e a unidade da resposta) numa caixa; devolve a altura usada.
  prompt(p, text, box, { max = this.T.promptMax, unit = '', top = false, maxH = box.h } = {}) {
    const T = this.T;
    const style = T.promptStyle();
    const unitH = unit ? 46 : 0;
    const size = fitSize(text, style, box.w, maxH - unitH, T.pSize(max), T.pSize(PROMPT_MIN));
    const used = lineCount(text, style, size, box.w) * size * 1.22 + 6;
    const y = top ? box.y : box.y + Math.max(0, (box.h - used - unitH) / 2);
    p.text(text, [box.x, y, box.w, used], { ...style, size });
    if (unit) p.text(unit, [box.x, y + used + 4, box.w, 40], { size: 24, italic: true, color: T.c.muted, align: style.align });
    return used + unitH;
  }

  // Pergunta com imagem: ao lado ou por baixo, conforme o que der a imagem maior.
  // As imagens ao alto e quadradas ficam sempre à direita da pergunta.
  mediaLayout(text, media, unit) {
    const T = this.T;
    const A = T.area;
    const style = T.promptStyle();
    const max = T.pSize(T.promptMax);
    const min = T.pSize(PROMPT_MIN);
    const extra = unit ? 46 : 0;

    const size = fitSize(text, style, A.w, A.h * 0.42 - extra, max, min);
    const used = lineCount(text, style, size, A.w) * size * 1.22 + 6 + extra + 28;
    const below = {
      beside: false,
      text: { ...A, h: used },
      media: { x: A.x, y: A.y + used, w: A.w, h: A.h - used },
    };
    if (!media.ratio) return below; // áudio: só um ícone

    let beside = null;
    for (let f = 0.57; f >= 0.339; f -= 0.03) {
      const w = Math.min(A.h * media.ratio, A.w * f);
      const col = A.w - w - MEDIA_GAP;
      const s = fitSize(text, style, col, A.h - extra, max, min);
      beside = {
        beside: true,
        text: { ...A, w: col },
        media: { x: A.x + A.w - w, y: A.y, w, h: A.h },
      };
      // A imagem só encolhe enquanto o texto ficar apertado.
      if (s >= max * 0.8 && fitsBox(text, style, col, A.h - extra, s) && lineCount(text, style, s, col) <= 7) break;
    }
    if (media.ratio <= 1.1) return beside;
    const area = b => { const w = Math.min(b.w, b.h * media.ratio); return w * w / media.ratio; };
    return area(beside.media) >= area(below.media) ? beside : below;
  }

  lists(p, q, zone) {
    if (q.type === 'choice') this.options(p, q, zone);
    if (q.type === 'match') this.match(p, q, zone);
  }

  options(p, q, zone) {
    const T = this.T;
    const style = { font: T.fonts.text, ...(T.prompt.bold && T.id === 'confetes' ? { bold: true } : {}) };
    const n = q.options.length;
    const place = cols => {
      const rows = Math.ceil(n / cols);
      const w = (zone.w - T.optGap * 2 * (cols - 1)) / cols;
      const h = Math.min(T.optH * Math.max(0.7, 0.85 * T.scale.answer), (zone.h - T.optGap * (rows - 1)) / rows);
      const size = Math.min(...q.options.map(o => fitSize(o, style, w - T.optIndent - 30, h, T.aSize(T.optSize), 18)));
      const wraps = q.options.some(o => lineCount(o, style, size, w - T.optIndent - 30) > 1);
      return { cols, rows, w, h, size, wraps };
    };
    const two = place(2);
    const one = place(1);
    // Duas colunas, a não ser que uma só evite partir as opções em linhas.
    const g = (two.wraps && !one.wraps && one.h >= 38) || (one.size > two.size && one.h >= 60) ? one : two;
    const top = zone.y + breathing(zone.h, g.rows * g.h + (g.rows - 1) * T.optGap);
    q.options.forEach((o, i) => {
      const c = i % g.cols;
      const r = Math.floor(i / g.cols);
      T.option(p, { x: zone.x + c * (g.w + T.optGap * 2), y: top + r * (g.h + T.optGap), w: g.w, h: g.h }, i, o, g.size);
    });
  }

  match(p, q, zone) {
    const T = this.T;
    const style = { font: T.fonts.text };
    const n = q.pairs.length;
    const w = (zone.w - 50) / 2;
    const h = Math.min(84, (zone.h - 12 * (n - 1)) / n);
    const left = q.pairs.map(pair => pair.left);
    const right = q.matchOrder.map(pi => q.pairs[pi].right);
    const size = Math.min(...[...left, ...right].map(t => fitSize(t, style, w - 66, h, T.aSize(44), 18)));
    const row = (mark, t, x, y) => {
      p.text(mark, [x, y, 56, h], { size, font: T.fonts.title, color: T.c.accent, bold: true, valign: 'middle' });
      p.text(t, [x + 62, y, w - 62, h], { size, valign: 'middle' });
    };
    const top = zone.y + breathing(zone.h, n * h + (n - 1) * 12);
    left.forEach((t, i) => row(LETTERS[i], t, zone.x, top + i * (h + 12)));
    right.forEach((t, i) => row(String(i + 1), t, zone.x + w + 50, top + i * (h + 12)));
  }

  answers(title, items, color) {
    const T = this.T;
    const PER_SLIDE = 12;
    const pages = Math.ceil(items.length / PER_SLIDE);
    for (let i = 0; i < items.length; i += PER_SLIDE) {
      const chunk = items.slice(i, i + PER_SLIDE);
      const p = this.slide('question');
      const n = pages > 1 ? `${i / PER_SLIDE + 1}/${pages}` : '';
      T.header(p, { kick: title, n, color, answers: true });
      const A = T.area;
      const cols = chunk.length > 6 ? 2 : 1;
      const perCol = Math.ceil(chunk.length / cols);
      const gap = 50;
      const w = (A.w - gap * (cols - 1)) / cols;
      const style = { font: T.fonts.text };
      const rows = Math.max(1, perCol);
      let size = Math.round(T.answerSize * 0.9 * T.scale.answer);
      while (size > 20 && chunk.some(it => lineCount(answerOf(it.q) || '?', style, size, w - size * 2.4) > Math.max(1, Math.floor(A.h / rows / (size * 1.5))))) size -= 2;
      for (let c = 0; c < cols; c++) {
        chunk.slice(c * perCol, (c + 1) * perCol).forEach((it, r) => {
          const rowH = Math.min(A.h / rows, size * 2.6);
          const y = A.y + r * rowH;
          const nw = size * 2.2;
          p.text(`${it.n}`, [A.x + c * (w + gap), y, nw, rowH], { size, font: T.fonts.title, color: T.c.accent, bold: true, valign: 'top' });
          p.text(answerOf(it.q) || '?', [A.x + c * (w + gap) + nw, y, w - nw, rowH], { size, valign: 'top' });
        });
      }
    }
  }

  answerSlide(info, withNotes) {
    const p = this.slide('question');
    this.T.header(p, { ...info, kick: 'Resposta' });
    this.T.answerBlock(p, info.q);
    if (withNotes) p.s.addNotes(noteLines(info.q).join('\n'));
  }

  reveal(q, kick = 'Aproximação · desempate', color = bright(APPROX.color)) {
    const p = this.slide('question');
    this.T.header(p, { kick, n: '', color });
    this.T.reveal(p, q);
    return p;
  }
}

// ---------------------------------------------------------------------------
// Miniatura para o seletor
// ---------------------------------------------------------------------------

function templateThumb(T, title) {
  const canvas = renderArt(T, T.art.cover);
  const ctx = canvas.getContext('2d');
  const { x, y, size, align, bold, italic, color, upper, lower } = T.thumb;
  const family = T.fonts.title.replace(/ (SemiBold|Condensed)/g, '');
  ctx.font = `${italic ? 'italic ' : ''}${bold ? '700 ' : ''}${size}px "${family}", sans-serif`;
  ctx.fillStyle = color || T.c.ink;
  ctx.textAlign = align;
  const shown = upper ? title.toLocaleUpperCase('pt-PT') : lower ? title.toLocaleLowerCase('pt-PT') : title;
  ctx.fillText(shown, x, y);
  return canvas;
}
