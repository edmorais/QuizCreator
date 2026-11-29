'use strict';

// ---------------------------------------------------------------------------
// Partes comuns da pré-visualização (preview.html) e do quiz aleatório (random.html):
// preferências, desenho de perguntas e respostas, leitura do banco e navegação.
// Depende de model.js e db.js.
// ---------------------------------------------------------------------------

const PREFS_KEY = 'quizcreator.prefs';

function loadPrefs() {
  try { return JSON.parse(localStorage.getItem(PREFS_KEY)) || {}; } catch (e) { return {}; }
}

function savePref(key, value) {
  const prefs = loadPrefs();
  prefs[key] = value;
  try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch (e) { /* sem armazenamento */ }
}

function shuffle(list) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ---------------------------------------------------------------------------
// Perguntas e respostas
// ---------------------------------------------------------------------------

function mediaView(m) {
  if (!m) return null;
  if (m.placeholder) {
    return el('div', { class: 'pl-media pl-placeholder' }, el('span', { 'aria-hidden': 'true' }, '🖼'), 'Imagem por definir');
  }
  const yt = youtubeId(m.url);
  if (yt) {
    return el('div', { class: 'pl-media pl-video' },
      el('iframe', {
        src: `https://www.youtube-nocookie.com/embed/${yt}`, title: 'Vídeo do YouTube', loading: 'lazy',
        allow: 'autoplay; encrypted-media; picture-in-picture', allowfullscreen: '',
      }));
  }
  const src = mediaSrc(m);
  if (!src) return null;
  if (m.kind === 'image') return el('div', { class: 'pl-media' }, el('img', { src, alt: '' }));
  if (m.kind === 'audio') return el('div', { class: 'pl-media pl-audio' }, el('audio', { src, controls: '', preload: 'metadata' }));
  return el('div', { class: 'pl-media pl-video' }, el('video', { src, controls: '', preload: 'metadata', playsinline: '' }));
}

// Enunciado, multimédia e listas. opts.reveal destaca a resposta certa nas opções e nos pares.
// opts.onPick(i) torna as opções clicáveis (quiz aleatório).
function questionView(q, opts = {}) {
  const text = promptOf(q);
  const nodes = [el('p', { class: 'pl-prompt' + (text ? '' : ' pl-empty') }, text || 'Pergunta por escrever')];
  if (q.type === 'guilhotina') {
    nodes.push(el('div', { class: 'pl-words' }, (q.words || []).map(w => el('span', { class: 'pl-word' }, str(w).trim() || '…'))));
  }
  const media = mediaView(q.media);
  if (media) nodes.push(media);
  if (q.type === 'choice' && q.options.length) {
    nodes.push(el('ol', { class: 'pl-options' }, q.options.map((o, i) => {
      const cls = ['pl-option'];
      if (opts.reveal && i === q.correct) cls.push('is-correct');
      if (opts.reveal && opts.picked === i && i !== q.correct) cls.push('is-wrong');
      if (!opts.reveal && opts.picked === i) cls.push('is-picked');
      const inner = [el('span', { class: 'pl-letter' }, LETTERS[i]), el('span', {}, o)];
      return el('li', { class: cls.join(' ') },
        opts.onPick && !opts.reveal ? el('button', { type: 'button', class: 'pl-pick', onclick: () => opts.onPick(i) }, ...inner) : inner);
    })));
  }
  if (q.type === 'match' && q.pairs.length) {
    const right = q.matchOrder.map(i => q.pairs[i].right);
    nodes.push(el('div', { class: 'pl-match' },
      el('ol', { class: 'pl-match-col' }, q.pairs.map((p, i) => el('li', {},
        el('span', { class: 'pl-letter' }, LETTERS[i]), el('span', {}, p.left),
        opts.reveal ? el('span', { class: 'pl-match-to' }, `→ ${matchNumber(q, i)}`) : null))),
      el('ol', { class: 'pl-match-col' }, right.map((r, j) => el('li', {},
        el('span', { class: 'pl-letter' }, String(j + 1)), el('span', {}, r)))),
    ));
  }
  if (q.unit && !opts.reveal) nodes.push(el('p', { class: 'pl-unit' }, `Resposta em ${q.unit}`));
  return nodes;
}

// Resposta em destaque, com as notas por baixo.
function answerView(q, opts = {}) {
  const answer = answerOf(q);
  return el('div', { class: 'pl-answer' },
    el('span', { class: 'pl-answer-kick' }, opts.kick || 'Resposta'),
    el('strong', { class: 'pl-answer-text' }, answer || 'Sem resposta'),
    q.notes && q.notes.trim() && opts.notes !== false ? el('p', { class: 'pl-notes' }, q.notes.trim()) : null,
  );
}

// ---------------------------------------------------------------------------
// Banco: o que está guardado neste browser mais a base incluída (só leitura)
// ---------------------------------------------------------------------------

async function loadAllEntries() {
  let stored = [];
  try { stored = await bankGetAll(); } catch (e) { console.warn('Não foi possível ler o banco:', e); }
  const entries = stored.map(normalizeEntry).filter(Boolean);
  const known = new Set(entries.map(e => e.id));
  const base = window.QUIZ_BASE && Array.isArray(window.QUIZ_BASE.entries) ? window.QUIZ_BASE.entries : [];
  base.forEach(raw => {
    if (known.has(raw.id)) return;
    const e = normalizeEntry(raw);
    if (e) entries.push(e);
  });
  return entries.filter(e => isFilled(e.q));
}

// Nome e cor de uma categoria do banco.
function categoryInfo(id, entries) {
  const fixed = [APPROX, MADEIRA, GUILHOTINA, ATUALIDADE, ...CATALOG].find(c => c.id === id);
  if (fixed) return { id, name: fixed.name, color: fixed.color };
  const stored = entries.find(e => e.theme === id && e.themeName);
  return {
    id,
    name: stored ? stored.themeName : id.replace(/^(local|extra):/, '').replace(/-/g, ' '),
    color: stored && /^#[0-9a-f]{6}$/i.test(stored.themeColor) ? stored.themeColor : EXTRA_COLOR,
  };
}

// ---------------------------------------------------------------------------
// Navegação: teclado e deslizar o dedo
// ---------------------------------------------------------------------------

function onSwipe(node, { left, right }) {
  let start = null;
  node.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse') return;
    start = { x: e.clientX, y: e.clientY, t: Date.now() };
  });
  node.addEventListener('pointerup', e => {
    if (!start) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    const quick = Date.now() - start.t < 600;
    start = null;
    if (!quick || Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    if (dx < 0 && left) left();
    if (dx > 0 && right) right();
  });
  node.addEventListener('pointercancel', () => { start = null; });
}

function typingInField(e) {
  const t = e.target;
  return t instanceof Element && (t.matches('input, textarea, select') || t.isContentEditable);
}

function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen();
  else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
}
