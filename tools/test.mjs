// Testes rápidos do interpretador de voz e da progressão:  node tools/test.mjs
import assert from 'node:assert/strict';

// relógio fixo (11/11/2026, 20h): as regras de pausa e de prazo dependem da data de hoje, e os testes não podem
// mudar de resultado conforme o dia em que rodam
{
  const Real = Date, FIX = new Real(2026, 10, 11, 20).getTime();
  globalThis.Date = class extends Real {
    constructor(...a) { super(...(a.length ? a : [FIX])); }
    static now() { return FIX; }
  };
}

// localStorage mínimo para os módulos carregarem fora do navegador
const mem = {};
globalThis.localStorage = { getItem: k => mem[k] ?? null, setItem: (k, v) => { mem[k] = v; } };

const { parseUtterance, wordsToDigits } = await import('../js/voice.js');
const { state } = await import('../js/store.js');
const { planFor, exGoalStatus, groupGoalStatus, e1rm, toSet, sessionPRs } = await import('../js/logic.js');
// os testes abaixo usam o português; os outros idiomas são testados no fim
state.settings.lang = 'pt';

let n = 0;
const eq = (a, b, msg) => { assert.deepEqual(a, b, msg); n++; };

// ---- números por extenso ----
eq(wordsToDigits('quarenta e dois e meio quilos'), '42.5 quilos');
eq(wordsToDigits('cento e vinte'), '120');
eq(wordsToDigits('quarenta doze'), '40 12');
eq(wordsToDigits('três séries de dez com cinquenta'), '3 series de 10 com 50');
eq(wordsToDigits('42,5 kg'), '42.5 kg');

// ---- frases ----
const set = (w, r, extra = {}) => ({ type: 'set', ...(w !== undefined ? { w } : {}), ...(r !== undefined ? { r } : {}), ...extra });
eq(parseUtterance('40 quilos 12 repetições'), [set(40, 12)]);
eq(parseUtterance('quarenta quilos, doze repetições'), [set(40, 12)]);
eq(parseUtterance('40kg 12'), [set(40, 12)]);
eq(parseUtterance('40 12'), [set(40, 12)]);
eq(parseUtterance('40 por 12'), [set(40, 12)]);
eq(parseUtterance('40x12'), [set(40, 12)]);
eq(parseUtterance('12 repetições com 40'), [set(40, 12)]);
eq(parseUtterance('doze'), [set(undefined, 12)]);
eq(parseUtterance('42,5 quilos'), [set(42.5)]);
eq(parseUtterance('três séries de dez com cinquenta'), [set(50, 10), set(50, 10), set(50, 10)]);
eq(parseUtterance('3 x 10 com 50'), [set(50, 10), set(50, 10), set(50, 10)]);
eq(parseUtterance('50 quilos doze, dez e oito'), [set(50, 12), set(50, 10), set(50, 8)]);
eq(parseUtterance('40 quilos 8 falhei'), [set(40, 8, { fail: true })]);
eq(parseUtterance('bati a meta'), [{ type: 'planned', all: false }]);
eq(parseUtterance('fiz tudo como planejado'), [{ type: 'planned', all: true }]);
eq(parseUtterance('mais uma'), [{ type: 'delta', dr: 1 }]);
eq(parseUtterance('menos duas reps'), [{ type: 'delta', dr: -2 }]);
eq(parseUtterance('mais 5 quilos'), [{ type: 'delta', dw: 5 }]);
eq(parseUtterance('estava pesado'), [], 'sensação não é mais registrada pela voz');
eq(parseUtterance('40 quilos 12 estava fácil'), [set(40, 12)]);
eq(parseUtterance('desfazer'), [{ type: 'undo' }]);
eq(parseUtterance('pular'), [{ type: 'skip' }]);
eq(parseUtterance('próximo'), [{ type: 'next' }]);
eq(parseUtterance('que horas são'), []);

// ---- progressão ----
const ex = { id: 'x', name: 'Supino', group: 'Peito', sets: 3, repMin: 8, repMax: 12, step: 2.5 };
state.exercises.x = ex;
const day = d => new Date(2026, 10, d, 18).toISOString();
const sess = (d, sets, extra = {}) => ({ id: `s${d}`, date: day(d), name: 'A', entries: [{ exId: 'x', sets, flags: [], ...extra }] });

state.sessions = [];
eq(planFor(ex).first, true);
eq(planFor({ ...ex, startW: 42.5 }).w, 42.5, 'carga inicial informada vira a sugestão do primeiro treino');

state.sessions = [sess(2, [{ w: 40, r: 12 }, { w: 40, r: 10 }, { w: 40, r: 8 }])];
eq([planFor(ex).w, planFor(ex).reps], [40, [12, 10, 9]], '+1 rep na série mais fraca');

state.sessions = [sess(2, [{ w: 40, r: 12 }, { w: 40, r: 12 }, { w: 40, r: 12 }])];
eq([planFor(ex).w, planFor(ex).reps, planFor(ex).kind], [42.5, [9, 9, 9], 'up'], 'sobe a carga no topo da faixa com recomeço inteligente: 40 × 12 ≈ 1RM 56 → 42,5 × 9 (não volta para 8)');

// ---- sistema imperial: guarda em kg, mostra em lb e sobe em degraus de libra ----
{
  const U = await import('../js/units.js');
  const { setsOfLine } = await import('../js/textimport.js');
  const { parseSet } = await import('../js/export.js');
  state.settings.units = 'imperial';
  const lb = v => Math.round(v * U.LB * 10000) / 10000;
  eq([U.toW(80), U.fromW(176.4), U.toStep(2.5), U.toStep(2), U.toStep(5)], [176.4, 80.0137, 5, 5, 10], 'conversões de carga e degraus em lb');
  eq([U.heightStr(181), U.toLen(80), U.toDist(5), U.toSpeed(10)], ['5\'11"', 31.5, 3.11, 6.2], 'altura, medidas, distância e velocidade');
  state.sessions = [sess(2, [{ w: lb(135), r: 12 }, { w: lb(135), r: 12 }, { w: lb(135), r: 12 }])];
  eq(U.toW(planFor(ex).w), 140, 'imperial: 135 lb no topo da faixa sobe para 140 lb, não para 140,5');
  eq(planFor(ex).note, 'Você fez 12 reps em todas as séries: suba para 140 lb × 10, o mesmo nível de força com mais carga.', 'aviso de subida em lb');
  eq(setsOfLine('135 lb x 10').map(s => U.toW(s.w)), [135], 'texto em libras vira kg');
  eq(setsOfLine('3x10 com 95').map(s => U.toW(s.w)), [95, 95, 95], 'imperial: número sem unidade é libra');
  eq(U.toW(parseSet('135 lb x 10').w), 135, 'planilha em libras');
  state.settings.units = 'metric';
  eq([U.toW(80), U.toStep(2.5), U.heightStr(181)], [80, 2.5, '181 cm'], 'métrico continua igual');
  eq(setsOfLine('3x10 com 50kg').map(s => s.w), [50, 50, 50], 'métrico: kg sem conversão');
  delete state.settings.units;
}

// ---- o treino mira a meta do mês ----
{
  const { setExGoal, exGoalStatus: gst } = await import('../js/logic.js');
  const keepS = state.sessions, keepG = state.goals;
  const d0 = new Date(2026, 10, 9, 12); // segunda semana de novembro
  state.goals = { ex: {}, groups: {} };
  state.sessions = [sess(5, [{ w: 40, r: 10 }, { w: 40, r: 10 }, { w: 40, r: 10 }])];
  const base = planFor(ex, d0);
  eq([base.kind, base.w, base.reps], ['reps', 40, [11, 10, 10]], 'sem meta: progressão normal');
  setExGoal(ex, 45, 10, new Date(2026, 10, 2, 12));
  const wk = gst(ex, d0).weekSet;
  const p = planFor(ex, d0);
  eq([p.kind, p.w <= 42.5, p.goal], ['goal', true, wk], 'com meta: puxa para o degrau da semana, no máximo +1 degrau de carga');
  eq(e1rm(p.w, p.reps[0]) >= e1rm(wk.w, wk.r) - 1e-6 || p.reps[0] === ex.repMax + 2, true, 'a primeira série alcança a meta da semana');
  state.sessions = [sess(5, [{ w: 40, r: 10, t: 'fail' }, { w: 40, r: 8 }, { w: 40, r: 7 }], { flags: ['dor'] })];
  eq(planFor(ex, d0).kind === 'goal', false, 'com dor marcada não empurra para a meta');
  // prazo de 30 dias corridos (não o fim do mês): criada em 25/11, vale até 25/12, em ~5 degraus semanais
  state.sessions = [sess(5, [{ w: 40, r: 10 }, { w: 40, r: 10 }, { w: 40, r: 10 }])];
  setExGoal(ex, 45, 10, new Date(2026, 10, 25, 12));
  const a1 = gst(ex, new Date(2026, 11, 5, 12)), a2 = gst(ex, new Date(2026, 11, 26, 12));
  eq([a1.expired, a1.weeks >= 4, a1.until.getDate(), a1.until.getMonth(), a2.expired], [false, true, 25, 11, true], 'meta de 30 dias: continua valendo no mês seguinte e vence no 30º dia');
  const E = st => e1rm(st.weekSet.w, st.weekSet.r);
  const steps = [0, 7, 14, 21, 28].map(dd => gst(ex, new Date(2026, 10, 25 + dd, 12)));
  eq([E(steps[0]) < E(steps[2]), E(steps[2]) < E(steps[4]) + 1e-6, steps[4].weekSet.w === 45 && steps[4].weekSet.r === 10], [true, true, true], 'degraus semanais sobem até a meta na última semana');
  state.sessions = keepS; state.goals = keepG;
}

// ---- níveis de esforço da IA por modelo ----
{
  const { effortLevels } = await import('../js/ai.js');
  eq(effortLevels('claude', 'claude-opus-5-5'), ['low', 'medium', 'high', 'xhigh', 'max'], 'Opus 5.5: cinco níveis');
  eq(effortLevels('claude', 'claude-haiku-4-5'), [], 'Haiku 4.5: sem esforço (não manda o campo)');
  eq(effortLevels('openai', 'gpt-5-mini'), ['minimal', 'low', 'medium', 'high'], 'GPT-5: reasoning_effort');
  eq(effortLevels('openai', 'gpt-4o'), [], 'GPT-4o: sem esforço');
  eq(effortLevels('gemini', 'gemini-2.5-flash'), ['low', 'medium', 'high'], 'Gemini 2.5: orçamento de raciocínio');
  eq(effortLevels('gemini', 'gemini-4-hydrogen'), ['low', 'high'], 'Gemini 4: nível de raciocínio (pensa pouco no chat)');
  const { isExperimental } = await import('../js/ai.js');
  eq(['gemini-3.8-flash', 'gemini-4-hydrogen', 'gemini-3.1-pro-preview', 'gemini-3.5-flash-lite'].map(m => isExperimental('gemini', m)), [false, false, true, false], 'Gemini 4 (Hydrogen etc.) é modelo lançado; só prévias são experimentais');
}

// RIR: folga grande acelera, zero de folga segura; aquecimento não vira base da progressão
state.sessions = [sess(2, [{ w: 40, r: 9, rir: 3 }, { w: 40, r: 9, rir: 3 }, { w: 40, r: 8, rir: 4 }])];
eq([planFor(ex).w, planFor(ex).reps], [40, [11, 11, 10]], 'RIR 3+ em tudo: +2 reps');
state.sessions = [sess(2, [{ w: 40, r: 10, rir: 2 }, { w: 40, r: 9, rir: 1 }, { w: 40, r: 9, rir: 0 }])];
eq([planFor(ex).reps, planFor(ex).kind], [[10, 9, 9], 'hold'], 'RIR 0 na última: repete');
state.sessions = [sess(2, [{ w: 40, r: 10 }, { w: 40, r: 10 }, { w: 40, r: 9 }], { warmup: [{ w: 20, r: 15 }, { w: 30, r: 8 }] })];
eq([planFor(ex).w, planFor(ex).reps], [40, [10, 10, 10]], 'séries de aquecimento ficam fora da progressão');

// aquecimento esquecido (carga bem menor) não atrapalha a progressão nem a contagem
state.sessions = [sess(2, [{ w: 20, r: 15 }, { w: 40, r: 10 }, { w: 40, r: 10 }, { w: 40, r: 9 }])];
eq([planFor(ex).w, planFor(ex).reps], [40, [10, 10, 10]], 'série leve esquecida não entra na progressão');
const { workSets } = await import('../js/logic.js');
eq(workSets([{ w: 20, r: 15 }, { w: 40, r: 10 }, { w: 30, r: 12 }]).length, 2, 'drop set de -25% continua valendo; -50% não');

state.sessions = [sess(2, [{ w: 40, r: 10 }, { w: 40, r: 9 }, { w: 40, r: 9 }], { feel: 'easy' })];
eq(planFor(ex).reps, [11, 10, 10], 'fácil: +1 em todas');

state.sessions = [sess(2, [{ w: 40, r: 10 }, { w: 40, r: 9 }, { w: 40, r: 9 }], { flags: ['dor'] })];
eq(planFor(ex).reps, [10, 9, 9], 'dor: repete');

state.sessions = [
  sess(2, [{ w: 50, r: 6 }, { w: 50, r: 5 }, { w: 50, r: 5 }]),
  sess(4, [{ w: 50, r: 6 }, { w: 50, r: 6 }, { w: 50, r: 5 }]),
];
eq([planFor(ex).w, planFor(ex).kind], [45, 'down'], 'duas sessões abaixo da faixa: reduz 10%');

state.sessions = [
  sess(2, [{ w: 40, r: 10 }, { w: 40, r: 9 }, { w: 40, r: 9 }]),
  sess(4, [{ w: 30, r: 12 }, { w: 30, r: 12 }, { w: 30, r: 12 }], { flags: ['troca'] }),
];
eq(planFor(ex).w, 40, 'troca de aparelho é ignorada na progressão');

// ---- metas ----
eq(toSet(e1rm(50, 10), ex, 50), { w: 50, r: 10 });
eq(toSet(e1rm(50, 14), ex, 50).w > 50, true, 'passou da faixa: converte em mais carga');

state.sessions = [sess(3, [{ w: 40, r: 10 }, { w: 40, r: 10 }, { w: 40, r: 9 }])];
state.goals.ex.x = { w: 45, r: 10, month: '2026-11', created: day(1), base: e1rm(40, 10) };
const now = new Date(2026, 10, 10, 12);
const st = exGoalStatus(ex, now);
eq([st.expired, st.monthDone, st.weeks >= 4, st.week], [false, false, true, 3]);
eq(st.weekSet.w >= 40 && e1rm(st.weekSet.w, st.weekSet.r) < e1rm(45, 10) + 0.01, true, 'meta da semana fica entre a base e a meta do mês');

state.sessions.push(sess(10, [{ w: 45, r: 10 }, { w: 45, r: 9 }, { w: 45, r: 8 }]));
const st2 = exGoalStatus(ex, now);
eq([st2.monthDone, st2.weekDone, st2.monthPct], [true, true, 1]);
eq(sessionPRs(state.sessions[1]).length, 1, 'recorde detectado');

state.routines = [{ id: 'r', name: 'A', ex: ['x'] }];
state.goals.groups.Peito = { week: 6, month: 26 };
const g = groupGoalStatus(now).find(x => x.group === 'Peito');
eq([g.weekDone, g.weekGoal, g.monthDone], [3, 6, 6]);

// ---- metas de grupamento seguem a rotina ----
const { defaultGroupGoals, setWeekOverride, autoWeekSet } = await import('../js/logic.js');
state.goals.groups = {};
state.routines = [{ id: 'r', name: 'A', ex: ['x'] }];
defaultGroupGoals(now);
eq(state.goals.groups.Peito, { week: 10, month: 43, auto: true }, 'sem objetivo: 10 séries por semana pela ciência (não a cópia da ficha)');
state.exercises.y = { id: 'y', name: 'Crucifixo', group: 'Peito', sets: 4, repMin: 10, repMax: 15, step: 5 };
state.exercises.z = { id: 'z', name: 'Remada', group: 'Costas', sets: 3, repMin: 8, repMax: 12, step: 2.5 };
state.routines[0].ex.push('y', 'z');
defaultGroupGoals(now);
eq([state.goals.groups.Peito.week, state.goals.groups.Costas.week], [10, 10], 'grupo novo na ficha ganha meta');
state.goals.groups.Costas = { week: 10, month: 40, auto: false };
state.routines[0].ex = ['x'];
defaultGroupGoals(now);
eq([state.goals.groups.Peito.week, state.goals.groups.Costas], [10, { week: 10, month: 40, auto: false }], 'meta editada fica; automática ajusta');
{
  const { isEffective, fillPlan } = await import('../js/logic.js');
  eq([isEffective({ w: 60, r: 10 }, 100), isEffective({ w: 50, r: 25 }, 100), isEffective({ w: 80, r: 8, rir: 6 }, 100), isEffective({ w: 0, r: 12 }, 0)],
    [true, false, false, true], 'série efetiva: carga >= 60% da força estimada e até 4 reps sobrando');
  state.routines = [{ id: 'r', name: 'A', ex: ['x', 'y'] }, { id: 'r2', name: 'B', ex: ['x'] }];
  const keepX = state.exercises.x.sets, keepY = state.exercises.y.sets;
  const fp = fillPlan('Peito', 12);
  eq([fp.have, fp.total, fp.plan.map(p => `${p.ex.id}:${p.from}>${p.to}`)], [10, 12, ['x:3>4']], 'completar a ficha: +1 série no exercício com menos séries (x está em 2 treinos: +2 na semana)');
  eq(fp.total >= 12 && fp.plan.every(p => p.to <= 6), true, 'completar a ficha: chega na meta sem passar de 6 séries por exercício');
  eq(fillPlan('Peito', 9), null, 'ficha já entrega: nada a completar');
  state.exercises.x.sets = keepX; state.exercises.y.sets = keepY;
  state.routines = [{ id: 'r', name: 'A', ex: ['x'] }];
}

// ---- metas pelo objetivo (séries e cardio) e metas de carga em 3 cenários ----
{
  const { saveIntent } = await import('../js/intent.js');
  const { intentWeekSets } = await import('../js/logic.js');
  const { scenarios, judgeGoal } = await import('../js/scenarios.js');
  const keepSessions = state.sessions, keepGoals = state.goals, keepCardio = state.cardioGoal;
  state.goals = { ex: {}, groups: { Costas: { week: 10, month: 40, auto: false } } };
  state.routines = [{ id: 'r', name: 'A', ex: ['x', 'y'] }];
  state.sessions = [sess(10, [{ w: 40, r: 10 }, { w: 40, r: 10 }, { w: 40, r: 10 }])];
  saveIntent({ goal: 'massa', focus: ['Glúteos', 'Braços'], days: 4 }, now);
  eq([state.goals.groups.Peito.week, state.goals.groups['Glúteos'].week, state.goals.groups['Bíceps'].week, state.goals.groups.Costas.week], [14, 18, 14, 10],
    'massa: 14 séries nos grupos dos treinos, 18 nos priorizados (braços 3/4) e a meta editada à mão fica');
  eq([state.cardioGoal, Object.keys(state.goals.ex).length], [90, 0], 'cardio pelo objetivo; metas de carga a pessoa escolhe');
  eq([intentWeekSets('Peito', { goal: 'forca', focus: [] }), intentWeekSets('Panturrilhas', { goal: 'emagrecer', focus: ['Panturrilhas'] })], [10, 11], 'força: 10 séries; panturrilha priorizada no emagrecer: 14 × 3/4');
  const sc = scenarios(ex, now);
  eq(sc.map(x => x.key), ['conservador', 'moderado', 'dificil'], 'três cenários');
  eq(sc.map(x => Math.round(x.growth * 1000) / 10), [2.5, 5, 8], 'iniciante (sem percentil, pouco histórico): +2,5%, +5% e +8% no mês');
  const e = (w, r) => w * (1 + r / 30);
  eq(sc.every((x, i) => i === 0 || e(x.set.w, x.set.r) > e(sc[i - 1].set.w, sc[i - 1].set.r)), true, 'cada cenário pede mais que o anterior');
  eq([judgeGoal(ex, 40, 9, now).level, judgeGoal(ex, 40, 11, now).level, judgeGoal(ex, 42.5, 10, now).level, judgeGoal(ex, 42.5, 11, now).level, judgeGoal(ex, 45, 11, now).level],
    ['facil', 'realista', 'ambiciosa', 'muito-dificil', 'ilusoria'], 'veredito da meta própria');
  state.intent = { goal: 'emagrecer', focus: [], days: 3 };
  eq(Math.round(scenarios(ex, now)[1].growth * 1000) / 10, 2.5, 'emagrecendo, o ritmo cai pela metade');
  state.intent = null;
  state.sessions = [];
  eq(scenarios(ex, now)?.[0].est ?? null, ex.lib && !ex.bw ? 'std' : (ex.startW > 0 ? 'start' : null), 'sem treino: estima (padrões de força ou carga inicial) quando dá');
  const withStart = { ...ex, id: 'zz', lib: undefined, bw: false, startW: 30, repMin: 8 };
  eq([scenarios(withStart, now)[0].est, scenarios(withStart, now)[1].set.w >= 30], ['start', true], 'sem treino e com carga inicial: estima por ela');
  const keepProfile = state.profile;
  state.profile = null;
  eq(scenarios({ ...withStart, startW: 0, group: 'Peito' }, now), null, 'sem treino, sem carga inicial e sem perfil: sem cenários');
  state.profile = { sex: 'm', birthYear: 2000, height: 180, weight: 80 };
  eq([scenarios({ ...withStart, startW: 0, group: 'Peito', step: 5 }, now)[0].est, scenarios({ ...withStart, startW: 0, group: 'Peito', step: 5 }, now)[0].set.w >= 25],
    ['bw', true], 'aparelho sem treino: parte da carga típica pelo peso corporal (80 kg × 0,35 = 28 → 30)');
  state.profile = keepProfile;
  state.sessions = keepSessions; state.goals = keepGoals; state.cardioGoal = keepCardio;
  state.routines = [{ id: 'r', name: 'A', ex: ['x'] }];
}

// ---- cenários de séries e de cardio ----
{
  const { groupScenarios, cardioScenarios } = await import('../js/logic.js');
  eq(groupScenarios('Peito', null).map(x => x.n), [8, 10, 14], 'séries sem objetivo: 8, 10 e 14');
  eq(groupScenarios('Bíceps', null).map(x => x.n), [6, 8, 11], 'grupo pequeno: 3/4');
  eq(groupScenarios('Peito', { goal: 'massa', focus: [] }).map(x => x.n), [10, 14, 20], 'hipertrofia: 10, 14 e 20 (faixa de 12 a 20 da literatura)');
  eq(groupScenarios('Peito', { goal: 'massa', focus: ['Peito'] }).map(x => x.n), [14, 18, 22], 'peito priorizado na hipertrofia: 14, 18 e 22');
  eq(cardioScenarios({ goal: 'emagrecer', focus: [] })[1].n, 225, 'cardio segue o objetivo (emagrecer: 225 min)');
  eq(cardioScenarios(null).map(x => x.n), [90, 150, 300], 'cardio: 90, 150 (OMS) e 300');
}

// ---- pausa, platô, dia ruim e academias (relógio fixo em 11/11/2026) ----
{
  const L = await import('../js/logic.js');
  const keep = { s: state.sessions, e: state.exercises, g: state.gyms, sg: state.settings.gym };
  const E = { id: 'pz', lib: 'supino-reto', name: 'Supino reto', group: 'Peito', sets: 3, repMin: 8, repMax: 12, step: 2.5 };
  const LP = { id: 'lp', lib: 'leg-press', name: 'Leg press 45°', group: 'Quadríceps', sets: 3, repMin: 8, repMax: 12, step: 5 };
  state.exercises = { pz: E, lp: LP };
  const ago = d => new Date(2026, 10, 11 - d, 18).toISOString();
  const S = (d, w, r, o = {}) => ({ id: `p${d}${o.ex || 'pz'}`, date: ago(d), ...(o.gym ? { gym: o.gym } : {}),
    entries: [{ exId: o.ex || 'pz', sets: [{ w, r }, { w, r }, { w, r }], flags: o.flags || [] }] });
  const P = (x = E) => L.planFor(x);

  state.sessions = [S(20, 100, 10)];
  eq([P().kind, P().w, P().reps], ['back', 90, [10, 10, 10]], '20 dias sem o exercício: 10% a menos, reps no meio da faixa');
  state.sessions = [S(35, 100, 10)]; eq(P().w, 80, '5 semanas: 20% a menos');
  state.sessions = [S(60, 100, 10)]; eq(P().w, 70, '2 meses: 30% a menos');
  state.sessions = [S(10, 100, 10)]; eq([P().kind, P().w], ['reps', 100], '10 dias: progressão normal');

  state.sessions = [S(40, 100, 10), S(5, 80, 10)];
  eq([P().w, P().reps[0], P().pause], [90, 8, true], 'voltando da pausa: metade do caminho até a carga de antes');
  state.sessions = [S(40, 100, 10), S(5, 80, 10), S(2, 90, 8)];
  eq(P().w, 95, 'segundo treino depois da pausa: mais meio caminho');
  state.sessions = [S(40, 100, 10), S(9, 80, 10), S(6, 90, 10), S(4, 95, 10), S(2, 100, 8)];
  eq([P().pause, P().w], [undefined, 100], 'de volta à carga de antes: progressão normal');

  state.sessions = [S(5, 100, 10), S(2, 80, 6, { flags: ['ruim'] })];
  eq([P().kind, P().w], ['reps', 100], 'dia ruim não vira base: a sugestão sai do treino anterior');
  eq(L.stallOf(E), null);
  state.sessions = [S(12, 100, 10), S(10, 100, 10), S(8, 100, 10), S(6, 100, 10), S(4, 100, 10)];
  eq(L.stallOf(E)?.n, 4, 'parado há 4 treinos sem superar o melhor');
  const R = L.planReset(E, new Date(2026, 10, 11, 9));
  eq([R.w, R.r, P().kind, P().w], [90, 10, 'reset', 90], 'recuar: 10% a menos no próximo treino');
  eq(L.stallOf(E), null, 'depois de escolher uma saída, o aviso recomeça do zero');
  delete E.reset; delete E.stallFix;
  const sr = L.shiftRange(E, new Date(2026, 10, 11, 9));
  eq([sr.lo, sr.hi, sr.reset.w, sr.reset.r, P().kind], [6, 10, 107.5, 7, 'reset'], '8–12 vira 6–10 e a carga sai da força mostrada (100 × 10 → 107,5 × 7)');
  eq([L.shiftRange(E).lo, E.repMax], [8, 12], '6–10 volta a 8–12');
  Object.assign(E, { repMin: 8, repMax: 12 }); delete E.reset; delete E.stallFix; delete E.repAuto;

  state.gyms = [{ id: 'a', name: 'Casa' }, { id: 'b', name: 'Trabalho' }];
  state.settings.gym = 'b';
  state.sessions = [S(4, 200, 10, { ex: 'lp' }), S(3, 100, 10)];
  eq([P(LP).first, P(LP).kind, P(LP).w], [true, 'gym', 200], 'máquina numa academia nova: parte da carga da outra e a 1ª série decide');
  eq(P().w, 100, 'barra vale em qualquer academia');
  state.sessions.push(S(2, 150, 10, { ex: 'lp', gym: 'b' }));
  eq(P(LP).w, 150, 'na academia B, a carga da B');
  state.settings.gym = 'a';
  eq(P(LP).w, 200, 'de volta à A (treinos sem academia contam como da primeira)');
  state.gyms = [{ id: 'a', name: 'Casa' }];
  eq(P(LP).w, 150, 'com uma academia só, tudo junto');

  eq([L.cutLoad(25, 0.9, { step: 5 }), L.cutLoad(80, 0.9, { step: 2.5 })], [20, 72.5], '10% a menos cai pelo menos um degrau');
  state.sessions = keep.s; state.exercises = keep.e; state.gyms = keep.g; state.settings.gym = keep.sg;
}

// ---- métricas: ritmo de força, proporções, constância, composição no tempo ----
{
  const M = await import('../js/metrics.js');
  const keep = { s: state.sessions, e: state.exercises, c: state.cardio, i: state.intent };
  const now = new Date(2026, 10, 11, 20);
  const day = n => new Date(2026, 10, 11 - n, 18).toISOString();
  // supino subindo 2,5 kg a cada 2 semanas a partir de 80 kg × 5: ~+6% ao mês (ritmo de iniciante)
  const X = { id: 'x', name: 'X', group: 'Peito', sets: 3, repMin: 5, repMax: 8, step: 2.5 };
  state.exercises = { x: X };
  state.sessions = [70, 56, 42, 28, 14, 0].map((n, i) => ({ id: `r${i}`, date: day(n), entries: [{ exId: 'x', sets: [{ w: 80 + 2.5 * i, r: 5 }], flags: [] }] }));
  const r = M.strengthRate(X, now);
  eq([r.n, r.weeks, Math.round(r.pct * 10) / 10], [6, 10, 6.3], 'ritmo: % ao mês pela reta dos treinos');
  eq(M.strengthRate(X, now, 20), null, 'precisa de 4 treinos em 3 semanas');
  eq(M.expectedRate(60, 0), { range: [0.5, 1.5], by: 'level' }, 'top 40%: 0,5 a 1,5% ao mês');
  eq(M.expectedRate(null, 3), { range: [3, 6], by: 'time' }, 'sem nível: pelo tempo de treino');
  eq([M.rateVerdict(-0.5, [1, 2]), M.rateVerdict(0.6, [1, 2]), M.rateVerdict(1.5, [1, 2]), M.rateVerdict(4, [1, 2])], ['flat', 'below', 'ok', 'above']);

  // proporções
  const pr = M.proportions({ sex: 'm', height: 180, waist: 86, hip: 98, measures: [{ date: day(1), shoulder: 125, arm: 37, calf: 38, neck: 40.5 }] });
  eq(pr.map(x => x.key), ['whtr', 'whr', 'swr', 'sym'], 'proporções com as medidas que existem');
  eq([pr[0].status, pr[1].status, pr[2].status], ['good', 'good', 'mid'], '0,48 saudável; 0,88 abaixo de 0,90; 1,45 abaixo do V');
  eq([pr[3].lag, pr[3].lead, Math.round(pr[3].diff * 10) / 10], ['arm', 'neck', 3.5], 'braço 3,5 cm atrás do pescoço');
  eq(M.proportions({ sex: 'f', height: 165, waist: 70, hip: 100, shoulder: 105 }).map(x => x.key), ['whtr', 'whr'], 'mulheres: sem V nem simetria');

  // constância: meta de 3 por semana
  state.intent = { days: 3 };
  state.cardio = [{ date: day(1), min: 30 }];
  state.sessions = [];
  for (let w = 0; w < 6; w++) for (let d = 0; d < 3; d++) if (!(w === 0 && d === 2)) state.sessions.push({ id: `c${w}${d}`, date: new Date(2026, 10, 9 - 7 * w + d * 2, 18).toISOString(), entries: [] });
  state.sessions.sort((a, b) => (a.date < b.date ? -1 : 1));
  const c = M.consistency(now);
  eq([c.cells.length, c.target, c.last4.done, c.last4.planned], [119, 3, 12, 12], '17 semanas; últimas 4 completas com 3 treinos cada');
  eq(c.streak, 5, '5 semanas seguidas cumprindo a meta; a atual, com 2 de 3, ainda não conta');
  eq(c.cells.filter(x => x.c && !x.w).length, 1, 'dia só de cardio');
  state.sessions = keep.s; state.exercises = keep.e; state.cardio = keep.c; state.intent = keep.i;
}
{
  // composição ao longo do tempo: a última pesagem bate com o cartão
  const M = await import('../js/metrics.js');
  const p = { sex: 'm', age: 30, height: 178, weight: 82, waist: 85, neck: 38,
    weights: [{ date: new Date(2026, 9, 1).toISOString(), kg: 85 }, { date: new Date(2026, 10, 1).toISOString(), kg: 82 }],
    measures: [{ date: new Date(2026, 9, 1).toISOString(), waist: 88, neck: 38 }, { date: new Date(2026, 10, 1).toISOString(), waist: 85, neck: 38 }] };
  const now = new Date(2026, 10, 11);
  const h = M.bodyHistory(p, null, 30, now);
  eq(Math.round(h[1].bf * 10), Math.round((await import('../js/body.js')).bodyComposition(p, null, now).bf * 10), 'último ponto = cartão');
  eq(h[0].fat > h[1].fat, true, 'perdeu gordura entre as pesagens');
}

// ---- medidas do corpo ----
{
  const M = await import('../js/measures.js');
  const p = { waist: 85 };
  eq(M.addMeasures(p, { arm: 36, waist: 84.5, chest: '' }, new Date(2026, 9, 1, 8)), 2, 'só entram as medidas preenchidas');
  eq(p.waist, 84.5, 'a cintura nova vai para o perfil (fórmula de gordura)');
  M.addMeasures(p, { thigh: 58 }, new Date(2026, 9, 1, 20));
  eq(p.measures.length, 1, 'no mesmo dia vira um registro só');
  eq(M.addMeasures(p, { arm: 5, calf: 300 }, new Date(2026, 10, 1)), 0, 'fora da faixa não entra');
  M.addMeasures(p, { arm: 37.2 }, new Date(2026, 10, 1));
  eq(M.measureSeries(p, 'arm').map(m => m.cm), [36, 37.2], 'histórico do braço');
  eq(M.lastMeasures(p).thigh.cm, 58, 'última de cada uma, mesmo sem medir de novo');
  eq(p.waist, 84.5, 'cintura não medida de novo continua a última');
}

// ---- calculadora de anilhas ----
{
  const P = await import('../js/plates.js');
  eq(P.platesFor(72.5, { bar: 20 }), { side: [25, 1.25], bar: 20, ends: 2, rest: 0 }, '72,5 kg: barra 20 + 25 + 1,25 de cada lado');
  eq(P.platesFor(140, { bar: 20 }).side, [25, 25, 10], '140 kg: 25 + 25 + 10');
  eq(P.platesFor(200, {}).side, [25, 25, 25, 25], 'leg press 200 kg: só anilhas, 4 de 25 de cada lado');
  eq(P.platesFor(60, { ends: 1 }).side, [25, 25, 10], 'cavalinho: tudo numa ponta');
  eq(P.platesFor(21, { bar: 20 }), { side: [], bar: 20, ends: 2, rest: 0.5 }, 'carga que não fecha: avisa o que sobra');
  eq(P.platesFor(20, { bar: 20 }), null, 'só a barra');
  eq([P.plateKind({ lib: 'supino-reto' }), P.plateKind({ lib: 'leg-press' }), P.plateKind({ lib: 'supino-smith' }), P.plateKind({ lib: 'rosca-martelo' })],
    ['bar', 'plate', 'plate', null], 'só nos exercícios com anilhas');
  eq([P.barOf({ lib: 'triceps-testa' }), P.barOf({ lib: 'supino-reto' }), P.barOf({ lib: 'supino-reto', bar: 15 })], [10, 20, 15], 'barra W no tríceps testa; dá para trocar');
}

// ---- tempo estimado do treino ----
{
  const D = await import('../js/duration.js');
  const keep = { s: state.sessions, e: state.exercises, r: state.settings.rest };
  state.settings.rest = 90;
  const A = { id: 'a', name: 'A', group: 'Peito', sets: 3, repMin: 8, repMax: 12, step: 2.5 };
  const B = { id: 'b', name: 'B', group: 'Costas', sets: 3, repMin: 8, repMax: 12, step: 2.5 };
  state.exercises = { a: A, b: B };
  state.sessions = [];
  // aquecimento 240 + A: 3 × (15 + 40) + 2 × 90 = 345 + troca 90 + B: 345 = 1020 s = 17 min
  eq(D.routineMinutes({ ex: ['a', 'b'] }), { min: 17, fit: false }, 'séries, descanso, troca de aparelho e aquecimento');
  // bi-set: A vai direto para B (3 × (55 + 15)), B descansa: 240 + 210 + 345 = 795 s ≈ 13 min
  eq(D.routineMinutes({ ex: ['a', 'b'], link: { a: true } }).min, 13, 'bi-set não descansa entre os exercícios do grupo');
  // ritmo real: 3 treinos de A+B que levaram 30% a mais do que a conta
  const est = D.rawSeconds([{ ex: A, sets: 3, reps: 10 }, { ex: B, sets: 3, reps: 10 }]) / 60;
  state.sessions = [1, 2, 3].map(i => ({ id: `d${i}`, date: new Date(2026, 10, i).toISOString(), dur: Math.round(est * 1.3),
    entries: ['a', 'b'].map(id => ({ exId: id, sets: [{ w: 50, r: 10 }, { w: 50, r: 10 }, { w: 50, r: 10 }], flags: [] })) }));
  const p = D.paceFactor();
  eq([p.fit, Math.round(p.f * 10) / 10], [true, 1.3], 'quem leva 30% a mais: a estimativa sobe 30%');
  eq(D.routineMinutes({ ex: ['a', 'b'] }), { min: 20, fit: true });
  const act = { entries: [{ exId: 'a', sets: [{ w: 50, r: 10 }], plan: { reps: [10, 10, 10] } }, { exId: 'b', sets: [], plan: { reps: [10, 10, 10] } }] };
  const goal = (en, ex) => ex.sets;
  eq(D.activeMinutesLeft(act, goal, 'short') < D.activeMinutesLeft(act, goal), true, 'pouco tempo encurta o que falta');
  state.sessions = keep.s; state.exercises = keep.e; state.settings.rest = keep.r;
}

// ---- metas de séries em 30 dias corridos ----
{
  const { last30, sets30 } = await import('../js/logic.js');
  const [a, b] = last30(new Date(2026, 10, 22, 15));
  eq([a.getDate(), a.getMonth(), b.getDate()], [24, 9, 23], '30 dias: de 24/10 até 22/11, hoje incluído');
  eq([sets30(10), sets30(14)], [43, 60], 'meta de 30 dias = semanal × 30/7');
}

// ---- aquecimento e séries leves contam uma parte ----
{
  const { setValue, groupSets } = await import('../js/logic.js');
  const top = 100 * (1 + 10 / 30); // 100 kg × 10
  eq(setValue({ w: 100, r: 10 }, top), 1, 'série efetiva vale 1');
  eq(setValue({ w: 50, r: 10 }, top, true), 0, 'aquecimento muito leve (50 reps sobrando) vale 0');
  eq(setValue({ w: 90, r: 5 }, top, true), 0.3, 'aquecimento perto da carga de trabalho: ~9,4 reps sobrando = 0,3 série');
  eq(setValue({ w: 55, r: 40 }, top), 1, 'série leve levada perto da falha (abaixo de 60%, mas ~3 reps sobrando): conta inteira');
  eq(setValue({ w: 0, r: 10 }, 0, true), 0, 'sem carga não dá para estimar: aquecimento 0');
  const keepS = state.sessions, keepE = state.exercises;
  state.exercises = { sup: { id: 'sup', lib: 'supino-reto', group: 'Peito', sets: 3, repMin: 6, repMax: 10, step: 2.5 } };
  const d = new Date(2026, 10, 18, 10).toISOString();
  state.sessions = [{ id: 's1', date: d, entries: [{ exId: 'sup', sets: [{ w: 100, r: 10 }, { w: 100, r: 10 }], warmup: [{ w: 90, r: 5 }], flags: [] }] }];
  const m = groupSets(new Date(2026, 10, 16), new Date(2026, 10, 23));
  eq([m.Peito, m['Tríceps']], [2.3, 1.15], 'peito 2 + 0,3 do aquecimento; tríceps recebe a metade de tudo');
  state.sessions = keepS; state.exercises = keepE;
}

// ---- faixa de reps pelo objetivo ----
{
  const { repRange, applyRepRanges } = await import('../js/data.js');
  eq([repRange('supino-reto', 'forca'), repRange('leg-press', 'forca'), repRange('rosca-direta', 'forca'), repRange('elevacao-lateral', 'forca')],
    [[8, 10], [8, 10], [8, 12], [10, 12]], 'força: compostos 8–10, isoladores 8–12, pequenos 10–12');
  eq([repRange('supino-reto', 'massa'), repRange('cadeira-extensora', 'massa'), repRange('supino-reto', 'saude')], [[6, 10], [8, 12], [8, 12]], 'massa e saúde');
  eq(repRange('flexao', 'forca'), null, 'peso corporal mantém a faixa própria');
  const keep = state.exercises;
  state.exercises = {
    a: { id: 'a', lib: 'cadeira-extensora', group: 'Quadríceps', sets: 3, repMin: 10, repMax: 15, step: 5 },
    b: { id: 'b', lib: 'triceps-corda', group: 'Tríceps', sets: 3, repMin: 6, repMax: 8, step: 2.5 },
  };
  applyRepRanges('forca');
  eq([state.exercises.a.repMin, state.exercises.a.repMax, state.exercises.b.repMin, state.exercises.b.repMax], [8, 12, 6, 8], 'só muda quem está na faixa padrão; a escolhida à mão fica');
  applyRepRanges('emagrecer');
  eq([state.exercises.a.repMin, state.exercises.a.repMax], [10, 12], 'trocar o objetivo refaz a faixa automática');
  state.exercises = keep;
}

// ---- contagem fracionada por músculo ----
{
  const { muscleShares } = await import('../js/shares.js');
  eq(muscleShares({ lib: 'supino-reto', group: 'Peito' }), [['Peito', 1], ['Tríceps', 0.5], ['Ombros', 0.25]], 'supino reto: peito 1, tríceps 0,5, ombros 0,25 (só o deltoide anterior)');
  eq(muscleShares({ lib: 'supino-inclinado-barra', group: 'Peito' }).find(x => x[0] === 'Ombros')[1], 0.5, 'supino inclinado: ombros 0,5');
  eq(muscleShares({ lib: 'agachamento-livre', group: 'Quadríceps' }), [['Quadríceps', 1], ['Glúteos', 0.75]], 'agachamento: glúteos 0,75 (Kubo 2019, Plotkin 2023)');
  eq(muscleShares({ lib: 'elevacao-pelvica', group: 'Glúteos' }), [['Glúteos', 1]], 'elevação pélvica: só glúteos');
  eq(muscleShares({ lib: 'supino-fechado', group: 'Tríceps' }).find(x => x[0] === 'Peito')[1], 0.5, 'supino fechado: peito 0,5');
  eq(muscleShares({ lib: 'agachamento-livre', group: 'Quadríceps' }).map(x => x[0]).includes('Posteriores'), false, 'agachamento não conta posteriores (Kubo 2019)');
  eq(muscleShares({ lib: 'cadeira-extensora', group: 'Quadríceps' }), [['Quadríceps', 1]], 'isolador conta só o principal');
  eq(muscleShares({ name: 'Meu exercício', group: 'Costas' }), [['Costas', 1]], 'exercício próprio: só o grupo dele');
}

// ---- polia no nível de força ----
{
  const { quickLevel } = await import('../js/body.js');
  const p = { sex: 'm', age: 23, weight: 82, height: 181 };
  const pd = quickLevel('puxada-frente', 60, 10, p), rw = quickLevel('remada-baixa', 60, 10, p);
  eq([pd.pct > 35 && pd.pct < 75, rw.pct > 35 && rw.pct < 80], [true, true], 'puxada e remada na polia (60 kg × 10, 82 kg): perto do intermediário');
  // calibração pela Strength Level: o valor "intermediário" da tabela (80 kg, homem; 60 kg, mulher) = percentil 50
  const m80 = { sex: 'm', age: 30, weight: 80, height: 180 }, f60 = { sex: 'f', age: 30, weight: 60, height: 165 };
  const p50 = (id, w, r, who) => Math.round(quickLevel(id, w, r, who, 'sl').pct);
  eq([p50('supino-reto', 98, 1, m80), p50('agachamento-livre', 132, 1, m80), p50('levantamento-terra', 155, 1, m80), p50('puxada-frente', 85, 1, m80),
    p50('supino-reto-halteres', 80, 1, m80), p50('barra-fixa', 0, 13, m80), p50('flexao', 0, 38, m80), p50('supino-reto', 47, 1, f60), p50('leg-press', 140, 1, f60)],
    [50, 50, 50, 50, 50, 50, 50, 50, 50], 'valores intermediários da Strength Level dão o percentil 50 (barra, máquina, halteres e peso do corpo)');
  eq(Math.round(quickLevel('supino-reto', 151, 1, m80, 'sl').pct), 95, 'elite da tabela = percentil 95');
  // população geral (Cooper Institute / ACSM): supino 1,32 × o peso = percentil 80; 1,63 = 95
  eq([Math.round(quickLevel('supino-reto', 1.32 * 80, 1, m80).pct), Math.round(quickLevel('supino-reto', 1.63 * 80, 1, m80).pct), Math.round(quickLevel('supino-reto', 0.80 * 60, 1, f60).pct)],
    [80, 95, 80], 'nível de treino comparado com adultos em geral pelas normas do Cooper');
}

// ---- metas de carga: decisão por exercício ----
{
  const lg = await import('../js/goalchoice.js');
  const keepGoals = state.goals;
  state.goals = { ex: {}, groups: {} };
  const ids = lg.undecided().map(x => x.id);
  eq(ids.length > 0, true, 'exercícios das fichas sem meta: falta escolher');
  const first = state.exercises[ids[0]];
  state.goals.own = { [first.id]: true };
  eq([lg.decision(first), lg.undecided().length], ['own', ids.length - 1], 'seguir a própria progressão conta como decisão');
  state.goals = keepGoals;
}

// ---- memória do Treinador ----
{
  const cm = await import('../js/coachmem.js');
  const keepCoach = state.coach;
  state.coach = { chat: [], notes: [], summary: '', folded: 0, checkinAt: 0 };
  const c = state.coach;
  c.chat.push({ role: 'assistant', content: 'Oi! Como foi o treino?', at: 1, checkin: true }, { role: 'user', content: 'Doeu o ombro', at: 2 });
  eq(cm.apiMessages().map(m => m.role), ['user', 'assistant', 'user'], 'começa pela pessoa mesmo quando o treinador puxou assunto');
  c.chat.push({ role: 'user', content: 'e o joelho', at: 3, error: true });
  eq(cm.apiMessages().length, 3, 'mensagens com erro não vão para a IA');
  c.chat = Array.from({ length: 30 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: String(i), at: i }));
  eq(cm.foldRange(), [0, 18], 'acima de 24 mensagens, as mais antigas viram resumo (fica as 12 últimas)');
  c.folded = 18;
  eq([cm.foldRange(), cm.apiMessages().length, cm.apiMessages()[0].content], [null, 12, '18'], 'depois do resumo vão só as 12 recentes');
  cm.applyNotes({ add: ['Dor no ombro direito no supino', 'dor no ombro direito no supino', 'Treina em casa às terças'], update: [], remove: [] }, new Date('2026-11-21T12:00:00Z'));
  eq(c.notes.map(n => n.text), ['Dor no ombro direito no supino', 'Treina em casa às terças'], 'anota sem repetir');
  const id = c.notes[0].id;
  cm.applyNotes({ add: [], update: [{ id, text: 'Ombro direito melhorou' }], remove: [c.notes[1].id] });
  eq(c.notes.map(n => n.text), ['Ombro direito melhorou'], 'atualiza e apaga pelo id');
  c.checkinAt = 0; c.chat = [{ role: 'user', content: 'x', at: Date.now() }];
  eq(cm.shouldCheckin(), false, 'não puxa assunto logo depois de uma conversa');
  c.chat[0].at = Date.now() - 5 * 3600e3;
  eq(cm.shouldCheckin(), true, 'puxa assunto depois de algumas horas');
  c.checkinAt = Date.now() - 3600e3;
  eq(cm.shouldCheckin(), false, 'no máximo uma vez a cada 18 h');
  state.coach = keepCoach;
}

// ---- meta da semana à mão ----
const auto = autoWeekSet(ex, now);
setWeekOverride(ex, 44, 9, now);
eq([exGoalStatus(ex, now).weekSet, exGoalStatus(ex, now).weekManual], [{ w: 44, r: 9 }, true]);
eq(exGoalStatus(ex, new Date(2026, 10, 17, 12)).weekManual, false, 'ajuste vale só para aquela semana');
setWeekOverride(ex, auto.w, auto.r, now);
eq(exGoalStatus(ex, now).weekManual, false, 'igual ao automático volta ao automático');

// ---- planilha de metas ----
const { goalsCSV, importGoalsCSV, parseCSV, parseSet } = await import('../js/export.js');
eq(parseSet('42,5 kg x 10'), { w: 42.5, r: 10 });
eq(parseSet('42.5×10'), { w: 42.5, r: 10 });
eq(parseSet('12 reps'), { w: 0, r: 12 });
eq(parseCSV('a,b\n"1,5",x'), [['a', 'b'], ['1,5', 'x']], 'CSV com vírgula e aspas');

const before = JSON.stringify(state.goals);
eq(importGoalsCSV(goalsCSV(now), now), { groups: 0, ex: 0, weeks: 0, unknown: [] }, 'exportar e importar sem mudar nada não altera metas');
eq(JSON.stringify(state.goals), before);

const sheetTxt = `Tipo;Nome;Grupamento;Meta da semana;Feito na semana;Meta do mês;Feito no mês;Situação
Grupamento;Peito;Peito;10 séries;;40 séries;;
Exercício;supino;Peito;46 kg x 8;;"47,5 kg x 10";;
Exercício;Agachamento Inexistente;;;;50 kg x 5;;`;
const res = importGoalsCSV(sheetTxt, now);
eq(res, { groups: 1, ex: 1, weeks: 1, unknown: ['Agachamento Inexistente'] });
eq(state.goals.groups.Peito, { week: 10, month: 40, auto: false });
eq([state.goals.ex.x.w, state.goals.ex.x.r], [47.5, 10]);
eq(exGoalStatus(ex, now).weekSet, { w: 46, r: 8 });

const commaTxt = 'Tipo,Nome,Meta da semana,Meta do mês\nGrupamento,Costas,12 séries,\n';
importGoalsCSV(commaTxt, now);
eq(state.goals.groups.Costas, { week: 12, month: 51, auto: false }, 'CSV com vírgula, mês calculado pela semana');
assert.throws(() => importGoalsCSV('a;b\n1;2', now), /colunas/);
n++;

// ---- sincronização: juntar versões de dois aparelhos ----
const store = await import('../js/store.js');
const S = () => store.state;
store.resetAll();
S().sessions = [{ id: 'a', date: day(1), entries: [] }, { id: 'b', date: day(3), entries: [] }];
S().routines = [{ id: 'r1', name: 'Local', ex: [] }];
S().settings.apiKey = 'chave-local';
S().sync = { connected: true, email: 'x@y', syncedAt: 1 };
store.save();
eq(S().updatedAt > 1, true, 'alteração marca a data');
const exported = store.exportData();
eq([exported.settings.apiKey, 'sync' in exported, exported.active], ['', false, null], 'chave e status ficam fora do arquivo do Drive');

const remote = { ...exported, sessions: [{ id: 'b', date: day(3), entries: [] }, { id: 'c', date: day(2), entries: [] }],
  routines: [{ id: 'r2', name: 'Do outro celular', ex: [] }], updatedAt: S().updatedAt + 1000 };
store.mergeRemote(remote);
eq(S().sessions.map(s => s.id), ['a', 'c', 'b'], 'treinos dos dois aparelhos, sem repetir, em ordem de data');
eq(S().routines[0].name, 'Do outro celular', 'rotina da versão mais recente');
eq([S().settings.apiKey, S().sync.email], ['chave-local', 'x@y'], 'chave e conexão deste aparelho são mantidas');

store.applyRemote({ ...remote, sessions: [], updatedAt: 5 });
eq([S().sessions.length, S().updatedAt, S().settings.apiKey], [0, 5, 'chave-local'], 'aplicar o Drive não conta como alteração local');
assert.throws(() => store.applyRemote({ foo: 1 }), /corrompido/);
n++;

// ---- idiomas ----
const i18n = await import('../js/i18n.js');
const { collectKeys } = await import('./i18n-keys.mjs');
const keys = collectKeys();
for (const l of ['en', 'es']) {
  const pack = i18n.PACKS_FOR_TEST[l];
  eq(keys.filter(k => !(k in pack.ui)), [], `todo texto tem tradução em ${l}`);
  // as variáveis {x} de cada texto existem também na tradução
  const vars = s => (s.match(/\{\w+\}/g) || []).sort().join();
  eq(keys.filter(k => k in pack.ui && vars(k) !== vars(pack.ui[k])), [], `variáveis iguais em ${l}`);
}
const { LIB, exName: nameOf, loadHint, loadType } = await import('../js/data.js');
S().settings.lang = 'en';
eq(i18n.t('Começar treino'), 'Start workout');
eq(i18n.t('Você fez {n} reps em todas as séries: hora de subir para {w} kg.', { n: 12, w: 42.5 }), 'You did 12 reps on every set: time to move up to 42.5 kg.');
eq(nameOf({ lib: 'supino-reto', name: 'Supino reto com barra' }), 'Barbell bench press', 'nome do exercício traduzido');
eq(nameOf({ lib: 'supino-reto', name: 'Meu supino' }), 'Meu supino', 'nome editado pela pessoa é mantido');
eq(LIB.every(l => loadType({ lib: l.id })), true, 'todo exercício da biblioteca tem regra de carga');
const { IMG } = await import('../js/data.js');
const { existsSync } = await import('node:fs');
eq(LIB.filter(l => !IMG[l.id] || ![0, 1].every(n => existsSync(new URL(`../img/ex/${l.id}-${n}.jpg`, import.meta.url)))).map(l => l.id), [], 'todo exercício da biblioteca tem as duas fotos');
eq(new Set(LIB.map(l => l.id)).size, LIB.length, 'ids de exercício não se repetem');
eq(loadHint({ lib: 'supino-reto-halteres' }).includes('40 kg'), true, 'halteres: os dois somados');
eq(parseUtterance('forty kilos twelve reps'), [set(40, 12)]);
eq(parseUtterance('three sets of ten at fifty'), [set(50, 10), set(50, 10), set(50, 10)]);
eq(parseUtterance('one more'), [{ type: 'delta', dr: 1 }]);
eq(parseUtterance('forty two and a half kilos'), [set(42.5)]);
eq(parseUtterance('it was hard'), []);
S().settings.lang = 'es';
eq(i18n.t('Começar treino'), 'Empezar entrenamiento');
eq(parseUtterance('cuarenta kilos doce repeticiones'), [set(40, 12)]);
eq(parseUtterance('tres series de diez con cincuenta'), [set(50, 10), set(50, 10), set(50, 10)]);
eq(parseUtterance('una más'), [{ type: 'delta', dr: 1 }]);
eq(parseUtterance('cuarenta y dos y medio kilos'), [set(42.5)]);
// planilha exportada em espanhol volta ao app mesmo com o app em português
const esSheet = 'Tipo;Nombre;Grupo muscular;Meta semanal;Hecho en la semana;Meta mensual;Hecho en el mes;Estado\nGrupo muscular;Pecho;Pecho;11 series;;44 series;;';
S().settings.lang = 'pt';
eq(importGoalsCSV(esSheet, now).groups, 1, 'importa planilha em espanhol');
eq(S().goals.groups.Peito, { week: 11, month: 44, auto: false });


// ---- nomes das fichas pré-moldadas seguem o idioma ----
const data = await import('../js/data.js');
eq(data.templateKey('Workout A · Chest and triceps'), 'Treino A · Peito e tríceps', 'reconhece nome em inglês');
eq(data.templateKey('Entreno A · Pecho y tríceps'), 'Treino A · Peito e tríceps', 'reconhece nome em espanhol');
eq(data.templateKey('Meu treino'), null);
S().settings.lang = 'en';
eq(data.routineName({ name: 'Treino A · Peito e tríceps', tpl: true }), 'Workout A · Chest and triceps');
eq(data.routineName({ name: 'Treino de sexta', tpl: false }), 'Treino de sexta', 'nome próprio não é traduzido');
S().settings.lang = 'pt';

// ---- composição corporal e nível de força ----
const body = await import('../js/body.js');
eq(Math.round(body.bmi(80, 178) * 10) / 10, 25.2);
eq(body.bmiClass(25.2), 'over');
eq(Math.round(body.navyBodyFat('m', 178, 85, 38)), 16, 'Marinha, homem');
eq(Math.round(body.navyBodyFat('f', 165, 72, 32, 98)), 27, 'Marinha, mulher');
eq(body.navyBodyFat('f', 165, 72, 32), null, 'mulher precisa do quadril');
eq(Math.round(body.deurenbergBodyFat('m', 25, 30) * 10) / 10, 20.7, 'Deurenberg');
{
  // gordura: medidas e IMC juntos, cada um pelo peso da sua precisão
  const now = new Date(2026, 10, 11);
  const base = { sex: 'm', age: 30, height: 178, weight: 80, waist: 85, neck: 38,
    weights: [{ date: new Date(2026, 10, 1).toISOString(), kg: 80 }], measures: [{ date: new Date(2026, 10, 1).toISOString(), waist: 85, neck: 38 }] };
  const c = body.bodyComposition(base, null, now);
  eq(c.method, 'mix', 'com medidas, junta as duas');
  eq(c.share > 0.6 && c.share < 0.7, true, 'medida recente pesa ~2/3');
  eq(c.bf > Math.min(c.navy, c.fromBmi) && c.bf < Math.max(c.navy, c.fromBmi), true, 'fica entre as duas');
  const heavier = body.bodyComposition({ ...base, weight: 84, weights: [...base.weights, { date: now.toISOString(), kg: 84 }] }, null, now);
  eq(heavier.bf > c.bf, true, 'mudar só o peso muda a gordura');
  eq(heavier.share < c.share, true, 'depois de mudar o peso, as medidas pesam menos');
  const lighter = body.bodyComposition({ ...base, weight: 76, weights: [...base.weights, { date: now.toISOString(), kg: 76 }] }, null, now);
  eq(lighter.bf < c.bf, true, 'perder peso sem medir de novo baixa a gordura');
  const old = body.bodyComposition(base, null, new Date(2027, 4, 1));
  eq(old.share < c.share, true, 'medida antiga pesa menos');
  eq(body.bodyComposition({ ...base, waist: null }, null, now).method, 'bmi', 'sem medidas, só o IMC');
}
{
  // meta de gordura: mantém a massa magra
  const g = body.fatGoalPlan(80, 64, 12); // 16 kg de gordura (20%) → 12%
  eq(Math.round(g.target * 10) / 10, 72.7, 'peso para 12% mantendo 64 kg de massa magra');
  eq(Math.round(g.change * 10) / 10, -7.3, 'perder 7,3 kg de gordura');
  eq(g.weeks, [10, 19], 'de 10 a 19 semanas perdendo 1% a 0,5% do peso por semana');
  eq(body.fatGoalPlan(80, 64, 25).change > 0, true, 'meta acima do atual: ganharia gordura');
  eq([body.bfBand('m', 12), body.bfBand('m', 13.6), body.bfBand('m', 16), body.bfBand('m', 20), body.bfBand('m', 30)],
    ['athletic', 'fit', 'fit', 'above', 'high'], 'faixas dos homens: 13% já é definido');
  eq([body.bfBand('f', 12), body.bfBand('f', 18), body.bfBand('f', 20), body.bfBand('f', 28), body.bfBand('f', 35)],
    ['essential', 'athletic', 'fit', 'above', 'high'], 'faixas das mulheres: 20% já é definida');
  eq([body.bfGoalDefault('m', 22), body.bfGoalDefault('m', 15), body.bfGoalDefault('f', 30)], [17, 12, 24], 'meta sugerida');
}
eq(body.strengthAdjustment(28, 90) < -2, true, 'forte e IMC alto: desconta gordura');
eq(body.strengthAdjustment(22, 90), 0, 'IMC baixo: sem ajuste');
eq(body.strengthAdjustment(28, 40), 0, 'força abaixo da média: sem ajuste');
const std = [0.5, 0.75, 1.0, 1.5, 2.0];
eq(Math.round(body.percentileOf(1.0, std)), 50, 'no padrão intermediário = percentil 50');
eq(Math.round(body.percentileOf(1.5, std)), 80);
eq(body.percentileOf(3, std) > 95 && body.percentileOf(3, std) <= 99.9, true, 'acima de elite fica entre 95 e 99,9');
eq(body.ageFactor(30), 1);
eq(body.ageFactor(60) < 1, true, 'força cai com a idade');
const nowIso = new Date().toISOString();
S().profile = { sex: 'm', birthYear: new Date().getFullYear() - 30, height: 178, weight: 80 };
S().exercises['supino-reto'] = { id: 'supino-reto', lib: 'supino-reto', name: 'Supino reto com barra', group: 'Peito', sets: 3, repMin: 6, repMax: 10, step: 2.5 };
S().exercises['abdominal-maquina'] = { id: 'abdominal-maquina', lib: 'abdominal-maquina', name: 'x', group: 'Abdômen', sets: 3, repMin: 10, repMax: 15, step: 5 };
S().sessions.push({ id: 'bench', date: nowIso, entries: [{ exId: 'supino-reto', sets: [{ w: 120, r: 1 }] }] });
const lv = body.maxLevel(S().exercises['supino-reto']);
eq([lv.lift, lv.top >= 20 && lv.top <= 27], ['bench', true], 'supino de 120 kg com 80 kg (Strength Level: avançado = 124 kg): por volta do top 23%');
eq(body.strengthLevel(S().exercises['abdominal-maquina']).reason, 'notComparable', 'sem tabela na fonte: fica sem nível');
S().sessions.push({ id: 'bench2', date: nowIso, entries: [{ exId: 'supino-reto', sets: [{ w: 100, r: 5, rir: 3 }] }] });
eq(Math.round(body.maxLevel(S().exercises['supino-reto']).oneRM), Math.round(e1rm(100, 8)), 'RIR entra na estimativa do 1RM');
const lvR = body.maxLevel(S().exercises['supino-reto']);
eq([lvR.src.w, lvR.src.r, lvR.src.rir, lvR.src.test], [100, 5, 3, false], 'mostra a série que gerou o 1RM');
eq([body.inferredRir({ w: 75, r: 10 }, [{ w: 75, r: 10 }, { w: 75, r: 10 }, { w: 75, r: 10 }, { w: 75, r: 10 }]).rir,
  body.inferredRir({ w: 75, r: 10 }, [{ w: 75, r: 10 }, { w: 75, r: 8 }, { w: 75, r: 7 }]).rir,
  body.inferredRir({ w: 75, r: 10, rir: 1 }, [{ w: 75, r: 10 }, { w: 75, r: 10 }, { w: 75, r: 10 }, { w: 75, r: 10 }]).rir], [2, 0, 1],
  '4 séries iguais sem RIR anotado: ~2 de reserva; reps caindo: foi até a falha; RIR anotado vale mais');
S().exercises['supino-reto'].tests = [{ date: nowIso, w: 140, r: 1 }];
const lvT = body.maxLevel(S().exercises['supino-reto']);
eq([lvT.oneRM, lvT.src.test], [140, true], 'teste de 1 rep: o 1RM é a própria carga');
S().exercises['supino-reto'].tests = [{ date: new Date(Date.now() - 200 * 864e5).toISOString(), w: 200, r: 1 }];
eq(body.maxLevel(S().exercises['supino-reto']).src.test, false, 'teste com mais de 180 dias deixa de valer');
delete S().exercises['supino-reto'].tests;
const topAt = kgW => { S().profile.weight = kgW; return body.strengthLevel(S().exercises['supino-reto']).top; };
const pw = S().profile.weight;
eq(topAt(60) < topAt(110), true, 'o percentil acompanha o peso do perfil: mais leve, mesmo 1RM, top menor (mais forte)');
S().profile.weight = pw;
S().profile = null;
eq(body.strengthLevel(S().exercises['supino-reto']).reason, 'noProfile');


// ---- IA: três provedores ----
const ai = await import('../js/ai.js');
S().settings = { ...S().settings, apiKey: 'sk-ant-antiga', model: 'claude-opus-5-5' };
delete S().settings.aiKeys; delete S().settings.aiModels; delete S().settings.aiProvider;
eq([ai.aiProvider(), ai.aiKey(), ai.aiModel(), ai.aiEnabled()], ['claude', 'sk-ant-antiga', 'claude-opus-5-5', true], 'chave antiga do Claude continua valendo');
ai.setAiConfig('gemini', 'AIza-teste', 'gemini-modelo');
eq([ai.aiProvider(), ai.aiKey(), ai.aiModel(), ai.aiKey('claude')], ['gemini', 'AIza-teste', 'gemini-modelo', 'sk-ant-antiga'], 'cada provedor guarda a própria chave');
ai.setAiConfig('openai', 'sk-x', '');
eq(ai.aiEnabled(), false, 'sem modelo escolhido a IA fica desligada');
eq(ai.parseJSON('```json\n{"a":1}\n```'), { a: 1 }, 'JSON entre crases');
eq(ai.parseJSON('Claro! {"a":2} pronto'), { a: 2 }, 'JSON no meio do texto');
eq(store.exportData().settings.aiKeys, {}, 'chaves de IA não vão para o Drive nem para o backup');

// ---- treino aberto não marca alteração pendente ----
const before2 = S().updatedAt;
S().active = { id: 'a1', entries: [] };
store.save({ touch: false });
eq(S().updatedAt, before2, 'mexer no treino em andamento não muda a versão a enviar');
S().active = null;

// ---- exercício parado ----
{
  const lg = await import('../js/logic.js');
  const keep = S().sessions;
  S().exercises.stall = { id: 'stall', name: 'Teste', group: 'Peito', sets: 2, repMin: 8, repMax: 12, step: 2.5 };
  const d = n => new Date(Date.now() - n * 864e5).toISOString();
  S().sessions = [[20, 60], [14, 60], [10, 57.5], [5, 60], [1, 55]].map(([n, w], i) => ({ id: 'st' + i, date: d(n), entries: [{ exId: 'stall', sets: [{ w, r: 8 }, { w, r: 8 }] }] }));
  eq(lg.stalledExercises().map(x => [x.ex.id, x.n]), [['stall', 4]], '4 treinos depois do melhor, sem superar = parado');
  S().sessions.push({ id: 'st9', date: d(0), entries: [{ exId: 'stall', sets: [{ w: 62.5, r: 8 }] }] });
  eq(lg.stalledExercises().length, 0, 'superou: sai da lista');
  S().sessions = keep;
  delete S().exercises.stall;
}

// ---- descanso por exercício ----
const dmod = await import('../js/data.js');
S().settings.rest = 90;
eq([dmod.restOf({ rest: 150 }), dmod.restOf({ rest: 0 }), dmod.restOf({})], [150, 90, 90], 'descanso próprio ou o padrão');
const libId = dmod.LIB.find(l => !S().exercises[l.id]).id;
eq(dmod.ensureExercise(libId), S().exercises[libId], 'exercício da biblioteca entra na lista ao ser adicionado');

// ---- importar de texto ----
const ti = await import('../js/textimport.js');
eq(ti.setsOfLine('15kg 10 rep'), [{ w: 15, r: 10 }]);
eq(ti.setsOfLine('40x12'), [{ w: 40, r: 12 }]);
eq(ti.setsOfLine('3x10 com 50kg').length, 3);
eq(ti.setsOfLine('50kg 12/10/8').map(x => x.r), [12, 10, 8]);
eq(ti.setsOfLine('12 reps'), [{ w: 0, r: 12 }]);
eq(ti.setsOfLine('22,5 kg x 8'), [{ w: 22.5, r: 8 }]);
eq(ti.restOfLine('(1:30 min descanso)'), 90);
const imp = ti.parseWorkoutText(`12/11 Treino A
• Tríceps_
————EM PÉ CORDA————
(1:30 min descanso)
15kg 10 rep
15kg 9 rep
————Barra V————
17kg 8 rep
• Ombro_
———EL. LATERAL———
7kg 13 rep
Leg press 3x12 com 120kg
Desenv. maquina 50kg 10`, new Date(2026, 10, 13));
const items = imp.sessions[0].items;
eq(items.map(i => i.id), ['triceps-corda', 'triceps-barra', 'elevacao-lateral', 'leg-press', 'desenvolvimento-maquina'], 'reconhece exercícios abreviados e gírias');
eq([items[0].rest, items[0].sets.length, items[3].sets.length], [90, 2, 3]);
eq([imp.sessions[0].date.slice(0, 10), imp.sessions[0].name], ['2026-11-12', 'Treino A']);
eq(ti.parseWorkoutText('só texto sem séries').sessions, []);

// ---- consulta rápida de força ----
S().profile = { sex: 'm', birthYear: new Date().getFullYear() - 30, height: 178, weight: 80 };
const q1 = body.quickLevel('supino-reto', 100, 5), q2 = body.quickLevel('supino-reto', 60, 5);
eq([q1.top < q2.top, Math.round(q1.oneRM)], [true, Math.round(e1rm(100, 5))], 'mais carga, top menor');
eq(body.quickLevel('abdominal-maquina', 50, 10), null, 'sem tabela na fonte: sem nível');
eq(body.quickLevel('barra-fixa', 0, 10).top > 0, true, 'peso corporal usa o peso do perfil');
S().profile = null;

// ---- voz: aquecimento ----
eq(parseUtterance('foi aquecimento'), [{ type: 'warm' }]);
eq(parseUtterance('isso foi aquecimento'), [{ type: 'warm' }]);
eq(parseUtterance('não foi aquecimento'), [{ type: 'unwarm' }]);
eq(parseUtterance('era série válida'), [{ type: 'unwarm' }]);
eq(parseUtterance('aquecimento vinte quilos quinze'), [{ type: 'set', w: 20, r: 15, warm: true }]);
eq(parseUtterance('it was a warm up', 'en'), [{ type: 'warm' }]);
eq(parseUtterance('no fue calentamiento', 'es'), [{ type: 'unwarm' }]);
eq(parseUtterance('40 quilos 12 repetições'), [set(40, 12)], 'série normal continua igual');

// ---- cargas de referência importadas viram o treino anterior ----
{
  const keep = S().sessions;
  S().sessions = [];
  S().exercises.rf = { id: 'rf', name: 'Ref', group: 'Peito', sets: 3, repMin: 8, repMax: 12, step: 2.5, ref: { date: new Date().toISOString(), sets: [{ w: 40, r: 10 }, { w: 40, r: 9 }, { w: 40, r: 9 }] } };
  const pf = planFor(S().exercises.rf);
  eq([pf.w, pf.first ?? false, pf.last?.w], [40, false, 40], 'sem treino feito, as cargas importadas viram a base');
  S().sessions = [{ id: 'rf1', date: new Date(Date.now() + 864e5).toISOString(), entries: [{ exId: 'rf', sets: [{ w: 45, r: 8 }, { w: 45, r: 8 }, { w: 45, r: 8 }] }] }];
  eq(planFor(S().exercises.rf).last.w, 45, 'treino mais novo passa na frente da referência');
  S().sessions = keep;
  delete S().exercises.rf;
}

// ---- treinos prontos só usam exercícios que existem ----
{
  const dm = await import('../js/data.js');
  const bad = dm.TEMPLATES.flatMap(tp => tp.routines.flatMap(([, ids]) => ids.filter(id => !dm.LIB_BY_ID[id]).map(id => `${tp.id}: ${id}`)));
  eq(bad, [], 'todo exercício dos treinos prontos existe na biblioteca');
}

// ---- substitutos e bi-sets ----
{
  const dm = await import('../js/data.js');
  const sb = dm.substitutes(dm.ensureExercise('supino-reto'), 100, 3);
  eq(sb.length, 3, 'três sugestões para o supino');
  eq(sb.find(x => x.id === 'supino-reto-halteres')?.w, 80, 'halteres ≈ 80% da barra');
  eq(sb.every(x => dm.LIB_BY_ID[x.id] && x.id !== 'supino-reto'), true);
  eq(dm.substitutes(dm.ensureExercise('cadeira-extensora'), 50, 3).length, 3, 'família pequena completa com o mesmo grupamento');
  const r = { ex: ['a', 'b', 'c', 'd', 'e'], link: { a: true, c: true, d: true } };
  eq(dm.supGroups(r), [['a', 'b'], ['c', 'd', 'e']], 'bi-set a+b e tri-set c+d+e');
  eq(dm.supGroups({ ex: ['a', 'b'], link: { b: true } }), [], 'ligação no último não forma grupo');
}

// ---- cardio ----
{
  const cd = await import('../js/cardio.js');
  const st = await import('../js/store.js');
  st.state.profile = null;
  eq(cd.cardioKcal('esteira', 60, 'moderado'), 490, 'esteira moderada 1 h, 70 kg ≈ 490 kcal');
  st.state.cardio = [{ id: 'c1', date: new Date().toISOString(), type: 'bike', min: 30 }, { id: 'c2', date: new Date(Date.now() - 20 * 864e5).toISOString(), type: 'bike', min: 40 }];
  const wk = cd.cardioWeeks(8);
  eq([wk.length, wk.at(-1).min], [8, 30], 'minutos da semana atual');
  st.state.cardio = [];
}

// ---- rotinas de cardio ----
{
  const cp = await import('../js/cardioplan.js');
  const st = await import('../js/store.js');
  const hiit = cp.CARDIO_TEMPLATES.find(x => x.id === 'hiit-30-30');
  eq(cp.planSeconds(hiit.blocks), 300 + 8 * 60 + 300, 'duração do HIIT 30/30');
  eq(cp.segmentsOf(hiit.blocks).length, 1 + 16 + 1, 'etapas: aquecer, 8 fortes, 8 descansos, desaquecer');
  eq(cp.hrMax(30), 187, 'FC máxima de Tanaka aos 30 anos');
  eq(cp.CARDIO_TEMPLATES.every(x => x.about && cp.planSeconds(x.blocks) > 0), true, 'todo modelo tem explicação e duração');
  eq(cp.planSeconds(cp.CARDIO_TEMPLATES.find(x => x.id === 'noruegues-4x4').blocks), 600 + 4 * 420 + 300, 'duração do 4×4');
  const r = { id: 'cr1', name: 'x', type: 'bike', blocks: JSON.parse(JSON.stringify(hiit.blocks)) };
  st.state.cardio = [{ id: 'k1', date: new Date().toISOString(), type: 'bike', min: 18, routineId: 'cr1', rpe: 5 }];
  const s1 = cp.nextStep(r);
  eq([s1.kind, s1.key, s1.n], ['up', 'round', 9], 'fácil: mais uma rodada');
  s1.apply(r.blocks);
  eq(r.blocks[1].rounds, 9);
  st.state.cardio[0].rpe = 9;
  eq(cp.nextStep(r).kind, 'down', 'pesado: não avança');
  const tm = { id: 'cr2', type: 'esteira', blocks: [{ kind: 'cont', sec: 1800, speed: 4.8, incline: 12 }] };
  st.state.cardio = [{ id: 'k2', date: new Date().toISOString(), type: 'esteira', min: 30, routineId: 'cr2', rpe: 4 }];
  eq([cp.nextStep(tm).key, cp.nextStep(tm).v], ['speed', 5.3], 'contínuo com velocidade: +0,5 km/h');
  st.state.cardio = [];
}

// ---- todos os arquivos carregam sem erro de sintaxe (inclusive telas que os testes não usam) ----
{
  const { readdirSync } = await import('node:fs');
  const bad = [];
  for (const dir of ['js', 'js/views', 'js/locales']) {
    for (const f of readdirSync(new URL(`../${dir}/`, import.meta.url)).filter(x => x.endsWith('.js'))) {
      try { await import(`../${dir}/${f}`); } catch (e) { if (e instanceof SyntaxError) bad.push(`${dir}/${f}: ${e.message}`); }
    }
  }
  eq(bad, [], 'sem erro de sintaxe');
}

console.log(`ok: ${n} verificações passaram`);
