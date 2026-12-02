/* Utilitários: datas ISO (UTC), formatação pt-BR, estatística e gerador pseudo-aleatório. */
(function () {
  'use strict';
  const OPF = (globalThis.OPF = globalThis.OPF || {});
  const DOW = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

  const U = (OPF.util = {
    DOW,
    MES,
    parse(iso) {
      const p = iso.split('-');
      return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2]));
    },
    iso(d) {
      return d.toISOString().slice(0, 10);
    },
    add(iso, n) {
      const d = U.parse(iso);
      d.setUTCDate(d.getUTCDate() + n);
      return U.iso(d);
    },
    diff(a, b) {
      return Math.round((U.parse(b) - U.parse(a)) / 864e5);
    },
    dow(iso) {
      return U.parse(iso).getUTCDay();
    },
    monday(iso) {
      return U.add(iso, -((U.dow(iso) + 6) % 7));
    },
    dm(iso) {
      return iso.slice(8, 10) + '/' + iso.slice(5, 7);
    },
    dmy(iso) {
      return iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4);
    },
    dayLabel(iso) {
      return DOW[U.dow(iso)] + ', ' + iso.slice(8, 10) + ' ' + MES[+iso.slice(5, 7) - 1];
    },
    num(n, d = 0) {
      if (n == null || !isFinite(n)) return '—';
      return Number(n).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
    },
    pct(x, d = 0) {
      return x == null || !isFinite(x) ? '—' : U.num(x * 100, d) + '%';
    },
    brl(x) {
      return x == null || !isFinite(x) ? '—' : 'R$ ' + U.num(Math.round(x));
    },
    clamp(x, a, b) {
      return Math.min(b, Math.max(a, x));
    },
    sum(a, f) {
      let s = 0;
      for (const x of a) s += f ? f(x) : x;
      return s;
    },
    mean(a) {
      return a.length ? U.sum(a) / a.length : 0;
    },
    std(a) {
      if (a.length < 2) return 0;
      const m = U.mean(a);
      return Math.sqrt(U.sum(a, (x) => (x - m) * (x - m)) / (a.length - 1));
    },
    mulberry32(a) {
      return function () {
        a |= 0;
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    },
    randn(rng) {
      let u = 0,
        v = 0;
      while (!u) u = rng();
      while (!v) v = rng();
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    },
    esc(s) {
      return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    },
    debounce(fn, ms) {
      let t;
      return (...a) => {
        clearTimeout(t);
        t = setTimeout(() => fn(...a), ms);
      };
    },
    clone(o) {
      return JSON.parse(JSON.stringify(o));
    },
  });
})();
