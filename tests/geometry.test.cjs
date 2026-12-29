const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { parseDXF: parse, compare } = require("../src/dxf");
const file = (x) => parse(fs.readFileSync("examples/studio-" + x + ".dxf", "utf8"));
const A = file("A"),
  B = file("B");
const raw = (list, u = 4) =>
  [
    0,
    "SECTION",
    2,
    "HEADER",
    9,
    "$INSUNITS",
    70,
    u,
    0,
    "ENDSEC",
    0,
    "SECTION",
    2,
    "ENTITIES",
    ...list.flat(),
    0,
    "ENDSEC",
    0,
    "EOF",
  ].join("\r\n");
const d = (list, u) => parse(raw(list, u));
const line = (a = 0, b = 10, id = "1", layer = "S") => [
  0,
  "LINE",
  5,
  id,
  8,
  layer,
  10,
  a,
  20,
  0,
  11,
  b,
  21,
  0,
];
const poly = (p, closed = 1) => [
  0,
  "LWPOLYLINE",
  70,
  closed,
  90,
  p.length,
  ...p.flatMap(([x, y]) => [10, x, 20, y]),
];
const tri = [
  [0, 0],
  [0, 10],
  [20, 10],
];
test("sample has seven intentional changes despite equal counts", () => {
  const r = compare(A, B);
  assert.equal(A.items.length, 109);
  assert.equal(B.items.length, 109);
  assert.equal(r.same.length, 104);
  assert.deepEqual(
    ["changed", "added", "removed"].map((k) => r.changes.filter((c) => c.kind === k).length),
    [3, 2, 2],
  );
  const deck = r.changes[0];
  assert.equal(deck.layer, "Terrace");
  assert.equal(deck.da, 3080000);
  assert.equal(deck.dl, 1400);
  assert.equal(r.changes.find((c) => c.layer === "Screen").dl, 680);
});
test("no edits on identical plans", () => assert.equal(compare(B, B).changes.length, 0));
test("direction reversal and entity order do not matter", () => {
  assert.equal(compare(d([line(), line(2, 9, "2")]), d([line(9, 2), line(10, 0, "F")])).same.length, 2);
});
test("closed loops accept a cyclic rotation and winding reversal", () => {
  const x = d([poly(tri)]),
    y = d([poly([tri[1], tri[0], tri[2]])]);
  assert.equal(x.items[0].area, 100);
  assert.equal(compare(x, y).same.length, 1);
});
test("open paths never claim area", () => assert.equal(d([poly(tri, 0)]).items[0].area, 0));
test("count duplicate geometries without merging", () =>
  assert.equal(compare(d([line(), line()]), d([line()])).changes[0].kind, "removed"));
test("unreliable duplicate handles cannot create edits", () =>
  assert.equal(compare(d([line(), line(0, 1)]), d([line(2, 6)])).changes.length, 3));
test("match by type and handle, optionally disable", () => {
  const a = d([line()]),
    b = d([line(2, 15)]);
  assert.equal(compare(a, b).changes[0].dl, 3);
  assert.equal(compare(a, b, 0.01, false).changes.length, 2);
});
test("layer-only edits have a layer effect", () =>
  assert.equal(compare(d([line()]), d([line(0, 10, "1", "New")])).layers.length, 2));
test("changes below rounding grid", () =>
  assert.equal(compare(d([line()]), d([line(0, 10.001)])).changes.length, 0));
test("coordinates normalized for m, mm and inches", () => {
  assert.equal(compare(d([line(0, 25.4)]), d([line(0, 1)], 1)).same.length, 1);
  assert.equal(compare(d([line(0, 1)], 6), d([line(0, 1000)], 4)).same.length, 1);
});
test("detect unknown and mixed units", () => {
  assert.throws(() => d([], 99));
  assert.throws(() => compare(d([], 0), A));
  assert.equal(compare(d([], 0), d([], 0)).unit, 1);
});
test("crossing zero degrees gives minor arc", () =>
  assert.ok(
    Math.abs(d([[0, "ARC", 10, 0, 20, 0, 40, 2, 50, 315, 51, 45]]).items[0].length - Math.PI) < 1e-8,
  ));
test("circle area and perimeter", () => {
  const o = d([[0, "CIRCLE", 10, 0, 20, 0, 40, 3]]).items[0];
  assert.equal(o.length, Math.PI * 6);
  assert.equal(o.area, Math.PI * 9);
});
test("text update without quantity change", () => {
  const txt = (s) => [0, "TEXT", 5, "A", 10, 10, 20, 10, 40, 12, 1, s];
  const ch = compare(d([txt("A")]), d([txt("中")])).changes[0];
  assert.equal(ch.kind, "changed");
  assert.equal(ch.dl, 0);
  assert.equal(ch.b.label, "中");
});
test("dimension measured references are excluded from takeoff", () => {
  const a = d([[0, "DIMENSION", 70, 1, 13, 0, 23, 0, 14, 3, 24, 4]]);
  assert.equal(a.items[0].size, 5);
  assert.equal(a.items[0].length, 0);
});
test("skip unsupported, paper space, non-planar and curved geometry", () => {
  const r = d([
    line(),
    [0, "INSERT", 2, "k"],
    [...line(), 67, 1],
    [...line(), 30, 45],
    [...poly(tri), 42, 0.6],
  ]);
  assert.equal(
    Object.values(r.skipped).reduce((a, b) => a + b, 0),
    4,
  );
  assert.equal(r.items.length, 1);
});
test("reject truncated, binary or malformed content", () => {
  for (const txt of [
    "",
    "AutoCAD Binary DXF",
    raw([line(0, "NaN")]),
    raw([line()]).slice(0, -4),
    raw([[0, "INSERT"]]),
  ])
    assert.throws(() => parse(txt));
});
test("round trip a reverse revision", () => {
  assert.equal(compare(B, A).changes[0].da, -3080000);
  assert.equal(compare(A, B, 0.01, false).changes.length, 10);
});
