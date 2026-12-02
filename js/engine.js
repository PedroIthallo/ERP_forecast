/*
 * Motor de planejamento de capacidade finita (PCP).
 *
 * 1. Capacidade por centro × dia: máquinas ativas (menos manutenções) limitadas pela mão de obra
 *    presente (menos férias/atestados, com empréstimo de polivalentes), × horas do turno × disponibilidade real.
 * 2. Carga por OP: peças restantes ÷ (1 − refugo real) ÷ ritmo líquido real + setup.
 * 3. Sequenciamento: regra de despacho (prazo, prioridade do cliente ou folga) consumindo a capacidade dia a dia.
 * 4. Monte Carlo: repete o plano variando a produtividade semanal de cada centro (variabilidade medida no histórico)
 *    para estimar a chance de cada OP sair no prazo.
 * 5. Sugestão: busca gulosa do menor conjunto de sábados/horas extras/reforços que entrega tudo no prazo.
 */
(function () {
  'use strict';
  const OPF = (globalThis.OPF = globalThis.OPF || {});
  const U = OPF.util;

  function defaultConfig(db) {
    const p = db.parametros;
    const c = {
      incluirOportunidades: false, probMin: 0.5, ausencias: true, manutencao: true, regra: 'prazo',
      horasSabado: p.horasSabado, multHoraExtra: p.multHoraExtra, maxParalelo: p.maxParalelo, esperaDias: p.esperaDias,
      ganhoEficiencia: 0, reducaoRefugo: 0, centros: {},
    };
    db.centros.forEach((x) => (c.centros[x.id] = { sabado: false, horaExtra: 0, operadoresExtra: 0 }));
    return c;
  }

  function buildDays(db) {
    const base = db.meta.dataBase, H = db.parametros.horizonteDias;
    const hol = new Map(db.feriados.map((f) => [f.data, f.nome]));
    const m0 = U.monday(base);
    const days = [];
    for (let i = 0; i < H; i++) {
      const d = U.add(base, i);
      days.push({ i, iso: d, dow: U.dow(d), week: Math.floor(U.diff(m0, d) / 7), feriado: hol.get(d) || null });
    }
    return days;
  }

  /* ---------- capacidade ---------- */
  function buildCapacity(db, hist, cfg, days) {
    const cap = {};
    db.centros.forEach((c) => (cap[c.id] = new Array(days.length)));
    const aus = {};
    if (cfg.ausencias) db.ausencias.forEach((a) => (aus[a.funcionario] = aus[a.funcionario] || []).push(a));
    const manut = cfg.manutencao ? db.manutencoes : [];
    const salMed = {};
    db.centros.forEach((c) => (salMed[c.id] = U.mean(db.funcionarios.filter((f) => f.centro === c.id).map((f) => f.salarioHora)) || 20));
    const turnoIds = db.turnos.map((t) => t.id);

    for (const d of days) {
      const out = {};
      db.centros.forEach((c) => (out[c.id] = { h: 0, M: 0, active: 0, need: 0, have: 0, lost: 0, extraH: 0, cost: 0, perM: 0 }));
      const maqAtiva = {};
      db.centros.forEach((c) => {
        maqAtiva[c.id] = db.maquinas.filter((m) => m.centro === c.id && m.status === 'ativa' && !manut.some((x) => x.maquina === m.id && d.iso >= x.inicio && d.iso <= x.fim)).length;
      });
      for (const t of turnoIds) {
        const turno = db.turnoById[t];
        const horas = {}, extra = {};
        db.centros.forEach((c) => {
          if (!c.turnos.includes(t) || d.feriado) { horas[c.id] = 0; extra[c.id] = 0; return; }
          const base = turno.horasDia[d.dow] || 0;
          const cc = cfg.centros[c.id] || {};
          if (d.dow === 6) { horas[c.id] = cc.sabado ? cfg.horasSabado : 0; extra[c.id] = horas[c.id]; }
          else if (d.dow === 0) { horas[c.id] = 0; extra[c.id] = 0; }
          else { horas[c.id] = base > 0 ? base + (cc.horaExtra || 0) : 0; extra[c.id] = base > 0 ? cc.horaExtra || 0 : 0; }
        });
        const presentes = {}, have = {}, need = {};
        db.centros.forEach((c) => {
          presentes[c.id] = db.funcionarios.filter((f) => f.centro === c.id && f.turno === t && !(aus[f.id] || []).some((a) => d.iso >= a.inicio && d.iso <= a.fim));
          need[c.id] = horas[c.id] > 0 ? maqAtiva[c.id] * c.opsPorMaquina : 0;
          have[c.id] = horas[c.id] > 0 ? presentes[c.id].length + ((cfg.centros[c.id] || {}).operadoresExtra || 0) : 0;
        });
        // polivalentes excedentes cobrem centros com falta
        const sobra = {};
        db.centros.forEach((c) => (sobra[c.id] = horas[c.id] > 0 ? presentes[c.id].slice(need[c.id]) : []));
        db.centros.forEach((c) => {
          let falta = need[c.id] - have[c.id];
          if (falta <= 0) return;
          for (const o of db.centros) {
            if (o.id === c.id || falta <= 0) continue;
            const aptos = sobra[o.id].filter((f) => f.habilidades.includes(c.id));
            const n = Math.min(falta, aptos.length);
            for (let k = 0; k < n; k++) sobra[o.id].splice(sobra[o.id].indexOf(aptos[k]), 1);
            have[c.id] += n;
            falta -= n;
          }
        });
        for (const c of db.centros) {
          if (horas[c.id] <= 0) continue;
          const o = out[c.id];
          const A = hist.centers[c.id].availCap || 0.85;
          const M = Math.min(maqAtiva[c.id], Math.floor(have[c.id] / c.opsPorMaquina));
          const f = A * (1 + cfg.ganhoEficiencia);
          o.h += M * horas[c.id] * f;
          o.lost += (maqAtiva[c.id] - M) * horas[c.id] * f;
          o.extraH += M * extra[c.id];
          o.cost += M * c.opsPorMaquina * extra[c.id] * salMed[c.id] * cfg.multHoraExtra;
          o.M += M;
          o.active += maqAtiva[c.id];
          o.need += need[c.id];
          o.have += Math.min(have[c.id], need[c.id]);
          o.perM += M * horas[c.id] * f; // horas-máquina ponderadas
        }
      }
      for (const c of db.centros) {
        const o = out[c.id];
        o.perM = o.M > 0 ? o.h / o.M : 0; // horas produtivas por máquina no dia
        cap[c.id][d.i] = o;
      }
    }
    return cap;
  }

  /* ---------- ordens ---------- */
  function buildOps(db, hist, cfg, sim, days) {
    const base = db.meta.dataBase;
    const list = [];
    const add = (o, tipo) => {
      const rot = db.rotByProd[o.produto] || [];
      const prod = db.produtoByCod[o.produto] || { descricao: o.produto, preco: 0 };
      const cli = db.clienteById[o.cliente] || { nome: '—', classe: 'B' };
      const steps = rot.map((s) => {
        const r = hist.rate(o.produto, s.centro);
        const done = Math.min(o.qtd, (o.progresso && o.progresso[s.seq]) || 0);
        const remGood = Math.max(0, o.qtd - done);
        const scrap = r.scrap * (1 - cfg.reducaoRefugo);
        const setup = done > 0 ? 0 : s.setup;
        const hours = remGood > 0 ? setup + remGood / (1 - scrap) / r.rate : 0;
        return { seq: s.seq, centro: s.centro, processo: s.processo, hours, remGood, done, rate: r.rate, scrap, n: r.n, fonte: r.fonte, ritmoPadrao: s.ritmo };
      });
      const totalHours = U.sum(steps, (s) => s.hours);
      list.push({
        id: o.numero || o.id, tipo, cliente: o.cliente, clienteNome: cli.nome, classe: cli.classe, produto: o.produto, descricao: prod.descricao,
        qtd: o.qtd, due: o.entrega, dueIdx: U.diff(base, o.entrega), valor: Math.round(o.qtd * prod.preco), status: o.status || 'planejada',
        pedido: o.pedido || null, prob: o.probabilidade || null, steps, totalHours, ultima: !!o.ultima,
      });
    };
    db.ops.forEach((o) => add(o, 'firme'));
    if (cfg.incluirOportunidades) db.oportunidades.filter((o) => o.probabilidade >= cfg.probMin).forEach((o) => add({ ...o, numero: o.id, prioridade: 'B', status: 'prevista' }, 'previsto'));
    (sim || []).forEach((o) => add(o, 'simulada'));
    return list;
  }

  function sortOps(ops, rule) {
    const cls = { A: 0, B: 1, C: 2 };
    const key = {
      prazo: (o) => [o.dueIdx, cls[o.classe]],
      prioridade: (o) => [cls[o.classe], o.dueIdx],
      folga: (o) => [o.dueIdx - Math.ceil(o.totalHours / 12), o.dueIdx],
    }[rule] || ((o) => [o.dueIdx, 0]);
    return ops.slice().sort((a, b) => {
      if (a.ultima !== b.ultima) return a.ultima ? 1 : -1;
      const ka = key(a), kb = key(b);
      return ka[0] - kb[0] || ka[1] - kb[1] || String(a.id).localeCompare(String(b.id));
    });
  }

  /* ---------- sequenciamento ---------- */
  function schedule(ctx, noise) {
    const { days, cap, cfg } = ctx;
    const H = days.length;
    const rem = {};
    for (const c of ctx.db.centros) {
      rem[c.id] = Float64Array.from(cap[c.id], (x, d) => x.h * (noise ? noise(c.id, days[d].week) : 1));
    }
    const load = {};
    ctx.db.centros.forEach((c) => (load[c.id] = Array.from({ length: H }, () => [])));
    const out = [];
    for (const op of ctx.order) {
      let ready = 0, first = null, last = 0, lateHours = 0;
      const lateByCenter = {};
      const steps = [];
      for (const st of op.steps) {
        if (st.hours <= 1e-9) continue;
        let t = ready, left = st.hours, start = null, fin = null;
        while (left > 1e-7 && t < H) {
          const day = cap[st.centro][t];
          const f = noise ? noise(st.centro, days[t].week) : 1;
          const lim = cfg.maxParalelo * day.perM * f;
          const take = Math.min(rem[st.centro][t], lim, left);
          if (take > 1e-6) {
            rem[st.centro][t] -= take;
            left -= take;
            load[st.centro][t].push([op.id, take]);
            if (start === null) start = t;
            fin = t;
            if (t > op.dueIdx) {
              lateHours += take;
              lateByCenter[st.centro] = (lateByCenter[st.centro] || 0) + take;
            }
          }
          t++;
        }
        const overflow = left > 1e-6;
        if (overflow) {
          fin = H + Math.ceil(left / 8);
          start = start === null ? H : start;
          lateHours += left;
          lateByCenter[st.centro] = (lateByCenter[st.centro] || 0) + left;
        }
        steps.push({ ...st, ready, start, finish: fin, wait: start - ready, overflow });
        if (first === null) first = start;
        last = Math.max(last, fin);
        ready = fin + cfg.esperaDias;
      }
      out.push({ op, start: first === null ? 0 : first, finish: steps.length ? last : 0, steps, lateHours, lateByCenter });
    }
    return { rows: out, load, rem };
  }

  function prepare(db, hist, cfg, sim) {
    const days = buildDays(db);
    const cap = buildCapacity(db, hist, cfg, days);
    const ops = buildOps(db, hist, cfg, sim, days);
    return { db, hist, cfg, days, cap, ops, order: sortOps(ops, cfg.regra) };
  }

  function bottleneckOf(steps) {
    let best = null, score = -1;
    for (const s of steps) {
      const v = s.finish - s.ready + 0.01 * s.hours;
      if (v > score) { score = v; best = s.centro; }
    }
    return best;
  }

  function normalCdfRuns(arr, x) {
    let k = 0;
    for (const v of arr) if (v <= x) k++;
    return k / arr.length;
  }

  /* ---------- simulação completa ---------- */
  function simulate(db, hist, cfg, sim, opts) {
    opts = opts || {};
    const runs = opts.runs === undefined ? db.parametros.monteCarlo : opts.runs;
    const ctx = prepare(db, hist, cfg, sim);
    const det = schedule(ctx, null);
    const H = ctx.days.length;
    const nWeeks = Math.ceil(H / 7) + 1;

    // Monte Carlo
    const samples = {};
    ctx.ops.forEach((o) => (samples[o.id] = []));
    for (let r = 0; r < runs; r++) {
      const rng = U.mulberry32(9000 + r * 7919);
      const fac = {};
      for (const c of db.centros) {
        fac[c.id] = Array.from({ length: nWeeks }, () => U.clamp(1 + hist.cv[c.id] * U.randn(rng), 0.55, 1.3));
      }
      const res = schedule(ctx, (c, w) => fac[c][w]);
      res.rows.forEach((x) => samples[x.op.id].push(x.finish));
    }

    const ops = det.rows.map((x) => {
      const o = x.op;
      const s = samples[o.id].slice().sort((a, b) => a - b);
      const p = runs ? normalCdfRuns(s, o.dueIdx) : x.finish <= o.dueIdx ? 1 : 0;
      const q = (f) => (s.length ? s[Math.min(s.length - 1, Math.floor(f * s.length))] : x.finish);
      const situacao = p >= 0.85 ? 'ok' : p >= 0.5 ? 'risco' : 'atraso';
      return {
        ...o, start: x.start, finish: x.finish, finishDate: x.finish < H ? ctx.days[x.finish].iso : null, steps: x.steps,
        slack: o.dueIdx - x.finish, vencida: o.dueIdx < 0, lateHours: x.lateHours, lateByCenter: x.lateByCenter, pOnTime: p, p50: q(0.5), p85: q(0.85),
        gargalo: bottleneckOf(x.steps), situacao, detAtrasa: x.finish > o.dueIdx,
      };
    });
    ops.sort((a, b) => a.dueIdx - b.dueIdx || String(a.id).localeCompare(String(b.id)));

    const firmes = ops.filter((o) => o.tipo !== 'previsto');
    const emRisco = (o) => o.situacao !== 'ok';
    const lastFinish = Math.min(H - 1, Math.max(0, ...ops.map((o) => o.finish)));

    // Capacidade e carga por centro × semana
    const dueOf = new Map(ctx.ops.map((o) => [o.id, o.dueIdx]));
    const centros = db.centros.map((c) => {
      const semanas = Array.from({ length: nWeeks }, () => ({ cap: 0, load: 0, late: 0, M: 0, active: 0, dias: 0, lost: 0 }));
      let cost = 0, extra = 0, lateH = 0;
      for (const d of ctx.days) {
        const k = ctx.cap[c.id][d.i];
        const w = semanas[d.week];
        w.cap += k.h;
        w.lost += k.lost;
        if (k.h > 0) { w.M += k.M; w.active += k.active; w.dias++; }
        for (const [id, h] of det.load[c.id][d.i]) { w.load += h; if (d.i > dueOf.get(id)) w.late += h; }
        if (d.i <= lastFinish) { cost += k.cost; extra += k.extraH; }
      }
      for (const o of ops) lateH += o.lateByCenter[c.id] || 0;
      const demand = U.sum(ops, (o) => U.sum(o.steps.filter((s) => s.centro === c.id), (s) => s.hours));
      return { id: c.id, nome: c.nome, semanas, cost, extraH: extra, lateH, demand };
    });

    // Compromisso × plano (peças acumuladas por semana)
    const comp = Array.from({ length: nWeeks }, () => ({ comprometido: 0, planejado: 0, ops: 0, opsOk: 0 }));
    for (const o of firmes) {
      const wc = Math.max(0, Math.floor((o.dueIdx + ctx.days[0].dow - 1 + 7) / 7));
      const wd = Math.min(nWeeks - 1, Math.max(0, ctx.days[Math.min(o.dueIdx < 0 ? 0 : o.dueIdx, H - 1)].week));
      const wp = Math.min(nWeeks - 1, ctx.days[Math.min(o.finish, H - 1)].week);
      void wc;
      comp[wd].comprometido += o.qtd;
      comp[wd].ops++;
      comp[wp].planejado += o.qtd;
      if (o.finish <= o.dueIdx) comp[wd].opsOk++;
    }

    // Cobertura de mão de obra nos próximos 20 dias úteis
    let M = 0, N = 0, dias = 0;
    const cobertura = {};
    db.centros.forEach((c) => (cobertura[c.id] = { M: 0, need: 0 }));
    for (const d of ctx.days) {
      if (dias >= 20) break;
      let teve = false;
      for (const c of db.centros) {
        const k = ctx.cap[c.id][d.i];
        if (k.need > 0) { cobertura[c.id].M += k.M; cobertura[c.id].need += k.active; M += k.M; N += k.active; teve = true; }
      }
      if (teve) dias++;
    }

    const totalCost = U.sum(centros, (c) => c.cost);
    const resumo = {
      n: firmes.length,
      noPrazo: firmes.filter((o) => o.situacao === 'ok').length,
      emRisco: firmes.filter((o) => o.situacao === 'risco').length,
      atrasam: firmes.filter((o) => o.situacao === 'atraso').length,
      otdEsperado: firmes.length ? U.mean(firmes.map((o) => o.pOnTime)) : 1,
      otdDet: firmes.length ? firmes.filter((o) => !o.detAtrasa).length / firmes.length : 1,
      valorEmRisco: U.sum(firmes.filter(emRisco), (o) => o.valor),
      valorAtrasa: U.sum(firmes.filter((o) => o.situacao === 'atraso'), (o) => o.valor),
      horasFaltam: U.sum(centros, (c) => c.lateH),
      custoExtra: totalCost,
      horasExtra: U.sum(centros, (c) => c.extraH),
      cobertura: N ? M / N : 1,
      coberturaPorCentro: Object.fromEntries(Object.entries(cobertura).map(([k, v]) => [k, v.need ? v.M / v.need : 1])),
      ultimoDia: lastFinish,
      utilizacao4: (() => {
        let c = 0, l = 0;
        centros.forEach((x) => x.semanas.slice(0, 4).forEach((w) => { c += w.cap; l += w.load; }));
        return c ? l / c : 0;
      })(),
    };
    return { ctx, det, ops, centros, comp, resumo, samples, runs, days: ctx.days };
  }

  /* ---------- sugestão de plano mínimo ---------- */
  function quick(db, hist, cfg, sim) {
    const r = simulate(db, hist, cfg, sim, { runs: 0 });
    // OPs já vencidas não entram na meta da sugestão: nenhum recurso as entrega "no prazo".
    return { late: r.ops.filter((o) => o.detAtrasa && o.dueIdx >= 0).length, lateH: r.resumo.horasFaltam, cost: r.resumo.custoExtra, r };
  }

  function suggest(db, hist, cfg, sim, max) {
    max = max || 12;
    let cur = U.clone(cfg);
    let state = quick(db, hist, cur, sim);
    const start = state;
    const steps = [];
    for (let it = 0; it < max && state.late > 0; it++) {
      let best = null;
      for (const c of db.centros) {
        const cc = cur.centros[c.id];
        const cands = [];
        if (!cc.sabado) cands.push({ label: 'Trabalhar aos sábados em ' + c.nome, apply: (x) => (x.centros[c.id].sabado = true) });
        if (cc.horaExtra < 2) cands.push({ label: '+1 h de hora extra por dia em ' + c.nome, apply: (x) => (x.centros[c.id].horaExtra += 1) });
        if (cc.operadoresExtra < 2) cands.push({ label: '+1 operador em ' + c.nome, apply: (x) => (x.centros[c.id].operadoresExtra += 1) });
        for (const k of cands) {
          const t = U.clone(cur);
          k.apply(t);
          const s = quick(db, hist, t, sim);
          const gain = (state.lateH - s.lateH) + (state.late - s.late) * 8;
          if (gain <= 0.01 || (state.late - s.late <= 0 && state.lateH - s.lateH < 8)) continue;
          const dc = Math.max(1, s.cost - state.cost + 1);
          const score = gain / Math.sqrt(dc);
          if (!best || score > best.score) best = { ...k, cfg: t, s, score, centro: c.id };
        }
      }
      if (!best) break;
      steps.push({ centro: best.centro, label: best.label, aplicaEm: best.cfg, antesAtrasa: state.late, depoisAtrasa: best.s.late, custo: best.s.cost - state.cost });
      cur = best.cfg;
      state = best.s;
    }
    return { steps, cfg: cur, resolve: state.late === 0, antes: { late: start.late, lateH: start.lateH, cost: start.cost }, depois: { late: state.late, lateH: state.lateH, cost: state.cost } };
  }

  /* ---------- prometer data para uma OP nova ---------- */
  function promise(db, hist, cfg, sim, nova) {
    const semNova = simulate(db, hist, cfg, sim, { runs: 0 });
    const comoUltima = simulate(db, hist, cfg, (sim || []).concat([{ ...nova, id: 'NOVA', numero: 'NOVA', ultima: true }]), { runs: 0 });
    const mais = comoUltima.ops.find((o) => o.id === 'NOVA');
    const normal = simulate(db, hist, cfg, (sim || []).concat([{ ...nova, id: 'NOVA', numero: 'NOVA' }]), { runs: 80 });
    const n = normal.ops.find((o) => o.id === 'NOVA');
    const atrasaAntes = semNova.ops.filter((o) => o.detAtrasa).length;
    const atrasaDepois = normal.ops.filter((o) => o.detAtrasa && o.id !== 'NOVA').length;
    return { maisCedo: mais.finishDate, maisCedoIdx: mais.finish, comPrazo: n, empurra: Math.max(0, atrasaDepois - atrasaAntes), horas: mais.totalHours };
  }

  OPF.engine = { defaultConfig, buildDays, buildCapacity, buildOps, prepare, schedule, simulate, suggest, promise };
})();
