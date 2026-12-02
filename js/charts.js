/* Gráficos em SVG puro (sem bibliotecas): funcionam offline e imprimem bem. */
(function () {
  'use strict';
  const OPF = (globalThis.OPF = globalThis.OPF || {});
  const U = OPF.util;
  const COR = { ok: '#8fcaa9', risco: '#efc15a', atraso: '#e58a93', okF: '#2a9460', riscoF: '#dc9400', atrasoF: '#d3202f', cobalto: '#2459a6', tinta: '#17222c', mudo: '#6f7d88', regua: '#e4e8eb' };

  const svg = (w, h, body, label) => `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${U.esc(label || '')}" preserveAspectRatio="xMinYMin meet">${body}</svg>`;
  const r1 = (x) => Math.round(x * 10) / 10;

  function sparkline(vals, o) {
    o = o || {};
    const w = o.w || 96, h = o.h || 24;
    const v = vals.filter((x) => x != null && isFinite(x));
    if (v.length < 2) return '';
    const lo = Math.min(...v, o.meta == null ? Infinity : o.meta), hi = Math.max(...v, o.meta == null ? -Infinity : o.meta);
    const sx = (i) => (i / (v.length - 1)) * (w - 4) + 2;
    const sy = (x) => h - 3 - ((x - lo) / (hi - lo || 1)) * (h - 6);
    const pts = v.map((x, i) => r1(sx(i)) + ',' + r1(sy(x))).join(' ');
    const meta = o.meta != null ? `<line x1="0" x2="${w}" y1="${r1(sy(o.meta))}" y2="${r1(sy(o.meta))}" stroke="${COR.tinta}" stroke-width="1" stroke-dasharray="3 3"/>` : '';
    return svg(w, h, `${meta}<polyline points="${pts}" fill="none" stroke="${COR.cobalto}" stroke-width="2"/><circle cx="${r1(sx(v.length - 1))}" cy="${r1(sy(v[v.length - 1]))}" r="2.8" fill="${COR.cobalto}"/>`, o.label || 'Tendência');
  }

  /** Carga diária por centro: barras empilhadas por OP (cor = situação) e capacidade em azul. */
  function loadChart(res, cid, dias) {
    dias = dias || 56;
    const W = 560, H = 142, ml = 34, mr = 22, mt = 8, mb = 20;
    const bw = (W - ml - mr) / dias;
    const sit = new Map(res.ops.map((o) => [o.id, o.situacao]));
    let max = 0;
    for (let d = 0; d < dias; d++) {
      const cap = res.ctx.cap[cid][d].h;
      const ld = U.sum(res.det.load[cid][d], (x) => x[1]);
      max = Math.max(max, cap, ld);
    }
    max = Math.max(8, Math.ceil(max / 8) * 8);
    const y = (v) => mt + (1 - v / max) * (H - mt - mb);
    let g = '';
    for (let d = 0; d < dias; d++) {
      const day = res.days[d], x = ml + d * bw;
      if (day.dow === 0 || day.dow === 6 || day.feriado) g += `<rect x="${r1(x)}" y="${mt}" width="${r1(bw)}" height="${H - mt - mb}" fill="${COR.regua}" opacity=".7"/>`;
      let acc = 0;
      for (const [id, h] of res.det.load[cid][d]) {
        const s = sit.get(id) || 'ok';
        g += `<rect x="${r1(x + 0.6)}" y="${r1(y(acc + h))}" width="${r1(Math.max(1, bw - 1.2))}" height="${r1(Math.max(0.6, y(acc) - y(acc + h)))}" fill="${COR[s]}"><title>OP ${id} · ${U.num(h, 1)} h em ${U.dm(day.iso)}</title></rect>`;
        acc += h;
      }
      const cap = res.ctx.cap[cid][d].h;
      if (cap > 0) g += `<line x1="${r1(x)}" x2="${r1(x + bw)}" y1="${r1(y(cap))}" y2="${r1(y(cap))}" stroke="${COR.cobalto}" stroke-width="2.4"/>`;
      if (day.dow === 1) g += `<line x1="${r1(x)}" x2="${r1(x)}" y1="${mt}" y2="${H - mb}" stroke="#c2cad0" stroke-width="1"/><text x="${r1(x + 3)}" y="${H - 5}">${U.dm(day.iso)}</text>`;
    }
    const ax = `<text x="${ml - 6}" y="${r1(y(0) + 4)}" text-anchor="end">0</text><text x="${ml - 6}" y="${r1(y(max) + 4)}" text-anchor="end">${max} h</text><line x1="${ml}" x2="${W - mr}" y1="${H - mb}" y2="${H - mb}" stroke="#17222c" stroke-width="1.2"/>`;
    return svg(W, H, ax + g, 'Carga diária em horas contra capacidade');
  }

  /** Cronograma: uma linha por OP, do início ao término previsto, com faixa de incerteza e marca de entrega. */
  function gantt(res, ops, S) {
    const dias = 84, dw = 13, lw = 250, rh = 25, top = 34;
    const W = lw + dias * dw + 10, H = top + ops.length * rh + 8;
    let g = '';
    for (let d = 0; d < dias; d++) {
      const day = res.days[d], x = lw + d * dw;
      if (day.dow === 0 || day.dow === 6 || day.feriado) g += `<rect x="${x}" y="${top - 6}" width="${dw}" height="${H - top + 6}" fill="${COR.regua}" opacity=".65"/>`;
      if (day.dow === 1) g += `<line x1="${x}" x2="${x}" y1="${top - 22}" y2="${H}" stroke="#c2cad0"/><text x="${x + 3}" y="${top - 12}">${U.dm(day.iso)}</text>`;
    }
    g += `<line x1="${lw}" x2="${lw}" y1="${top - 22}" y2="${H}" stroke="#17222c" stroke-width="2"/><text x="${lw + 3}" y="${top - 24 + 6}" class="lbl-i" style="font-size:10.5px"></text>`;
    ops.forEach((o, i) => {
      const y = top + i * rh;
      const x0 = lw + Math.min(o.start, dias) * dw, x1 = lw + Math.min(o.finish + 1, dias) * dw;
      const xp = lw + Math.min(Math.max(o.p85 + 1, o.finish + 1), dias) * dw;
      const xd = lw + Math.max(0, Math.min(o.dueIdx + 0.5, dias)) * dw;
      const nome = (o.id + ' · ' + o.descricao).slice(0, 34);
      g += `<g class="gantt-row" data-op="${U.esc(o.id)}" tabindex="0" role="button" aria-label="OP ${U.esc(o.id)}, ${U.esc(o.descricao)}"><rect class="gbg" x="0" y="${y}" width="${W}" height="${rh}" fill="transparent"/>`;
      g += `<text x="2" y="${y + 16}" class="lbl-i" style="font-weight:500">${U.esc(nome)}</text>`;
      g += `<rect x="${x0}" y="${y + 5}" width="${Math.max(3, x1 - x0)}" height="14" rx="1.5" fill="${COR[o.situacao + 'F']}"/>`;
      if (xp > x1) g += `<rect x="${x1}" y="${y + 9}" width="${xp - x1}" height="6" fill="${COR[o.situacao]}"/>`;
      g += `<path d="M${xd} ${y + 2} l6 10 l-6 10 l-6 -10 z" fill="#17222c" stroke="#f8f8f6" stroke-width="1.5"><title>Entrega prometida: ${U.dmy(o.due)}</title></path></g>`;
    });
    return svg(W, H, g, 'Cronograma das ordens de produção');
  }

  /** Curva acumulada: peças comprometidas por semana de entrega × peças concluídas no plano. */
  function scurve(res) {
    const n = 11, W = 520, H = 216, ml = 46, mr = 26, mt = 12, mb = 26;
    let a = 0, b = 0;
    const c = [], p = [];
    for (let w = 0; w < n; w++) { a += res.comp[w].comprometido; b += res.comp[w].planejado; c.push(a); p.push(b); }
    const max = Math.max(...c, ...p) || 1;
    const x = (i) => ml + (i / (n - 1)) * (W - ml - mr);
    const y = (v) => mt + (1 - v / max) * (H - mt - mb);
    const pc = c.map((v, i) => r1(x(i)) + ',' + r1(y(v))).join(' ');
    const pp = p.map((v, i) => r1(x(i)) + ',' + r1(y(v))).join(' ');
    let gap = `M${r1(x(0))} ${r1(y(c[0]))} `;
    c.forEach((v, i) => (gap += `L${r1(x(i))} ${r1(y(v))} `));
    for (let i = n - 1; i >= 0; i--) gap += `L${r1(x(i))} ${r1(y(Math.min(p[i], c[i])))} `;
    const m0 = U.monday(res.ctx.db.meta.dataBase);
    let g = `<path d="${gap}Z" fill="#d3202f" opacity=".16"/>`;
    for (let i = 0; i < n; i++) g += `<text x="${r1(x(i))}" y="${H - 8}" text-anchor="middle">${i === 0 ? 'hoje' : U.dm(U.add(m0, 7 * i))}</text>`;
    g += `<line x1="${ml}" x2="${W - mr}" y1="${H - mb}" y2="${H - mb}" stroke="#17222c" stroke-width="1.2"/>`;
    [0, 0.5, 1].forEach((f) => (g += `<line x1="${ml}" x2="${W - mr}" y1="${r1(y(max * f))}" y2="${r1(y(max * f))}" stroke="#e4e8eb"/><text x="${ml - 6}" y="${r1(y(max * f) + 4)}" text-anchor="end">${U.num((max * f) / 1000)} mil</text>`));
    g += `<polyline points="${pc}" fill="none" stroke="#17222c" stroke-width="2" stroke-dasharray="6 4"/><polyline points="${pp}" fill="none" stroke="${COR.cobalto}" stroke-width="3"/>`;
    return svg(W, H, g, 'Peças comprometidas e concluídas no plano, acumuladas por semana');
  }

  /** Distribuição das datas de término nas simulações. */
  function histogram(samples, dueIdx, days) {
    const W = 520, H = 130, ml = 8, mr = 8, mt = 10, mb = 24;
    if (!samples.length) return '';
    const lo = Math.min(...samples, dueIdx), hi = Math.max(...samples, dueIdx);
    const n = Math.min(60, hi - lo + 1);
    const bw = (W - ml - mr) / n;
    const bins = new Array(n).fill(0);
    samples.forEach((s) => (bins[Math.min(n - 1, s - lo)]++));
    const max = Math.max(...bins);
    let g = '';
    bins.forEach((c, i) => {
      const day = lo + i, h = (c / max) * (H - mt - mb);
      const atrasa = day > dueIdx;
      g += `<rect x="${r1(ml + i * bw + 0.5)}" y="${r1(H - mb - h)}" width="${r1(Math.max(1, bw - 1))}" height="${r1(h)}" fill="${atrasa ? COR.atraso : COR.ok}"><title>${U.num((c / samples.length) * 100)}% das simulações terminam em ${days[Math.min(day, days.length - 1)] ? U.dm(days[Math.min(Math.max(day, 0), days.length - 1)].iso) : ''}</title></rect>`;
    });
    const xd = ml + (dueIdx - lo + 0.5) * bw;
    g += `<line x1="${r1(xd)}" x2="${r1(xd)}" y1="${mt - 4}" y2="${H - mb}" stroke="#17222c" stroke-width="2" stroke-dasharray="4 3"/><text x="${r1(Math.min(xd + 5, W - 70))}" y="${mt + 6}" class="lbl-i">Entrega</text>`;
    g += `<line x1="${ml}" x2="${W - mr}" y1="${H - mb}" y2="${H - mb}" stroke="#17222c"/>`;
    const lab = (d) => (days[Math.min(Math.max(d, 0), days.length - 1)] ? U.dm(days[Math.min(Math.max(d, 0), days.length - 1)].iso) : '');
    g += `<text x="${ml}" y="${H - 7}">${lab(lo)}</text><text x="${W - mr}" y="${H - 7}" text-anchor="end">${lab(hi)}</text>`;
    return svg(W, H, g, 'Distribuição da data de término');
  }

  /** Linhas semanais simples (OEE, refugo) com linha de meta. */
  function lineChart(rows, key, o) {
    const W = 520, H = 170, ml = 44, mr = 10, mt = 12, mb = 24;
    const vals = rows.map((r) => r[key]);
    const lo = Math.min(...vals, o.meta) * 0.92, hi = Math.max(...vals, o.meta) * 1.06;
    const x = (i) => ml + (i / (rows.length - 1)) * (W - ml - mr);
    const y = (v) => mt + (1 - (v - lo) / (hi - lo || 1)) * (H - mt - mb);
    const pts = vals.map((v, i) => r1(x(i)) + ',' + r1(y(v))).join(' ');
    let g = '';
    [lo, (lo + hi) / 2, hi].forEach((v) => (g += `<line x1="${ml}" x2="${W - mr}" y1="${r1(y(v))}" y2="${r1(y(v))}" stroke="#e4e8eb"/><text x="${ml - 6}" y="${r1(y(v) + 4)}" text-anchor="end">${U.num(v * 100, o.d || 0)}%</text>`));
    g += `<line x1="${ml}" x2="${W - mr}" y1="${r1(y(o.meta))}" y2="${r1(y(o.meta))}" stroke="#17222c" stroke-width="1.5" stroke-dasharray="5 4"/><text x="${W - mr}" y="${r1(y(o.meta) - 5)}" text-anchor="end" class="lbl-i">${o.metaLabel}</text>`;
    g += `<polyline points="${pts}" fill="none" stroke="${COR.cobalto}" stroke-width="2.6"/>`;
    rows.forEach((r, i) => { if (i % 3 === 0 || i === rows.length - 1) g += `<text x="${r1(x(i))}" y="${H - 7}" text-anchor="middle">${U.dm(r.semana)}</text>`; });
    return svg(W, H, g, o.label);
  }

  function otdBars(serie, meta) {
    const W = 520, H = 150, ml = 40, mr = 8, mt = 12, mb = 24;
    const s = serie.slice(-14);
    const bw = (W - ml - mr) / s.length;
    const y = (v) => mt + (1 - v) * (H - mt - mb);
    let g = '';
    [0, 0.5, 1].forEach((v) => (g += `<line x1="${ml}" x2="${W - mr}" y1="${r1(y(v))}" y2="${r1(y(v))}" stroke="#e4e8eb"/><text x="${ml - 6}" y="${r1(y(v) + 4)}" text-anchor="end">${v * 100}%</text>`));
    s.forEach((r, i) => {
      const v = r.n ? r.ok / r.n : 1;
      g += `<rect x="${r1(ml + i * bw + 2)}" y="${r1(y(v))}" width="${r1(bw - 4)}" height="${r1(H - mb - y(v))}" fill="${v >= meta ? COR.okF : v >= meta - 0.1 ? COR.riscoF : COR.atrasoF}"><title>${U.dm(r.w)}: ${r.ok} de ${r.n} entregas no prazo</title></rect>`;
      if (i % 3 === 0) g += `<text x="${r1(ml + i * bw + bw / 2)}" y="${H - 7}" text-anchor="middle">${U.dm(r.w)}</text>`;
    });
    g += `<line x1="${ml}" x2="${W - mr}" y1="${r1(y(meta))}" y2="${r1(y(meta))}" stroke="#17222c" stroke-width="1.5" stroke-dasharray="5 4"/>`;
    return svg(W, H, g, 'Pontualidade semanal das entregas passadas');
  }

  OPF.charts = { sparkline, loadChart, gantt, scurve, histogram, lineChart, otdBars, COR };
})();
