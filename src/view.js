"use strict";
(() => {
  const { $, tr: T, esc: E, ico: I, tool, language, toggle, save, modal, samples } = UI;
  const money = (c, s = false) =>
    c == null
      ? "—"
      : (c < 0 ? "−" : s && c > 0 ? "+" : "") +
        "$" +
        (Math.abs(c) / 100).toLocaleString("en-US", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        });
  const n = (a, sign = false) =>
    (sign && a > 0 ? "+" : "") + a.toLocaleString("en-US", { maximumFractionDigits: 3 });
  const name = (x) =>
    T(
      x,
      { Terrace: "露台", Screen: "屏风", Storage: "储物柜", Planter: "花池", Benches: "长椅" }[x] || x,
    );
  const status = (x) =>
    ({ in: T("Included", "计入"), out: T("Excluded", "排除"), hold: T("Review", "待复核") })[x];
  const warn = (k) =>
    ({
      overlap: T("Area bounds may overlap. Check before adding.", "面积包围框可能重叠，请先核实。"),
      duplicate: T("Repeated geometry. Check for double counting.", "几何重复，可能重复计量。"),
      open: T("Use length or count for open shapes.", "开放图元请选择长度或数量。"),
      complex: T("Check complex boundaries manually.", "复杂边界请人工确认。"),
      partial: T("Unsupported entities were omitted. Verify scope.", "已跳过不支持的图元，请核实范围。"),
      cross: T(
        "Self-intersection. Resolve geometry or change basis.",
        "存在自交，请修正或改用其他计量方式。",
      ),
      range: T("Quantity or rate is out of range.", "数值超限。"),
    })[k];
  let project,
    sel = 0,
    mode = "overlay",
    zoom = 1,
    center = null;
  const active = () => project.rows[sel];
  function loadDemo() {
    project = Price.project(samples["studio-A"], samples["studio-B"], {
      demo: true,
      names: ["studio-A.dxf", "studio-B.dxf"],
    });
    select(0);
  }
  function select(i) {
    sel = i;
    mode = "overlay";
    zoom = 1;
    center = null;
    render();
  }
  function glyph(o, cls, ink, i) {
    let label = E(o.layer + " · " + Price.tags(o)),
      attr = `class="pen ${cls}" ${i >= 0 ? 'data-object="' + i + '"' : ""} stroke="${ink}" fill="none" vector-effect="non-scaling-stroke"`;
    const [x, y] = o.pts[0],
      title = `<title>${label}</title>`;
    if (o.type === "TEXT")
      return `<text x="${x}" y="${-y}" text-anchor="middle" transform="rotate(${-o.angle},${x},${-y})" font-size="${Math.max(120, o.size * 1.22)}" fill="${o.layer === "Setting out" ? "#627e8a" : "#39566a"}">${E(o.label.slice(0, 120))}</text>`;
    if (o.type === "CIRCLE") return `<circle cx="${x}" cy="${-y}" r="${o.r}" ${attr}>${title}</circle>`;
    if (o.type === "ARC") {
      const at = (a) =>
        [x + o.r * Math.cos((a * Math.PI) / 180), -y - o.r * Math.sin((a * Math.PI) / 180)].join(" ");
      return `<path d="M${at(o.angle)}A${o.r} ${o.r} 0 ${o.sweep > 180 ? 1 : 0} 0 ${at(o.angle + o.sweep)}" ${attr}>${title}</path>`;
    }
    const tag = o.closed ? "polygon" : "polyline";
    return `<${tag} points="${o.pts.map((a) => a[0] + "," + -a[1]).join(" ")}" ${attr}>${title}</${tag}>`;
  }
  function drawing() {
    const p = project,
      [x, y, X, Y] = p.bounds,
      w = Math.max(X - x, 1),
      h = Math.max(Y - y, 1),
      gap = Math.max(w, h) * 0.054;
    const [cx, cy] = center || [(x + X) / 2, (y + Y) / 2];
    const W = (w + gap * 2) / zoom,
      H = (h + gap * 2) / zoom;
    const ix = new Map(p.rows.map((a, i) => [a.name, i]));
    const base = (o) =>
      glyph(
        o,
        { Walls: "wall", Furniture: "furn", Swing: "swing", "Setting out": "thin" }[o.layer] || "base",
        "#526d7c",
        ix.get(o.layer) ?? -1,
      );
    let marks = [],
      s = active(),
      geom = mode === "overlay" ? p.comp.same : p[mode].items;
    const changed = (o, side) => {
      const focus = s?.name === o.layer;
      marks.push(
        glyph(
          o,
          `rev ${side} ${focus ? "focus" : ""} ${o.closed ? "solid" : ""}`,
          side === "a" ? "#c05733" : "#008166",
          ix.get(o.layer) ?? -1,
        ),
      );
    };
    if (mode === "overlay") {
      for (const c of p.comp.changes) if (c.b) changed(c.b, "b");
      for (const c of p.comp.changes) if (c.a) changed(c.a, "a");
    } else if (s) for (const o of s.sides[mode === "A" ? 0 : 1]) changed(o, mode.toLowerCase());
    let callout = "";
    if (p.demo && s?.name === "Terrace") {
      const a = mode === "A" ? 14460 : 15160,
        mid = (a + 12450) / 2;
      callout = `<g stroke="#006b57" fill="none" stroke-width="20"><path d="M12450 -800V-260M${a} -800V-260M12450 -400H${a}m-80 -75 150 150M12370 -475l150 150"/></g><text x="${mid}" y="-42" font-size="304" font-weight="600" text-anchor="middle" fill="#006b57">${mode === "A" ? "2 010" : "2 710"} mm</text>`;
      if (mode === "overlay")
        callout += `<path d="M14810 -5300v-1020h-2060" fill="none" stroke-width="26" stroke="#00775f"/><circle cx="14810" cy="-5300" r="61" fill="#00775f"/><rect x="12300" y="-6740" width="2800" height="780" rx="100" fill="#006950"/><text x="13700" y="-6210" fill="white" font-size="404" text-anchor="middle" font-weight="600">+3.08 m²</text>`;
    }
    return `<svg id="drawing" viewBox="${cx - W / 2} ${-cy - H / 2} ${W} ${H}" role="img" aria-label="${T("Plan comparison", "图纸对比")}"><defs><pattern id="hatch" width="112" height="112" patternUnits="userSpaceOnUse"><path d="M0 0V112H112V0Z" fill="#c7f1dd"/><path d="M0 112L112 0" stroke="#63bc98" stroke-width="22"/></pattern></defs>${geom.map(base).join("")}${marks.join("")}${callout}</svg>`;
  }
  function pan() {
    let svg = $("drawing"),
      start;
    svg.onpointerdown = (e) => {
      if (e.button !== 0) return;
      const mat = svg.getScreenCTM().inverse(),
        a = new DOMPoint(e.clientX, e.clientY).matrixTransform(mat);
      const old = svg.viewBox.baseVal;
      start = { mat, a, x: old.x, y: old.y, dx: e.clientX, dy: e.clientY, obj: e.target.dataset.object };
      svg.setPointerCapture(e.pointerId);
    };
    svg.onpointermove = (e) => {
      if (!start || zoom === 1) return;
      const b = new DOMPoint(e.clientX, e.clientY).matrixTransform(start.mat),
        v = svg.viewBox.baseVal;
      v.x = start.x + start.a.x - b.x;
      v.y = start.y + start.a.y - b.y;
      center = [v.x + v.width / 2, -v.y - v.height / 2];
    };
    svg.onpointerup = (e) => {
      if (!start) return;
      const s = start;
      start = null;
      if (s.obj != null && Math.hypot(e.clientX - s.dx, e.clientY - s.dy) < 5) select(+s.obj);
    };
    svg.onpointercancel = () => (start = null);
  }
  function plan() {
    $("field").innerHTML = drawing();
    pan();
    $("scale").textContent = Math.round(zoom * 100) + "%";
    $("plus").disabled = zoom >= 16;
    $("minus").disabled = zoom <= 1;
    document
      .querySelectorAll("[data-mode]")
      .forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.mode === mode)));
  }
  function detail() {
    const r = active();
    if (!r)
      return `<div class="blank">${T("No geometric changes to price.", "未发现需要计价的几何变更。")}</div>`;
    const a = Price.summarize(r);
    return `<div class="between"><h2>${E(name(r.name))}</h2><span class="tag ${a.state}">${status(a.state)}</span></div>
 <div class="mathcard"><div class="between"><span>${T("Original", "原图")} A</span><b>${n(a.a)} ${a.unit}</b></div><div class="between"><span>${T("Revised", "修改")} B</span><b>${n(a.b)} ${a.unit}</b></div><div class="between delta"><span>${T("Change", "增减量")}</span><b>${n(a.delta, true)} ${a.unit}</b></div></div>
 <div class="fields"><label>${T("Measure", "计量方式")}<select id="method">${["area", "length", "count"].map((x, i) => `<option value="${x}" ${x === r.method ? "selected" : ""}>${T(["Area", "Length", "Count"][i], ["面积", "长度", "个数"][i])} (${Price.units[x]})</option>`).join("")}</select></label><label>${T("Rate", "单价")} · USD / ${a.unit}<input id="rate" inputmode="decimal" value="${r.rate == null ? "" : (r.rate / 100).toFixed(2)}" placeholder="0.00"></label></div>
 <div id="rateError" class="error" role="alert" hidden></div>
 <div class="between lineprice"><span>${T("Line change", "本项金额")}</span><b id="linePrice">${money(a.amount, true)}</b></div>
 ${a.warnings.length ? `<div class="warnings">${a.warnings.map(warn).join(" ")}${!a.block ? `<label><input type="checkbox" id="ack" ${r.ack ? "checked" : ""}> ${T("I checked this scope", "已人工检查此项")}</label>` : ""}</div>` : ""}
 <div class="scope">${["in", "hold", "out"].map((x) => `<button data-scope="${x}" aria-pressed="${a.state === x}" ${x === "in" && !a.ready ? "disabled" : ""}>${x === "in" ? T("Include", "计入") : x === "out" ? T("Exclude", "排除") : T("Review", "待复核")}</button>`).join("")}</div>
 <details class="trail"><summary>${T("Source handles & note", "来源图元和备注")} (${r.sides[0].length + r.sides[1].length})</summary>${r.sides.map((side, i) => `<p>${"AB"[i]}　${E(side.map(Price.tags).join(", ") || "—")}</p>`).join("")}<input id="memo" type="text" maxlength="160" aria-label="${T("Note", "备注")}" placeholder="${T("Note for the estimate", "报价备注")}" value="${E(r.memo || "")}"></details>`;
  }
  function schedule() {
    return project.rows
      .map((r, i) => {
        const a = Price.summarize(r);
        return `<tr data-row="${i}" aria-selected="${sel === i}"><td><button>${E(name(r.name))} ${sel === i ? I("right", 13) : ""}</button></td><td>${a.unit}</td><td>${n(a.a)}</td><td>${n(a.b)}</td><td class="${a.delta < 0 ? "neg" : "pos"}">${n(a.delta, true)}</td><td>${money(r.rate)}</td><td><span class="tag ${a.state}">${status(a.state)}</span></td><td>${a.state === "in" ? money(a.amount, true) : "—"}</td></tr>`;
      })
      .join("");
  }
  function render() {
    const p = project;
    document.title = T("PlotLedger · Change estimate", "PlotLedger · 图纸变更报价");
    $("app").innerHTML =
      `<header><div class="limit bar"><div class="row"><div class="brand"><img width="35" height="35" src="${document.querySelector("link[rel=icon]").href}" alt="">PlotLedger</div><span class="barname desktop">${T("Drawing revisions", "图纸变更")}</span></div>
 <div class="row wrap">${language()}${tool("help", "help", T("Instructions", "使用说明"))}${tool("original", "reset", T("Restore studio example", "还原样例"))}<button id="open" class="frame">${I("up")} ${T("Open DXF pair", "打开两版 DXF")}</button><button id="excel" class="strong" ${!p.rows.length ? "disabled" : ""}>${I("down")} ${T("Export Excel", "导出 Excel")}</button></div></div></header>
 <main class="limit"><div class="heading between wrap"><div><h1>${p.demo ? T("Terrace studio", "露台工作室") : T("Drawing comparison", "图纸比对")} <span>/</span> ${T("Change estimate", "变更报价")}</h1><p class="dim">${E(p.names[0])}　→　${E(p.names[1])}　·　${p.demo ? T("Sample rates in USD", "虚构美元单价") : T("Custom rates in USD", "自定义美元单价")}</p></div>
 <div class="total"><span>${T("Net change", "净变更金额")}</span><b id="net">${money(Price.total(p.rows), true)}</b></div></div>
 <div class="board"><section class="plan"><div class="between top"><div class="modes">${["overlay", "A", "B"].map((x, i) => `<button data-mode="${x}">${[T("Overlay", "叠图"), T("A · Original", "A 原图"), T("B · Revised", "B 修改")][i]}</button>`).join("")}</div><div class="tools">${tool("minus", "less", T("Zoom out", "缩小"))}<span id="scale"></span>${tool("plus", "more", T("Zoom in", "放大"))}${tool("fit", "fit", T("Fit plan", "全图"))}</div></div>
 <div id="field"></div><div class="legend between wrap"><div class="row"><i></i>${T("Original", "原图")}<i></i>${T("Revised", "修改")}</div><span>${p.comp.changes.length} ${T("changes", "处变更")}　·　${p.comp.same.length} ${T("unchanged", "未变")}</span></div></section>
 <aside id="detail">${detail()}</aside></div>
 <div class="between wrap listhead"><h2>${T("Cost schedule", "变更明细")}</h2><div id="count" class="dim"></div></div>
 <div class="ledger"><table><thead><tr>${T(
   ["Layer", "Unit", "Original A", "Revised B", "Change", "Rate", "Scope", "Included USD"],
   ["图层", "单位", "原图 A", "修改 B", "变化", "单价", "范围", "计入 USD"],
 )
   .map((a) => "<th>" + a + "</th>")
   .join("")}</tr></thead><tbody id="schedule">${schedule()}</tbody></table></div>
 <footer class="footnote">${T("Layer totals are measured separately on both plans. Verify scale, overlapping work and rates before quoting.", "逐层独立计量。对外报价前，请复核比例、重叠范围及单价。")} ${T("Supported objects", "受支持图元")} A / B　${p.A.items.length} / ${p.B.items.length}　·　${[p.A, p.B].map((x) => Price.labels[x.unit] + (x.forced ? " *" : "")).join(" / ")} ${p.audit ? E(JSON.stringify([p.A.skipped, p.B.skipped])) : ""}</footer></main>`;
    plan();
    refresh();
    $("language").onclick = () => {
      toggle();
      render();
    };
    $("open").onclick = openPair;
    $("help").onclick = () =>
      modal(
        T("Review two revisions", "对比图纸"),
        `<p>${T("Pick a layer in the table or a colored object. Zoom and drag the drawing. Change its measure or rate. Only included lines affect the net. Open the handle list to add a note.", "点选明细或图中的彩色图元。放大后可拖动。按图层调整计量方式与单价，仅计入项影响合计。展开图元列表可加备注。")}</p><p>${T("Use aligned ASCII DXF drawings. LINE, LWPOLYLINE with straight edges, CIRCLE and ARC are measured. Blocks, hatches, paper space and 3D are not priced. Each layer needs its own review.", "使用对齐的文本 DXF。可计直线、直边轻量多段线、圆及弧。图块、填充、布局和三维图元不计价，需人工复核。")}</p><p>${T("Unitless drawings require a manual unit. An asterisk identifies that override. Quantities are rounded to 0.001 before subtraction. Measure means full geometry on each affected layer. Credits are negative.", "无单位文件需手动指定单位，星号表示手动指定。各版数量先保留三位小数，再相减。变更层按整层图元计量，负数为扣减金额。")}</p><button class="frame" id="pairzip">${I("down")} ${T("Sample DXF files", "下载图纸样例")}</button>`,
      ) &&
      ($("pairzip").onclick = () =>
        save(
          "studio.zip",
          fflate.zipSync({
            "studio-A.dxf": fflate.strToU8(samples["studio-A"]),
            "studio-B.dxf": fflate.strToU8(samples["studio-B"]),
          }),
          "application/zip",
        ));
    $("original").onclick = () => {
      if (confirm(T("Restore the example and discard edits?", "还原样例并丢弃本次修改？"))) loadDemo();
    };
    $("excel").onclick = () =>
      save(
        "PlotLedger.xlsx",
        Sheets.workbook(p),
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      );
    document.querySelectorAll("[data-mode]").forEach(
      (b) =>
        (b.onclick = () => {
          mode = b.dataset.mode;
          plan();
        }),
    );
    $("fit").onclick = () => {
      zoom = 1;
      center = null;
      plan();
    };
    $("plus").onclick = () => {
      if (zoom === 1 && active()) {
        let obj = p.comp.changes.flatMap((c) => [c.b, c.a]).find((o) => o?.layer === active().name);
        center = obj?.center;
      }
      zoom = Math.min(16, zoom * 2);
      plan();
    };
    $("minus").onclick = () => {
      zoom = Math.max(1, zoom / 2);
      if (zoom === 1) center = null;
      plan();
    };
    if (!active()) return;
    const r = active();
    $("memo").oninput = (e) => (r.memo = e.target.value);
    $("method").onchange = (e) => {
      r.method = e.target.value;
      r.ack = false;
      r.status = "hold";
      r.rate = null;
      render();
      $("rate").focus();
    };
    if ($("ack"))
      $("ack").onchange = (e) => {
        r.ack = e.target.checked;
        r.status = "hold";
        render();
      };
    document.querySelectorAll("[data-scope]").forEach(
      (b) =>
        (b.onclick = () => {
          r.status = b.dataset.scope;
          render();
        }),
    );
    $("rate").oninput = (e) => {
      const input = e.target;
      try {
        r.rate = input.value.trim() === "" ? null : Price.cents(input.value);
        $("rateError").hidden = true;
      } catch (err) {
        r.rate = null;
        $("rateError").hidden = false;
        $("rateError").textContent = err.message;
      }
      if (!Price.summarize(r).ready) r.status = "hold";
      const a = Price.summarize(r);
      $("linePrice").textContent = money(a.amount, true);
      const b = document.querySelector("button[data-scope=in]");
      b.disabled = !a.ready;
      document
        .querySelectorAll("[data-scope]")
        .forEach((x) => x.setAttribute("aria-pressed", String(a.state === x.dataset.scope)));
      const tag = document.querySelector("#detail .tag");
      tag.className = "tag " + a.state;
      tag.textContent = status(a.state);
      refresh();
    };
  }
  function refresh() {
    const count = (s) => project.rows.filter((r) => Price.summarize(r).state === s).length;
    $("net").textContent = money(Price.total(project.rows), true);
    $("schedule").innerHTML = schedule();
    $("count").textContent = ["in", "hold", "out"].map((k) => count(k) + " " + status(k)).join("　·　");
    document.querySelectorAll("tr[data-row]").forEach(
      (b) =>
        (b.onclick = () => {
          select(+b.dataset.row);
          if (innerWidth < 800) $("detail").scrollIntoView({ block: "center" });
        }),
    );
  }
  function openPair() {
    const m = modal(
      T("Open two DXF drawings", "导入两版 DXF"),
      `<p>${T("Select two aligned text DXFs, up to 8 MB each. Prices start blank. Import replaces the current estimate.", "请选择对齐的文本 DXF，每份不超过 8 MB。导入将替换当前明细，单价留空。")}</p>${["A", "B"].map((x, i) => `<label>${x}　${i ? T("Revised", "修改图") : T("Original", "原图")}<input type="file" accept=".dxf" id="file${x}"></label>`).join("")}<label>${T("Only for missing units", "仅适用于没有单位的图纸")}<select id="units"><option value="0">${T("Require declared units", "要求图纸含单位")}</option><option value="4">mm</option><option value="6">m</option><option value="1">in</option></select></label><div class="error" id="importerror" role="alert"></div><button id="load" class="strong">${T("Compare drawings", "开始比对")}</button>`,
    );
    $("load").onclick = async () => {
      try {
        const files = [$("fileA").files[0], $("fileB").files[0]];
        if (files.some((f) => !f || f.size > 8e6))
          throw Error(T("Choose two files under 8 MB.", "请选择两个 8 MB 以内的文件。"));
        const input = await Promise.all(files.map((f) => f.text()));
        const result = Price.project(...input, {
          names: files.map((f) => f.name),
          override: +$("units").value,
        });
        project = result;
        m.close();
        select(0);
      } catch (e) {
        $("importerror").textContent = e.message;
      }
    };
  }
  loadDemo();
})();
