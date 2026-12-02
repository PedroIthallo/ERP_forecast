#!/usr/bin/env node
/*
 * Gera o "banco de dados" fictício do ERP/CRM usado pelo OPForecast.
 *
 *   node tools/gerar-dados.mjs [--hoje=2026-12-02] [--semente=20261202]
 *
 * Saída: data/erp-db.js  (define window.ERP_DB)
 * Todos os nomes, clientes, preços e volumes são inventados.
 * O formato espelha as tabelas descritas em docs/MODELO-DE-DADOS.md.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const arg = (k) => (process.argv.find((a) => a.startsWith('--' + k + '=')) || '').split('=')[1];
const HOJE = arg('hoje') || '2026-12-02';
const SEMENTE = Number(arg('semente') || 20261202);

/* ---------- utilidades ---------- */
function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rnd = mulberry32(SEMENTE);
const randn = () => {
  let u = 0, v = 0;
  while (!u) u = rnd();
  while (!v) v = rnd();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
};
const between = (a, b) => a + rnd() * (b - a);
const pick = (a) => a[Math.floor(rnd() * a.length)];
const wpick = (items, w) => {
  const tot = w.reduce((s, x) => s + x, 0);
  let r = rnd() * tot;
  for (let i = 0; i < items.length; i++) { r -= w[i]; if (r <= 0) return items[i]; }
  return items[items.length - 1];
};
const parse = (iso) => { const p = iso.split('-'); return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])); };
const iso = (d) => d.toISOString().slice(0, 10);
const add = (s, n) => { const d = parse(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
const dow = (s) => parse(s).getUTCDay();
const r2 = (x) => Math.round(x * 100) / 100;

/* ---------- calendário ---------- */
const feriados = [
  ['2026-09-07', 'Independência'], ['2026-10-12', 'Nossa Senhora Aparecida'], ['2026-11-02', 'Finados'],
  ['2026-11-20', 'Consciência Negra'], ['2026-12-25', 'Natal'], ['2027-01-01', 'Confraternização Universal'],
  ['2027-02-08', 'Segunda de Carnaval'], ['2027-02-09', 'Terça de Carnaval'],
].map(([data, nome]) => ({ data, nome }));
const ehFeriado = (d) => feriados.some((f) => f.data === d);

const turnos = [
  { id: 'A', nome: 'Turno A (07h–17h)', horasDia: { 1: 9, 2: 9, 3: 9, 4: 9, 5: 8, 6: 0, 0: 0 } },
  { id: 'B', nome: 'Turno B (15h–00h)', horasDia: { 1: 8.8, 2: 8.8, 3: 8.8, 4: 8.8, 5: 8.8, 6: 0, 0: 0 } },
];
const horasTurno = (t, d) => turnos.find((x) => x.id === t).horasDia[dow(d)];

/* ---------- estrutura fabril ---------- */
const centros = [
  { id: 'USI', nome: 'Usinagem CNC', turnos: ['A'], opsPorMaquina: 1 },
  { id: 'FRE', nome: 'Fresamento', turnos: ['A'], opsPorMaquina: 1 },
  { id: 'INJ', nome: 'Injeção', turnos: ['A', 'B'], opsPorMaquina: 1 },
  { id: 'ROS', nome: 'Rosqueamento', turnos: ['A'], opsPorMaquina: 1 },
  { id: 'RET', nome: 'Retífica', turnos: ['A'], opsPorMaquina: 1 },
  { id: 'MON', nome: 'Montagem e inspeção', turnos: ['A'], opsPorMaquina: 1 },
];
// [id, centro, nome, perf base, fração de parada base]
const maquinas = [
  ['USN001', 'USI', 'Torno CNC 1', 0.9, 0.09], ['USN002', 'USI', 'Torno CNC 2', 0.88, 0.11],
  ['USN003', 'USI', 'Torno CNC 3', 0.92, 0.08], ['USN004', 'USI', 'Torno CNC 4', 0.86, 0.13],
  ['FRS001', 'FRE', 'Centro de usinagem 1', 0.87, 0.1], ['FRS002', 'FRE', 'Centro de usinagem 2', 0.9, 0.09],
  ['FRS003', 'FRE', 'Fresadora convencional', 0.85, 0.14],
  ['INJ001', 'INJ', 'Injetora 150 t', 0.93, 0.07], ['INJ002', 'INJ', 'Injetora 200 t', 0.91, 0.08],
  ['INJ003', 'INJ', 'Injetora 300 t', 0.89, 0.12],
  ['ROS001', 'ROS', 'Rosqueadora 1', 0.86, 0.15], ['ROS002', 'ROS', 'Rosqueadora 2', 0.82, 0.19],
  ['RET001', 'RET', 'Retífica cilíndrica', 0.91, 0.08], ['RET002', 'RET', 'Retífica sem centros', 0.88, 0.1],
  ['MON001', 'MON', 'Bancada 1', 0.94, 0.06], ['MON002', 'MON', 'Bancada 2', 0.92, 0.07],
  ['MON003', 'MON', 'Bancada 3', 0.93, 0.07], ['MON004', 'MON', 'Bancada 4', 0.91, 0.08],
].map(([id, centro, nome, perf, parada]) => ({ id, centro, nome, status: 'ativa', _perf: perf, _parada: parada }));

// [nome, função, centro, turno, habilidades extras, salário/h]
const equipe = [
  ['Rafael Teixeira', 'Operador CNC', 'USI', 'A', ['MON'], 24], ['Daniel Moura', 'Operador CNC', 'USI', 'A', [], 23],
  ['Cássio Andrade', 'Operador CNC', 'USI', 'A', [], 22], ['Wellington Prado', 'Operador CNC', 'USI', 'A', ['ROS'], 25],
  ['Marcos Vidal', 'Operador CNC polivalente', 'USI', 'A', ['FRE', 'ROS'], 26],
  ['Eduardo Farias', 'Fresador', 'FRE', 'A', [], 25], ['Tiago Nogueira', 'Fresador', 'FRE', 'A', ['USI'], 24],
  ['Leandro Brito', 'Fresador', 'FRE', 'A', ['USI'], 23], ['Sérgio Lacerda', 'Fresador', 'FRE', 'A', [], 22],
  ['Paulo Ribeiro', 'Operador de injeção', 'INJ', 'A', [], 20], ['Alan Siqueira', 'Operador de injeção', 'INJ', 'A', [], 19],
  ['Bruno Caldeira', 'Operador de injeção', 'INJ', 'A', [], 19],
  ['Jonas Pacheco', 'Operador de injeção', 'INJ', 'B', [], 21], ['Henrique Duarte', 'Operador de injeção', 'INJ', 'B', [], 20],
  ['Vinícius Leal', 'Operador de injeção', 'INJ', 'B', [], 20],
  ['André Lima', 'Operador de rosqueadora', 'ROS', 'A', [], 22], ['Fábio Cunha', 'Operador de rosqueadora', 'ROS', 'A', [], 21],
  ['Renato Aragão', 'Retificador', 'RET', 'A', [], 27], ['Gilberto Souza', 'Retificador', 'RET', 'A', [], 26],
  ['Mauro Tavares', 'Retificador', 'RET', 'A', ['ROS'], 25],
  ['Patrícia Gomes', 'Inspetora de qualidade', 'MON', 'A', [], 21], ['Luciana Rocha', 'Montadora', 'MON', 'A', [], 18],
  ['Carla Mendes', 'Montadora', 'MON', 'A', [], 18], ['Adriana Lopes', 'Montadora', 'MON', 'A', [], 17],
].map(([nome, funcao, centro, turno, extra, salarioHora], i) => ({
  id: 'F' + String(i + 1).padStart(3, '0'), nome, funcao, centro, turno, habilidades: [centro, ...extra], salarioHora,
}));
const idDe = (nome) => equipe.find((f) => f.nome === nome).id;
const ausencias = [
  ['Wellington Prado', '2026-12-14', '2026-12-24', 'Férias'], ['Marcos Vidal', '2026-12-21', '2027-01-08', 'Férias'],
  ['Sérgio Lacerda', '2026-12-03', '2026-12-07', 'Atestado'], ['Luciana Rocha', '2026-12-21', '2026-12-31', 'Férias'],
  ['André Lima', '2027-01-11', '2027-01-22', 'Férias'], ['Jonas Pacheco', '2026-12-09', '2026-12-11', 'Atestado'],
].map(([n, inicio, fim, tipo]) => ({ funcionario: idDe(n), inicio, fim, tipo }));
const manutencoes = [
  ['ROS002', '2026-12-09', '2026-12-10', 'Preventiva'], ['USN003', '2026-12-14', '2026-12-14', 'Preventiva'],
  ['INJ002', '2026-12-16', '2026-12-17', 'Troca de molde'], ['RET001', '2027-01-12', '2027-01-13', 'Preventiva'],
].map(([maquina, inicio, fim, tipo]) => ({ maquina, inicio, fim, tipo }));

/* ---------- produtos e roteiros ---------- */
// [código, descrição, preço/pç, lote mín, lote máx, peso na carteira, etapas[centro, processo, ritmo pç/h, setup h, refugo]]
const catalogo = [
  ['EIX-1040', 'Eixo de transmissão 40 mm', 38, 600, 1600, 0.65, [['USI', 'Torneamento', 58, 1.0, 0.012], ['FRE', 'Fresa de chaveta', 46, 0.8, 0.008], ['RET', 'Retífica cilíndrica', 40, 1.2, 0.015], ['MON', 'Inspeção final', 120, 0.3, 0.004]]],
  ['BUC-2210', 'Bucha de bronze', 9.5, 1500, 4500, 1.0, [['USI', 'Torneamento', 96, 0.9, 0.01], ['ROS', 'Rosca interna M8', 74, 0.7, 0.018], ['MON', 'Inspeção final', 150, 0.3, 0.004]]],
  ['FLG-3305', 'Flange de aço 6"', 52, 300, 1000, 0.8, [['USI', 'Torneamento', 44, 1.2, 0.012], ['FRE', 'Furação e fresagem', 62, 0.9, 0.01], ['ROS', 'Rosca M10', 52, 0.8, 0.022], ['MON', 'Inspeção final', 100, 0.3, 0.004]]],
  ['PIN-4120', 'Pino guia temperado', 6.8, 2500, 7000, 1.0, [['USI', 'Torneamento', 165, 0.8, 0.008], ['RET', 'Retífica sem centros', 92, 1.0, 0.012], ['MON', 'Inspeção e embalagem', 230, 0.3, 0.003]]],
  ['CAR-5501', 'Carcaça plástica 2 partes', 4.2, 4000, 12000, 1.5, [['INJ', 'Injeção', 215, 2.5, 0.025], ['MON', 'Montagem de carcaça', 82, 0.5, 0.006]]],
  ['TPA-5620', 'Tampa injetada', 1.9, 8000, 22000, 1.5, [['INJ', 'Injeção', 340, 2.0, 0.02], ['MON', 'Inspeção e embalagem', 160, 0.3, 0.004]]],
  ['CON-6010', 'Conector roscado M3', 7.4, 2500, 7000, 0.9, [['USI', 'Torneamento', 88, 0.9, 0.012], ['ROS', 'Rosca M3', 60, 0.7, 0.028], ['MON', 'Inspeção final', 170, 0.3, 0.005]]],
  ['SUP-7003', 'Suporte fresado', 31, 400, 1400, 0.9, [['FRE', 'Fresamento 3 eixos', 34, 1.4, 0.01], ['ROS', 'Rosca M6', 58, 0.7, 0.02], ['MON', 'Inspeção final', 90, 0.3, 0.004]]],
  ['ENG-8100', 'Engrenagem helicoidal', 118, 200, 700, 0.7, [['USI', 'Torneamento', 28, 1.5, 0.014], ['FRE', 'Dentadora', 22, 1.8, 0.012], ['RET', 'Retífica de dentes', 25, 1.6, 0.018], ['MON', 'Inspeção dimensional', 60, 0.5, 0.006]]],
  ['VAL-9002', 'Corpo de válvula', 164, 150, 500, 0.6, [['USI', 'Torneamento', 30, 1.5, 0.015], ['FRE', 'Fresamento de portas', 26, 1.5, 0.012], ['ROS', 'Rosca NPT', 40, 1.0, 0.025], ['RET', 'Retífica de sede', 33, 1.2, 0.015], ['MON', 'Teste e inspeção', 55, 0.6, 0.008]]],
  ['PAR-1180', 'Parafuso especial M5', 2.6, 5000, 14000, 0.8, [['USI', 'Torneamento', 155, 0.8, 0.01], ['ROS', 'Rolagem de rosca', 105, 0.6, 0.02], ['MON', 'Inspeção e embalagem', 320, 0.3, 0.004]]],
  ['ISO-1425', 'Isolador injetado', 2.2, 6000, 18000, 1.4, [['INJ', 'Injeção', 262, 2.2, 0.022], ['MON', 'Inspeção e embalagem', 125, 0.3, 0.004]]],
];
catalogo.forEach((p) => p[6].forEach((e) => { if (e[0] === 'MON') e[2] = Math.round(e[2] * 3.2); }));
const produtos = catalogo.map((p) => ({ codigo: p[0], descricao: p[1], preco: p[2] }));
const roteiros = [];
catalogo.forEach((p) => p[6].forEach((e, i) => roteiros.push({ produto: p[0], seq: i + 1, centro: e[0], processo: e[1], ritmo: e[2], setup: e[3], refugo: e[4] })));

const clientes = [
  ['Autopeças Vale Sul', 'Automotivo', 'A'], ['AgroMáquinas Cerrado', 'Agrícola', 'A'], ['Hidrotec Brasil', 'Hidráulica', 'B'],
  ['Eletro Nova', 'Eletroeletrônico', 'B'], ['Metalúrgica Praça Forte', 'Bens de capital', 'C'], ['Transmissões Ipiranga', 'Automotivo', 'A'],
  ['Plásticos Aurora', 'Embalagens', 'C'], ['Bombas Rio Claro', 'Hidráulica', 'B'],
].map(([nome, segmento, classe], i) => ({ id: 'C' + (i + 1), nome, segmento, classe }));

/* ---------- carteira: pedidos, OPs, oportunidades ---------- */
function diaUtil(d) { while (dow(d) === 0 || dow(d) === 6 || ehFeriado(d)) d = add(d, 1); return d; }
const pesos = catalogo.map((p) => p[5]);
const pedidos = [], ops = [];
const N_OPS = 42;
for (let i = 0; i < N_OPS; i++) {
  const cat = wpick(catalogo, pesos);
  const cli = pick(clientes);
  const qtd = Math.round(between(cat[3], cat[4]) / 50) * 50;
  let entrega;
  if (i === 0) entrega = add(HOJE, -4); else if (i === 1) entrega = add(HOJE, -1);
  else entrega = diaUtil(add(HOJE, 3 + Math.floor(Math.pow(rnd(), 0.9) * 44)));
  const numero = String(48160 + i);
  const emProducao = i < 8;
  const progresso = {};
  if (emProducao) {
    const etapas = cat[6].length;
    const atual = Math.min(etapas, 1 + Math.floor(rnd() * Math.min(etapas, 3)));
    for (let s = 1; s < atual; s++) progresso[s] = qtd;
    progresso[atual] = Math.round(qtd * between(0.15, 0.85) / 10) * 10;
  }
  pedidos.push({ pedido: 'PV-' + (24100 + i), cliente: cli.id, produto: cat[0], qtd, entrega, valor: Math.round(qtd * cat[2]) });
  ops.push({ numero, pedido: 'PV-' + (24100 + i), produto: cat[0], cliente: cli.id, qtd, entrega, prioridade: cli.classe, status: emProducao ? 'em_producao' : 'liberada', progresso });
}
ops.sort((a, b) => a.entrega.localeCompare(b.entrega));
const oportunidades = [
  ['C2', 'FLG-3305', 800, 38, 0.7, 'Fechamento'], ['C1', 'BUC-2210', 3200, 44, 0.6, 'Negociação'], ['C8', 'VAL-9002', 320, 52, 0.4, 'Proposta'],
  ['C4', 'CAR-5501', 9000, 40, 0.8, 'Fechamento'], ['C6', 'ENG-8100', 450, 56, 0.5, 'Negociação'], ['C3', 'SUP-7003', 900, 48, 0.3, 'Proposta'],
].map(([cliente, produto, qtd, dias, probabilidade, estagio], i) => ({
  id: 'OPT-' + (310 + i), cliente, produto, qtd, entrega: diaUtil(add(HOJE, dias)), probabilidade, estagio,
  valor: Math.round(qtd * produtos.find((p) => p.codigo === produto).preco),
}));

/* ---------- histórico de apontamentos e paradas ---------- */
const MOTIVOS = [
  ['Falta de material', 'nao_planejada', 1.3], ['Manutenção corretiva', 'nao_planejada', 1.0], ['Quebra de ferramenta', 'nao_planejada', 0.9],
  ['Aguardando inspeção', 'nao_planejada', 0.8], ['Falta de operador', 'nao_planejada', 0.5], ['Ajuste de processo', 'nao_planejada', 1.1],
  ['Limpeza e 5S', 'planejada', 0.5],
];
const apontamentos = [], paradas = [];
const inicioHist = add(HOJE, -140);
const roteiroPorCentro = {};
roteiros.forEach((r) => (roteiroPorCentro[r.centro] = roteiroPorCentro[r.centro] || []).push(r));
const opsPorCentro = {};
equipe.forEach((f) => (opsPorCentro[f.centro + f.turno] = opsPorCentro[f.centro + f.turno] || []).push(f));
const fatorSemana = {};
centros.forEach((c) => (fatorSemana[c.id] = Array.from({ length: 22 }, () => Math.min(1.08, Math.max(0.78, 1 + 0.07 * randn())))));
let seqOp = 0;
const opAtual = {};
for (let d = inicioHist; d < HOJE; d = add(d, 1)) {
  if (dow(d) === 0 || dow(d) === 6 || ehFeriado(d)) continue;
  const semanas = Math.floor((parse(d) - parse(inicioHist)) / 864e5 / 7); // 0..19
  for (const m of maquinas) {
    const centro = centros.find((c) => c.id === m.centro);
    for (const t of centro.turnos) {
      if (rnd() < 0.04) continue; // máquina parada o dia inteiro (sem apontamento)
      const T = horasTurno(t, d);
      const njobs = rnd() < 0.7 ? 1 : 2;
      for (let j = 0; j < njobs; j++) {
        const passo = pick(roteiroPorCentro[m.centro]);
        const chave = passo.produto + m.centro;
        if (!opAtual[chave] || rnd() < 0.25) opAtual[chave] = 46000 + ++seqOp;
        const Tj = T / njobs;
        const setup = rnd() < 0.5 ? Math.min(passo.setup, Tj * 0.4) : 0;
        const outras = Math.max(0, Tj * m._parada * Math.exp(0.35 * randn() - 0.06) * (1 + semanas * 0.004));
        const S = Math.min(Tj * 0.7, setup + outras);
        const W = Tj - S;
        const perf = Math.min(1.02, Math.max(0.55, (m._perf + 0.04 * randn() - (passo.setup > 1.4 ? 0.03 : 0)) * fatorSemana[m.centro][semanas]));
        const total = Math.round(W * passo.ritmo * perf);
        const refPct = Math.min(0.12, passo.refugo * Math.exp(0.4 * randn()) * (m.centro === 'ROS' ? 1.15 : 1));
        const refugo = Math.round(total * refPct);
        apontamentos.push([d, m.id, m.centro, t, pick(opsPorCentro[m.centro + t]).id, String(opAtual[chave]), passo.produto, passo.seq, total, refugo, r2(Tj), r2(S), r2(perf)]);
        if (setup > 0) paradas.push([d, m.id, m.centro, 'Setup / troca de ferramenta', 'setup', r2(setup)]);
        let resto = outras;
        const n = 1 + Math.floor(rnd() * 3);
        for (let k = 0; k < n && resto > 0.02; k++) {
          const mot = wpick(MOTIVOS, MOTIVOS.map((x) => x[2]));
          const h = k === n - 1 ? resto : resto * between(0.3, 0.7);
          resto -= h;
          const horas = r2(Math.min(h, S - setup));
          if (horas > 0.01) paradas.push([d, m.id, m.centro, mot[0], mot[1], horas]);
        }
      }
    }
  }
}

/* ---------- entregas passadas (pontualidade) ---------- */
const entregas = [];
const causas = ['ROS', 'ROS', 'ROS', 'MON', 'MON', 'USI', 'FRE', 'RET', 'INJ'];
for (let i = 0; i < 110; i++) {
  const cat = wpick(catalogo, pesos);
  const prometida = diaUtil(add(HOJE, -Math.floor(between(3, 125))));
  const idade = (parse(HOJE) - parse(prometida)) / 864e5; // dias atrás
  const pAtraso = 0.14 + 0.18 * (1 - idade / 125) + (cat[6].some((e) => e[0] === 'ROS') ? 0.08 : 0);
  const atrasou = rnd() < pAtraso;
  const delta = atrasou ? Math.round(between(1, 9)) : -Math.round(between(0, 3));
  entregas.push([String(46000 + i * 3), pick(clientes).id, cat[0], Math.round(between(cat[3], cat[4]) / 50) * 50, prometida, add(prometida, delta), atrasou ? pick(causas) : '']);
}

/* ---------- montagem do banco ---------- */
const tabela = (cols, rows) => ({ cols, rows });
const db = {
  meta: {
    empresa: 'Metalúrgica Demo Ltda',
    fonte: 'ERP/CRM simulado (dados fictícios)',
    dataBase: HOJE,
    geradoEm: HOJE + 'T07:30:00',
    aviso: 'Todos os dados são fictícios e servem apenas para demonstração.',
  },
  parametros: { horasSabado: 6, multHoraExtra: 1.5, maxParalelo: 2, esperaDias: 0, janelaHistoricoDias: 84, horizonteDias: 140, monteCarlo: 200 },
  metas: { otd: 0.95, oee: 0.75, refugoMax: 0.02, utilizacaoMax: 0.9 },
  turnos,
  centros,
  maquinas: maquinas.map(({ _perf, _parada, ...m }) => m),
  funcionarios: equipe,
  ausencias,
  manutencoes,
  feriados,
  clientes,
  produtos,
  roteiros,
  pedidos,
  ops,
  oportunidades,
  apontamentos: tabela(['data', 'maquina', 'centro', 'turno', 'operador', 'op', 'produto', 'seq', 'qtd', 'refugo', 'hTotal', 'hParada', 'perf'], apontamentos),
  paradas: tabela(['data', 'maquina', 'centro', 'motivo', 'tipo', 'horas'], paradas),
  entregas: tabela(['op', 'cliente', 'produto', 'qtd', 'prometida', 'real', 'causa'], entregas),
};

const aqui = path.dirname(fileURLToPath(import.meta.url));
const saida = path.join(aqui, '..', 'data', 'erp-db.js');
fs.writeFileSync(saida, '/* Gerado por tools/gerar-dados.mjs — dados fictícios. Não edite à mão. */\nglobalThis.ERP_DB = ' + JSON.stringify(db) + ';\n');
console.log(`erp-db.js gerado: ${ops.length} OPs, ${apontamentos.length} apontamentos, ${paradas.length} paradas, ${entregas.length} entregas (${(fs.statSync(saida).size / 1024).toFixed(0)} KB)`);
