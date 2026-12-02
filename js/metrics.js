// Métricas de acompanhamento: composição ao longo do tempo, ritmo de ganho de força, proporções do corpo e constância.
import { state } from './store.js';
import { bodyComposition } from './body.js';
import { entriesFor, bestOf, weekStart, addDays } from './logic.js';
import { lastMeasures } from './measures.js';

const DAY = 864e5;
const endOfDay = d => { const x = new Date(d); x.setHours(23, 59, 59, 999); return x; };

// ---------- Massa magra e gordura ao longo do tempo ----------

/**
 * O perfil como era num dia: pesagens e medidas até ali. Cintura, pescoço e quadril = a última medida até o dia;
 * antes da primeira medida com data, a mais antiga conhecida (ou a do perfil, se nunca houve histórico).
 */
function profileAt(p, d) {
  const end = endOfDay(d);
  const measures = (p.measures || []).filter(m => new Date(m.date) <= end);
  const val = k => {
    for (let i = measures.length - 1; i >= 0; i--) if (measures[i][k] != null) return measures[i][k];
    const first = (p.measures || []).find(m => m[k] != null);
    return first ? first[k] : p[k];
  };
  return { ...p, weights: (p.weights || []).filter(w => new Date(w.date) <= end), measures, waist: val('waist'), neck: val('neck'), hip: val('hip') };
}

/**
 * Composição estimada em cada pesagem (as últimas n): [{ date, weight, lean, fat, bf }].
 * Usa a mesma conta do cartão (medidas + IMC); a última pesagem é calculada para agora, igual ao cartão.
 */
export function bodyHistory(p, strength, n = 30, now = new Date()) {
  const ws = (p?.weights || []).slice(-n);
  return ws.map((w, i) => {
    const at = i === ws.length - 1 ? now : new Date(w.date);
    const c = bodyComposition({ ...profileAt(p, w.date), weight: w.kg }, strength, at);
    return { date: w.date, weight: w.kg, lean: c.leanKg, fat: c.fatKg, bf: c.bf };
  });
}

// ---------- Ritmo de ganho de força ----------

/**
 * Quanto a força estimada (1RM da melhor série de cada treino) sobe por mês, pela reta que melhor passa pelos treinos
 * dos últimos `days` dias. Precisa de 4 treinos cobrindo pelo menos 3 semanas. { pct (% ao mês), n, weeks } ou null.
 */
export function strengthRate(ex, now = new Date(), days = 84) {
  const from = now - days * DAY;
  const pts = entriesFor(ex.id)
    .filter(h => { const x = new Date(h.date); return x >= from && x <= now; })
    .map(h => ({ x: new Date(h.date) / DAY, y: bestOf(h.sets) }))
    .filter(q => q.y > 0);
  if (pts.length < 4 || pts.at(-1).x - pts[0].x < 21) return null;
  const mx = pts.reduce((s, q) => s + q.x, 0) / pts.length;
  const my = pts.reduce((s, q) => s + q.y, 0) / pts.length;
  const slope = pts.reduce((s, q) => s + (q.x - mx) * (q.y - my), 0) / pts.reduce((s, q) => s + (q.x - mx) ** 2, 0);
  return { pct: (slope * 30.44 / my) * 100, n: pts.length, weeks: Math.round((pts.at(-1).x - pts[0].x) / 7) };
}

/** Meses desde o primeiro treino registrado. */
export function trainingMonths(now = new Date()) {
  const first = state.sessions[0]?.date;
  return first ? Math.max(0, (now - new Date(first)) / (30.44 * DAY)) : 0;
}

/**
 * Ganho de força esperado por mês (faixa em %), referência aproximada: quanto mais forte, mais devagar se progride.
 * Pelo nível do exercício (percentil entre quem treina) ou, sem ele, pelo tempo de treino.
 */
export function expectedRate(pct, months) {
  if (pct != null) {
    if (pct < 20) return { range: [3, 6], by: 'level' };
    if (pct < 50) return { range: [1.5, 3], by: 'level' };
    if (pct < 80) return { range: [0.5, 1.5], by: 'level' };
    if (pct < 95) return { range: [0.25, 0.75], by: 'level' };
    return { range: [0, 0.5], by: 'level' };
  }
  if (months < 6) return { range: [3, 6], by: 'time' };
  if (months < 24) return { range: [1, 3], by: 'time' };
  return { range: [0.5, 1.5], by: 'time' };
}

/** 'above' (bem acima), 'ok' (no ritmo), 'below' (abaixo) ou 'flat' (parado ou caindo). */
export function rateVerdict(pct, [lo, hi]) {
  if (pct <= 0.1) return 'flat';
  if (pct < lo) return 'below';
  if (pct > hi * 1.5) return 'above';
  return 'ok';
}

// ---------- Proporções do corpo ----------

/**
 * Proporções com as medidas mais recentes (cm). Cada item: { key, value, status, ... }.
 * - whtr: cintura ÷ altura (saúde; abaixo de 0,5 é o recomendado)
 * - whr: cintura ÷ quadril (OMS: risco maior a partir de 0,90 nos homens e 0,85 nas mulheres)
 * - swr: ombros ÷ cintura (homens; o "V" clássico é 1,6)
 * - sym: braço, panturrilha e pescoço (homens; o ideal clássico de simetria é os três iguais)
 */
export function proportions(p) {
  if (!p) return [];
  const last = lastMeasures(p);
  const v = k => last[k]?.cm ?? p[k] ?? null;
  const waist = v('waist'), hip = v('hip'), sh = v('shoulder');
  const out = [];
  if (waist && p.height) {
    const r = waist / p.height;
    out.push({ key: 'whtr', value: r, status: r < 0.4 ? 'low' : r < 0.5 ? 'good' : r < 0.6 ? 'warn' : 'bad' });
  }
  if (waist && hip) {
    const r = waist / hip, lim = p.sex === 'f' ? 0.85 : 0.9;
    out.push({ key: 'whr', value: r, lim, status: r < lim ? 'good' : 'warn' });
  }
  if (p.sex === 'm' && sh && waist) {
    const r = sh / waist;
    out.push({ key: 'swr', value: r, status: r >= 1.55 ? 'good' : r >= 1.4 ? 'mid' : 'low' });
  }
  if (p.sex === 'm') {
    const trio = ['arm', 'calf', 'neck'].map(k => [k, v(k)]).filter(x => x[1]);
    if (trio.length >= 2) {
      const hiK = trio.reduce((a, b) => (b[1] > a[1] ? b : a)), loK = trio.reduce((a, b) => (b[1] < a[1] ? b : a));
      out.push({ key: 'sym', parts: trio, lead: hiK[0], lag: loK[0], diff: hiK[1] - loK[1], status: hiK[1] - loK[1] < 1.5 ? 'good' : 'mid' });
    }
  }
  return out;
}

// ---------- Constância ----------

const dayKey = d => { const x = new Date(d); return `${x.getFullYear()}-${x.getMonth()}-${x.getDate()}`; };

/**
 * Calendário das últimas `weeks` semanas (segunda a domingo) e os números de constância.
 * cells: [{ date, w (treinou), c (fez cardio), future, today }]; weekly: dias de treino por semana.
 * target = treinos por semana definidos em Metas (ou null). last4 = as 4 semanas completas mais recentes.
 * streak = semanas seguidas cumprindo a meta (ou treinando ao menos 1 vez, sem meta), contando a atual se já cumpriu.
 */
export function consistency(now = new Date(), weeks = 17) {
  const start = addDays(weekStart(now), -7 * (weeks - 1));
  const w = new Set(), c = new Set();
  for (const s of state.sessions) if (new Date(s.date) >= start) w.add(dayKey(s.date));
  for (const x of state.cardio || []) if (new Date(x.date) >= start) c.add(dayKey(x.date));
  const today = dayKey(now), endToday = endOfDay(now);
  const cells = Array.from({ length: weeks * 7 }, (_, i) => {
    const date = addDays(start, i), k = dayKey(date);
    return { date, w: w.has(k), c: c.has(k), future: date > endToday, today: k === today };
  });
  const weekly = Array.from({ length: weeks }, (_, i) => cells.slice(i * 7, i * 7 + 7).filter(x => x.w).length);
  const target = state.intent?.days || null;
  const need = target || 1;
  const done4 = weekly.slice(-5, -1);
  let streak = weekly.at(-1) >= need ? 1 : 0;
  for (let i = weekly.length - 2; i >= 0 && weekly[i] >= need; i--) streak++;
  const done = done4.reduce((a, b) => a + b, 0);
  return { start, cells, weekly, target, streak, last4: { done, planned: target ? target * 4 : null, avg: done / 4 } };
}
