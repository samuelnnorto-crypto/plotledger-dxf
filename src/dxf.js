/* Coordinates are in millimetres after parsing. Unitless pairs stay in drawing units. */
const LineDelta = (() => {
  const TAU = 2 * Math.PI;
  const factors = { 0: 1, 1: 25.4, 2: 304.8, 4: 1, 5: 10, 6: 1000, 7: 1000000, 10: 914.4, 14: 100 };
  const labels = { 0: "u", 1: "in", 2: "ft", 4: "mm", 5: "cm", 6: "m", 7: "km", 10: "yd", 14: "dm" };
  const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const norm = (a) => ((a % 360) + 360) % 360;
  const types = new Set(["LINE", "LWPOLYLINE", "CIRCLE", "ARC", "TEXT", "DIMENSION"]);
  const midpoint = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  function parseDXF(text) {
    if (/AutoCAD Binary DXF|[\u0000]/.test(text)) throw Error("ASCII DXF only / 请先另存为文本 DXF");
    const lines = text
      .replace(/^\ufeff/, "")
      .replace(/\r\n?/g, "\n")
      .split("\n");
    while (lines.length && !lines.at(-1).trim()) lines.pop();
    if (!lines.length || lines.length % 2 || lines.length > 700000)
      throw Error("Incomplete or oversized DXF / DXF 不完整或过大");
    let inEntities = false,
      found = false,
      eof = false,
      unit = 0,
      rec = null,
      skipped = {},
      items = [],
      vertices = 0;
    let increment = (k) => (skipped[k] = (skipped[k] || 0) + 1);
    function commit() {
      if (!rec) return;
      const { type, fields: g } = rec;
      rec = null;
      const raw = (k, fallback) => g.get(k)?.[0] ?? fallback;
      if (raw(67) === "1" || (raw(410) && raw(410).toLowerCase() !== "model")) {
        increment("paper space");
        return;
      }
      if (!types.has(type)) {
        increment("other " + type);
        return;
      }
      const numeric = (v) => {
        if (v == null || v === "" || !Number.isFinite(+v) || Math.abs(+v) > 1e12)
          throw Error("Invalid DXF number / 图元坐标无效");
        return +v;
      };
      const val = (k, fallback) => numeric(raw(k, fallback));
      if (
        val(210, 0) !== 0 ||
        val(220, 0) !== 0 ||
        val(230, 1) !== 1 ||
        val(30, 0) !== 0 ||
        val(31, 0) !== 0 ||
        val(38, 0) !== 0 ||
        val(39, 0) !== 0
      ) {
        increment("3D " + type);
        return;
      }
      let f = factors[unit],
        pts = [],
        r = 0,
        angle = 0,
        sweep = 0,
        closed = false,
        label = "",
        size = 0;
      const p = (k) => [f * val(k), f * val(k + 10)];
      if (type === "LINE") pts = [p(10), p(11)];
      if (type === "LWPOLYLINE") {
        if (g.get(42)?.some((v) => numeric(v) !== 0)) {
          increment("curved polyline");
          return;
        }
        const xs = g.get(10) || [],
          ys = g.get(20) || [];
        if (xs.length !== ys.length || xs.length < 2 || val(90, xs.length) !== xs.length)
          throw Error("Bad polyline / 多段线顶点不完整");
        pts = xs.map((x, i) => [numeric(x) * f, numeric(ys[i]) * f]);
        closed = !!(val(70, 0) & 1);
        if (closed && pts.length > 2 && distance(pts[0], pts.at(-1)) === 0) pts.pop();
      }
      if (type === "CIRCLE" || type === "ARC") {
        pts = [p(10)];
        r = f * val(40);
        if (r <= 0) throw Error("Bad radius / 半径无效");
        if (type === "ARC") {
          angle = norm(val(50));
          sweep = norm(val(51) - angle);
          if (!sweep) {
            increment("empty arc");
            return;
          }
        } else {
          closed = true;
          sweep = 360;
        }
      }
      if (type === "TEXT") {
        pts = [p((val(72, 0) || val(73, 0)) && g.has(11) ? 11 : 10)];
        label = raw(1, "");
        size = f * val(40, 1);
        angle = norm(val(50, 0));
      }
      if (type === "DIMENSION") {
        if (![0, 1].includes(val(70, 0) & 7) || !g.has(13) || !g.has(14)) {
          increment("other dimension");
          return;
        }
        pts = [p(13), p(14)];
        label = raw(1, "<>");
        angle = norm(val(50, 0));
        size =
          (val(70) & 7) === 1
            ? distance(...pts)
            : Math.abs(
                (pts[1][0] - pts[0][0]) * Math.cos((angle * TAU) / 360) +
                  (pts[1][1] - pts[0][1]) * Math.sin((angle * TAU) / 360),
              );
      }
      vertices += pts.length;
      if (vertices > 65000 || items.length >= 10000)
        throw Error("Use a smaller selection (≤10,000 entities) / 请选用较小的图纸");
      if (r + size + Math.max(...pts.slice(0, 3).flat().map(Math.abs)) > 1e14)
        throw Error("Coordinate range / 坐标范围过大");
      let shape = {
        type,
        layer: raw(8, "0"),
        id: raw(5, "").toUpperCase(),
        pts,
        r,
        angle,
        sweep,
        closed,
        label,
        size,
      };
      items.push({ ...shape, ...stats(shape) });
    }
    for (let i = 0; i < lines.length; i += 2) {
      if (!/^\s*\d+\s*$/.test(lines[i])) throw Error("Invalid DXF group / 无效 DXF 组码");
      const k = Number(lines[i]),
        v = lines[i + 1].trim();
      if (k === 9 && v === "$INSUNITS" && !found) {
        unit = Number(lines[i + 3]);
        if (!Object.hasOwn(factors, unit)) throw Error("Unsupported units / 请转成毫米后重试");
      }
      if (k === 0) {
        if (inEntities) commit();
        if (v === "EOF") {
          eof = true;
          break;
        }
        if (v === "ENDSEC") {
          inEntities = false;
          continue;
        }
        if (v === "SECTION" && lines[i + 3]?.trim() === "ENTITIES") {
          inEntities = found = true;
          i += 2;
          continue;
        }
        if (inEntities) rec = { type: v, fields: new Map() };
      } else if (rec) {
        if (!rec.fields.has(k)) rec.fields.set(k, []);
        rec.fields.get(k).push(v);
      }
    }
    if (!found || !eof || inEntities) throw Error("Missing ENTITIES or EOF / DXF 不完整");
    if (!items.length && Object.keys(skipped).length)
      throw Error("No supported 2D entities / 没有支持的二维图元");
    return { items, skipped, unit };
  }
  function stats(o) {
    let length = 0,
      area = 0;
    const { pts, r, closed, type, sweep } = o;
    let x1 = Infinity,
      x2 = -Infinity,
      y1 = Infinity,
      y2 = -Infinity;
    pts.forEach(([x, y], i) => {
      x1 = Math.min(x1, x - r);
      x2 = Math.max(x2, x + r);
      y1 = Math.min(y1, y - r);
      y2 = Math.max(y2, y + r);
      if (i || closed) {
        const prev = pts.at(i - 1);
        length += distance(prev, pts[i]);
        area += (prev[0] - pts[0][0]) * (y - pts[0][1]) - (x - pts[0][0]) * (prev[1] - pts[0][1]);
      }
    });
    if (r) length = (TAU * r * sweep) / 360;
    if (type === "DIMENSION") length = 0;
    area = !closed ? 0 : r ? Math.PI * r * r : Math.abs(area) / 2;
    return { length, area, box: [x1, y1, x2, y2], center: midpoint([x1, y1], [x2, y2]) };
  }
  // Linear-time minimal cyclic rotation handles a changed start vertex on closed paths.
  function minimal(a) {
    let i = 0,
      j = 1,
      k = 0,
      n = a.length;
    while (i < n && j < n && k < n) {
      const x = a[(i + k) % n],
        y = a[(j + k) % n];
      if (x === y) {
        k++;
        continue;
      }
      if (x > y) {
        i += k + 1;
        if (i === j) i++;
      } else {
        j += k + 1;
        if (i === j) j++;
      }
      k = 0;
    }
    const s = Math.min(i, j);
    return a.slice(s).concat(a.slice(0, s)).join(";");
  }
  function key(o, grid) {
    const q = (n) => Math.round(n / grid);
    let s = o.pts.map((p) => p.map(q).join(","));
    const join = (a) => (o.closed ? minimal(a) : a.join(";"));
    let forward = join(s),
      back = join(s.reverse());
    return JSON.stringify([
      o.type,
      o.layer,
      o.closed,
      o.label,
      q(o.r),
      q(o.size),
      o.angle.toFixed(6),
      o.sweep.toFixed(6),
      [forward, back].sort()[0],
    ]);
  }
  function compare(A, B, grid = 0.01, link = true) {
    if (!Number.isFinite(grid) || grid < 0.0001 || grid > 100)
      throw Error("Grid 0.0001–100 / 网格超出范围");
    if (!!A.unit !== !!B.unit) throw Error("Mixed declared and unitless drawings / 图纸单位不兼容");
    const pool = new Map(),
      matched = new Set(),
      used = new Set(),
      same = [],
      changes = [];
    for (const b of B.items) {
      const k = key(b, grid);
      if (!pool.has(k)) pool.set(k, []);
      pool.get(k).push(b);
    }
    // Match geometry as a multiset first. This even handles repeated identical lines.
    for (const a of A.items) {
      const b = pool.get(key(a, grid))?.pop();
      if (b) {
        matched.add(a);
        used.add(b);
        same.push(b);
      }
    }
    const byHandle = (items) => {
      const m = new Map();
      for (const x of items) if (x.id) m.set(x.id, m.has(x.id) ? null : x);
      return m;
    };
    const ma = byHandle(A.items),
      mb = byHandle(B.items);
    const add = (a, b, kind) =>
      changes.push({
        a,
        b,
        kind,
        layer: (b || a).layer,
        type: (b || a).type,
        dl: (b?.length || 0) - (a?.length || 0),
        da: (b?.area || 0) - (a?.area || 0),
      });
    if (link)
      for (const a of A.items) {
        const b = mb.get(a.id);
        if (!matched.has(a) && b && ma.get(a.id) === a && !used.has(b) && a.type === b.type) {
          matched.add(a);
          used.add(b);
          add(a, b, "changed");
        }
      }
    for (const b of B.items) if (!used.has(b)) add(null, b, "added");
    for (const a of A.items) if (!matched.has(a)) add(a, null, "removed");
    changes.sort((a, b) => Math.abs(b.da) - Math.abs(a.da) || Math.abs(b.dl) - Math.abs(a.dl));
    const layers = new Map();
    for (const [i, side] of [A, B].entries())
      for (const o of side.items) {
        if (!layers.has(o.layer)) layers.set(o.layer, { name: o.layer, n: [0, 0], l: [0, 0], a: [0, 0] });
        let rec = layers.get(o.layer);
        rec.n[i]++;
        rec.l[i] += o.length;
        rec.a[i] += o.area;
      }
    return {
      changes,
      same,
      layers: [...layers.values()].sort((a, b) => a.name.localeCompare(b.name)),
      unit: A.unit ? 1000 : 1,
    };
  }
  return { parseDXF, compare, stats, key, labels };
})();
if (typeof module !== "undefined") module.exports = LineDelta;
