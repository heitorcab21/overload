// Utilitários de interface: formatação, ícones, toast e folha modal.
import { t, lang, locale } from './i18n.js';
import { toW, wUnit, imperial, LB } from './units.js';

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];

export const esc = s => String(s ?? '').replace(/[&<>"']/g,
  c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const fmt = n => (Math.round(n * 100) / 100).toLocaleString(locale());
export const kg = w => (w > 0 ? `${fmt(toW(w))} ${wUnit()}` : t('peso corporal'));
export const setStr = s => (s.w > 0 ? `${fmt(toW(s.w))} ${wUnit()} × ${s.r}` : `${s.r} reps`);
export const compact = n => (imperial()
  ? (n / LB >= 10000 ? `${fmt(Math.round(n / LB / 100) / 10)}k lb` : `${fmt(Math.round(n / LB))} lb`)
  : (n >= 10000 ? `${fmt(Math.round(n / 100) / 10)} t` : `${fmt(Math.round(n))} kg`));

const WD = {
  pt: ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'],
  en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  es: ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'],
};
const MONTH_NAMES = {
  pt: ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  es: ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'],
};
/** Letras dos dias da semana, começando na segunda. */
export const weekLetters = () => ({ pt: 'STQQSSD', en: 'MTWTFSS', es: 'LMXJVSD' }[lang()].split(''));
export const monthName = i => MONTH_NAMES[lang()][i];

export function fmtDate(d, withWeekday = true) {
  const x = new Date(d);
  const dd = String(x.getDate()).padStart(2, '0');
  const mm = String(x.getMonth() + 1).padStart(2, '0');
  const dm = lang() === 'en' ? `${mm}/${dd}` : `${dd}/${mm}`;
  return withWeekday ? `${WD[lang()][x.getDay()]} ${dm}` : dm;
}
export const fmtTime = d => new Date(d).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });

const I = p => `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
export const icon = {
  check: I('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  mic: I('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0014 0M12 18v3"/>'),
  plus: I('<path d="M12 5v14M5 12h14"/>'),
  bell: I('<path d="M6 9a6 6 0 0112 0c0 5 2 6.5 2 6.5H4S6 14 6 9z"/><path d="M10 19a2 2 0 004 0"/>'),
  minus: I('<path d="M5 12h14"/>'),
  back: I('<path d="M15 5l-7 7 7 7"/>'),
  next: I('<path d="M9 5l7 7-7 7"/>'),
  up: I('<path d="M12 19V5M6 11l6-6 6 6"/>'),
  down: I('<path d="M12 5v14M6 13l6 6 6-6"/>'),
  x: I('<path d="M6 6l12 12M18 6L6 18"/>'),
  info: I('<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.5v.5"/>'),
  undo: I('<path d="M9 6L4 11l5 5"/><path d="M4 11h10a5 5 0 010 10h-3"/>'),
  list: I('<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>'),
  home: I('<path d="M4 11l8-7 8 7v8a1 1 0 01-1 1h-4v-6h-6v6H5a1 1 0 01-1-1z"/>'),
  target: I('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>'),
  calendar: I('<rect x="4" y="5" width="16" height="16" rx="2"/><path d="M16 3v4M8 3v4M4 10h16M8 14h2M14 14h2M8 17.5h2"/>'),
  chart: I('<path d="M4 20V4M4 20h16M8 16v-4M12 16V8M16 16v-6"/>'),
  dumbbell: I('<path d="M3 9v6M6 6v12M18 6v12M21 9v6M6 12h12"/>'),
  sync: I('<path d="M20 11a8 8 0 00-14.6-4.5M4 13a8 8 0 0014.6 4.5"/><path d="M20 4v7h-7M4 20v-7h7"/>'),
  download: I('<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>'),
  bulb: I('<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 00-3.6 10.8c.6.5 1.1 1.3 1.1 2.2h5c0-.9.5-1.7 1.1-2.2A6 6 0 0012 3z"/>'),
  gear: I('<circle cx="12" cy="12" r="3"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6L17 7M7 17l-1.4 1.4"/>'),
  play: I('<path d="M7 5l12 7-12 7z"/>'),
  sheet: I('<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M4 9h16M4 15h16M10 3v18"/>'),
  link: I('<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>'),
  heart: I('<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/><path d="M5 12h3l2-3 3 6 2-3h4"/>'),
  share: I('<path d="M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/>'),
  spark: I('<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/>'),
  trash: I('<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>'),
  edit: I('<path d="M4 20h4L19 9l-4-4L4 16z"/>'),
  trophy: I('<path d="M8 4h8v5a4 4 0 01-8 0zM8 6H5a3 3 0 003 4M16 6h3a3 3 0 01-3 4M12 13v4M8 20h8"/>'),
};

/** Botão "Entrar com Google" no padrão visual do Google (azul, com o G colorido). */
const G_LOGO = '<span class="g-logo" aria-hidden="true"><svg viewBox="0 0 48 48" width="18" height="18"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.5l6.7-6.7C35.6 2.4 30.2 0 24 0 14.6 0 6.6 5.4 2.7 13.3l7.8 6C12.4 13.7 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z"/><path fill="#FBBC05" d="M10.5 28.7c-.5-1.4-.8-3-.8-4.7s.3-3.3.8-4.7l-7.8-6C1 16.6 0 20.2 0 24s1 7.4 2.7 10.7l7.8-6z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.9 2.3-8.4 2.3-6.3 0-11.6-4.2-13.5-9.9l-7.8 6C6.6 42.6 14.6 48 24 48z"/></svg></span>';
export const googleBtn = (label, cls = '') => `<button class="btn google ${cls}" data-act="driveConnect">${G_LOGO}<span>${label}</span></button>`;

/** Ações de clique: qualquer elemento com data-act="nome" chama actions.nome(el, evento). */
export const actions = {};
/** Ações de formulário: data-change="nome" chama changes.nome(el) em "change"/"input". */
export const changes = {};
/** Envio de formulário: data-submit="nome" chama submits.nome(form). */
export const submits = {};

let toastTimer;
export function toast(msg, ms = 2800) {
  const t = $('#toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, ms);
}

export function sheet(html) {
  const s = $('#sheet');
  s.innerHTML = `<div class="sheet-card" role="dialog" aria-modal="true">
    <button class="icon-btn sheet-x" data-act="closeSheet" aria-label="${t('Fechar')}">${icon.x}</button>${html}</div>`;
  s.hidden = false;
  document.body.classList.add('no-scroll');
  armWaits(s);
}

/**
 * Botões com data-wait="5" ficam travados por alguns segundos, com contagem, para dar tempo de ler
 * antes de confirmar algo que não dá para desfazer. Com data-gate, a contagem só começa quando
 * a caixa de "entendo" é marcada (quem chama usa startWait/stopWait).
 */
function armWaits(root) {
  root.querySelectorAll('[data-wait]').forEach(b => {
    b.disabled = true;
    delete b.dataset.ready;
    if (!b.dataset.gate) startWait(b);
  });
}
/** Começa (ou recomeça) a contagem de um botão data-wait. */
export function startWait(b) {
  if (!b) return;
  stopWait(b);
  const label = b.dataset.label ??= b.innerHTML;
  const token = (b._wait = (b._wait || 0) + 1);
  let n = Number(b.dataset.wait) || 5;
  const tick = () => {
    if (!b.isConnected || b._wait !== token) return;
    if (n <= 0) { b.innerHTML = label; b.dataset.ready = '1'; b.disabled = false; return; }
    b.innerHTML = `${label}<span class="wait-n">${n}</span>`;
    n--;
    setTimeout(tick, 1000);
  };
  tick();
}
/** Para a contagem e trava o botão de novo. */
export function stopWait(b) {
  if (!b) return;
  b._wait = (b._wait || 0) + 1;
  if (b.dataset.label) b.innerHTML = b.dataset.label;
  delete b.dataset.ready;
  b.disabled = true;
}
/** O botão de contagem já liberou? */
export const waitDone = el => !el?.dataset.wait || el.dataset.ready === '1';
export function closeSheet() {
  const s = $('#sheet');
  s.hidden = true;
  s.innerHTML = '';
  document.body.classList.remove('no-scroll');
}
actions.closeSheet = closeSheet;

/** Barra de progresso de meta. */
export function meter(pct, done = false) {
  const p = Math.max(0, Math.min(1, pct || 0));
  return `<div class="meter${done ? ' done' : ''}" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(p * 100)}">
    <i style="width:${(p * 100).toFixed(1)}%"></i></div>`;
}

export const badgeDone = label => `<span class="badge good">${icon.check}${esc(label)}</span>`;

/** Campo numérico com botões de menos e mais. */
export function stepper(name, value, step, label, min = 0, change = '') {
  return `<div class="stepper" data-name="${name}" data-step="${step}" data-min="${min}">
    <span class="stepper-label">${esc(label)}</span>
    <button type="button" class="icon-btn" data-act="stepDown" aria-label="${esc(t('Diminuir {x}', { x: label }))}">${icon.minus}</button>
    <input type="number" inputmode="decimal" name="${name}" value="${value}" step="any" min="${min}" aria-label="${esc(label)}"${change ? ` data-change="${change}"` : ''}>
    <button type="button" class="icon-btn" data-act="stepUp" aria-label="${esc(t('Aumentar {x}', { x: label }))}">${icon.plus}</button>
  </div>`;
}
function bump(el, dir) {
  const box = el.closest('.stepper');
  const input = $('input', box);
  const step = Number(box.dataset.step) || 1;
  const min = Number(box.dataset.min) || 0;
  if (input.value === '' && box.dataset.start) {
    input.value = box.dataset.start;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    return;
  }
  const v = Math.max(min, Math.round(((Number(input.value) || 0) + dir * step) * 100) / 100);
  input.value = v;
  input.dispatchEvent(new Event('change', { bubbles: true }));
}
actions.stepUp = el => bump(el, 1);
actions.stepDown = el => bump(el, -1);

/**
 * Abre o menu de compartilhar do celular (Drive, WhatsApp, e-mail...) quando o
 * navegador aceita o tipo de arquivo; senão, baixa o arquivo.
 * Retorna 'shared', 'downloaded' ou 'cancelled'.
 */
export async function shareFile(filename, text, type = 'text/plain') {
  const file = new File([text], filename, { type });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: filename });
      return 'shared';
    } catch (e) {
      if (e.name === 'AbortError') return 'cancelled';
    }
  }
  download(filename, text, type);
  return 'downloaded';
}

export function download(filename, text, type = 'text/plain') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
