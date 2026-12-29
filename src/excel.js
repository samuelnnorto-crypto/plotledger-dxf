// Minimal OOXML writer. Imported layer names are always inline strings, never formulas.
const Sheets = (() => {
  const fx = typeof fflate === "undefined" ? require("../assets/fflate.js") : fflate;
  const cost = typeof Price === "undefined" ? require("./cost.js") : Price;
  const ns = "http://schemas.openxmlformats.org/spreadsheetml/2006/main",
    rels = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const xml = (v) =>
    String(v ?? "")
      .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, "")
      .slice(0, 32767)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  const val = (v, s = 0, f) => ({ v, s, f });
  function cell(ref, item) {
    let { v, s, f } = item !== null && typeof item === "object" ? item : val(item);
    const at = `r="${ref}" s="${s}"`;
    if (v == null) return `<c ${at}/>`;
    if (typeof v !== "number" || !Number.isFinite(v))
      return `<c ${at} t="inlineStr"><is><t xml:space="preserve">${xml(v)}</t></is></c>`;
    return `<c ${at}>${f ? "<f>" + xml(f) + "</f>" : ""}<v>${v}</v></c>`;
  }
  const hdr = (a) => a.map((v) => val(v, 1));
  function sheet(rows, widths, filter = 0) {
    const cols = widths
      .map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`)
      .join("");
    const data = rows
      .map(
        (row, j) =>
          `<row r="${j + 1}" ht="${j ? 21 : 29}" customHeight="1">${row.map((x, i) => cell(String.fromCharCode(65 + i) + (j + 1), x)).join("")}</row>`,
      )
      .join("");
    return `<worksheet xmlns="${ns}"><sheetViews><sheetView workbookViewId="0" showGridLines="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${cols}</cols><sheetData>${data}</sheetData>${filter > 1 ? '<autoFilter ref="A1:' + String.fromCharCode(64 + widths.length) + filter + '"/>' : ""}<pageMargins left=".3" right=".3" top=".5" bottom=".5" header=".25" footer=".25"/><pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>`;
  }
  function styles() {
    const cells = [
      [0, 0, 0],
      [1, 2, 0],
      [0, 0, 164],
      [0, 3, 165],
      [2, 4, 165],
      [2, 4, 0],
      [3, 5, 0],
      [0, 0, 165],
    ];
    const fonts = [
      ["263B4B", false],
      ["FFFFFF", true],
      ["09594D", true],
      ["884509", true],
    ]
      .map(
        ([c, b]) =>
          `<font>${b ? "<b/>" : ""}<sz val="11"/><color rgb="FF${c}"/><name val="Calibri"/></font>`,
      )
      .join("");
    const fills = ["12344A", "E7F0FF", "D7F4E9", "FFF2D7"]
      .map(
        (c) =>
          `<fill><patternFill patternType="solid"><fgColor rgb="FF${c}"/><bgColor indexed="64"/></patternFill></fill>`,
      )
      .join("");
    return `<styleSheet xmlns="${ns}"><numFmts count="2"><numFmt numFmtId="164" formatCode="#,##0.000;[Red](#,##0.000);0.000"/><numFmt numFmtId="165" formatCode="&quot;$&quot;#,##0.00;[Red](&quot;$&quot;#,##0.00);&quot;$&quot;0.00"/></numFmts><fonts count="4">${fonts}</fonts><fills count="6"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${fills}</fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${cells.length}">${cells.map(([font, fill, num]) => `<xf fontId="${font}" fillId="${fill}" numFmtId="${num}" borderId="0" xfId="0" applyFill="1" applyFont="1" applyNumberFormat="1" applyAlignment="1"><alignment vertical="center"/></xf>`).join("")}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
  }
  function workbook(p) {
    const schedule = [
      hdr([
        "Layer",
        "Unit",
        "Original A",
        "Revised B",
        "Delta",
        "USD / unit",
        "Potential USD",
        "Scope",
        "Included USD",
        "Review flags",
        "Note",
      ]),
    ];
    const trace = [
      hdr(["Layer", "Revision", "Handle", "DXF type", "Length m", "Area m²", "Source file", "Object #"]),
    ];
    const states = { in: "Include", hold: "Review", out: "Exclude" };
    for (const [i, r] of p.rows.entries()) {
      const s = cost.summarize(r),
        n = i + 2;
      const maybe = s.amount == null ? null : s.amount / 100;
      schedule.push([
        r.name,
        s.unit,
        val(s.a, 2),
        val(s.b, 2),
        val(s.delta, 2, `ROUND(D${n}-C${n},3)`),
        val(r.rate == null ? null : r.rate / 100, 3),
        val(maybe, 7, `ROUND(E${n}*F${n},2)`),
        val(states[s.state], s.state === "hold" ? 6 : s.state === "in" ? 5 : 0),
        val(s.state === "in" ? maybe : 0, 4, `IF(H${n}="Include",G${n},0)`),
        [...s.warnings, r.ack ? "acknowledged" : ""].filter(Boolean).join(", "),
        r.memo || "",
      ]);
      r.sides.forEach((side, j) =>
        side.forEach((x, k) =>
          trace.push([
            r.name,
            "AB"[j],
            cost.tags(x),
            x.type,
            val(x.length / 1000, 2),
            val(x.area / 1e6, 2),
            p.names[j],
            k + 1,
          ]),
        ),
      );
    }
    const n = schedule.length;
    schedule.push([
      val("Net change", 5),
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      val(cost.total(p.rows) / 100, 4, n === 1 ? "0" : `ROUND(SUM(I2:I${n}),2)`),
    ]);
    const notes = [
      hdr(["PlotLedger", "Change estimate / USD"]),
      [
        "Basis",
        p.demo ? "Fictional studio. Illustrative rates." : "Uploaded drawings. User-supplied rates.",
      ],
      [
        "Scope",
        "2D model space. Changed geometric layers only. Count uses entities, not product identities.",
      ],
      [
        "Rounding",
        "A and B to 0.001, then subtract. Each line rounded to the nearest cent before summing.",
      ],
      [
        "Cost",
        "Only Include rows affect the sum. Negative amounts are credits. Excludes overhead, taxes and waste.",
      ],
      [
        "Review",
        "Bounds checks flag possible overlap, not unions. Verify units, coverage and manual decisions.",
      ],
      [
        "Source",
        "The trace tab lists every measured object on changed layers, including unchanged objects.",
      ],
      [
        "Rate",
        "Blue cells are unit prices. Blank prices or blocked quantities must be resolved in the app before export.",
      ],
    ];
    for (const [i, x] of [p.A, p.B].entries()) {
      notes.push(
        [
          "Drawing " + "AB"[i],
          p.names[i] +
            " / " +
            cost.labels[x.unit] +
            (x.forced ? " (manual)" : " (DXF)") +
            " / " +
            x.items.length +
            " supported",
        ],
        ["Skipped " + "AB"[i], JSON.stringify(x.skipped)],
      );
    }
    const names = ["Estimate", "Trace", "Basis"],
      files = {};
    const add = (n, v) => (files[n] = fx.strToU8(head + v));
    const typ = "application/vnd.openxmlformats-officedocument.spreadsheetml.";
    add(
      "[Content_Types].xml",
      `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${typ}sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${typ}styles+xml"/>${names.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${typ}worksheet+xml"/>`).join("")}</Types>`,
    );
    const links = (arr) =>
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${arr.map(([t, d], i) => `<Relationship Id="rId${i + 1}" Type="${rels}/${t}" Target="${d}"/>`).join("")}</Relationships>`;
    add("_rels/.rels", links([["officeDocument", "xl/workbook.xml"]]));
    add(
      "xl/_rels/workbook.xml.rels",
      links([
        ...names.map((_, i) => ["worksheet", "worksheets/sheet" + (i + 1) + ".xml"]),
        ["styles", "styles.xml"],
      ]),
    );
    add(
      "xl/workbook.xml",
      `<workbook xmlns="${ns}" xmlns:r="${rels}"><sheets>${names.map((name, i) => `<sheet name="${name}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`,
    );
    add("xl/styles.xml", styles());
    add("xl/worksheets/sheet1.xml", sheet(schedule, [23, 10, 14, 14, 14, 16, 19, 14, 19, 34, 45], n));
    add("xl/worksheets/sheet2.xml", sheet(trace, [22, 13, 15, 18, 15, 15, 36, 13], trace.length));
    add("xl/worksheets/sheet3.xml", sheet(notes, [20, 115]));
    return fx.zipSync(files, { level: 6 });
  }
  return { workbook };
})();
if (typeof module !== "undefined") module.exports = Sheets;
