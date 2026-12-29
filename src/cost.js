// Ledger entries are integer cents. Measurements are rounded on each side
// to three decimals before differencing to match the visible schedule.
const Price = (() => {
  const DX = typeof LineDelta === "undefined" ? require("./dxf.js") : LineDelta;
  const model = (o) => !["TEXT", "DIMENSION"].includes(o.type);
  const terms = new Map([
    ["Terrace", ["area", 8000, true]],
    ["Screen", ["length", 6500, true]],
    ["Benches", ["count", 14500, true]],
    ["Storage", ["area", 25000, false]],
    ["Planter", ["count", 4800, false]],
  ]);
  const units = { area: "m²", length: "m", count: "ea" };
  function cents(s) {
    if (!/^\d{1,7}(\.\d{1,2})?$/.test(String(s).trim()))
      throw Error("Enter a nonnegative price up to 9,999,999.99 / 单价仅支持非负数和两位小数");
    return Math.round(Number(s) * 100);
  }
  const tags = (o) => o.id || "?";
  function parse(s, override) {
    let a = DX.parseDXF(s);
    if (!a.unit) {
      if (![1, 4, 6].includes(override))
        throw Error("Unitless DXF. Declare its units before pricing. / 图纸未声明单位，请先指定单位。");
      const f = { 1: 25.4, 4: 1, 6: 1000 }[override];
      a.items = a.items.map((o) => {
        const v = { ...o, pts: o.pts.map(([x, y]) => [x * f, y * f]), r: o.r * f, size: o.size * f };
        return { ...v, ...DX.stats(v) };
      });
      a.unit = override;
      a.forced = true;
    }
    if (!a.items.some(model)) throw Error("No measurable model geometry / 缺少可计量图元");
    return a;
  }
  function crossed(a, b, c, d) {
    const orient = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
    const side = (p, q, r) => Math.sign(orient(p, q, r));
    return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
  }
  function areaIssue(o) {
    if (o.type === "CIRCLE") return "";
    if (!o.closed || o.pts.length < 3 || !o.area) return "open";
    const p = o.pts,
      n = p.length;
    if (n > 600) return "complex";
    for (let i = 0; i < n; i++)
      for (let k = i + 2; k < n; k++) {
        if (k === n - 1 && !i) continue;
        if (crossed(p[i], p[(i + 1) % n], p[k], p[(k + 1) % n])) return "cross";
      }
    return "";
  }
  // This intentionally reports broad-phase bounds, never silently unions drawing objects.
  function flagsFor(list) {
    const seen = new Set(),
      out = new Set(),
      area = new Set();
    let checked = 0;
    for (const x of list) {
      let k = DX.key(x, 0.01);
      if (seen.has(k)) out.add("duplicate");
      seen.add(k);
      const bad = areaIssue(x);
      if (bad) area.add(bad);
    }
    const sorted = list.slice().sort((a, b) => a.box[0] - b.box[0]);
    outer: for (let i = 0; i < sorted.length; i++)
      for (let j = i + 1; j < sorted.length; j++) {
        const a = sorted[i].box,
          b = sorted[j].box;
        if (b[0] >= a[2] - 0.001) break;
        if (++checked > 100000) {
          area.add("complex");
          break outer;
        }
        if (Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > 0.001) {
          area.add("overlap");
          break outer;
        }
      }
    return { general: [...out], area: [...area] };
  }
  function summarize(row) {
    const m = row.method;
    let warnings = new Set(row.checks.flatMap((f) => [...f.general, ...(m === "area" ? f.area : [])]));
    if (row.audit) warnings.add("partial");
    const qty = (arr) =>
      Math.round(
        arr.reduce((s, o) => s + (m === "count" ? 1 : m === "area" ? o.area / 1e6 : o.length / 1000), 0) *
          1000,
      );
    const a = qty(row.sides[0]),
      b = qty(row.sides[1]),
      delta = b - a;
    const block =
      ["open", "cross"].some((e) => warnings.has(e)) ||
      !Number.isSafeInteger(delta) ||
      !Number.isSafeInteger(a) ||
      !Number.isSafeInteger(b) ||
      !Number.isSafeInteger(row.rate * delta) ||
      Math.max(a, b) > 1e12;
    if (block && !warnings.has("cross") && !warnings.has("open")) warnings.add("range");
    const amount = block
      ? null
      : Math.sign(delta) * Math.floor((Math.abs(delta) * row.rate + 500) / 1000);
    const ready = !block && (!warnings.size || row.ack) && row.rate != null;
    const state = row.status === "out" ? "out" : row.status === "in" && ready ? "in" : "hold";
    return {
      a: a / 1000,
      b: b / 1000,
      delta: delta / 1000,
      amount: row.rate == null ? null : amount,
      ready,
      state,
      block,
      warnings: [...warnings],
      unit: units[m],
    };
  }
  function project(srcA, srcB, { names = ["A.dxf", "B.dxf"], demo = false, override = 0 } = {}) {
    const A = parse(srcA, override),
      B = parse(srcB, override),
      comp = DX.compare(A, B),
      affected = new Set();
    for (const { a, b } of comp.changes) for (const x of [a, b]) if (x && model(x)) affected.add(x.layer);
    const audit = Object.keys(A.skipped).length + Object.keys(B.skipped).length;
    const groups = new Map([...affected].map((name) => [name, [[], []]]));
    for (const [i, side] of [A, B].entries())
      for (const x of side.items) if (model(x) && affected.has(x.layer)) groups.get(x.layer)[i].push(x);
    if (groups.size > 350) throw Error("Use ≤350 changed layers / 请分批导入，变更图层最多 350 个");
    const rows = [];
    for (const [name, sides] of groups) {
      const all = sides.flat(),
        [method, rate, include] =
          demo && terms.has(name)
            ? terms.get(name)
            : [all.every((o) => o.closed) ? "area" : "length", null, false];
      const row = {
        name,
        sides,
        method,
        rate,
        status: include ? "in" : "hold",
        checks: sides.map(flagsFor),
        ack: false,
        audit,
      };
      if (!summarize(row).ready) row.status = "hold";
      rows.push(row);
    }
    const sort = [...terms.keys()];
    if (demo) rows.sort((a, b) => sort.indexOf(a.name) - sort.indexOf(b.name));
    const all = [...A.items, ...B.items];
    const bounds = all.reduce(
      (s, o) => [
        Math.min(s[0], o.box[0]),
        Math.min(s[1], o.box[1]),
        Math.max(s[2], o.box[2]),
        Math.max(s[3], o.box[3]),
      ],
      [Infinity, Infinity, -Infinity, -Infinity],
    );
    return { A, B, comp, rows, bounds, names, srcA, srcB, demo, audit };
  }
  function total(rows) {
    return rows.reduce((sum, r) => {
      const s = summarize(r);
      return sum + (s.state === "in" ? s.amount : 0);
    }, 0);
  }
  return { project, cents, summarize, total, tags, units, labels: DX.labels };
})();
if (typeof module !== "undefined") module.exports = Price;
