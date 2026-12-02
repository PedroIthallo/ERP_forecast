/*
 * Camada de acesso aos dados do ERP/CRM.
 *
 * Por padrão lê o banco fictício empacotado (data/erp-db.js → globalThis.ERP_DB).
 * Se uma URL de API for informada, busca o mesmo formato por HTTP (GET → JSON).
 * O resto do app só enxerga o objeto normalizado devolvido por OPF.db.normalize().
 */
(function () {
  'use strict';
  const OPF = (globalThis.OPF = globalThis.OPF || {});
  const U = OPF.util;

  function expand(t) {
    if (!t || !t.cols) return t || [];
    return t.rows.map((r) => {
      const o = {};
      for (let i = 0; i < t.cols.length; i++) o[t.cols[i]] = r[i];
      return o;
    });
  }

  function normalize(raw) {
    const d = { ...raw };
    ['apontamentos', 'paradas', 'entregas'].forEach((k) => (d[k] = expand(raw[k])));
    d.centroById = Object.fromEntries(d.centros.map((c) => [c.id, c]));
    d.clienteById = Object.fromEntries(d.clientes.map((c) => [c.id, c]));
    d.produtoByCod = Object.fromEntries(d.produtos.map((p) => [p.codigo, p]));
    d.maquinaById = Object.fromEntries(d.maquinas.map((m) => [m.id, m]));
    d.funcById = Object.fromEntries(d.funcionarios.map((f) => [f.id, f]));
    d.rotByProd = {};
    d.roteiros
      .slice()
      .sort((a, b) => a.seq - b.seq)
      .forEach((r) => (d.rotByProd[r.produto] = d.rotByProd[r.produto] || []).push(r));
    d.turnoById = Object.fromEntries(d.turnos.map((t) => [t.id, t]));
    return d;
  }

  const DB = (OPF.db = {
    expand,
    normalize,
    /** Carrega o snapshot. `apiUrl` é opcional. */
    async load(apiUrl) {
      let raw;
      if (apiUrl) {
        const r = await fetch(apiUrl, { headers: { Accept: 'application/json' } });
        if (!r.ok) throw new Error('A API respondeu ' + r.status + '. Confira a URL e as permissões (CORS).');
        raw = await r.json();
      } else {
        raw = globalThis.ERP_DB;
        if (!raw) throw new Error('Banco de dados local não encontrado (data/erp-db.js).');
      }
      for (const k of ['meta', 'centros', 'maquinas', 'funcionarios', 'produtos', 'roteiros', 'ops', 'apontamentos', 'parametros'])
        if (!raw[k]) throw new Error('Tabela ausente no banco de dados: ' + k);
      return normalize(raw);
    },
    counts(db) {
      return [
        ['Ordens de produção', db.ops.length], ['Pedidos de venda', db.pedidos.length], ['Oportunidades (CRM)', db.oportunidades.length],
        ['Clientes', db.clientes.length], ['Produtos e roteiros', db.produtos.length + ' / ' + db.roteiros.length],
        ['Centros e máquinas', db.centros.length + ' / ' + db.maquinas.length], ['Funcionários', db.funcionarios.length],
        ['Apontamentos', db.apontamentos.length], ['Paradas', db.paradas.length], ['Entregas passadas', db.entregas.length],
      ];
    },
    /** Acrescenta apontamentos importados de planilha ao histórico. */
    appendHistory(db, rows) {
      db.apontamentos = db.apontamentos.concat(rows);
      return db;
    },
  });

  void U;
})();
