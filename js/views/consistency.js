// "Minha constância": botão em destaque no bloco do objetivo (Metas) e a janela com o calendário das últimas semanas.
import { state } from '../store.js';
import { esc, fmt, fmtDate, icon, actions, sheet } from '../ui.js';
import { t, tn, locale } from '../i18n.js';
import { consistency } from '../metrics.js';

/** Botão com o calendário laranja e o resumo das últimas 4 semanas. */
export function consistencyButton() {
  const c = consistency(new Date());
  const L = c.last4;
  const sub = c.target
    ? `${t('{d} de {p} treinos nas últimas 4 semanas', { d: L.done, p: L.planned })} · ${tn(c.streak, '{n} semana na meta', '{n} semanas na meta')}`
    : t('{n} treinos nas últimas 4 semanas', { n: L.done });
  return `<button type="button" class="cons-btn" data-act="consistency">
    <span class="cons-ic">${icon.calendar}</span>
    <span class="grow"><b>${t('Minha constância')}</b><span class="small">${sub}</span></span>${icon.next}</button>`;
}

/** Calendário, números e a meta de treinos por semana. */
function consistencyHtml() {
  const c = consistency(new Date());
  const L = c.last4;
  const cells = c.cells.map(x => `<i class="cal-cell${x.w ? ' w' : x.c ? ' c' : ''}${x.future ? ' f' : ''}${x.today ? ' today' : ''}" title="${esc(fmtDate(x.date, false))}${x.w ? ` · ${t('treino')}` : x.c ? ` · ${t('cardio')}` : ''}"></i>`).join('');
  const days = Array.from({ length: 7 }, (_, i) => new Date(2024, 0, 1 + i).toLocaleDateString(locale(), { weekday: 'narrow' })); // 1/1/2024 foi segunda
  return `<div class="stack">
    <p class="small muted">${t('últimas {n} semanas', { n: c.weekly.length })}</p>
    <div class="cal-wrap"><div class="cal-days small muted">${days.map(d => `<span>${d}</span>`).join('')}</div>
      <div class="cal" role="img" aria-label="${esc(t('{n} dias de treino nas últimas {w} semanas', { n: c.weekly.reduce((a, b) => a + b, 0), w: c.weekly.length }))}">${cells}</div></div>
    <div class="legend small"><span><i class="cal-cell w"></i>${t('Treino')}</span><span><i class="cal-cell c"></i>${t('Só cardio')}</span></div>
    <div class="tiles cal-tiles">
      <div class="tile"><span class="l">${t('Últimas 4 semanas')}</span><span class="v">${L.planned ? `${L.done}/${L.planned}` : L.done}</span><span class="small muted">${L.planned ? t('{n}% do plano', { n: Math.round((L.done / L.planned) * 100) }) : t('treinos')}</span></div>
      <div class="tile"><span class="l">${t('Média por semana')}</span><span class="v">${fmt(Math.round(L.avg * 10) / 10)}</span><span class="small muted">${t('treinos')}</span></div>
      <div class="tile"><span class="l">${t('Sequência')}</span><span class="v">${c.streak}</span><span class="small muted">${c.target ? tn(c.streak, 'semana na meta', 'semanas na meta') : tn(c.streak, 'semana treinando', 'semanas treinando')}</span></div>
    </div>
    <p class="small muted">${c.target ? t('Meta: {n} treinos por semana (definida em Metas). Conta um treino por dia.', { n: c.target }) : t('Defina quantos treinos por semana em Metas para ver quanto do plano você cumpriu.')}</p>
  </div>`;
}

actions.consistency = () => sheet(`<h2>${t('Minha constância')}</h2>${consistencyHtml()}`);
