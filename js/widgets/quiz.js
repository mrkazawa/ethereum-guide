// Lesson quiz. The lesson holds a POOL of questions; each attempt draws a
// random set, and the lesson is completed only when every drawn question is
// answered correctly. Usage:
// <div data-widget="quiz"><script type="application/json">[
//   {"q":"…","a":["correct","wrong","wrong","wrong"],"why":"…"},     multiple choice: first answer is correct (shuffled on screen)
//   {"q":"…","input":["50000000"],"hint":"in sats","why":"…"}         typed answer: any listed form is accepted
// ]</script></div>
import { h, store, icon } from '../ui/dom.js?v=99d03820';

export const DRAW = 5;        // questions per attempt
export const PASS_RATIO = 1;  // fraction that must be correct to complete the lesson

// lower-case, drop spaces, commas, underscores, a 0x prefix and trailing dots
export const norm = (s) => String(s).toLowerCase().replace(/[\s,_]+/g, '').replace(/^0x/, '').replace(/\.+$/, '');

const shuffle = (arr) => {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};

// shuffle a question's choices for display
export const prepare = (q) => {
  if (q.input) return { ...q, type: 'input' };
  const order = shuffle(q.a.map((_, k) => k));
  return { ...q, type: 'choice', opts: order.map((k) => q.a[k]), correct: order.indexOf(0) };
};

export const answerText = (q) => (q.input ? [].concat(q.input)[0] : q.a[0]);

// One question with its answer UI, feedback and a Next button.
// onResult(ok) fires once when answered; onNext() when Next is pressed.
export function askQuestion(q, { label = '', nextLabel = 'Next', onResult, onNext }) {
  const next = h('button.btn.btn-primary', { hidden: true, on: { click: onNext } }, nextLabel);
  const why = h('div');
  const reveal = (ok, rightText) => {
    onResult?.(ok);
    why.replaceChildren(h('div.quiz-why', h('strong', ok ? 'Correct. ' : 'Not quite. '),
      !ok && rightText ? h('span', { html: `The answer is <b>${rightText}</b>. ` }) : null,
      h('span', { html: q.why || '' })));
    next.hidden = false; next.focus({ preventScroll: true });
  };
  let answerUI;
  if (q.type === 'choice') {
    let answered = false;
    const buttons = q.opts.map((o, j) => h('button.quiz-opt', {
      on: {
        click: () => {
          if (answered) return;
          answered = true;
          const ok = j === q.correct;
          buttons.forEach((b, k) => { b.disabled = true; if (k === q.correct) b.classList.add('ok'); });
          if (!ok) buttons[j].classList.add('no');
          reveal(ok);
        },
      },
    }, h('span.k', String.fromCharCode(65 + j)), h('span', { html: o })));
    answerUI = h('div.quiz-opts', buttons);
  } else {
    const answers = [].concat(q.input);
    const inp = h('input.input.mono', { placeholder: q.hint || 'Type your answer', autocomplete: 'off', spellcheck: false, 'aria-label': 'Answer' });
    const check = h('button.btn', { type: 'submit' }, 'Check');
    answerUI = h('form.row', { on: {
      submit: (e) => {
        e.preventDefault();
        if (!inp.value.trim() || inp.disabled) return;
        const ok = answers.some((a) => norm(a) === norm(inp.value));
        inp.disabled = true; check.disabled = true;
        inp.classList.add(ok ? 'good' : 'bad');
        reveal(ok, ok ? null : answers[0]);
      },
    } }, h('div.grow', inp), check);
    setTimeout(() => inp.focus({ preventScroll: true }), 50);
  }
  return h('div',
    h('div.quiz-q', label && h('span.quiz-n', label), h('span', { html: q.q })),
    answerUI, why, h('div.quiz-foot', next));
}

// keyboard: A-D / 1-4 pick an option
export const optionKeys = (el) => el.addEventListener('keydown', (e) => {
  if (e.target.matches('input')) return;
  const k = e.key.toUpperCase();
  const idx = 'ABCD'.indexOf(k) >= 0 ? 'ABCD'.indexOf(k) : '1234'.indexOf(k);
  const o = el.querySelectorAll('.quiz-opt');
  if (idx >= 0 && o[idx]) o[idx].click();
});

export default function quiz(el, opts, ctx) {
  const pool = opts.json || [];
  const n = Math.min(DRAW, pool.length);
  const need = Math.ceil(n * PASS_RATIO);
  const lessonId = ctx.lesson?.id;
  const isDone = () => (store.get().progress || {})[lessonId] === 'done';

  // In the lesson: a short card. The quiz itself runs in a focus window (native <dialog>).
  el.className = 'quiz-launch';
  el.id = 'quiz';
  const state = h('p.quiz-launch-state');
  const startBtn = h('button.btn.btn-primary.btn-lg.quiz-start', { on: { click: () => open() } });
  el.replaceChildren(
    h('h3', 'Check yourself'),
    h('p', `${n} questions drawn at random from ${pool.length}. Get ${need === n ? 'all' : need} right to complete the lesson. It opens in a focus window.`),
    state, startBtn);

  let qs, i, score, results, finished = true, justPassed = false;
  const prog = h('div.qprog');
  const body = h('div.quiz-body');
  const sub = h('span.quiz-sub');
  const dlg = h('dialog.quiz-modal', { 'aria-labelledby': 'quiz-title' },
    h('div.quiz',
      h('div.quiz-head',
        h('div', h('div.quiz-lesson', ctx.lesson?.title || ''), h('h3#quiz-title', 'Check yourself'), sub),
        prog,
        h('button.icon-btn.quiz-close', { type: 'button', 'aria-label': 'Close quiz', title: 'Close (Esc)', on: { click: () => closeQuiz() } }, icon('x'))),
      body));
  document.body.append(dlg);
  optionKeys(dlg);
  // every way out goes through closeQuiz (the native 'close' event can arrive late or not at all)
  const afterClose = () => {
    paintLaunch();
    const m = justPassed && document.querySelector('.milestone');
    justPassed = false;
    if (m) m.scrollIntoView({ behavior: 'smooth', block: 'center' });
    else startBtn.focus({ preventScroll: true });
  };
  const closeQuiz = () => { if (dlg.open) dlg.close(); afterClose(); };
  dlg.addEventListener('cancel', (e) => { e.preventDefault(); closeQuiz(); }); // Esc
  dlg.addEventListener('click', (e) => { if (e.target === dlg) closeQuiz(); }); // click on the backdrop
  dlg.addEventListener('close', () => paintLaunch());

  const paintLaunch = () => {
    const done = isDone();
    state.replaceChildren(h('span.dot', { class: done ? 'done' : '', 'aria-hidden': 'true' }), done ? 'Completed: you passed this quiz.' : 'Not completed yet.');
    startBtn.textContent = !finished ? 'Continue quiz' : done ? 'Practice again' : 'Start quiz';
  };

  const open = () => {
    if (finished) start();
    dlg.showModal();
  };

  const start = () => {
    qs = shuffle(pool).slice(0, n).map(prepare);
    i = 0; score = 0; results = []; finished = false;
    prog.replaceChildren(...qs.map(() => h('i')));
    sub.textContent = `${n} questions · get ${need === n ? 'all' : need} right · Esc to close`;
    show();
  };

  const paint = () => [...prog.children].forEach((d, j) => { d.className = results[j] === true ? 'ok' : results[j] === false ? 'no' : j === i ? 'on' : ''; });

  const show = () => {
    paint();
    if (i >= qs.length) return finish();
    const q = qs[i];
    body.replaceChildren(askQuestion(q, {
      label: `${i + 1}/${qs.length} · `,
      nextLabel: i === qs.length - 1 ? 'See result' : 'Next',
      onResult: (ok) => {
        results[i] = ok; if (ok) score++;
        paint();
      },
      onNext: () => { i++; show(); },
    }));
    body.scrollTop = 0;
  };

  const finish = () => {
    finished = true;
    const passed = score >= need;
    if (lessonId) {
      const best = store.get().quiz || {};
      best[lessonId] = Math.max(typeof best[lessonId] === 'number' ? best[lessonId] : 0, score);
      const pass = store.get().passed || {};
      if (passed) pass[lessonId] = true;
      store.set({ quiz: best, passed: pass });
    }
    const missed = qs.filter((_, k) => !results[k]);
    const back = h('button.btn' + (passed ? '.btn-primary' : ''), { on: { click: () => closeQuiz() } }, 'Back to the lesson');
    const again = h('button.btn' + (passed ? '' : '.btn-primary'), { on: { click: start } }, passed ? 'Practice again' : 'Try a new set');
    body.replaceChildren(h('div.quiz-result',
      h('div.score.pop', { style: { color: passed ? 'var(--good)' : 'var(--text)' } }, `${score}/${qs.length}`),
      h('p', passed ? 'Passed. This lesson is complete.' : `Not yet: you need ${need === n ? 'every answer' : need + ' answers'} right. Read the explanations, then try a new set of questions.`),
      missed.length ? h('div', { style: { textAlign: 'left', margin: '14px 0' } }, missed.map((q) =>
        h('div.quiz-why', h('div', { html: `<b>${q.q}</b>` }), h('div', { style: { marginTop: '4px' }, html: `Answer: <b>${answerText(q)}</b>. ${q.why || ''}` })))) : null,
      h('div.row', { style: { justifyContent: 'center' } }, passed ? [back, again] : [again, back])));
    (passed ? back : again).focus({ preventScroll: true });
    if (passed && lessonId) {
      const hadMilestone = !!document.querySelector('.milestone');
      ctx.markDone(lessonId);
      if (!hadMilestone && document.querySelector('.milestone')) {
        justPassed = true;
        body.querySelector('.quiz-result p').after(h('p.quiz-chapter', `You also finished chapter ${ctx.lesson.chapter.n}, ${ctx.lesson.chapter.title}. Close this window to see it.`));
      }
    }
  };

  paintLaunch();
  return () => dlg.remove();
}
