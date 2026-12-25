'use strict';

// ---------------------------------------------------------------------------
// Diálogo de exportação (template, ordem, respostas, formato)
// ---------------------------------------------------------------------------

const exportDialog = $('#export-dialog');

function openExport() {
  loadPptxLib().catch(() => {}); // começa já a descarregar; o erro aparece ao exportar
  const p = quiz.presentation;
  $('#ex-mode').value = p.mode;
  $('#ex-answers').value = p.answers;
  $('#ex-notes').checked = p.notes;
  $('#ex-prompt-scale').value = p.promptScale;
  $('#ex-answer-scale').value = p.answerScale;
  renderTemplatePicker();
  renderOrderPreview();
  exportDialog.showModal();
}

// As miniaturas só se desenham uma vez: dependem do template, não do quiz.
function renderTemplatePicker() {
  const box = $('#ex-templates');
  if (!box.children.length) {
    box.replaceChildren(...TEMPLATE_LIST.map(T => el('button', {
      type: 'button', class: 'tpl-card', 'data-id': T.id, title: T.blurb,
      onclick: () => updatePresentation({ template: T.id }),
    }, templateThumb(T, 'Quiz Night'), el('span', {}, T.name))));
  }
  const current = quiz.presentation.template;
  box.querySelectorAll('.tpl-card').forEach(b => b.classList.toggle('selected', b.dataset.id === current));
  const T = TEMPLATES[current];
  const fonts = [...new Set(Object.values(T.fonts))].join(' · ').replace(/ (SemiBold|Semibold|Condensed)/g, '');
  renderTextSizes();
  $('#ex-template-info').textContent = `${T.blurb}. Tipos de letra: ${[...new Set(fonts.split(' · '))].join(' · ')}.`;
}

// Percentagem e tamanho máximo em pontos: textos longos encolhem para caber.
function renderTextSizes() {
  const T = { ...TEMPLATES[quiz.presentation.template] };
  T.scale = { prompt: quiz.presentation.promptScale / 100, answer: quiz.presentation.answerScale / 100 };
  const label = (pct, px) => `${pct} % · até ${Math.round(px * 0.75)} pt`;
  $('#ex-prompt-size').textContent = label(quiz.presentation.promptScale, T.pSize(T.promptMax));
  $('#ex-answer-size').textContent = label(quiz.presentation.answerScale, T.aSize(T.optSize));
}

function specialChip(qz, sp) {
  const it = specialItem(qz, sp);
  return el('span', { class: 'order-chip' + (isFilled(sp.q) ? '' : ' missing'), style: `--c:${sp.color}`, title: sp.name }, it.n ? String(it.n) : (sp.kind === 'approx' ? '≈' : '★'));
}

function renderOrderPreview() {
  const mixed = quiz.presentation.mode === 'mixed';
  $('#ex-size-wrap').hidden = !mixed;
  $('#ex-shuffle').hidden = !mixed;
  renderRoundsSelect($('#ex-size'));
  const row = (label, chips) => chips.length ? el('div', { class: 'order-round' }, el('span', { class: 'order-label' }, label), chips) : null;
  $('#ex-order').replaceChildren(...[
    row('Início', specialsAt(quiz, 'start').map(sp => specialChip(quiz, sp))),
    ...rounds(quiz).map(r => row(r.title, r.items.map(it => el('span', {
      class: 'order-chip' + (isFilled(it.q) ? '' : ' missing'), style: `--c:${it.color}`,
      title: `${it.n} · ${it.themeName}: ${it.q.question || '(vazia)'}`,
    }, String(it.n))))),
    row('Fim', specialsAt(quiz, 'end').map(sp => specialChip(quiz, sp))),
  ].filter(Boolean));
}

function updatePresentation(changes) {
  Object.assign(quiz.presentation, changes);
  save();
  render();
  renderTemplatePicker();
  renderOrderPreview();
}

$('#btn-export').onclick = openExport;
$('#ex-mode').addEventListener('change', e => updatePresentation({ mode: e.target.value }));
$('#ex-size').addEventListener('change', e => updatePresentation({ rounds: Number(e.target.value) }));
$('#ex-answers').addEventListener('change', e => updatePresentation({ answers: e.target.value }));
$('#ex-notes').addEventListener('change', e => updatePresentation({ notes: e.target.checked }));
[['#ex-prompt-scale', 'promptScale'], ['#ex-answer-scale', 'answerScale']].forEach(([id, key]) => {
  $(id).addEventListener('input', e => { quiz.presentation[key] = Number(e.target.value); renderTextSizes(); });
  $(id).addEventListener('change', () => save());
});
$('#ex-text-reset').onclick = () => {
  Object.assign(quiz.presentation, { promptScale: 100, answerScale: 100 });
  $('#ex-prompt-scale').value = 100;
  $('#ex-answer-scale').value = 100;
  renderTextSizes();
  save();
};
$('#ex-shuffle').onclick = () => updatePresentation({ order: mixedOrder(quiz) });

exportDialog.addEventListener('close', async () => {
  const kind = exportDialog.returnValue;
  try {
    if (kind === 'pptx') {
      setSaveState('A gerar o PowerPoint…');
      setSaveState(await exportPptx(quiz) ? 'PowerPoint exportado' : '');
    } else if (kind === 'answers') {
      setSaveState('A gerar o PowerPoint de respostas…');
      setSaveState(await exportAnswersPptx(quiz) ? 'PowerPoint de respostas exportado' : '');
    } else if (kind === 'script') {
      download(`${baseFilename()}-guiao.md`, toScriptMarkdown(quiz), 'text/markdown');
    } else if (kind === 'marp') {
      download(`${baseFilename()}-slides.md`, toSlidesMarkdown(quiz), 'text/markdown');
    }
  } catch (err) {
    console.error(err);
    setSaveState('');
    tell(err.message, 'Erro na exportação');
  }
});

// ---------------------------------------------------------------------------
// Partes comuns
// ---------------------------------------------------------------------------

// noteLines, promptOf, readingPlan e afins estão em model.js (partilhados com as outras páginas).


// ---------------------------------------------------------------------------
// Markdown: guião do apresentador
// ---------------------------------------------------------------------------

function toScriptMarkdown(qz) {
  const out = [];
  const sub = headerSubtitle(qz);
  out.push(`# ${qz.meta.title} — guião do apresentador`);
  if (sub) out.push(`_${sub}_`);

  const item = (label, q) => {
    const lines = [`**${label}.** ${promptOf(q) || '_(pergunta em falta)_'}${q.points === 2 ? ' **(2 pontos)**' : ''}`];
    if (q.type === 'guilhotina') lines.push(q.words.map(w => `**${w.trim() || '?'}**`).join(' · '));
    if (q.type === 'choice') lines.push(q.options.map((o, i) => `${LETTERS[i]}) ${o}`).join(' · '));
    if (q.type === 'match') {
      lines.push(q.pairs.map((p, i) => `${LETTERS[i]}. ${p.left}`).join(' · '));
      lines.push(q.matchOrder.map((pi, k) => `${k + 1}. ${q.pairs[pi].right}`).join(' · '));
    }
    if (q.media) lines.push(`_${mediaLabel(q.media)}_`);
    lines.push(`→ **${answerOf(q) || '?'}**${q.verified ? '' : ' ⚠ por verificar'}`);
    if (qz.presentation.notes && q.notes.trim()) lines.push(`> ${q.notes.trim().replace(/\n/g, '\n> ')}`);
    if (qz.presentation.notes && q.source.trim()) lines.push(`<small>Fonte: ${q.source.trim()}</small>`);
    return lines.join('  \n');
  };
  const special = it => {
    out.push(`## ${it.sp.name}${it.tiebreak ? ' (desempate)' : ''}`, item(it.n ? String(it.n) : it.sp.name, it.q));
  };

  const plan = readingPlan(qz);
  plan.start.forEach(special);
  plan.rounds.forEach(r => {
    out.push(`## ${r.title} · ${r.subtitle}`);
    r.items.forEach(it => out.push(item(`${it.n}${qz.presentation.mode === 'mixed' ? ` (${it.themeName})` : ''}`, it.q)));
  });
  plan.end.forEach(special);
  return out.join('\n\n') + '\n';
}

// ---------------------------------------------------------------------------
// Markdown: slides Marp
// ---------------------------------------------------------------------------

function toSlidesMarkdown(qz) {
  const opts = qz.presentation;
  const slides = [];
  const lead = (kicker, title) => `<!-- _class: lead -->\n\n# ${kicker}\n\n## ${title}`;
  const note = q => opts.notes ? `\n\n<!--\n${noteLines(q).join('\n').replace(/--/g, '—')}\n-->` : '';
  const body = q => {
    const lines = [promptOf(q) || '_(pergunta em falta)_'];
    if (q.type === 'guilhotina') lines.push('', q.words.map(w => `**${w.trim() || '?'}**`).join(' · '));
    if (q.media) {
      if (q.media.kind === 'image' && q.media.url) lines.push('', `![](${q.media.url})`);
      else lines.push('', `_[${q.media.placeholder ? 'Imagem por definir' : MEDIA_KINDS[q.media.kind]}]_`);
    }
    if (q.type === 'choice') lines.push('', ...q.options.map((o, i) => `${LETTERS[i]}) ${o}  `));
    if (q.type === 'match') {
      lines.push('', '| | |', '|---|---|');
      const n = q.pairs.length;
      for (let i = 0; i < n; i++) lines.push(`| ${LETTERS[i]}. ${q.pairs[i].left} | ${i + 1}. ${q.pairs[q.matchOrder[i]].right} |`);
    }
    if (q.unit) lines.push('', `_(resposta em ${q.unit})_`);
    return lines.join('\n');
  };
  const answers = (title, items) => `## ${title}\n\n` + items.map(it => `${it.n}. **${answerOf(it.q) || '?'}**`).join('\n');
  const question = (label, theme, q) => `## ${label} · ${theme}${q.points === 2 ? ' · 2 pontos' : ''}\n\n${body(q)}${note(q)}`;
  const special = it => {
    const s = specialSection(it);
    slides.push(lead(s.kicker, s.title));
    slides.push(question(it.n || it.sp.name, it.n ? it.sp.name : (it.tiebreak ? 'desempate' : 'especial'), it.q));
    if (opts.answers === 'round' && !it.tiebreak) slides.push(answers(`Resposta · ${it.sp.name}`, [answerItem(it)]));
  };

  const header = `---\nmarp: true\npaginate: true\ntitle: ${JSON.stringify(qz.meta.title)}\n---\n\n`;
  const sub = headerSubtitle(qz);
  slides.push(`# ${qz.meta.title}${sub ? '\n\n' + sub : ''}`);

  const plan = readingPlan(qz);
  plan.start.forEach(special);
  plan.rounds.forEach(r => {
    slides.push(lead(r.title, r.subtitle));
    r.items.forEach(it => slides.push(question(it.n, it.themeName, it.q)));
    if (opts.answers === 'round') slides.push(answers(`Respostas · ${r.title}`, r.items));
  });
  plan.end.forEach(special);

  const specials = [...plan.start, ...plan.end];
  if (opts.answers === 'end') {
    slides.push(lead('Respostas', ''));
    plan.start.filter(it => !it.tiebreak).forEach(it => slides.push(answers(it.sp.name, [answerItem(it)])));
    plan.rounds.forEach(r => slides.push(answers(`${r.title} · ${r.subtitle}`, r.items)));
    plan.end.filter(it => !it.tiebreak).forEach(it => slides.push(answers(it.sp.name, [answerItem(it)])));
  }
  if (opts.answers !== 'none') {
    specials.filter(it => it.tiebreak).forEach(it => {
      slides.push(lead('Desempate', `Resposta: ${it.sp.name}`));
      slides.push(`# ${answerOf(it.q) || '?'}\n\n${it.q.question}`);
    });
  }
  return header + slides.join('\n\n---\n\n') + '\n';
}

// ---------------------------------------------------------------------------
// PowerPoint (PptxGenJS): multimédia
// ---------------------------------------------------------------------------

// O PowerPoint usa a extensão derivada do MIME; alguns MIME do browser não servem.
const PPT_MIME_FIX = {
  'audio/mpeg': 'audio/mp3', 'audio/x-m4a': 'audio/m4a', 'audio/mp4': 'audio/m4a',
  'audio/x-wav': 'audio/wav', 'audio/wave': 'audio/wav', 'video/quicktime': 'video/mov',
  'image/jpg': 'image/jpeg',
};

function pptxData(dataUrl) {
  const m = dataUrl.match(/^data:([^;,]+)(;base64)?,/);
  if (!m) return dataUrl;
  const mime = PPT_MIME_FIX[m[1]] || m[1];
  return `${mime};base64,${dataUrl.slice(m[0].length)}`;
}

async function fetchAsDataURL(url) {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 25000);
  try {
    const res = await fetch(url, { signal: abort.signal });
    if (!res.ok) throw new Error(res.statusText);
    return await readFileAsDataURL(await res.blob());
  } finally { clearTimeout(timer); }
}

// O DuckDuckGo não deixa descarregar as imagens que mostra, mas o endereço dele
// traz o original (?u=…), que muitas vezes deixa.
function originalUrl(url) {
  try {
    const u = new URL(url);
    return /(^|\.)duckduckgo\.com$/.test(u.hostname) ? u.searchParams.get('u') || '' : '';
  } catch (e) { return ''; }
}

// Conteúdo da multimédia em data URL ('' se nenhum endereço deixar). Cada endereço só se
// descarrega uma vez por exportação: preloadMedia() pede-os todos ao mesmo tempo.
const mediaCache = new Map();
function mediaData(m) {
  if (m.data) return Promise.resolve(m.data);
  if (!m.url) return Promise.resolve('');
  if (!mediaCache.has(m.url)) {
    mediaCache.set(m.url, (async () => {
      for (const url of [originalUrl(m.url), m.url].filter(Boolean)) {
        try {
          const data = await fetchAsDataURL(url);
          if (/^data:(image|audio|video)\//.test(data)) return data;
        } catch (e) { /* o site não deixa (CORS) ou não responde: tenta o seguinte */ }
      }
      return '';
    })());
  }
  return mediaCache.get(m.url);
}

function preloadMedia(qz) {
  mediaCache.clear();
  [...enabledSpecials(qz).map(s => s.q), ...qz.themes.flatMap(t => t.questions)].forEach(q => {
    if (q.media && !q.media.placeholder && !youtubeId(q.media.url)) mediaData(q.media);
  });
}

// Devolve a imagem carregada, ou null. Um endereço bloqueado para descarga pode
// carregar à mesma aqui, o que chega para saber a proporção.
function loadImage(src) {
  return new Promise(resolve => {
    const img = new Image();
    const timer = setTimeout(() => resolve(null), 15000);
    img.onload = () => { clearTimeout(timer); resolve(img.naturalWidth ? img : null); };
    img.onerror = () => { clearTimeout(timer); resolve(null); };
    img.src = src;
  });
}

// O PowerPoint não abre todos os formatos da web (WebP, AVIF): passam a PNG.
function pptxImage(img, data) {
  if (/^data:image\/(png|jpe?g|gif|svg\+xml)[;,]/.test(data)) return data;
  const cv = document.createElement('canvas');
  cv.width = img.naturalWidth;
  cv.height = img.naturalHeight;
  cv.getContext('2d').drawImage(img, 0, 0);
  return cv.toDataURL('image/png');
}

// Uma fotografia leva moldura; um recorte ou logótipo, cujas margens são
// transparentes ou da cor do slide, não. onCard: recorte feito para fundo claro
// (p. ex. letras pretas), que num slide escuro não se lia.
function inspectImage(img, background) {
  const N = 48;
  const cv = document.createElement('canvas');
  cv.width = N; cv.height = N;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, N, N);
  const px = ctx.getImageData(0, 0, N, N).data;
  const bg = [1, 3, 5].map(i => parseInt(background.slice(i, i + 2), 16));
  let edge = 0;
  let blends = 0;
  let clear = 0;
  let solid = 0;
  let light = 0;
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] < 128) { clear++; continue; }
    solid++;
    if (px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11 > 200) light++;
  }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    if (x && y && x < N - 1 && y < N - 1) continue;
    const i = (y * N + x) * 4;
    edge++;
    if (px[i + 3] < 128 || bg.every((c, k) => Math.abs(px[i + k] - c) < 20)) blends++;
  }
  return {
    photo: blends / edge < 0.7,
    onCard: luminance(background) < 0.2 && clear / (N * N) > 0.1 && light < solid * 0.6,
  };
}

// Recorte sobre um cartão branco, com uma margem à volta.
function whiteCard(img) {
  const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.round(img.naturalWidth * k);
  const h = Math.round(img.naturalHeight * k);
  const pad = Math.round(Math.min(w, h) * 0.07);
  const cv = document.createElement('canvas');
  cv.width = w + pad * 2;
  cv.height = h + pad * 2;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.drawImage(img, pad, pad, w, h);
  return { data: cv.toDataURL('image/png'), ratio: cv.width / cv.height };
}

function fitBox(box, ratio) {
  let w = box.w;
  let h = w / ratio;
  if (h > box.h) { h = box.h; w = h * ratio; }
  return { x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h };
}

// Imagem provisória, nas cores do template: fundo tracejado, moldura, uma
// paisagem estilizada e a indicação de como a substituir no PowerPoint.
const placeholderCache = new Map();
function placeholderImage(T, ratio, title = 'Imagem por definir', hint = 'Botão direito › Alterar Imagem') {
  const key = `${T.id}:${ratio.toFixed(3)}:${title}`;
  if (placeholderCache.has(key)) return placeholderCache.get(key);
  const W = 1600;
  const H = Math.round(W / ratio);
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  const ink = T.c.ink || '#ffffff';
  const fade = a => ink + Math.round(a * 255).toString(16).padStart(2, '0');
  // Opaca, senão a sombra da moldura via-se através da imagem.
  ctx.fillStyle = (T.frame && T.frame.on) || T.c.bg;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = fade(0.07);
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
  ctx.strokeStyle = fade(0.06);
  ctx.lineWidth = 14;
  for (let x = -H; x < W + H; x += 56) { ctx.beginPath(); ctx.moveTo(x, H); ctx.lineTo(x + H, 0); ctx.stroke(); }
  ctx.restore();
  if (!(T.frame && T.frame.line)) { // senão leva a moldura do template
    ctx.strokeStyle = fade(0.55);
    ctx.lineWidth = 6;
    ctx.setLineDash([26, 18]);
    ctx.strokeRect(3, 3, W - 6, H - 6);
    ctx.setLineDash([]);
  }
  // Ícone: moldura com sol e montanhas
  const s = Math.min(W, H) * 0.32;
  const cx = W / 2;
  const cy = H / 2 - s * 0.28;
  ctx.lineWidth = Math.max(6, s * 0.05);
  ctx.strokeStyle = fade(0.7);
  ctx.fillStyle = fade(0.7);
  ctx.strokeRect(cx - s * 0.6, cy - s * 0.42, s * 1.2, s * 0.84);
  ctx.beginPath(); ctx.arc(cx + s * 0.25, cy - s * 0.15, s * 0.1, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(cx - s * 0.52, cy + s * 0.34);
  ctx.lineTo(cx - s * 0.18, cy - s * 0.08);
  ctx.lineTo(cx + s * 0.04, cy + s * 0.16);
  ctx.lineTo(cx + s * 0.2, cy + s * 0.02);
  ctx.lineTo(cx + s * 0.52, cy + s * 0.34);
  ctx.closePath(); ctx.fill();
  // Texto
  const font = (T.fonts && T.fonts.label) || 'Segoe UI';
  const big = Math.round(Math.min(W, H) * 0.075);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = fade(0.85);
  ctx.font = `600 ${big}px "${font}", sans-serif`;
  ctx.fillText(title, cx, cy + s * 0.68);
  ctx.fillStyle = fade(0.6);
  ctx.font = `400 ${Math.round(big * 0.62)}px "${font}", sans-serif`;
  ctx.fillText(hint, cx, cy + s * 0.68 + big * 1.15);
  const url = cv.toDataURL('image/png');
  placeholderCache.set(key, url);
  return url;
}

// Prepara a multimédia de uma pergunta antes de a paginar: {kind, ratio, …}.
// ratio (largura/altura) decide onde fica no slide; o áudio não tem.
async function prepareMedia(m, T) {
  if (m.placeholder) return { kind: 'image', ratio: 16 / 9, framed: true, data: placeholderImage(T, 16 / 9), alt: 'Imagem por definir' };
  const yt = youtubeId(m.url);
  if (yt) return { kind: 'online', ratio: 16 / 9, link: `https://www.youtube.com/embed/${yt}` };
  const data = await mediaData(m);
  if (m.kind === 'image') {
    const img = await loadImage(data || m.url);
    const ratio = img ? img.naturalWidth / img.naturalHeight : 16 / 9;
    if (data && img) {
      const look = inspectImage(img, (T.frame && T.frame.on) || T.c.bg);
      // Os GIF ficam como estão, para não perderem a animação.
      if (look.onCard && !data.startsWith('data:image/gif')) return { kind: 'image', framed: true, alt: 'Imagem da pergunta', ...whiteCard(img) };
      return { kind: 'image', ratio, framed: look.photo, data: pptxImage(img, data), alt: 'Imagem da pergunta' };
    }
    // O site não deixa descarregar: fica o espaço certo, com a ligação para a original.
    const shape = Math.max(0.6, Math.min(2.4, ratio));
    return { kind: 'image', ratio: shape, framed: true, missing: true, url: originalUrl(m.url) || m.url, alt: 'Imagem por descarregar',
      data: placeholderImage(T, shape, 'Imagem por descarregar', 'Ctrl + clique abre a original') };
  }
  if (!data) return { kind: 'link', ratio: 0, url: m.url, text: `${MEDIA_KINDS[m.kind]}: ${m.url}` };
  return { kind: m.kind, ratio: m.kind === 'video' ? 16 / 9 : 0, data };
}

// O PptxGenJS não escapa os endereços das ligações em imagens: um & estragava o ficheiro.
const xmlAttr = v => v.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// As imagens com este nome recebem a moldura do template em writeDeck().
const FRAME_MARK = 'qc-moldura';

// box em px (ver templates.js); o PptxGenJS trabalha em polegadas.
function placeMedia(p, media, boxPx) {
  const s = p.s;
  const F = media.framed ? p.T.frame : null;
  // Espaço para o contorno e a sombra não saírem da caixa.
  const pad = F && F.line ? F.w / 2 : 0;
  const off = (F && F.off) || 0;
  const box = { x: (boxPx.x + pad) / 96, y: (boxPx.y + pad) / 96, w: (boxPx.w - pad * 2 - off) / 96, h: (boxPx.h - pad * 2 - off) / 96 };
  if (media.kind === 'image') {
    if (media.missing) p.s.qcMissing = true;
    s.addImage({
      data: pptxData(media.data), ...fitBox(box, media.ratio), altText: media.alt,
      ...(F ? { objectName: FRAME_MARK } : {}),
      ...(media.url ? { hyperlink: { url: xmlAttr(media.url), tooltip: 'Abrir a imagem original' } } : {}),
    });
  } else if (media.kind === 'online') {
    s.addMedia({ type: 'online', link: media.link, ...fitBox(box, media.ratio) });
  } else if (media.kind === 'audio') {
    // Nunca mostrar o nome do ficheiro: pode revelar a resposta.
    s.addMedia({ type: 'audio', data: pptxData(media.data), x: box.x + box.w / 2 - 0.75, y: box.y + box.h / 2 - 0.75, w: 1.5, h: 1.5 });
  } else if (media.kind === 'video') {
    s.addMedia({ type: 'video', data: pptxData(media.data), ...fitBox(box, media.ratio) });
  } else {
    s.addText(media.text, { ...box, fontFace: p.T.fonts.text, fontSize: 16, color: hex(p.T.c.accent), align: 'center', valign: 'middle', hyperlink: { url: media.url } });
  }
}

// O PptxGenJS não sabe pôr contorno nem sombra dura numa imagem. Acrescentam-se ao
// XML dos slides, como propriedades da própria imagem: assim a moldura acompanha-a
// ao mover, redimensionar ou usar «Alterar Imagem» no PowerPoint.
function frameXml(F) {
  const emu = px => Math.round(px * 9525);
  const solid = c => `<a:srgbClr val="${hex(c)}"/>`;
  const effects = [
    F.glow ? `<a:glow rad="${emu(8)}"><a:srgbClr val="${hex(F.glow)}"><a:alpha val="35000"/></a:srgbClr></a:glow>` : '',
    F.shadow ? `<a:outerShdw blurRad="0" dist="${emu(F.off * Math.SQRT2)}" dir="2700000" algn="tl" rotWithShape="0">${solid(F.shadow)}</a:outerShdw>` : '',
  ].join('');
  return (F.line ? `<a:ln w="${emu(F.w)}"><a:solidFill>${solid(F.line)}</a:solidFill><a:miter lim="800000"/></a:ln>` : '')
    + (effects ? `<a:effectLst>${effects}</a:effectLst>` : '');
}

function framePictures(xml, F) {
  const geometry = F.radius
    ? `<a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val ${Math.round(F.radius * 100000)}"/></a:avLst></a:prstGeom>` : null;
  return xml.replace(/<p:pic>[\s\S]*?<\/p:pic>/g, pic => {
    if (!pic.includes(`name="${FRAME_MARK}"`)) return pic;
    let out = pic.replace(`name="${FRAME_MARK}"`, 'name="Imagem da pergunta"');
    if (geometry) out = out.replace(/<a:prstGeom[\s\S]*?<\/a:prstGeom>/, geometry);
    return out.replace('</p:spPr>', `${frameXml(F)}</p:spPr>`);
  });
}

// Gera o ficheiro. O PptxGenJS junta cada slide ao zip com JSZip.file(): enquanto ele
// escreve, os slides passam por framePictures(). Abrir e voltar a compactar o ficheiro
// já feito daria o mesmo, mas duplicava o tempo de exportação.
async function writeDeck(pptx) {
  const F = pptx.qcFrame;
  const proto = JSZip.prototype;
  const original = proto.file;
  if (F) {
    proto.file = function file(name, data, ...rest) {
      const slide = typeof name === 'string' && typeof data === 'string' && /^ppt\/slides\/slide\d+\.xml$/.test(name);
      return arguments.length < 2 ? original.apply(this, arguments) : original.call(this, name, slide ? framePictures(data, F) : data, ...rest);
    };
  }
  try { return await pptx.write({ outputType: 'blob' }); } finally { proto.file = original; }
}

// Depois de exportar, avisa se houve imagens que os sites não deixaram descarregar.
function warnMissing(pptx) {
  const n = pptx.slides.filter(s => s.qcMissing).length;
  if (!n) return;
  tell(`${n === 1 ? 'Há uma imagem que o site de origem não deixa' : `Há ${n} imagens que os sites de origem não deixam`} descarregar. No PowerPoint ficou o espaço reservado, com a ligação para a original.\n\nPara ${n === 1 ? 'a' : 'as'} incluir, guarda a imagem no computador e escolhe o ficheiro no editor da pergunta, ou usa «Alterar Imagem» no PowerPoint.`, 'Imagens por descarregar');
}

// ---------------------------------------------------------------------------
// PowerPoint: sequência de slides
// ---------------------------------------------------------------------------

// A biblioteca do PowerPoint (PptxGenJS, várias centenas de KB) só é descarregada
// quando é precisa: ao abrir a exportação ou ao exportar. Assim não atrasa o arranque.
// A app de Windows leva uma cópia (vendor/, ver tools/build-web.mjs) e exporta sem ligação.
const PPTX_URL = TAURI ? 'vendor/pptxgen.bundle.js' : 'https://cdn.jsdelivr.net/npm/pptxgenjs@3.12.0/dist/pptxgen.bundle.js';
let pptxLib = null;
function loadPptxLib() {
  if (typeof PptxGenJS !== 'undefined') return Promise.resolve();
  if (!pptxLib) {
    pptxLib = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = PPTX_URL;
      script.onload = resolve;
      script.onerror = () => {
        pptxLib = null;
        script.remove();
        reject(new Error('A biblioteca de PowerPoint não carregou. Verifica a ligação à internet e tenta de novo.'));
      };
      document.head.append(script);
    });
  }
  return pptxLib;
}

async function newDeck(qz) {
  await loadPptxLib();
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE';
  pptx.title = qz.meta.title;
  preloadMedia(qz);
  const { promptScale, answerScale } = qz.presentation;
  return new Deck(TEMPLATES[qz.presentation.template] || TEMPLATES[DEFAULT_TEMPLATE], pptx, { prompt: promptScale / 100, answer: answerScale / 100 });
}

const specialInfo = it => ({ kick: it.sp.name, n: it.n ? String(it.n) : '', color: bright(it.color), q: it.q });

function tiebreakSlides(deck, items, notes) {
  items.filter(it => it.tiebreak).forEach(it => {
    deck.section({ kicker: 'Desempate', title: `Resposta: ${it.sp.name}`, color: bright(it.color) });
    const p = deck.reveal(it.q, `${it.sp.name} · desempate`, bright(it.color));
    if (notes) p.s.addNotes(noteLines(it.q).join('\n'));
  });
}

// Apresentação para corrigir: cada pergunta em dois slides, primeiro a pergunta
// e depois só a resposta, em destaque. As de desempate ficam no fim.
async function buildAnswersPptx(qz) {
  const deck = await newDeck(qz);
  const notes = qz.presentation.notes;
  const plan = readingPlan(qz);
  const pair = async info => {
    await deck.question(info, notes);
    deck.answerSlide(info, notes);
  };
  const special = async it => {
    if (it.tiebreak) return;
    deck.section({ ...specialSection(it), color: bright(it.color) });
    await pair(specialInfo(it));
  };

  deck.cover(qz.meta.title, ['Respostas', headerSubtitle(qz)].filter(Boolean).join(' · '));
  for (const it of plan.start) await special(it);
  for (const [index, r] of plan.rounds.entries()) {
    deck.section({ kicker: r.title, title: r.subtitle, color: bright(r.color), big: index + 1, stops: r.items.length });
    for (const [i, it] of r.items.entries()) {
      await pair({ kick: it.themeName, n: String(it.n), color: bright(it.color), q: it.q, stop: { i, total: r.items.length } });
    }
  }
  for (const it of plan.end) await special(it);
  for (const it of [...plan.start, ...plan.end].filter(x => x.tiebreak)) {
    deck.section({ kicker: 'Desempate', title: it.sp.name, color: bright(it.color) });
    await pair(specialInfo(it));
  }
  return deck.pptx;
}

async function buildPptx(qz) {
  const deck = await newDeck(qz);
  const opts = qz.presentation;
  const plan = readingPlan(qz);
  const special = async it => {
    deck.section({ ...specialSection(it), color: bright(it.color) });
    await deck.question(specialInfo(it), opts.notes);
    if (opts.answers === 'round' && !it.tiebreak) deck.answers(`Resposta · ${it.sp.name}`, [answerItem(it)], bright(it.color));
  };

  deck.cover(qz.meta.title, headerSubtitle(qz));
  for (const it of plan.start) await special(it);

  for (const [index, r] of plan.rounds.entries()) {
    const color = bright(r.color);
    deck.section({ kicker: r.title, title: r.subtitle, color, big: index + 1, stops: r.items.length });
    for (const [i, it] of r.items.entries()) {
      await deck.question({ kick: it.themeName, n: String(it.n), color: bright(it.color), q: it.q, stop: { i, total: r.items.length } }, opts.notes);
    }
    if (opts.answers === 'round') deck.answers(`Respostas · ${r.title}`, r.items, color);
  }

  for (const it of plan.end) await special(it);

  if (opts.answers === 'end') {
    deck.section({ kicker: 'Fim do jogo', title: 'Respostas', color: bright(MADEIRA.color) });
    plan.start.filter(it => !it.tiebreak).forEach(it => deck.answers(`Resposta · ${it.sp.name}`, [answerItem(it)], bright(it.color)));
    plan.rounds.forEach(r => deck.answers(`Respostas · ${r.title}`, r.items, bright(r.color)));
    plan.end.filter(it => !it.tiebreak).forEach(it => deck.answers(`Resposta · ${it.sp.name}`, [answerItem(it)], bright(it.color)));
  }
  if (opts.answers !== 'none') tiebreakSlides(deck, [...plan.start, ...plan.end], opts.notes);
  return deck.pptx;
}

// Gravam com download() (no browser, uma descarga; na app de Windows, «Guardar como»).
// Devolvem false se a pessoa cancelar.
const PPTX_MIME = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';

async function exportPptx(qz) {
  const pptx = await buildPptx(qz);
  const saved = await download(`${baseFilename()}.pptx`, await writeDeck(pptx), PPTX_MIME);
  if (saved) warnMissing(pptx);
  return saved;
}

async function exportAnswersPptx(qz) {
  const pptx = await buildAnswersPptx(qz);
  const saved = await download(`${baseFilename()}-respostas.pptx`, await writeDeck(pptx), PPTX_MIME);
  if (saved) warnMissing(pptx);
  return saved;
}
