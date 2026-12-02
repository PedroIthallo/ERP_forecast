/* Estado, eventos e ciclo de renderização do OPForecast. */
(function () {
  'use strict';
  const OPF = globalThis.OPF;
  const U = OPF.util, E = OPF.engine, V = OPF.views;
  const $ = (s) => document.querySelector(s);

  const TABS = [['geral', 'Visão geral'], ['carga', 'Carga e prazos'], ['ordens', 'Ordens'], ['cenarios', 'Cenários'], ['demanda', 'Demanda'], ['historico', 'Histórico e qualidade'], ['dados', 'Dados']];
  const S = { db: null, hist: null, cfg: null, def: null, sim: [], res: null, baseRes: null, tab: 'geral', filtro: 'todas', busca: '', ganttTodos: false, sugestao: null, promessa: null, impactoCRM: null, apiUrl: '', erroApi: '', importado: '' };
  OPF.state = S;

  const ls = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch { /* armazenamento indisponível */ } },
    del(k) { try { localStorage.removeItem(k); } catch { /* idem */ } },
  };

  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('on');
    clearTimeout(toast.t);
    toast.t = setTimeout(() => t.classList.remove('on'), 3200);
  }

  const isDefault = () => JSON.stringify(S.cfg) === JSON.stringify(S.def) && !S.sim.length;

  function restoreCfg() {
    try {
      const saved = JSON.parse(ls.get('opf-cenario') || 'null');
      if (!saved) return U.clone(S.def);
      const c = U.clone(S.def);
      for (const k of Object.keys(c)) if (k !== 'centros' && k in saved && typeof saved[k] === typeof c[k]) c[k] = saved[k];
      for (const id of Object.keys(c.centros)) if (saved.centros && saved.centros[id]) Object.assign(c.centros[id], saved.centros[id]);
      return c;
    } catch { return U.clone(S.def); }
  }

  function recompute() {
    S.res = E.simulate(S.db, S.hist, S.cfg, S.sim);
    const igualBase = JSON.stringify(S.cfg) === JSON.stringify(S.def);
    S.baseRes = igualBase ? S.res : E.simulate(S.db, S.hist, S.def, S.sim);
    ls.set('opf-cenario', JSON.stringify(S.cfg));
  }

  function impactoCRM() {
    const off = U.clone(S.cfg), on = U.clone(S.cfg);
    off.incluirOportunidades = false;
    on.incluirOportunidades = true;
    const sem = E.simulate(S.db, S.hist, off, S.sim, { runs: 60 }).resumo;
    const rc = E.simulate(S.db, S.hist, on, S.sim, { runs: 60 });
    S.impactoCRM = { sem, com: rc.resumo, horas: U.sum(rc.ops.filter((o) => o.tipo === 'previsto'), (o) => o.totalHours) };
  }

  /* ---------- renderização ---------- */
  function chrome() {
    const m = S.db.meta;
    $('#fonte').innerHTML = `<strong>${U.esc(m.empresa)}</strong> · ${U.esc(m.fonte)}<br>Dados de ${U.dmy(m.dataBase)}, ${m.geradoEm.slice(11, 16)}`;
    const alt = !isDefault();
    const p = $('#pill-cenario');
    p.textContent = alt ? 'Cenário alterado' : 'Cenário de hoje';
    p.classList.toggle('on', alt);
    $('#tabs').innerHTML = TABS.map(([k, t]) => {
      const n = k === 'ordens' && S.res ? S.res.resumo.atrasam : 0;
      return `<button role="tab" type="button" data-tab="${k}" aria-selected="${S.tab === k}" id="tab-${k}">${t}${n ? `<span class="cnt atraso" title="Ordens que atrasam">${n}</span>` : ''}</button>`;
    }).join('');
  }

  function render() {
    chrome();
    if (S.tab === 'demanda') impactoCRM();
    $('#view').innerHTML = V[S.tab](S);
    $('#view').setAttribute('aria-labelledby', 'tab-' + S.tab);
  }

  function refreshScenario() {
    chrome();
    const box = $('#cen-res');
    if (box) box.innerHTML = V.cenarioResultado(S);
    if (S.drawerOp != null) fillDrawer();
  }

  /* ---------- gaveta ---------- */
  let lastFocus = null;
  function fillDrawer() {
    const d = $('#drawer');
    const top = d.scrollTop;
    d.innerHTML = V.drawer(S, S.drawerOp);
    d.scrollTop = top;
  }
  function openDrawer(id) {
    lastFocus = document.activeElement;
    S.drawerOp = id;
    fillDrawer();
    $('#drawer').classList.add('on');
    $('#scrim').classList.add('on');
    $('#drawer').scrollTop = 0;
    $('#drawer').focus();
  }
  function closeDrawer() {
    S.drawerOp = null;
    $('#drawer').classList.remove('on');
    $('#scrim').classList.remove('on');
    if (lastFocus && document.contains(lastFocus)) lastFocus.focus();
  }

  /* ---------- dados ---------- */
  async function carregar(apiUrl, silencioso) {
    try {
      const db = await OPF.db.load(apiUrl || undefined);
      S.db = db;
      S.hist = OPF.history.analyze(db);
      S.def = E.defaultConfig(db);
      S.cfg = restoreCfg();
      S.sim = [];
      S.sugestao = null;
      S.promessa = null;
      S.erroApi = '';
      recompute();
      if (!silencioso) toast('Dados recarregados do ERP.');
      return true;
    } catch (e) {
      S.erroApi = e.message || String(e);
      return false;
    }
  }

  async function boot() {
    S.apiUrl = ls.get('opf-api') || '';
    let ok = await carregar(S.apiUrl, true);
    if (!ok && S.apiUrl) {
      const erro = S.erroApi;
      ok = await carregar('', true);
      S.erroApi = erro + ' Usando os dados de demonstração.';
    }
    if (!ok) {
      $('#view').innerHTML = `<div class="erro"><b>Não foi possível carregar os dados.</b><br>${U.esc(S.erroApi)}</div>`;
      return;
    }
    const t = ls.get('opf-aba');
    if (t && TABS.some((x) => x[0] === t)) S.tab = t;
    render();
  }

  /* ---------- cenário ---------- */
  function setPath(path, val) {
    const k = path.split('.');
    let o = S.cfg;
    for (let i = 0; i < k.length - 1; i++) o = o[k[i]];
    o[k[k.length - 1]] = val;
  }
  const recomputeSoon = U.debounce(() => { recompute(); refreshScenario(); }, 90);
  const OUT = { 'r-ganho': (c) => U.pct(c.ganhoEficiencia), 'r-ref': (c) => U.pct(c.reducaoRefugo), 'r-sab': (c) => U.num(c.horasSabado) + ' h', 'r-par': (c) => String(c.maxParalelo) };

  function onCfgInput(el) {
    const path = el.dataset.cfg;
    const v = el.type === 'checkbox' ? el.checked : el.dataset.num ? Number(el.value) : el.value;
    setPath(path, v);
    S.sugestao = null;
    if (OUT[el.id]) $('#' + el.id.replace('r-', 'o-')).textContent = OUT[el.id](S.cfg);
    recomputeSoon();
  }

  /* ---------- eventos ---------- */
  document.addEventListener('click', async (e) => {
    const t = e.target;
    const op = t.closest('[data-op]');
    if (op) { openDrawer(op.dataset.op); return; }
    const tab = t.closest('[data-tab]');
    if (tab) { S.tab = tab.dataset.tab; ls.set('opf-aba', S.tab); render(); $('#view').scrollIntoView({ block: 'start' }); return; }
    const fil = t.closest('[data-filtro]');
    if (fil) { S.filtro = fil.dataset.filtro; render(); return; }
    const st = t.closest('[data-step]');
    if (st) {
      const path = st.dataset.step;
      const cur = path.split('.').reduce((o, k) => o[k], S.cfg);
      const nv = U.clamp(cur + Number(st.dataset.d), 0, 3);
      setPath(path, nv);
      st.parentElement.querySelector('output').textContent = nv;
      S.sugestao = null;
      recomputeSoon();
      return;
    }
    const a = t.closest('[data-act]');
    if (!a) { if (t.id === 'scrim') closeDrawer(); return; }
    switch (a.dataset.act) {
      case 'fechar': closeDrawer(); break;
      case 'gantt-todos': S.ganttTodos = !S.ganttTodos; render(); break;
      case 'reset-cenario': S.cfg = U.clone(S.def); S.sim = []; S.sugestao = null; recompute(); render(); toast('Cenário de hoje restaurado.'); break;
      case 'sugerir':
        a.disabled = true;
        a.textContent = 'Calculando…';
        await new Promise((r) => setTimeout(r, 30));
        S.sugestao = E.suggest(S.db, S.hist, S.cfg, S.sim);
        refreshScenario();
        break;
      case 'aplicar-sug':
        S.cfg = S.sugestao.cfg;
        S.sugestao = null;
        recompute();
        render();
        toast('Reforços aplicados ao cenário.');
        break;
      case 'incluir-sim': {
        const p = S.promessa;
        S.sim.push({ numero: 'SIM-' + (S.sim.length + 1), produto: p.produto, qtd: p.qtd, entrega: p.desejada, cliente: 'novo', prioridade: 'B', status: 'simulada', progresso: {} });
        S.promessa = null;
        recompute();
        render();
        toast('Pedido simulado incluído no plano.');
        break;
      }
      case 'usar-demo': ls.del('opf-api'); S.apiUrl = ''; if (await carregar('')) render(); break;
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && S.drawerOp != null) { closeDrawer(); return; }
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('[data-op][tabindex]')) { e.preventDefault(); openDrawer(e.target.dataset.op); return; }
    if (e.key === 'Tab' && S.drawerOp != null) {
      const f = [...$('#drawer').querySelectorAll('button, [href], input, select, [tabindex]:not([tabindex="-1"])')];
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === $('#drawer'))) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });

  document.addEventListener('input', (e) => {
    const el = e.target;
    if (el.dataset && el.dataset.cfg && (el.type === 'range')) onCfgInput(el);
    else if (el.id === 'busca') {
      S.busca = el.value;
      const html = V.ordens(S);
      const tmp = document.createElement('div');
      tmp.innerHTML = html;
      $('#ordens-lista').innerHTML = tmp.querySelector('#ordens-lista').innerHTML;
    } else if (el.id === 'crm-prob') $('#crm-pv').textContent = U.pct(Number(el.value));
  });

  document.addEventListener('change', async (e) => {
    const el = e.target;
    if (el.dataset && el.dataset.cfg && el.type !== 'range') onCfgInput(el);
    else if (el.id === 'crm-inc') { S.cfg.incluirOportunidades = el.checked; S.sugestao = null; recompute(); render(); }
    else if (el.id === 'crm-prob') { S.cfg.probMin = Number(el.value); recompute(); render(); }
    else if (el.id === 'arq') {
      const files = [...el.files];
      if (!files.length) return;
      try {
        const { rows, lidas } = await OPF.importer.importar(files, S.db);
        if (!rows.length) { S.importado = `Nenhuma linha aproveitável em ${lidas} lidas. Confira os nomes das colunas.`; }
        else {
          OPF.db.appendHistory(S.db, rows);
          S.hist = OPF.history.analyze(S.db);
          recompute();
          S.importado = `${rows.length} de ${lidas} linhas entraram no histórico. Disponibilidade, ritmo e refugo foram recalculados.`;
        }
      } catch (err) { S.importado = 'Erro ao importar: ' + err.message; }
      render();
    }
  });

  document.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (e.target.id === 'form-prom') {
      const produto = $('#prom-prod').value, qtd = Number($('#prom-qtd').value), desejada = $('#prom-data').value;
      if (!qtd || !desejada) return;
      const r = E.promise(S.db, S.hist, S.cfg, S.sim, { produto, qtd, entrega: desejada, cliente: 'novo', prioridade: 'B', status: 'simulada', progresso: {} });
      S.promessa = { ...r, produto, qtd, desejada };
      $('#prom-res').innerHTML = V.promessa(S);
    } else if (e.target.id === 'form-api') {
      const url = $('#api-url').value.trim();
      S.apiUrl = url;
      if (await carregar(url)) { if (url) ls.set('opf-api', url); else ls.del('opf-api'); }
      render();
    }
  });

  $('#btn-recarregar').addEventListener('click', async () => { if (await carregar(S.apiUrl)) render(); else render(); });
  $('#btn-imprimir').addEventListener('click', () => window.print());

  boot();
})();
