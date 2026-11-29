'use strict';

// ---------------------------------------------------------------------------
// Quiz aleatório: perguntas sorteadas do banco deste browser (e da base incluída).
// Só lê o banco: jogar aqui não marca as perguntas como usadas.
// ---------------------------------------------------------------------------

let entries = [];
let categories = [];   // [{id, name, color, count}]
let game = null;       // {config, items: [{entry, cat, q, pick, text, revealed, correct}], i}

const CONFIG_KEY = 'randomConfig';

async function initRandom() {
  entries = await loadAllEntries();
  const counts = new Map();
  entries.forEach(e => counts.set(e.theme, (counts.get(e.theme) || 0) + 1));
  const order = [...CATALOG.map(c => c.id), ATUALIDADE.id, MADEIRA.id, APPROX.id, GUILHOTINA.id];
  categories = [...counts.keys()]
    .map(id => ({ ...categoryInfo(id, entries), count: counts.get(id) }))
    .sort((a, b) => {
      const ia = order.indexOf(a.id); const ib = order.indexOf(b.id);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.name.localeCompare(b.name, 'pt');
    });

  const saved = loadPrefs()[CONFIG_KEY] || {};
  const chosen = Array.isArray(saved.themes) ? new Set(saved.themes) : null;
  $('#rq-themes').replaceChildren(...categories.map(c => el('label', { class: 'theme-pick', style: `--c:${c.color}` },
    el('input', { type: 'checkbox', value: c.id, ...(chosen ? (chosen.has(c.id) ? { checked: '' } : {}) : { checked: '' }) }),
    el('span', {}, c.name, el('small', {}, String(c.count))),
  )));
  if (saved.count) $('#rq-count').value = String(saved.count);
  if (saved.difficulty !== undefined) $('#rq-difficulty').value = saved.difficulty;
  if (saved.answers === 'end') document.querySelector('input[name="rq-answers"][value="end"]').checked = true;
  $('#rq-unused').checked = !!saved.unused;
  updateAvailable();
}

// ---------------------------------------------------------------------------
// Configuração e sorteio
// ---------------------------------------------------------------------------

function readConfig() {
  return {
    themes: [...document.querySelectorAll('#rq-themes input:checked')].map(i => i.value),
    count: Number($('#rq-count').value),
    difficulty: $('#rq-difficulty').value,
    answers: document.querySelector('input[name="rq-answers"]:checked').value,
    unused: $('#rq-unused').checked,
  };
}

function poolFor(config) {
  const themes = new Set(config.themes);
  return entries.filter(e => themes.has(e.theme)
    && (!config.unused || !e.uses.length)
    && (!/^[123]$/.test(config.difficulty) || e.q.difficulty === config.difficulty));
}

function updateAvailable() {
  const config = readConfig();
  const n = poolFor(config).length;
  const go = $('#rq-start');
  go.disabled = n === 0;
  $('#rq-available').textContent = !config.themes.length ? 'Escolhe pelo menos um tema.'
    : n === 0 ? 'Não há perguntas com esta configuração.'
      : n < config.count ? `Só há ${n} perguntas com esta configuração: o quiz fica com ${n}.`
        : `Há ${n} perguntas com esta configuração.`;
}

// Escolhe as perguntas, alternando os temas (e as dificuldades, na mistura equilibrada).
function draw(config) {
  const byTheme = new Map();
  shuffle(poolFor(config)).forEach(e => {
    if (!byTheme.has(e.theme)) byTheme.set(e.theme, { 1: [], 2: [], 3: [], x: [] });
    const b = byTheme.get(e.theme);
    (b[e.q.difficulty] || b.x).push(e);
  });
  const themes = shuffle([...byTheme.keys()]);
  const picked = [];
  let d = 0;
  while (picked.length < config.count && themes.length) {
    for (let t = 0; t < themes.length && picked.length < config.count; t++) {
      const b = byTheme.get(themes[t]);
      const wanted = config.difficulty === 'mix' ? ['1', '2', '3'][d++ % 3] : null;
      const order = wanted ? [wanted, 'x', ...['1', '2', '3'].filter(k => k !== wanted)] : shuffle(['1', '2', '3', 'x']);
      const key = order.find(k => b[k].length);
      if (!key) { themes.splice(t--, 1); continue; }
      picked.push(b[key].pop());
    }
  }
  return spreadThemes(picked);
}

// Evita duas perguntas seguidas do mesmo tema, sempre que possível.
function spreadThemes(list) {
  const rest = shuffle(list);
  const out = [];
  while (rest.length) {
    const left = new Map();
    rest.forEach(e => left.set(e.theme, (left.get(e.theme) || 0) + 1));
    const last = out.length ? out[out.length - 1].theme : null;
    const options = rest.filter(e => e.theme !== last);
    const pool = options.length ? options : rest;
    pool.sort((a, b) => left.get(b.theme) - left.get(a.theme));
    const pick = pool[0];
    out.push(pick);
    rest.splice(rest.indexOf(pick), 1);
  }
  return out;
}

function startGame(config = readConfig()) {
  savePref(CONFIG_KEY, config);
  const picked = draw(config);
  if (!picked.length) return;
  const cat = id => categories.find(c => c.id === id) || categoryInfo(id, entries);
  game = {
    config,
    i: 0,
    items: picked.map(e => ({ entry: e, cat: cat(e.theme), q: e.q, pick: null, text: '', revealed: false, correct: null })),
  };
  $('#rq-setup').hidden = true;
  $('#rq-result').hidden = true;
  $('#rq-stage').hidden = false;
  $('#rq-nav').hidden = false;
  $('#rq-quit').hidden = false;
  $('#rq-score').hidden = config.answers !== 'each';
  renderCard();
}

function showSetup() {
  game = null;
  $('#rq-setup').hidden = false;
  $('#rq-stage').hidden = true;
  $('#rq-result').hidden = true;
  $('#rq-nav').hidden = true;
  $('#rq-quit').hidden = true;
  $('#rq-score').hidden = true;
  updateAvailable();
  window.scrollTo(0, 0);
}

// ---------------------------------------------------------------------------
// Correção automática (quando dá para ter a certeza)
// ---------------------------------------------------------------------------

function answerForms(answer) {
  const clean = s => normText(s).replace(/^(o|a|os|as|um|uma) /, '');
  const forms = new Set([clean(answer)]);
  const inside = str(answer).match(/\(([^)]+)\)/);
  if (inside) { forms.add(clean(str(answer).replace(/\([^)]*\)/g, ''))); forms.add(clean(inside[1])); }
  str(answer).split(/\s+(?:ou|or)\s+|\s*\/\s*/).forEach(p => forms.add(clean(p)));
  forms.delete('');
  return { forms, clean };
}

function parseNumber(s) {
  const m = str(s).replace(/\s/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.').match(/-?\d+(\.\d+)?/);
  return m ? Number(m[0]) : NaN;
}

// true = certa, null = não sei (fica para a pessoa decidir).
function autoCheck(item) {
  const { q } = item;
  if (q.type === 'choice') return item.pick === null ? false : item.pick === q.correct;
  const text = item.text.trim();
  if (!text) return null;
  if (item.entry.theme === APPROX.id) {
    const guess = parseNumber(text);
    const real = parseNumber(q.answer);
    if (Number.isNaN(guess) || Number.isNaN(real)) return null;
    return Math.abs(guess - real) <= Math.abs(real) * 0.1 ? true : null;
  }
  const { forms, clean } = answerForms(answerOf(q));
  return forms.has(clean(text)) ? true : null;
}

// ---------------------------------------------------------------------------
// Pergunta atual
// ---------------------------------------------------------------------------

function score() { return game.items.filter(it => it.correct === true).length; }

function renderCard() {
  const item = game.items[game.i];
  const { q, cat } = item;
  const each = game.config.answers === 'each';
  const total = game.items.length;
  const card = $('#rq-card');
  card.style.cssText = `--c:${cat.color}`;

  const head = el('header', { class: 'slide-head' },
    el('span', { class: 'chip', style: `--c:${cat.color}` }, cat.name),
    q.difficulty ? el('span', { class: 'slide-sub' }, DIFFICULTY[q.difficulty]) : null,
    el('span', { class: 'slide-n' }, String(game.i + 1)),
  );

  const body = [];
  const actions = [];
  if (q.type === 'choice') {
    const reveal = each && item.revealed;
    body.push(...questionView(q, { reveal, picked: item.pick, onPick: i => pick(i) }));
    if (reveal) {
      body.push(el('p', { class: item.correct ? 'rq-verdict ok' : 'rq-verdict bad' }, item.correct ? '✓ Certo!' : '✗ Errado'));
      body.push(answerView(q));
      actions.push(el('button', { type: 'button', class: 'primary big', onclick: next }, nextLabel()));
    } else if (!each) {
      if (game.i > 0) actions.push(el('button', { type: 'button', onclick: prev }, '◀ Anterior'));
      actions.push(el('button', { type: 'button', class: 'primary big', onclick: next }, item.pick === null ? 'Saltar ▶' : nextLabel()));
    }
  } else {
    body.push(...questionView(q));
    const input = el('input', {
      class: 'rq-input', value: item.text, placeholder: each ? 'A tua resposta (opcional)' : 'A tua resposta',
      autocomplete: 'off', enterkeyhint: 'go', 'aria-label': 'A tua resposta',
      oninput: e => { item.text = e.target.value; },
      onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); (each && !item.revealed ? reveal : next)(); } },
    });
    if (each && item.revealed) {
      if (item.text.trim()) body.push(el('p', { class: 'rq-yours' }, 'Respondeste: ', el('strong', {}, item.text.trim())));
      body.push(answerView(q));
      const guess = autoCheck(item);
      if (guess) body.push(el('p', { class: 'rq-verdict ok' }, item.entry.theme === APPROX.id ? '✓ Ficaste a menos de 10%' : '✓ Parece certo'));
      body.push(el('p', { class: 'hint' }, 'Acertaste?'));
      actions.push(
        el('button', { type: 'button', class: 'big', onclick: () => mark(false) }, '✗ Errei'),
        el('button', { type: 'button', class: 'primary big', onclick: () => mark(true) }, '✓ Acertei'),
      );
    } else {
      body.push(input);
      if (!each && game.i > 0) actions.push(el('button', { type: 'button', onclick: prev }, '◀ Anterior'));
      actions.push(each
        ? el('button', { type: 'button', class: 'primary big', onclick: reveal }, 'Mostrar resposta')
        : el('button', { type: 'button', class: 'primary big', onclick: next }, item.text.trim() ? nextLabel() : 'Saltar ▶'));
    }
  }

  card.replaceChildren(head, el('div', { class: 'slide-body' }, body), el('div', { class: 'rq-actions' }, actions));
  $('#rq-count-label').textContent = `${game.i + 1} / ${total}`;
  $('#rq-bar').style.width = `${(game.i / total) * 100}%`;
  $('#rq-score').textContent = `✓ ${score()}`;
  $('#rq-stage').scrollTop = 0;
  window.scrollTo(0, 0);
  const focus = card.querySelector('.rq-input') || card.querySelector('.rq-actions .primary');
  if (focus && window.matchMedia('(pointer: fine)').matches) focus.focus({ preventScroll: true });
}

function nextLabel() { return game.i === game.items.length - 1 ? 'Ver resultado ▶' : 'Seguinte ▶'; }

function pick(i) {
  const item = game.items[game.i];
  item.pick = item.pick === i && game.config.answers === 'end' ? null : i;
  if (game.config.answers === 'each') {
    item.revealed = true;
    item.correct = item.pick === item.q.correct;
  }
  renderCard();
}

function reveal() {
  game.items[game.i].revealed = true;
  renderCard();
}

function mark(ok) {
  game.items[game.i].correct = ok;
  next();
}

function prev() {
  if (game.i > 0) { game.i--; renderCard(); }
}

function next() {
  if (game.i < game.items.length - 1) { game.i++; renderCard(); return; }
  if (game.config.answers === 'end') {
    // Correção: escolha múltipla e respostas iguais à certa ficam marcadas; o resto decide-se no fim.
    game.items.forEach(it => { it.correct = it.q.type === 'choice' ? autoCheck(it) : (autoCheck(it) || (it.text.trim() ? null : false)); });
  }
  showResult();
}

// ---------------------------------------------------------------------------
// Resultado
// ---------------------------------------------------------------------------

function showResult() {
  $('#rq-stage').hidden = true;
  $('#rq-nav').hidden = true;
  $('#rq-score').hidden = true;
  $('#rq-result').hidden = false;
  renderResult();
  window.scrollTo(0, 0);
}

function verdictMessage(ratio) {
  if (ratio === 1) return 'Pontuação perfeita!';
  if (ratio >= 0.8) return 'Muito bem!';
  if (ratio >= 0.5) return 'Nada mal.';
  if (ratio > 0) return 'Fica para a próxima.';
  return 'Hoje não foi dia.';
}

function renderResult() {
  const items = game.items;
  const total = items.length;
  const right = score();
  const pending = items.filter(it => it.correct === null).length;

  const perTheme = new Map();
  items.forEach(it => {
    const s = perTheme.get(it.cat.id) || { cat: it.cat, right: 0, total: 0 };
    s.total++;
    if (it.correct === true) s.right++;
    perTheme.set(it.cat.id, s);
  });

  const review = el('ol', { class: 'rq-review' }, items.map((it, i) => {
    const yours = it.q.type === 'choice'
      ? (it.pick === null ? '—' : `${LETTERS[it.pick]}) ${it.q.options[it.pick]}`)
      : (it.text.trim() || '—');
    const set = ok => { it.correct = ok; renderResult(); };
    return el('li', { class: `rq-item ${it.correct === true ? 'ok' : it.correct === false ? 'bad' : 'pending'}`, style: `--c:${it.cat.color}` },
      el('div', { class: 'rq-item-head' },
        el('span', { class: 'n' }, String(i + 1)),
        el('span', { class: 'chip' }, it.cat.name)),
      el('p', { class: 'rq-item-q' }, it.q.type === 'guilhotina' ? `${promptOf(it.q)} ${questionText(it.q)}` : promptOf(it.q)),
      el('p', { class: 'rq-item-a' }, 'Resposta: ', el('strong', {}, answerOf(it.q))),
      game.config.answers === 'end' ? el('p', { class: 'rq-item-yours' }, 'Respondeste: ', yours) : null,
      it.q.type === 'choice' ? null : el('div', { class: 'rq-marks', role: 'group', 'aria-label': 'Correção' },
        el('button', { type: 'button', class: it.correct === false ? 'on' : '', 'aria-pressed': String(it.correct === false), onclick: () => set(false) }, '✗'),
        el('button', { type: 'button', class: it.correct === true ? 'on' : '', 'aria-pressed': String(it.correct === true), onclick: () => set(true) }, '✓')),
    );
  }));

  $('#rq-result').replaceChildren(el('section', { class: 'setup-card result-card' },
    el('p', { class: 'setup-kick' }, 'Resultado'),
    el('p', { class: 'result-score' }, el('strong', {}, String(right)), ` / ${total}`),
    el('p', { class: 'result-msg' }, pending ? `Falta corrigir ${pending} ${pending === 1 ? 'resposta' : 'respostas'}: marca ✓ ou ✗ em baixo.` : verdictMessage(right / total)),
    el('ul', { class: 'result-themes' }, [...perTheme.values()].map(s => el('li', { style: `--c:${s.cat.color}` },
      el('span', { class: 'rt-name' }, s.cat.name),
      el('span', { class: 'rt-bar' }, el('span', { style: `width:${(s.right / s.total) * 100}%` })),
      el('span', { class: 'rt-n' }, `${s.right}/${s.total}`)))),
    el('div', { class: 'setup-go' },
      el('a', { class: 'btn', href: 'index.html' }, 'Quiz Creator'),
      el('button', { type: 'button', onclick: showSetup }, '⚙ Mudar configuração'),
      el('button', { type: 'button', class: 'primary', onclick: () => startGame(game.config) }, '↺ Jogar outra vez')),
  ), el('section', { class: 'setup-card' }, el('h2', { class: 'review-title' }, 'Correção'), review));
}

// ---------------------------------------------------------------------------
// Controlos
// ---------------------------------------------------------------------------

$('#rq-themes').addEventListener('change', updateAvailable);
['#rq-count', '#rq-difficulty', '#rq-unused'].forEach(s => $(s).addEventListener('change', updateAvailable));
$('#rq-all').onclick = () => { document.querySelectorAll('#rq-themes input').forEach(i => { i.checked = true; }); updateAvailable(); };
$('#rq-none').onclick = () => { document.querySelectorAll('#rq-themes input').forEach(i => { i.checked = false; }); updateAvailable(); };
$('#rq-start').onclick = () => startGame();
$('#rq-quit').onclick = async () => { if (!game || await ask('As respostas deste quiz perdem-se.', { title: 'Desistir deste quiz?', ok: 'Desistir' })) showSetup(); };

document.addEventListener('keydown', e => {
  if (!game || $('#rq-stage').hidden || typingInField(e) || e.altKey || e.ctrlKey || e.metaKey) return;
  const item = game.items[game.i];
  if (item.q.type === 'choice' && !item.revealed) {
    const i = LETTERS.indexOf(e.key.toUpperCase());
    if (i >= 0 && i < item.q.options.length) { e.preventDefault(); pick(i); }
  }
});

initRandom().finally(() => { $('#loading').hidden = true; });
