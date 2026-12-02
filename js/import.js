/*
 * Importação opcional de planilhas de produção (xlsx, csv, json) para o histórico de apontamentos.
 * A biblioteca SheetJS só é baixada quando alguém importa um .xlsx.
 */
(function () {
  'use strict';
  const OPF = (globalThis.OPF = globalThis.OPF || {});
  const U = OPF.util;

  const KEYS = {
    mes: ['mês', 'mes'], dia: ['dia'], setor: ['setor'], maquina: ['máquina', 'maquina'], operador: ['operadores', 'operador'], op: ['op'],
    produto: ['produto + processo', 'produto'], total: ['total/horas', 'total horas', 'horas totais'], paradas: ['hrs/paradas', 'horas paradas', 'paradas'],
    qtd: ['quant.', 'quant', 'quantidade'], perf: ['perf'], ref: ['ref', 'refugo'],
  };
  const norm = (h) => String(h).trim().toLowerCase().replace(/\s+/g, ' ');
  const val = (row, k) => {
    const key = Object.keys(row).find((h) => KEYS[k].includes(norm(h)));
    return key === undefined ? null : row[key];
  };
  function horas(x) {
    if (x == null || x === '' || x === '-') return 0;
    if (typeof x === 'number') return x <= 1 ? x * 24 : x; // fração de dia do Excel ou horas decimais
    const s = String(x).trim();
    if (s.includes(':')) {
      const [h, m, sec] = s.split(':').map(Number);
      return (h || 0) + (m || 0) / 60 + (sec || 0) / 3600;
    }
    const n = parseFloat(s.replace(',', '.'));
    return isFinite(n) ? n : 0;
  }
  function numero(x) {
    if (typeof x === 'number') return isFinite(x) ? x : 0;
    if (x == null || x === '-' || String(x).includes('#')) return 0;
    let s = String(x).trim();
    const pct = s.endsWith('%');
    s = s.replace('%', '').replace(/\./g, '').replace(',', '.');
    const n = parseFloat(s);
    return isFinite(n) ? (pct ? n / 100 : n) : 0;
  }
  const CENTRO_POR_TEXTO = [[/usin|torn/i, 'USI'], [/fres/i, 'FRE'], [/inj/i, 'INJ'], [/ros/i, 'ROS'], [/ret/i, 'RET'], [/mont|insp|embal/i, 'MON']];

  function paraApontamento(row, db) {
    const mq = String(val(row, 'maquina') || '').trim().toUpperCase();
    const maq = db.maquinaById[mq];
    let centro = maq ? maq.centro : null;
    if (!centro) {
      const t = String(val(row, 'setor') || '') + ' ' + mq;
      const m = CENTRO_POR_TEXTO.find(([re]) => re.test(t));
      centro = m ? m[1] : null;
    }
    const qtd = numero(val(row, 'qtd'));
    const hTotal = horas(val(row, 'total'));
    if (!centro || qtd <= 0 || hTotal <= 0) return null;
    const hParada = Math.min(hTotal, horas(val(row, 'paradas')));
    const prodTxt = String(val(row, 'produto') || '');
    const cod = db.produtos.find((p) => prodTxt.includes(p.codigo));
    const mes = Math.round(numero(val(row, 'mes'))), dia = Math.round(numero(val(row, 'dia')));
    if (!mes || !dia) return null;
    const base = db.meta.dataBase;
    const ano = mes > +base.slice(5, 7) ? +base.slice(0, 4) - 1 : +base.slice(0, 4);
    let ref = numero(val(row, 'ref'));
    if (ref > qtd) ref = 0;
    const perf = numero(val(row, 'perf'));
    return {
      data: `${ano}-${U.pad(mes)}-${U.pad(dia)}`, maquina: mq || centro, centro, turno: 'A', operador: String(val(row, 'operador') || '—'), op: String(val(row, 'op') ?? ''),
      produto: cod ? cod.codigo : prodTxt.split('-')[0].trim(), seq: 1, qtd, refugo: ref, hTotal, hParada, perf: perf > 0 && perf <= 1.5 ? perf : 0.85, origem: 'planilha',
    };
  }
  U.pad = U.pad || ((n) => String(n).padStart(2, '0'));

  function carregarXlsx() {
    if (globalThis.XLSX) return Promise.resolve();
    return new Promise((ok, no) => {
      const s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';
      s.onload = ok;
      s.onerror = () => no(new Error('Não foi possível carregar o leitor de xlsx. Verifique a conexão ou use um arquivo .csv.'));
      document.head.appendChild(s);
    });
  }

  async function ler(file) {
    const ext = file.name.split('.').pop().toLowerCase();
    if (ext === 'json') return JSON.parse(await file.text());
    if (ext === 'csv') {
      const [h, ...ls] = (await file.text()).trim().split(/\r?\n/);
      const sep = h.includes(';') ? ';' : ',';
      const hs = h.split(sep).map((x) => x.trim());
      return ls.map((l) => Object.fromEntries(l.split(sep).map((v, i) => [hs[i], v.trim()])));
    }
    await carregarXlsx();
    const wb = globalThis.XLSX.read(await file.arrayBuffer(), { type: 'array' });
    const nome = wb.SheetNames.find((n) => /produ/i.test(n)) || wb.SheetNames[0];
    return globalThis.XLSX.utils.sheet_to_json(wb.Sheets[nome], { defval: null });
  }

  async function importar(files, db) {
    const rows = [];
    let lidas = 0;
    for (const f of files) {
      const linhas = await ler(f);
      lidas += linhas.length;
      for (const l of linhas) {
        const r = l && typeof l === 'object' ? paraApontamento(l, db) : null;
        if (r) rows.push(r);
      }
    }
    return { rows, lidas };
  }

  OPF.importer = { importar, paraApontamento, horas };
})();
