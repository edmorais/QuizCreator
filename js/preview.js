'use strict';

// ---------------------------------------------------------------------------
// Pré-visualização do quiz guardado neste browser, slide a slide.
// Segue a mesma sequência do PowerPoint (readingPlan): especiais do início,
// rondas e especiais do fim; a aproximação de desempate só é revelada no fim.
// ---------------------------------------------------------------------------

let quiz = null;
let slides = [];
let index = 0;

async function initPreview() {
  let saved = null;
  try { saved = await kvGet('current'); } catch (e) { console.warn(e); }
  if (!saved) {
    $('#pv-setup .setup-card').hidden = true;
    $('#pv-empty').hidden = false;
    return;
  }
  quiz = normalizeQuiz(saved).quiz;
  const filled = [...enabledSpecials(quiz).map(s => s.q), ...quiz.themes.flatMap(t => t.questions)].filter(isFilled).length;
  const total = quizTotal(quiz);
  const plan = readingPlan(quiz);
  $('#pv-quiz-title').textContent = quiz.meta.title || 'Quiz sem título';
  $('#pv-quiz-meta').textContent = headerSubtitle(quiz);
  $('#pv-quiz-facts').replaceChildren(
    el('li', {}, `${total} perguntas`),
    el('li', {}, `${plan.rounds.length} ${plan.rounds.length === 1 ? 'ronda' : 'rondas'}`),
    el('li', {}, quiz.presentation.mode === 'mixed' ? 'Ordem misturada' : 'Por tema'),
    filled < total ? el('li', { class: 'warn' }, `Faltam ${total - filled}`) : null,
  );
  const mode = loadPrefs().previewAnswers === 'end' ? 'end' : 'each';
  document.querySelector(`input[name="pv-answers"][value="${mode}"]`).checked = true;
}

// ---------------------------------------------------------------------------
// Sequência de slides
// ---------------------------------------------------------------------------

function buildSlides(mode) {
  const plan = readingPlan(quiz);
  const out = [];
  const tiebreaks = [];
  out.push({ kind: 'cover' });

  const special = it => {
    const sec = specialSection(it);
    out.push({ kind: 'section', kicker: sec.kicker, title: sec.title, extra: sec.extra, color: it.color, jump: it.sp.name });
    const item = { q: it.q, n: it.n, label: it.sp.name, color: it.color };
    out.push({ kind: 'question', ...item });
    if (it.tiebreak) tiebreaks.push(item);
    else if (mode === 'each') out.push({ kind: 'answer', ...item });
  };

  plan.start.forEach(special);
  plan.rounds.forEach(r => {
    out.push({ kind: 'section', kicker: r.title, title: r.subtitle, extra: `${r.items.length} ${r.items.length === 1 ? 'pergunta' : 'perguntas'}`, color: r.color, jump: `${r.title} · ${r.subtitle}` });
    r.items.forEach(it => {
      const item = { q: it.q, n: it.n, label: it.themeName, color: it.color };
      out.push({ kind: 'question', ...item });
      if (mode === 'each') out.push({ kind: 'answer', ...item });
    });
  });
  plan.end.forEach(special);

  if (mode === 'end') {
    out.push({ kind: 'section', kicker: 'Fim do jogo', title: 'Respostas', color: MADEIRA.color, jump: 'Respostas' });
    const specials = list => list.filter(it => !it.tiebreak).map(it => ({ n: it.n || '★', q: it.q, label: it.sp.name, color: it.color }));
    const start = specials(plan.start);
    if (start.length) out.push({ kind: 'answers', title: 'Perguntas especiais', items: start, color: start[0].color });
    plan.rounds.forEach(r => out.push({
      kind: 'answers', title: `${r.title} · ${r.subtitle}`, color: r.color,
      items: r.items.map(it => ({ n: it.n, q: it.q, label: it.themeName, color: it.color })),
    }));
    const end = specials(plan.end);
    if (end.length) out.push({ kind: 'answers', title: 'Perguntas especiais', items: end, color: end[0].color });
  }

  tiebreaks.forEach(item => {
    out.push({ kind: 'section', kicker: 'Desempate', title: item.label, color: item.color, jump: `Desempate · ${item.label}` });
    out.push({ kind: 'answer', ...item, tiebreak: true });
  });
  out.push({ kind: 'end' });
  return out;
}

// ---------------------------------------------------------------------------
// Desenho
// ---------------------------------------------------------------------------

function slideHead(s) {
  return el('header', { class: 'slide-head' },
    el('span', { class: 'chip', style: `--c:${s.color}` }, s.label),
    s.n ? el('span', { class: 'slide-n' }, String(s.n)) : null,
  );
}

function renderSlide() {
  const s = slides[index];
  const box = $('#pv-slide');
  box.className = `slide slide-${s.kind}`;
  box.style.cssText = s.color ? `--c:${s.color}` : '';
  let body;
  switch (s.kind) {
    case 'cover':
      body = [
        el('p', { class: 'slide-kicker' }, headerSubtitle(quiz) || 'Quiz'),
        el('h1', { class: 'slide-title' }, quiz.meta.title || 'Quiz sem título'),
        el('p', { class: 'slide-extra' }, `${quizTotal(quiz)} perguntas`),
      ];
      break;
    case 'section':
      body = [
        el('p', { class: 'slide-kicker' }, s.kicker),
        el('h2', { class: 'slide-title' }, s.title),
        s.extra ? el('p', { class: 'slide-extra' }, s.extra) : null,
      ];
      break;
    case 'question':
      body = [slideHead(s), el('div', { class: 'slide-body' }, questionView(s.q))];
      break;
    case 'answer':
      body = [
        slideHead({ ...s, label: s.tiebreak ? `${s.label} · desempate` : s.label }),
        el('div', { class: 'slide-body' },
          s.q.type === 'choice' || s.q.type === 'match' ? questionView(s.q, { reveal: true })
            : el('p', { class: 'pl-prompt pl-prompt-small' }, s.q.type === 'guilhotina' ? questionText(s.q) : promptOf(s.q)),
          answerView(s.q)),
      ];
      break;
    case 'answers':
      body = [
        el('header', { class: 'slide-head' }, el('span', { class: 'chip', style: `--c:${s.color}` }, 'Respostas'), el('span', { class: 'slide-sub' }, s.title)),
        el('ol', { class: 'answer-list' }, s.items.map(it => el('li', { style: `--c:${it.color}` },
          el('span', { class: 'n' }, String(it.n)),
          el('span', { class: 'al-q' }, questionText(it.q) || promptOf(it.q) || '—'),
          el('strong', { class: 'al-a' }, answerOf(it.q) || '—'),
        ))),
      ];
      break;
    default:
      body = [
        el('p', { class: 'slide-kicker' }, 'Fim'),
        el('h2', { class: 'slide-title' }, 'Obrigado por jogarem!'),
        el('div', { class: 'slide-end-actions' },
          el('button', { type: 'button', onclick: () => go(0) }, '↺ Desde o início'),
          el('button', { type: 'button', onclick: showSetup }, '⚙ Mudar opções'),
          el('a', { class: 'btn primary', href: 'index.html' }, 'Editar o quiz')),
      ];
  }
  box.replaceChildren(...[body].flat().filter(Boolean));
  $('#pv-stage').scrollTop = 0;
  $('#pv-count').textContent = `${index + 1} / ${slides.length}`;
  $('#pv-bar').style.width = `${(index / Math.max(1, slides.length - 1)) * 100}%`;
  $('#pv-prev').disabled = index === 0;
  $('#pv-next').disabled = index === slides.length - 1;
  const jump = $('#pv-jump');
  const marks = [...jump.options].map(o => Number(o.value));
  jump.value = String(marks.filter(i => i <= index).pop() ?? 0);
}

function go(i) {
  index = Math.max(0, Math.min(slides.length - 1, i));
  renderSlide();
}

function start() {
  const mode = document.querySelector('input[name="pv-answers"]:checked').value;
  savePref('previewAnswers', mode);
  slides = buildSlides(mode);
  $('#pv-jump').replaceChildren(...slides.map((s, i) => s.kind === 'cover' ? el('option', { value: String(i) }, 'Início')
    : s.jump ? el('option', { value: String(i) }, s.jump) : null).filter(Boolean));
  $('#pv-setup').hidden = true;
  $('#pv-stage').hidden = false;
  $('#pv-nav').hidden = false;
  $('#pv-jump-wrap').hidden = false;
  $('#pv-restart').hidden = false;
  go(0);
}

function showSetup() {
  $('#pv-setup').hidden = false;
  $('#pv-stage').hidden = true;
  $('#pv-nav').hidden = true;
  $('#pv-jump-wrap').hidden = true;
  $('#pv-restart').hidden = true;
}

// ---------------------------------------------------------------------------
// Controlos
// ---------------------------------------------------------------------------

$('#pv-start').onclick = start;
$('#pv-restart').onclick = showSetup;
$('#pv-prev').onclick = () => go(index - 1);
$('#pv-next').onclick = () => go(index + 1);
$('#pv-full').onclick = toggleFullscreen;
$('#pv-jump').addEventListener('change', e => go(Number(e.target.value)));
onSwipe($('#pv-stage'), { left: () => go(index + 1), right: () => go(index - 1) });

document.addEventListener('keydown', e => {
  if (typingInField(e) || e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.key === 'f' || e.key === 'F') { toggleFullscreen(); return; }
  if ($('#pv-stage').hidden) return;
  if (['ArrowRight', 'PageDown', ' '].includes(e.key)) { e.preventDefault(); go(index + 1); }
  else if (['ArrowLeft', 'PageUp'].includes(e.key)) { e.preventDefault(); go(index - 1); }
  else if (e.key === 'Home') go(0);
  else if (e.key === 'End') go(slides.length - 1);
  else if (e.key === 'Escape' && !document.fullscreenElement) showSetup();
});

initPreview().finally(() => { $('#loading').hidden = true; });
