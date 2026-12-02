/* Telas: cada função recebe o estado S e devolve HTML. Os eventos ficam em app.js (delegação). */
(function () {
  'use strict';
  const OPF = (globalThis.OPF = globalThis.OPF || {});
  const U = OPF.util, C = OPF.charts;
  const V = (OPF.views = {});

  const SIT = { ok: 'No prazo', risco: 'Em risco', atraso: 'Atrasa' };
  const lamp = (s) => `<span class="lamp ${s}" aria-hidden="true"></span>`;
  const sitTxt = (o) => (o.vencida ? 'Vencida' : SIT[o.situacao]);
  const sitChip = (o) => `<span class="sit ${o.situacao}">${lamp(o.situacao)}${sitTxt(o)}</span>`;
  const tipoTag = (o) => (o.tipo === 'previsto' ? '<span class="tag">previsto</span>' : o.tipo === 'simulada' ? '<span class="tag">simulada</span>' : '');
  const cn = (S, id) => (S.db.centroById[id] ? S.db.centroById[id].nome : id);
  const sectionHead = (t, p, extra) => `<div class="sec-h"><h2>${t}</h2>${p ? `<p>${p}</p>` : ''}${extra || ''}</div>`;
  const finishTxt = (S, o) => (o.finishDate ? U.dmy(o.finishDate) : 'depois de ' + U.dmy(S.res.days[S.res.days.length - 1].iso));
  const slackTxt = (o) => (o.slack >= 0 ? `+${o.slack} d` : `${o.slack} d`);
  const range = (a, b) => (a === b ? U.dm(a) : a.slice(8, 10) + '–' + U.dm(b));

  /* ---------- tabela de ordens ---------- */
  function opsTable(S, list, o) {
    o = o || {};
    if (!list.length) return '<div class="empty">Nenhuma ordem nesta seleção.</div>';
    return `<div class="tw"><table><thead><tr><th>Situação</th><th>OP</th><th>Produto</th><th>Cliente</th>${o.slim ? '' : '<th class="num">Peças</th>'}<th>Entrega</th><th>Termina em</th><th class="num">Folga</th><th class="num">Chance</th><th>Gargalo</th>${o.slim ? '' : '<th class="num">Valor</th>'}</tr></thead><tbody>${list
      .map(
        (x) => `<tr data-op="${U.esc(x.id)}" tabindex="0"><td>${sitChip(x)}</td><td><b>${U.esc(x.id)}</b>${tipoTag(x)}</td><td>${U.esc(x.descricao)}<small>${U.esc(x.produto)}</small></td><td>${U.esc(x.clienteNome)}</td>${
          o.slim ? '' : `<td class="num">${U.num(x.qtd)}</td>`
        }<td>${U.dm(x.due)}</td><td>${x.finishDate ? U.dm(x.finishDate) : '—'}</td><td class="num">${slackTxt(x)}</td><td class="num">${U.pct(x.pOnTime)}</td><td>${x.gargalo ? U.esc(cn(S, x.gargalo)) : '—'}</td>${
          o.slim ? '' : `<td class="num">${U.brl(x.valor)}</td>`
        }</tr>`
      )
      .join('')}</tbody></table></div>`;
  }

  /* ---------- visão geral ---------- */
  function indicadores(S) {
    const m = S.db.metas, r = S.res.resumo, h = S.hist;
    const st = (ok, risco) => (ok ? 'ok' : risco ? 'risco' : 'atraso');
    const rows = [
      { n: 'Entregas no prazo (previsão)', v: U.pct(r.otdEsperado), m: 'meta ' + U.pct(m.otd), s: st(r.otdEsperado >= m.otd, r.otdEsperado >= m.otd - 0.1), sp: C.sparkline(h.otd.serie.slice(-12).map((x) => (x.n ? x.ok / x.n : null)), { meta: m.otd, label: 'Pontualidade semanal' }), d: `Últimos 4 meses: ${U.pct(h.otd.taxa)}` },
      { n: 'OEE (últimas 12 semanas)', v: U.pct(h.global.oee, 1), m: 'meta ' + U.pct(m.oee), s: st(h.global.oee >= m.oee, h.global.oee >= m.oee - 0.05), sp: C.sparkline(h.weekly.slice(-12).map((x) => x.oee), { meta: m.oee, label: 'OEE semanal' }), d: `Disponibilidade ${U.pct(h.global.avail)} · performance ${U.pct(h.global.perf)} · qualidade ${U.pct(h.global.qual)}` },
      { n: 'Refugo', v: U.pct(h.global.scrap, 2), m: 'máx. ' + U.pct(m.refugoMax, 1), s: st(h.global.scrap <= m.refugoMax, h.global.scrap <= m.refugoMax * 1.25), sp: C.sparkline(h.weekly.slice(-12).map((x) => x.refugo), { meta: m.refugoMax, label: 'Refugo semanal' }), d: 'Peças refugadas ÷ peças produzidas' },
      { n: 'Uso da capacidade nas próximas 4 semanas', v: U.pct(r.utilizacao4), m: 'máx. ' + U.pct(m.utilizacaoMax), s: st(r.utilizacao4 <= m.utilizacaoMax, r.utilizacao4 <= 1), sp: '', d: 'Horas planejadas ÷ horas disponíveis' },
      { n: 'Máquinas com operador (próximos 20 dias úteis)', v: U.pct(r.cobertura), m: 'meta 95%', s: st(r.cobertura >= 0.95, r.cobertura >= 0.9), sp: '', d: 'Descontadas férias, atestados e manutenções' },
      { n: 'Horas que faltam para entregar tudo', v: U.num(r.horasFaltam) + ' h', m: 'meta 0 h', s: st(r.horasFaltam < 1, r.horasFaltam < 60), sp: '', d: 'Trabalho que só roda depois da data de entrega' },
    ];
    return `<div class="tw"><table><thead><tr><th></th><th>Indicador</th><th class="num">Agora</th><th class="num">Meta</th><th>Tendência</th></tr></thead><tbody>${rows
      .map((x) => `<tr><td style="width:22px">${lamp(x.s)}<span class="sr">${SIT[x.s]}</span></td><td>${x.n}<small>${x.d}</small></td><td class="num"><b style="font:600 22px var(--f-display)">${x.v}</b></td><td class="num meta-val">${x.m}</td><td>${x.sp}</td></tr>`)
      .join('')}</tbody></table></div>`;
  }

  function heat(S) {
    const res = S.res, N = 8, m0 = U.monday(S.db.meta.dataBase);
    const head = Array.from({ length: N }, (_, w) => `<th scope="col">${U.dm(U.add(m0, 7 * w))}<small>${w === 0 ? 'atual' : 'sem. ' + (w + 1)}</small></th>`).join('');
    const rows = res.centros
      .map((c) => {
        const cells = c.semanas
          .slice(0, N)
          .map((w) => {
            if (w.cap < 0.5) return '<td class="c zero" title="Sem capacidade (feriado ou parada)">—</td>';
            const u = Math.min(1, w.load / w.cap);
            const tt = `${U.num(w.load)} h planejadas de ${U.num(w.cap)} h disponíveis${w.late > 0.5 ? ` · ${U.num(w.late)} h rodam depois da data de entrega` : ''}`;
            return `<td class="c${u > 0.62 ? ' hi' : ''}${w.late > 0.5 ? ' late' : ''}" style="--v:${u.toFixed(2)}" title="${tt}">${Math.round(u * 100)}%</td>`;
          })
          .join('');
        const cob = res.resumo.coberturaPorCentro[c.id];
        return `<tr><td>${U.esc(c.nome)}</td>${cells}<td class="fal${c.lateH < 0.5 ? ' z' : ''}">${c.lateH < 0.5 ? '—' : U.num(c.lateH) + ' h'}</td><td class="fal${cob >= 0.99 ? ' z' : ''}">${U.pct(cob)}</td></tr>`;
      })
      .join('');
    return `<div class="tw"><table class="heat"><thead><tr><th>Centro</th>${head}<th style="text-align:left;padding-left:14px">Faltam</th><th style="text-align:left;padding-left:14px">Equipe</th></tr></thead><tbody>${rows}</tbody></table></div>
      <p class="hint">Percentual das horas disponíveis que o plano ocupa. A barra vermelha marca semanas em que parte do trabalho só roda depois da data de entrega. “Equipe” é a parcela das máquinas com operador nos próximos 20 dias úteis.</p>`;
  }

  function eventos(S) {
    const b = S.db.meta.dataBase, fim = U.add(b, 35), ev = [];
    S.db.feriados.filter((f) => f.data >= b && f.data <= fim).forEach((f) => ev.push({ d: f.data, e: f.data, t: `<b>${U.esc(f.nome)}</b> — nenhuma máquina roda.` }));
    if (S.cfg.ausencias)
      S.db.ausencias.filter((a) => a.fim >= b && a.inicio <= fim).forEach((a) => {
        const f = S.db.funcById[a.funcionario];
        ev.push({ d: a.inicio < b ? b : a.inicio, e: a.fim, t: `${U.esc(f.nome)} (${U.esc(cn(S, f.centro))}) — ${a.tipo.toLowerCase()}.` });
      });
    if (S.cfg.manutencao)
      S.db.manutencoes.filter((a) => a.fim >= b && a.inicio <= fim).forEach((a) => {
        const m = S.db.maquinaById[a.maquina];
        ev.push({ d: a.inicio, e: a.fim, t: `${U.esc(m.nome)} (${U.esc(cn(S, m.centro))}) — ${a.tipo.toLowerCase()}, máquina fora do plano.` });
      });
    ev.sort((x, y) => x.d.localeCompare(y.d));
    if (!ev.length) return '<div class="empty">Nada fora do normal nas próximas 5 semanas.</div>';
    return `<ul class="eventos">${ev.map((x) => `<li><b>${range(x.d, x.e)}</b><span>${x.t}</span></li>`).join('')}</ul>`;
  }

  V.geral = function (S) {
    const r = S.res.resumo, res = S.res;
    const gargalo = res.centros.slice().sort((a, b) => b.lateH - a.lateH)[0];
    const frase = r.atrasam + r.emRisco === 0 ? `Com a equipe e as máquinas de hoje, as ${r.n} ordens saem no prazo.` : `Com a equipe e as máquinas de hoje, ${r.noPrazo} das ${r.n} ordens saem no prazo. ${r.atrasam} atrasam e ${r.emRisco} correm risco.`;
    const sub =
      (gargalo && gargalo.lateH > 1 ? `O gargalo é ${cn(S, gargalo.id).toLowerCase()}: faltam ${U.num(gargalo.lateH)} h de capacidade para cumprir as datas. ` : '') +
      `A pontualidade esperada é ${U.pct(r.otdEsperado)}, para uma meta de ${U.pct(S.db.metas.otd)}.` +
      (r.valorAtrasa > 0 ? ` Pedidos de ${U.brl(r.valorAtrasa)} atrasam.` : '');
    const regua = res.ops.map((o, i) => `<button type="button" class="${o.situacao}${o.tipo !== 'firme' ? ' prev' : ''}" style="--i:${i}" data-op="${U.esc(o.id)}" aria-label="OP ${U.esc(o.id)}, ${sitTxt(o)}, entrega ${U.dm(o.due)}" title="OP ${U.esc(o.id)} · ${U.esc(o.descricao)} · entrega ${U.dm(o.due)} · ${sitTxt(o)}"></button>`).join('');
    const acao = res.ops.filter((o) => o.tipo !== 'previsto' && o.situacao !== 'ok').sort((a, b) => a.pOnTime - b.pOnTime || a.dueIdx - b.dueIdx).slice(0, 8);
    return `
      <section class="veredito">
        <h1>${frase}</h1>
        <p class="sub">${sub}</p>
        <div class="regua-wrap"><div class="regua" role="list" aria-label="Ordens por data de entrega">${regua}</div>
          <div class="legenda"><span>${lamp('ok')}No prazo (chance de 85% ou mais)</span><span>${lamp('risco')}Em risco (50% a 85%)</span><span>${lamp('atraso')}Atrasa ou já venceu</span><span class="muted">Uma barra por ordem, da entrega mais próxima para a mais distante. Clique para abrir.</span></div></div>
      </section>
      <div class="duas">
        <section>${sectionHead('Indicadores contra a meta')}${indicadores(S)}</section>
        <section>${sectionHead('Capacidade por semana')}${heat(S)}</section>
      </div>
      <div class="duas">
        <section>${sectionHead('Entregas prometidas e entregas possíveis', 'Peças acumuladas por semana de entrega. A área vermelha é o que o plano não alcança.')}<div class="chart-wrap">${C.scurve(res)}</div>
          <div class="legenda"><span><svg width="26" height="8"><line x1="0" x2="26" y1="4" y2="4" stroke="#17222c" stroke-width="2" stroke-dasharray="6 4"/></svg>Comprometido nos pedidos</span><span><svg width="26" height="8"><line x1="0" x2="26" y1="4" y2="4" stroke="#2459a6" stroke-width="3"/></svg>Concluído no plano</span></div></section>
        <section>${sectionHead('O que mexe na capacidade', 'Férias, atestados, manutenções e feriados das próximas 5 semanas.')}${eventos(S)}</section>
      </div>
      <section>${sectionHead('Ordens que pedem ação', 'As mais ameaçadas primeiro. Abra uma ordem para ver onde ela trava e o que resolve.')}${opsTable(S, acao, { slim: true })}</section>`;
  };

  /* ---------- carga e prazos ---------- */
  V.carga = function (S) {
    const res = S.res;
    const mini = res.centros
      .map((c) => {
        const cap = U.sum(c.semanas.slice(0, 8), (w) => w.cap), ld = U.sum(c.semanas.slice(0, 8), (w) => w.load);
        return `<div class="mini"><h3>${U.esc(c.nome)}<small>${U.pct(cap ? ld / cap : 0)} das horas ocupadas em 8 semanas</small></h3><div class="chart-wrap">${C.loadChart(res, c.id)}</div></div>`;
      })
      .join('');
    const lista = res.ops.filter((o) => S.ganttTodos || o.situacao !== 'ok' || o.dueIdx < 28);
    return `
      <section>${sectionHead('Carga diária por centro', 'Cada coluna é um dia útil. A linha azul é a capacidade (máquinas com operador × horas do turno × disponibilidade real). As colunas mostram o que o plano coloca em cada dia.')}
        <div class="legenda" style="margin:0 0 12px"><span>${lamp('ok')}Ordem no prazo</span><span>${lamp('risco')}Em risco</span><span>${lamp('atraso')}Atrasa</span><span><svg width="26" height="8"><line x1="0" x2="26" y1="4" y2="4" stroke="#2459a6" stroke-width="3"/></svg>Capacidade do dia</span><span>Faixa cinza: fim de semana ou feriado</span></div>
        <div class="grid2">${mini}</div></section>
      <section>${sectionHead('Cronograma das ordens', 'Barra: do início ao término previsto. Faixa clara: até onde o término pode ir em 85% das simulações. Losango: entrega prometida.', `<button class="btn sm" type="button" data-act="gantt-todos">${S.ganttTodos ? 'Mostrar só as que importam' : 'Mostrar todas as ordens'}</button>`)}
        <div class="chart-wrap">${C.gantt(res, lista, S)}</div></section>`;
  };

  /* ---------- ordens ---------- */
  V.ordens = function (S) {
    const f = S.filtro, q = (S.busca || '').trim().toLowerCase();
    let lista = S.res.ops.filter((o) => f === 'todas' || o.situacao === f);
    if (q) lista = lista.filter((o) => (o.id + ' ' + o.descricao + ' ' + o.produto + ' ' + o.clienteNome).toLowerCase().includes(q));
    const cnt = (k) => S.res.ops.filter((o) => o.situacao === k).length;
    const chip = (k, t) => `<button class="chip" type="button" data-filtro="${k}" aria-pressed="${f === k}">${t}</button>`;
    return `<section>${sectionHead('Ordens de produção', 'Todas as OPs abertas no ERP, com a previsão de término calculada com o ritmo real do chão de fábrica.')}
      <div class="chips">${chip('todas', `Todas (${S.res.ops.length})`)}${chip('atraso', `Atrasam (${cnt('atraso')})`)}${chip('risco', `Em risco (${cnt('risco')})`)}${chip('ok', `No prazo (${cnt('ok')})`)}
        <input type="search" id="busca" value="${U.esc(S.busca || '')}" placeholder="Buscar OP, produto ou cliente" aria-label="Buscar ordem" style="margin-left:auto;min-width:240px"></div>
      <div id="ordens-lista">${opsTable(S, lista)}</div></section>`;
  };

  /* ---------- demanda (pedidos, CRM, nova OP) ---------- */
  V.demanda = function (S) {
    const db = S.db;
    const aberto = db.oportunidades;
    const pond = U.sum(aberto, (o) => o.valor * o.probabilidade), total = U.sum(aberto, (o) => o.valor);
    const impacto = S.impactoCRM;
    const opt = db.produtos.map((p) => `<option value="${p.codigo}">${p.codigo} · ${U.esc(p.descricao)}</option>`).join('');
    const padrao = U.add(db.meta.dataBase, 21);
    return `
      <section>${sectionHead('Prometer uma data', 'Informe um pedido novo e veja quando a fábrica consegue entregar sem atrasar as ordens que já estão no plano.')}
        <form class="form-row" id="form-prom"><label class="f">Produto<select id="prom-prod" style="min-width:260px">${opt}</select></label>
          <label class="f">Peças<input type="number" id="prom-qtd" min="50" step="50" value="3000" style="width:120px"></label>
          <label class="f">Entrega desejada<input type="date" id="prom-data" value="${padrao}" min="${db.meta.dataBase}"></label>
          <button class="btn pri" type="submit">Calcular</button></form>
        <div id="prom-res" aria-live="polite">${V.promessa(S)}</div></section>
      <section>${sectionHead('Oportunidades do CRM', 'Negócios ainda não fechados. Ligue a opção abaixo para reservar capacidade para os mais prováveis.')}
        <div class="chk"><input type="checkbox" id="crm-inc" ${S.cfg.incluirOportunidades ? 'checked' : ''}><label for="crm-inc">Incluir no plano as oportunidades com probabilidade a partir de <b id="crm-pv">${U.pct(S.cfg.probMin)}</b></label></div>
        <div style="max-width:380px;margin-bottom:12px"><input type="range" id="crm-prob" min="0.3" max="0.8" step="0.1" value="${S.cfg.probMin}" aria-label="Probabilidade mínima"></div>
        ${impacto ? `<div class="nota">Reservar essas oportunidades levaria a pontualidade de <b>${U.pct(impacto.sem.otdEsperado)}</b> para <b>${U.pct(impacto.com.otdEsperado)}</b> e acrescentaria <b>${U.num(impacto.horas)} h</b> de carga.</div>` : ''}
        <div class="tw"><table><thead><tr><th>Negócio</th><th>Cliente</th><th>Produto</th><th class="num">Peças</th><th>Entrega</th><th>Estágio</th><th class="num">Probabilidade</th><th class="num">Valor</th></tr></thead><tbody>${aberto
          .map((o) => `<tr><td><b>${o.id}</b></td><td>${U.esc(db.clienteById[o.cliente].nome)}</td><td>${U.esc(db.produtoByCod[o.produto].descricao)}</td><td class="num">${U.num(o.qtd)}</td><td>${U.dm(o.entrega)}</td><td>${o.estagio}</td><td class="num">${U.pct(o.probabilidade)}</td><td class="num">${U.brl(o.valor)}</td></tr>`)
          .join('')}</tbody></table></div>
        <p class="hint">Valor total ${U.brl(total)}; ponderado pela probabilidade ${U.brl(pond)}.</p></section>
      <section>${sectionHead('Pedidos de venda no ERP', 'Cada pedido vira uma ordem de produção. O prazo é a data prometida ao cliente.')}
        <div class="tw"><table><thead><tr><th>Pedido</th><th>OP</th><th>Cliente</th><th>Produto</th><th class="num">Peças</th><th>Entrega</th><th class="num">Valor</th></tr></thead><tbody>${db.pedidos
          .slice()
          .sort((a, b) => a.entrega.localeCompare(b.entrega))
          .map((p) => {
            const op = db.ops.find((x) => x.pedido === p.pedido);
            return `<tr${op ? ` data-op="${op.numero}" tabindex="0"` : ''}><td>${p.pedido}</td><td>${op ? op.numero : '—'}</td><td>${U.esc(db.clienteById[p.cliente].nome)}</td><td>${U.esc(db.produtoByCod[p.produto].descricao)}</td><td class="num">${U.num(p.qtd)}</td><td>${U.dm(p.entrega)}</td><td class="num">${U.brl(p.valor)}</td></tr>`;
          })
          .join('')}</tbody></table></div></section>`;
  };

  V.promessa = function (S) {
    const p = S.promessa;
    if (!p) return '<p class="hint">O resultado aparece aqui.</p>';
    const n = p.comPrazo;
    const dataMais = p.maisCedo ? U.dmy(p.maisCedo) : 'depois do horizonte de planejamento';
    const dentro = p.maisCedo && p.maisCedo <= p.desejada;
    return `<div class="nota" style="border-left-color:${dentro ? 'var(--verde)' : 'var(--vermelho)'};background:${dentro ? 'var(--verde-bg)' : 'var(--vermelho-bg)'}">
      <b style="font:600 22px var(--f-display)">${dentro ? `Dá para entregar em ${U.dmy(p.desejada)}.` : `Não dá para entregar em ${U.dmy(p.desejada)}.`}</b><br>
      Sem atrasar nenhuma ordem já planejada, o pedido termina em <b>${dataMais}</b> (${U.num(p.horas)} h de máquina).
      ${dentro ? '' : `Se a ordem entrar na frente, a chance de cumprir ${U.dmy(p.desejada)} é de <b>${U.pct(n.pOnTime)}</b> e ${p.empurra ? `<b>${p.empurra}</b> ordem(ns) a mais passa(m) a atrasar.` : 'nenhuma outra ordem passa a atrasar.'}`}
      <div style="margin-top:10px"><button class="btn sm" type="button" data-act="incluir-sim">Incluir no plano como simulada</button></div></div>`;
  };

  /* ---------- cenários ---------- */
  const stepper = (path, v, max) => `<span class="step"><button type="button" data-step="${path}" data-d="-1" aria-label="Diminuir">−</button><output>${v}</output><button type="button" data-step="${path}" data-d="1" data-max="${max}" aria-label="Aumentar">+</button></span>`;

  V.cenarios = function (S) {
    const cfg = S.cfg;
    const linhas = S.db.centros
      .map((c) => {
        const k = cfg.centros[c.id];
        return `<tr><td>${U.esc(c.nome)}</td><td><input type="checkbox" data-cfg="centros.${c.id}.sabado" ${k.sabado ? 'checked' : ''} aria-label="Sábado em ${U.esc(c.nome)}"></td><td><select data-cfg="centros.${c.id}.horaExtra" data-num="1" aria-label="Hora extra por dia em ${U.esc(c.nome)}">${[0, 1, 2].map((h) => `<option value="${h}" ${k.horaExtra === h ? 'selected' : ''}>${h ? '+' + h + ' h' : 'Não'}</option>`).join('')}</select></td><td>${stepper('centros.' + c.id + '.operadoresExtra', k.operadoresExtra, 3)}</td></tr>`;
      })
      .join('');
    return `
      <div class="cen">
        <div>
          <section>${sectionHead('Alavancas por centro', 'Mexa nos controles: o resultado ao lado se atualiza na hora.')}
            <div class="tw"><table class="lev"><thead><tr><th>Centro</th><th>Sábado (${U.num(cfg.horasSabado)} h)</th><th>Hora extra por dia</th><th>Operadores a mais</th></tr></thead><tbody>${linhas}</tbody></table></div>
            <p class="hint">Operadores a mais valem para cada turno do centro e só ajudam onde falta gente para as máquinas.</p></section>
          <section>${sectionHead('Premissas gerais')}
            <label class="f" style="margin-bottom:12px">Quem vai primeiro na fila<select data-cfg="regra"><option value="prazo" ${cfg.regra === 'prazo' ? 'selected' : ''}>Entrega mais próxima</option><option value="prioridade" ${cfg.regra === 'prioridade' ? 'selected' : ''}>Cliente mais importante</option><option value="folga" ${cfg.regra === 'folga' ? 'selected' : ''}>Menor folga</option></select></label>
            <div class="sl"><label class="f" for="r-ganho">Ganho de eficiência das máquinas</label><output id="o-ganho">${U.pct(cfg.ganhoEficiencia)}</output></div><input type="range" id="r-ganho" data-cfg="ganhoEficiencia" data-num="1" min="0" max="0.1" step="0.01" value="${cfg.ganhoEficiencia}">
            <div class="sl" style="margin-top:12px"><label class="f" for="r-ref">Redução do refugo</label><output id="o-ref">${U.pct(cfg.reducaoRefugo)}</output></div><input type="range" id="r-ref" data-cfg="reducaoRefugo" data-num="1" min="0" max="0.5" step="0.05" value="${cfg.reducaoRefugo}">
            <div class="sl" style="margin-top:12px"><label class="f" for="r-sab">Horas por sábado trabalhado</label><output id="o-sab">${U.num(cfg.horasSabado)} h</output></div><input type="range" id="r-sab" data-cfg="horasSabado" data-num="1" min="4" max="9" step="1" value="${cfg.horasSabado}">
            <div class="sl" style="margin-top:12px"><label class="f" for="r-par">Máquinas por ordem ao mesmo tempo</label><output id="o-par">${cfg.maxParalelo}</output></div><input type="range" id="r-par" data-cfg="maxParalelo" data-num="1" min="1" max="4" step="1" value="${cfg.maxParalelo}">
            <div class="chk" style="margin-top:8px"><input type="checkbox" id="c-aus" data-cfg="ausencias" ${cfg.ausencias ? 'checked' : ''}><label for="c-aus">Descontar férias e atestados</label></div>
            <div class="chk"><input type="checkbox" id="c-man" data-cfg="manutencao" ${cfg.manutencao ? 'checked' : ''}><label for="c-man">Descontar manutenções planejadas</label></div>
            <div class="chk"><input type="checkbox" id="c-crm" data-cfg="incluirOportunidades" ${cfg.incluirOportunidades ? 'checked' : ''}><label for="c-crm">Reservar capacidade para oportunidades do CRM (${U.pct(cfg.probMin)} ou mais)</label></div>
            <p style="margin-top:12px"><button class="btn" type="button" data-act="reset-cenario">Voltar ao cenário de hoje</button></p></section>
        </div>
        <div id="cen-res">${V.cenarioResultado(S)}</div>
      </div>`;
  };

  V.cenarioResultado = function (S) {
    const a = S.baseRes.resumo, b = S.res.resumo;
    const row = (n, va, vb, fmt, menorMelhor) => {
      const d = vb - va;
      const cls = Math.abs(d) < 1e-9 ? '' : (d < 0) === menorMelhor ? 'bom' : 'mau';
      const sg = Math.abs(d) < 1e-9 ? '—' : (d > 0 ? '+' : '−') + fmt(Math.abs(d));
      return `<tr><td>${n}</td><td>${fmt(va)}</td><td><b>${fmt(vb)}</b></td><td class="delta ${cls}">${sg}</td></tr>`;
    };
    const n0 = (x) => U.num(x), p0 = (x) => U.pct(x), h0 = (x) => U.num(x) + ' h';
    const muda = S.res.ops.map((o) => [o, S.baseRes.ops.find((x) => x.id === o.id)]).filter(([o, p]) => p && p.situacao !== o.situacao);
    const sug = S.sugestao;
    return `<section>${sectionHead('Resultado do cenário')}
      <div class="tw"><table class="cmp"><thead><tr><th>Indicador</th><th>Hoje</th><th>Cenário</th><th>Diferença</th></tr></thead><tbody>
        ${row('Ordens no prazo', a.noPrazo, b.noPrazo, n0, false)}${row('Ordens em risco', a.emRisco, b.emRisco, n0, true)}${row('Ordens que atrasam', a.atrasam, b.atrasam, n0, true)}
        ${row('Pontualidade esperada', a.otdEsperado, b.otdEsperado, p0, false)}${row('Horas que faltam', a.horasFaltam, b.horasFaltam, h0, true)}
        ${row('Pedidos em atraso (R$)', a.valorAtrasa, b.valorAtrasa, U.brl, true)}${row('Horas extras', a.horasExtra, b.horasExtra, h0, true)}${row('Custo da hora extra', a.custoExtra, b.custoExtra, U.brl, true)}
      </tbody></table></div>
      <p class="hint">A hora extra é paga com adicional de ${U.pct(S.cfg.multHoraExtra - 1)} sobre o salário médio de cada centro, só até o dia em que a última ordem termina.</p></section>
      ${muda.length ? `<section>${sectionHead('Ordens que mudam de situação')}<ul class="eventos">${muda.map(([o, p]) => `<li data-op="${U.esc(o.id)}" style="cursor:pointer"><b>OP ${U.esc(o.id)}</b><span>${U.esc(o.descricao)}: <span class="sit ${p.situacao}">${lamp(p.situacao)}${sitTxt(p)}</span> → <span class="sit ${o.situacao}">${lamp(o.situacao)}${sitTxt(o)}</span></span></li>`).join('')}</ul></section>` : ''}
      <section>${sectionHead('Quanto custa entregar tudo?')}
        <p class="hint" style="margin-top:0">Procura, passo a passo, o reforço que mais reduz atrasos por real gasto: sábados, hora extra ou operadores a mais.</p>
        <p><button class="btn pri" type="button" data-act="sugerir">Sugerir o mínimo necessário</button></p>
        ${sug ? V.sugestao(S) : ''}</section>`;
  };

  V.sugestao = function (S) {
    const g = S.sugestao;
    if (!g.steps.length) return '<div class="sug">Nenhum reforço melhora o resultado: as ordens que atrasam esperam por etapas anteriores ou já passaram da data. Renegocie os prazos delas.</div>';
    return `<div class="sug"><b>${g.resolve ? 'Dá para entregar tudo com estes reforços:' : 'Estes reforços reduzem os atrasos, mas não eliminam todos:'}</b>
      <ol>${g.steps.map((s) => `<li>${U.esc(s.label)} <span class="muted">(atrasos ${s.antesAtrasa} → ${s.depoisAtrasa}${s.custo > 0 ? ', +' + U.brl(s.custo) : ''})</span></li>`).join('')}</ol>
      Resultado: ${g.depois.late} ordem(ns) ainda atrasa(m)${g.depois.late ? ' (as que dependem de etapas anteriores ou já venceram)' : ''}, custo extra de ${U.brl(g.depois.cost)}.
      <div style="margin-top:10px"><button class="btn sm pri" type="button" data-act="aplicar-sug">Aplicar ao cenário</button></div></div>`;
  };

  /* ---------- histórico e qualidade ---------- */
  V.historico = function (S) {
    const h = S.hist, m = S.db.metas;
    const mb = (v, bom, mau) => `<div class="mb"><div class="t"><i class="${v >= bom ? 'bom' : v < mau ? 'mau' : ''}" style="width:${Math.min(100, v * 100).toFixed(1)}%"></i></div><span>${U.pct(v, 1)}</span></div>`;
    const lin = (nome, x, destaque) => `<div class="row"><div>${destaque ? '<b>' + nome + '</b>' : nome}</div>${mb(x.avail, 0.88, 0.8)}${mb(x.perf, 0.9, 0.85)}${mb(x.qual, 0.985, 0.97)}<div class="num"><b style="font:600 20px var(--f-display);color:${x.oee >= m.oee ? 'var(--verde-tx)' : 'var(--vermelho-tx)'}">${U.pct(x.oee, 0)}</b></div></div>`;
    const oee = `<div class="oee-rows"><div class="row head"><div>Centro</div><div>Disponibilidade</div><div>Performance</div><div>Qualidade</div><div class="num">OEE</div></div>${S.db.centros.map((c) => lin(U.esc(c.nome), h.centers[c.id])).join('')}${lin('Fábrica', h.global, true)}</div>`;
    const maxP = Math.max(...h.pareto.map((p) => p.horas), 1);
    const pareto = h.pareto.map((p) => `<div class="barra"><span>${U.esc(p.motivo)}</span><div class="trilho"><div class="fill" style="width:${((p.horas / maxP) * 100).toFixed(1)}%;background:${p.tipo === 'nao_planejada' ? 'var(--vermelho)' : p.tipo === 'setup' ? 'var(--ambar)' : 'var(--tinta-3)'}"></div></div><b>${U.num(p.horas)} h</b></div>`).join('');
    const ritmos = h.ritmos.filter((r) => r.real).map((r) => ({ ...r, gap: r.real / r.padrao - 1 })).sort((a, b) => a.gap - b.gap).slice(0, 10);
    const tab = `<div class="tw"><table><thead><tr><th>Produto e processo</th><th>Centro</th><th class="num">Padrão do ERP</th><th class="num">Real</th><th class="num">Diferença</th><th class="num">Apontamentos</th></tr></thead><tbody>${ritmos
      .map((r) => `<tr><td>${U.esc(r.produto)} · ${U.esc(r.processo)}</td><td>${U.esc(cn(S, r.centro))}</td><td class="num">${U.num(r.padrao)} pç/h</td><td class="num">${U.num(r.real)} pç/h</td><td class="num"><b class="sit ${r.gap < -0.15 ? 'atraso' : r.gap < -0.08 ? 'risco' : 'ok'}">${U.num(r.gap * 100, 1)}%</b></td><td class="num">${r.n}</td></tr>`)
      .join('')}</tbody></table></div>`;
    const maq = `<div class="tw"><table><thead><tr><th>Máquina</th><th>Centro</th><th class="num">Disponibilidade</th><th class="num">Performance</th><th class="num">Refugo</th><th class="num">OEE</th></tr></thead><tbody>${S.db.maquinas
      .map((q) => ({ q, x: h.machines[q.id] }))
      .sort((a, b) => a.x.oee - b.x.oee)
      .map(({ q, x }) => `<tr><td>${U.esc(q.nome)}<small>${q.id}</small></td><td>${U.esc(cn(S, q.centro))}</td><td class="num">${U.pct(x.avail)}</td><td class="num">${U.pct(x.perf)}</td><td class="num">${U.pct(x.scrap, 2)}</td><td class="num"><b>${U.pct(x.oee)}</b></td></tr>`)
      .join('')}</tbody></table></div>`;
    const causas = h.otd.causas.map(([c, n]) => `<li><b>${U.esc(cn(S, c))}</b> <span>${n} entrega(s) atrasada(s)</span></li>`).join('');
    return `
      <section>${sectionHead('OEE por centro', `Últimas ${h.janela / 7} semanas de apontamentos. OEE = disponibilidade × performance × qualidade; a meta é ${U.pct(m.oee)}.`)}${oee}</section>
      <div class="duas">
        <section>${sectionHead('OEE por semana')}<div class="chart-wrap">${C.lineChart(h.weekly, 'oee', { meta: m.oee, metaLabel: 'meta ' + U.pct(m.oee), label: 'OEE semanal' })}</div></section>
        <section>${sectionHead('Refugo por semana')}<div class="chart-wrap">${C.lineChart(h.weekly, 'refugo', { meta: m.refugoMax, metaLabel: 'máximo ' + U.pct(m.refugoMax, 1), d: 1, label: 'Refugo semanal' })}</div></section>
      </div>
      <div class="duas">
        <section>${sectionHead('Onde as horas se perdem', 'Paradas das últimas ' + h.janela / 7 + ' semanas. Vermelho: não planejadas. Âmbar: setup. Cinza: planejadas.')}${pareto}</section>
        <section>${sectionHead('Ritmo real contra o padrão do ERP', 'Onde o tempo-padrão cadastrado é mais otimista que o chão de fábrica. O plano usa o ritmo real.')}${tab}</section>
      </div>
      <div class="duas">
        <section>${sectionHead('Pontualidade das entregas passadas', `${U.pct(h.otd.taxa)} no prazo em ${h.otd.n} entregas; atraso médio de ${U.num(h.otd.atrasoMedio, 1)} dias quando atrasa.`)}<div class="chart-wrap">${C.otdBars(h.otd.serie, S.db.metas.otd)}</div>${causas ? `<ul class="eventos largo" style="margin-top:10px">${causas}</ul>` : ''}</section>
        <section>${sectionHead('Máquinas, da pior para a melhor')}${maq}</section>
      </div>`;
  };

  /* ---------- dados ---------- */
  V.dados = function (S) {
    const m = S.db.meta;
    const cont = OPF.db.counts(S.db).map(([k, v]) => `<div><span>${k}</span><b>${typeof v === 'number' ? U.num(v) : v}</b></div>`).join('');
    return `
      <section>${sectionHead('Fonte dos dados', 'O OPForecast lê um instantâneo do ERP/CRM: carteira, roteiros, máquinas, equipe, calendário e histórico de apontamentos.')}
        <dl class="kv"><dt>Fonte</dt><dd>${U.esc(m.fonte)}</dd><dt>Empresa</dt><dd>${U.esc(m.empresa)}</dd><dt>Instantâneo de</dt><dd>${U.dmy(m.dataBase)} · ${m.geradoEm.slice(11, 16)}</dd><dt>Aviso</dt><dd>${U.esc(m.aviso || '')}</dd></dl>
        <div class="counts" style="margin-top:14px">${cont}</div>
        <form id="form-api" class="form-row" style="margin-top:18px"><label class="f" style="flex:1;min-width:280px">Endereço da API do ERP (opcional)<input type="url" id="api-url" value="${U.esc(S.apiUrl || '')}" placeholder="https://erp.suaempresa.com.br/opforecast/snapshot.json"></label>
          <button class="btn pri" type="submit">Conectar</button><button class="btn" type="button" data-act="usar-demo">Usar dados de demonstração</button></form>
        <p class="hint">A API deve devolver o mesmo formato do banco de demonstração (veja docs/MODELO-DE-DADOS.md) e liberar CORS para este site.</p>
        ${S.erroApi ? `<div class="erro">${U.esc(S.erroApi)}</div>` : ''}</section>
      <section>${sectionHead('Importar apontamentos de planilha', 'Planilhas de produção (xlsx, csv ou json) entram no histórico e refinam disponibilidade, ritmo e refugo. Os dados ficam só neste navegador.')}
        <label class="upload" for="arq"><b>Escolha uma ou várias planilhas</b><br><span class="muted">Colunas: mês, dia, setor, máquina, operadores, OP, produto + processo, total/horas, hrs/paradas, quant., perf, ref.</span></label>
        <input type="file" id="arq" class="sr" accept=".xlsx,.xls,.csv,.json" multiple>
        <div id="imp-res" aria-live="polite">${S.importado ? `<div class="nota">${U.esc(S.importado)}</div>` : ''}</div></section>
      <section>${sectionHead('Como o cálculo funciona')}
        <div class="cols3">
          <div><h3>Capacidade</h3><p class="muted">Para cada centro e dia: máquinas ativas (menos manutenção), limitadas pelos operadores presentes (menos férias e atestados; polivalentes cobrem centros com falta), × horas do turno × disponibilidade real do histórico.</p></div>
          <div><h3>Carga</h3><p class="muted">Peças que faltam ÷ (1 − refugo real) ÷ ritmo real de peças por hora trabalhada, mais o setup. O padrão do ERP só entra quando o histórico tem menos de 3 apontamentos.</p></div>
          <div><h3>Prazo e risco</h3><p class="muted">As ordens consomem a capacidade na ordem da regra escolhida. Depois o plano é repetido ${S.db.parametros.monteCarlo} vezes, variando a produtividade semanal de cada centro como no histórico. A chance de cada ordem é a fração de simulações que terminam até a entrega.</p></div>
        </div></section>`;
  };

  /* ---------- gaveta de uma OP ---------- */
  V.drawer = function (S, id) {
    const o = S.res.ops.find((x) => String(x.id) === String(id));
    if (!o) return '<p class="empty">Ordem não encontrada.</p>';
    const folga = o.slack;
    const lead = o.vencida
      ? `A entrega venceu em ${U.dmy(o.due)}. A ordem termina em ${finishTxt(S, o)}.`
      : o.detAtrasa
        ? `Termina em ${finishTxt(S, o)}, ${Math.abs(folga)} dia(s) depois da entrega prometida (${U.dmy(o.due)}).`
        : `Termina em ${finishTxt(S, o)}, ${folga} dia(s) antes da entrega prometida (${U.dmy(o.due)}).`;
    const steps = o.steps.filter((s) => s.hours > 0);
    const tabela = `<div class="tw"><table><thead><tr><th>Etapa</th><th class="num">Horas</th><th>Roda</th><th class="num">Espera</th><th class="num">Ritmo usado</th></tr></thead><tbody>${steps
      .map((s) => `<tr><td>${U.esc(s.processo)}<small>${U.esc(cn(S, s.centro))}</small></td><td class="num">${U.num(s.hours, 1)} h</td><td>${S.res.days[Math.min(s.start, S.res.days.length - 1)] ? U.dm(S.res.days[Math.min(s.start, S.res.days.length - 1)].iso) : '—'} a ${S.res.days[Math.min(s.finish, S.res.days.length - 1)] ? U.dm(S.res.days[Math.min(s.finish, S.res.days.length - 1)].iso) : '—'}</td><td class="num">${s.wait > 0 ? s.wait + ' d' : '—'}</td><td class="num">${U.num(s.rate)} pç/h<small>${s.fonte === 'historico' ? 'real, ' + s.n + ' apont.' : 'padrão do ERP'}; padrão ${U.num(s.ritmoPadrao)}</small></td></tr>`)
      .join('')}</tbody></table></div>`;
    let acao = '';
    const falta = Object.entries(o.lateByCenter || {});
    if (o.vencida) acao = '<p>A data já passou. Renegocie a entrega com o cliente ou coloque a ordem no começo da fila.</p>';
    else if (falta.length) {
      acao = `<ul class="eventos">${falta
        .map(([c, h]) => {
          const cc = S.res.centros.find((x) => x.id === c);
          const ws = cc.semanas.slice(0, 4).filter((w) => w.dias > 0);
          const mq = ws.length ? U.sum(ws, (w) => w.M) / U.sum(ws, (w) => w.dias) : 1;
          const sat = Math.max(1, mq * S.cfg.horasSabado * (S.hist.centers[c].availCap || 0.85));
          return `<li><b>${U.esc(cn(S, c))}</b><span>faltam cerca de ${U.num(h)} h. Equivale a ${Math.ceil(h / sat)} sábado(s) de ${U.num(S.cfg.horasSabado)} h, ou a ordem passar na frente de outras.</span></li>`;
        })
        .join('')}</ul>`;
    } else acao = '<p class="muted">Nenhuma ação necessária. A ordem tem folga.</p>';
    const amostra = S.res.samples[o.id] || [];
    const hist = amostra.length ? C.histogram(amostra, o.dueIdx, S.res.days) : '';
    return `<button class="x" type="button" data-act="fechar" aria-label="Fechar">✕</button>
      <h2>OP ${U.esc(o.id)} ${tipoTag(o)}</h2>
      <div>${U.esc(o.descricao)} · ${U.esc(o.clienteNome)}</div>
      <p class="lead">${lead}</p>
      <div>${sitChip(o)} <span class="muted">Chance de entregar no prazo: <b>${U.pct(o.pOnTime)}</b>${o.p85 < S.res.days.length ? ` · em 85% dos casos termina até ${U.dm(S.res.days[Math.min(o.p85, S.res.days.length - 1)].iso)}` : ''}</span></div>
      <dl class="kv"><dt>Peças</dt><dd>${U.num(o.qtd)} (${U.brl(o.valor)})</dd><dt>Prioridade do cliente</dt><dd>${o.classe}</dd>${o.pedido ? `<dt>Pedido</dt><dd>${o.pedido}</dd>` : ''}<dt>Carga total</dt><dd>${U.num(o.totalHours, 1)} h de máquina</dd>${o.gargalo ? `<dt>Onde trava</dt><dd>${U.esc(cn(S, o.gargalo))}</dd>` : ''}</dl>
      <section><h3>Etapas</h3>${tabela}</section>
      ${hist ? `<section><h3>Quando ela termina</h3><div class="chart-wrap">${hist}</div><p class="hint">Cada barra é a fração das ${S.res.runs} simulações que terminam naquele dia. Verde: até a entrega. Vermelho: depois.</p></section>` : ''}
      <section><h3>Para entregar no prazo</h3>${acao}</section>`;
  };
})();
