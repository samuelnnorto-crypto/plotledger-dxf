const { test } = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("fs");
const { project, cents, summarize, total } = require("../src/cost"),
  { workbook } = require("../src/excel"),
  zip = require("../assets/fflate");
const [a, b] = ["A", "B"].map((k) => fs.readFileSync("examples/studio-" + k + ".dxf", "utf8"));
const demo = () => project(a, b, { demo: true });
const raw = (items, u = 4) =>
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
    ...items,
    0,
    "ENDSEC",
    0,
    "EOF",
  ].join("\n");
const line = (len, layer = "X") => [0, "LINE", 8, layer, 10, 0, 20, 0, 11, len, 21, 0];
const rect = (x = 0) => [
  0,
  "LWPOLYLINE",
  8,
  "Test",
  90,
  4,
  70,
  1,
  10,
  x,
  20,
  0,
  10,
  x + 1000,
  20,
  0,
  10,
  x + 1000,
  20,
  1000,
  10,
  x,
  20,
  1000,
];
test("sample separates three included lines and two holds", () => {
  const p = demo();
  assert.equal(p.rows.length, 5);
  assert.equal(total(p.rows), 43560);
  assert.deepEqual(
    p.rows.map((x) => summarize(x).amount),
    [24640, 4420, 14500, -13400, -4800],
  );
  p.rows.forEach((x) => (x.status = "in"));
  assert.equal(total(p.rows), 25360);
});
test("same plans create an empty schedule", () => assert.equal(project(a, a).rows.length, 0));
test("user uploads never inherit demonstration prices", () => {
  const p = project(a, b);
  assert.equal(total(p.rows), 0);
  assert.ok(p.rows.every((r) => r.rate === null && summarize(r).state === "hold"));
});
test("unitless inputs require an explicit decision", () => {
  assert.throws(() => project(raw(line(2), 0), raw(line(3), 0)));
  const p = project(raw(line(2), 0), raw(line(3000)), { override: 6 });
  assert.equal(summarize(p.rows[0]).delta, 1);
  assert.ok(p.A.forced);
});
test("bounds overlap needs a manual check", () => {
  const r = project(raw(rect()), raw([...rect(), ...rect(500)])).rows[0];
  Object.assign(r, { rate: 500, status: "in" });
  assert.equal(summarize(r).state, "hold");
  r.ack = true;
  assert.equal(summarize(r).state, "in");
});
test("edge contact does not count as area overlap", () => {
  const r = project(raw(rect()), raw([...rect(), ...rect(1000)])).rows[0];
  assert.deepEqual(summarize(r).warnings, []);
});
test("open objects are never priced as area", () => {
  let r = project(raw(line(100)), raw(line(200))).rows[0];
  Object.assign(r, { ack: true, rate: 0, method: "area", status: "in" });
  assert.equal(summarize(r).state, "hold");
  assert.equal(summarize(r).amount, null);
});
test("rates reject negative, trailing junk, blank and fractional cents", () => {
  for (const n of ["", "2b", "-1", "1.234", "1e5", "Infinity", "10000000"]) assert.throws(() => cents(n));
  assert.equal(cents("1.01"), 101);
});
test("credit and debit half cents both round away from zero", () => {
  for (let sign of [-1, 1]) {
    let r = project(raw(line(1000)), raw(line(1000 + sign * 5))).rows[0];
    r.rate = 100;
    assert.equal(summarize(r).amount, sign);
  }
});
test("layer change respects both source and destination", () => {
  assert.equal(project(raw(line(2000, "A")), raw(line(2000, "B"))).rows.length, 2);
});
test("unsupported entities cannot disappear from audit", () => {
  let r = project(raw(line(5)), raw([...line(6), 0, "INSERT", 8, "XX"])).rows[0];
  assert.ok(summarize(r).warnings.includes("partial"));
});
test("Excel formulas contain no supplied text", () => {
  const p = demo();
  p.rows[0].name = "=NOT_A_FORMULA(1)&<test>";
  const f = zip.unzipSync(workbook(p)),
    sheet = zip.strFromU8(f["xl/worksheets/sheet1.xml"]);
  assert.match(sheet, /inlineStr"><is><t xml:space="preserve">=NOT_A_FORMULA\(1\)&amp;&lt;test&gt;/);
  assert.ok(sheet.includes("SUM(I2:I6)"));
  assert.ok(sheet.includes("<v>435.6</v>"));
});
