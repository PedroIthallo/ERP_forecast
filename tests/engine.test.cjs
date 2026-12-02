const test = require('node:test');
const assert = require('node:assert');
const root = __dirname + '/../';
['js/util.js', 'js/db.js', 'js/history.js', 'js/engine.js', 'js/import.js', 'data/erp-db.js'].forEach((f) => require(root + f));
const OPF = globalThis.OPF;
let db, hist, cfg;
test.before(async () => { db = await OPF.db.load(); hist = OPF.history.analyze(db); cfg = OPF.engine.defaultConfig(db); });

test('histórico entrega parâmetros plausíveis', () => {
  for (const c of db.centros) {
    const x = hist.centers[c.id];
    assert.ok(x.avail > 0.5 && x.avail < 1, c.id + ' disponibilidade');
    assert.ok(x.oee > 0.4 && x.oee < 1, c.id + ' OEE');
  }
});

test('plano é determinístico e consistente', () => {
  const a = OPF.engine.simulate(db, hist, cfg, []);
  const b = OPF.engine.simulate(db, hist, cfg, []);
  assert.deepStrictEqual(a.resumo, b.resumo);
  assert.strictEqual(a.resumo.n, db.ops.length);
  assert.strictEqual(a.resumo.noPrazo + a.resumo.emRisco + a.resumo.atrasam, a.resumo.n);
  for (const o of a.ops) assert.ok(o.pOnTime >= 0 && o.pOnTime <= 1);
});

test('nenhum dia consome mais horas que a capacidade', () => {
  const r = OPF.engine.simulate(db, hist, cfg, [], { runs: 0 });
  for (const c of db.centros) r.days.forEach((d) => {
    const used = r.det.load[c.id][d.i].reduce((s, x) => s + x[1], 0);
    assert.ok(used <= r.ctx.cap[c.id][d.i].h + 1e-6, `${c.id} ${d.iso}`);
  });
});

test('feriado e fim de semana não têm capacidade; sábado extra tem', () => {
  const r = OPF.engine.simulate(db, hist, cfg, [], { runs: 0 });
  const natal = r.days.find((d) => d.iso === '2026-12-25');
  const sab = r.days.find((d) => d.dow === 6);
  assert.strictEqual(r.ctx.cap.USI[natal.i].h, 0);
  assert.strictEqual(r.ctx.cap.USI[sab.i].h, 0);
  const c2 = JSON.parse(JSON.stringify(cfg)); c2.centros.USI.sabado = true;
  const r2 = OPF.engine.simulate(db, hist, c2, [], { runs: 0 });
  assert.ok(r2.ctx.cap.USI[sab.i].h > 0);
});

test('manutenção e férias reduzem a capacidade', () => {
  const r = OPF.engine.simulate(db, hist, cfg, [], { runs: 0 });
  const d = r.days.find((x) => x.iso === '2026-12-09'); // ROS002 em manutenção
  const normal = r.days.find((x) => x.iso === '2026-12-02');
  assert.ok(r.ctx.cap.ROS[d.i].h < r.ctx.cap.ROS[normal.i].h);
  const sem = JSON.parse(JSON.stringify(cfg)); sem.manutencao = false;
  const r2 = OPF.engine.simulate(db, hist, sem, [], { runs: 0 });
  assert.ok(r2.ctx.cap.ROS[d.i].h > r.ctx.cap.ROS[d.i].h);
});

test('reforços não pioram o resultado e a sugestão reduz atrasos', () => {
  const base = OPF.engine.simulate(db, hist, cfg, [], { runs: 0 }).resumo;
  const s = OPF.engine.suggest(db, hist, cfg, []);
  assert.ok(s.depois.late <= s.antes.late);
  const r = OPF.engine.simulate(db, hist, s.cfg, [], { runs: 0 }).resumo;
  assert.ok(r.horasFaltam <= base.horasFaltam);
  assert.ok(r.custoExtra >= 0);
});

test('pedido novo não prometido antes do que a capacidade permite', () => {
  const p = OPF.engine.promise(db, hist, cfg, [], { produto: 'EIX-1040', qtd: 3000, entrega: '2026-12-23', cliente: 'novo', status: 'simulada', progresso: {} });
  assert.ok(p.maisCedoIdx >= 1);
  assert.ok(p.horas > 0);
});

test('importador converte durações e linhas', () => {
  assert.strictEqual(OPF.importer.horas('3:19:00').toFixed(2), '3.32');
  assert.strictEqual(OPF.importer.horas(0.5), 12);
  const r = OPF.importer.paraApontamento({ 'MÊS': 11, DIA: 5, 'MÁQUINA': 'ROS001', Operadores: 'X', OP: '1', 'PRODUTO + PROCESSO': 'CON-6010-Rosca M3', 'TOTAL/HORAS': '9:00:00', 'HRS/PARADAS': '1:00:00', 'QUANT.': 500, REF: 5 }, db);
  assert.strictEqual(r.centro, 'ROS');
  assert.strictEqual(r.produto, 'CON-6010');
  assert.strictEqual(r.hTotal, 9);
});
