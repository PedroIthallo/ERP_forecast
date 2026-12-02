/*
 * Análise do histórico de chão de fábrica (apontamentos, paradas e entregas).
 * Produz os parâmetros reais que o motor de capacidade usa no lugar dos tempos padrão do ERP:
 * ritmo líquido por produto/centro, refugo, disponibilidade, performance e variabilidade semanal.
 */
(function () {
  'use strict';
  const OPF = (globalThis.OPF = globalThis.OPF || {});
  const U = OPF.util;

  function blank() {
    return { n: 0, T: 0, S: 0, W: 0, qtd: 0, ref: 0, perfW: 0, setup: 0 };
  }
  function feed(a, r) {
    const W = Math.max(0, r.hTotal - r.hParada);
    a.n++;
    a.T += r.hTotal;
    a.S += r.hParada;
    a.W += W;
    a.qtd += r.qtd;
    a.ref += r.refugo;
    a.perfW += r.perf * W;
  }
  function finish(a) {
    const avail = a.T ? a.W / a.T : 0;
    const perf = a.W ? a.perfW / a.W : 0;
    const qual = a.qtd ? 1 - a.ref / a.qtd : 1;
    return {
      n: a.n, T: a.T, S: a.S, W: a.W, qtd: a.qtd, refugo: a.ref,
      avail, perf, qual, oee: avail * perf * qual,
      availCap: a.T ? 1 - Math.max(0, a.S - a.setup) / a.T : 0, // setup é modelado à parte, em cada operação
      setup: a.setup,
      rate: a.W ? a.qtd / a.W : 0,
      scrap: a.qtd ? a.ref / a.qtd : 0,
    };
  }

  function analyze(db) {
    const base = db.meta.dataBase;
    const janela = db.parametros.janelaHistoricoDias;
    const desde = U.add(base, -janela);
    const recJanela = db.apontamentos.filter((r) => r.data >= desde);

    const C = {}, M = {}, PC = {}, G = blank();
    db.centros.forEach((c) => (C[c.id] = blank()));
    db.maquinas.forEach((m) => (M[m.id] = blank()));
    for (const r of recJanela) {
      feed(C[r.centro], r);
      if (M[r.maquina]) feed(M[r.maquina], r);
      feed(G, r);
      const k = r.produto + '|' + r.centro;
      feed((PC[k] = PC[k] || blank()), r);
    }
    for (const p of db.paradas) {
      if (p.data < desde || p.tipo !== 'setup') continue;
      if (C[p.centro]) C[p.centro].setup += p.horas;
      if (M[p.maquina]) M[p.maquina].setup += p.horas;
      G.setup += p.horas;
    }

    const centers = {}, machines = {}, pc = {};
    for (const k in C) centers[k] = finish(C[k]);
    for (const k in M) machines[k] = finish(M[k]);
    for (const k in PC) pc[k] = finish(PC[k]);
    const global = finish(G);

    // Série semanal (todo o histórico) — global e por centro
    const wk = {};
    for (const r of db.apontamentos) {
      const w = U.monday(r.data);
      const o = (wk[w] = wk[w] || { g: blank(), c: {} });
      feed(o.g, r);
      feed((o.c[r.centro] = o.c[r.centro] || blank()), r);
    }
    const semanas = Object.keys(wk).sort();
    const weekly = semanas.map((w) => {
      const f = finish(wk[w].g);
      return { semana: w, oee: f.oee, refugo: f.scrap, avail: f.avail, perf: f.perf };
    });
    const ultimas = semanas.slice(-13, -1); // descarta a semana corrente (incompleta)
    const cv = {};
    for (const c of db.centros) {
      const ys = ultimas.map((w) => {
        const a = wk[w].c[c.id];
        return a && a.T ? a.perfW / a.T : null;
      }).filter((x) => x != null);
      const m = U.mean(ys);
      cv[c.id] = U.clamp(m ? U.std(ys) / m : 0.08, 0.04, 0.2);
    }

    // Pareto de paradas
    const par = {};
    for (const p of db.paradas) {
      if (p.data < desde) continue;
      const o = (par[p.motivo] = par[p.motivo] || { motivo: p.motivo, tipo: p.tipo, horas: 0 });
      o.horas += p.horas;
    }
    const pareto = Object.values(par).sort((a, b) => b.horas - a.horas);

    // Ritmo real × padrão do ERP
    const ritmos = db.roteiros.map((r) => {
      const h = pc[r.produto + '|' + r.centro];
      return { produto: r.produto, centro: r.centro, processo: r.processo, seq: r.seq, padrao: r.ritmo, real: h && h.n >= 3 ? h.rate : null, n: h ? h.n : 0, refugoPadrao: r.refugo, refugoReal: h && h.n >= 3 ? h.scrap : null };
    });

    // Pontualidade das entregas
    const ent = db.entregas.map((e) => ({ ...e, atraso: Math.max(0, U.diff(e.prometida, e.real)) }));
    const otdSem = {};
    for (const e of ent) {
      const w = U.monday(e.prometida);
      const o = (otdSem[w] = otdSem[w] || { w, ok: 0, n: 0 });
      o.n++;
      if (e.atraso === 0) o.ok++;
    }
    const otdSerie = Object.values(otdSem).sort((a, b) => a.w.localeCompare(b.w));
    const atrasadas = ent.filter((e) => e.atraso > 0);
    const causas = {};
    atrasadas.forEach((e) => e.causa && (causas[e.causa] = (causas[e.causa] || 0) + 1));
    const otd = {
      taxa: ent.length ? 1 - atrasadas.length / ent.length : 1,
      n: ent.length,
      atrasoMedio: atrasadas.length ? U.mean(atrasadas.map((e) => e.atraso)) : 0,
      serie: otdSerie,
      causas: Object.entries(causas).sort((a, b) => b[1] - a[1]),
    };

    /** Ritmo líquido (pç/h trabalhada), refugo e origem do número para produto × centro. */
    function rate(prod, centro) {
      const h = pc[prod + '|' + centro];
      const std = (db.rotByProd[prod] || []).find((x) => x.centro === centro);
      if (h && h.n >= 3 && h.rate > 0) return { rate: h.rate, scrap: h.scrap, n: h.n, fonte: 'historico' };
      const perf = centers[centro] && centers[centro].perf ? centers[centro].perf : 0.88;
      return { rate: (std ? std.ritmo : 60) * perf, scrap: std ? std.refugo : 0.02, n: h ? h.n : 0, fonte: 'padrao' };
    }

    return { desde, janela, centers, machines, pc, global, weekly, cv, pareto, ritmos, otd, rate };
  }

  OPF.history = { analyze };
})();
