"use strict";
const UI = (() => {
  const $ = (id) => document.getElementById(id),
    q = (s) => document.querySelector(s);
  const samples = JSON.parse($("samples").textContent);
  let cn = new URLSearchParams(location.search).get("lang") === "zh" || location.hash === "#zh";
  const tr = (en, zh) => (cn ? zh : en);
  function language() {
    document.documentElement.lang = tr("en", "zh-CN");
    return `<button class="quiet" id="language" lang="${tr("zh-CN", "en")}">${tr("中文", "English")}</button>`;
  }
  function toggle() {
    cn = !cn;
    document.documentElement.lang = tr("en", "zh-CN");
  }
  const paths = {
    up: "M12 16V3m-5 5 5-5 5 5M4 14v6h16v-6",
    down: "M12 3v13m-5-5 5 5 5-5M4 16v5h16v-5",
    reset: "M3 11a9 9 0 1 1 2 7M3 4v7h7",
    undo: "M8 4 3 9l5 5M3 9h11a6 6 0 0 1 0 12h-2",
    redo: "M16 4l5 5-5 5m5-5H10a6 6 0 0 0 0 12h2",
    more: "M12 4v16M4 12h16",
    less: "M4 12h16",
    fit: "M3 9V3h6M15 3h6v6M21 15v6h-6M9 21H3v-6M7 7h10v10H7z",
    arrow: "M4 12h16m-6-6 6 6-6 6",
    right: "m9 5 7 7-7 7",
    close: "m5 5 14 14M19 5 5 19",
    check: "M4 12l5 5L20 6",
    alert: "M12 3 2 21h20L12 3Zm0 6v5m0 3v.2",
    box: "M4 4h16v16H4zM2 2h4v4H2zm16 0h4v4h-4zm0 16h4v4h-4zM2 18h4v4H2z",
    poly: "M5 17V6l9-3 6 10-4 7ZM3 4h4v4H3zm9-3h4v4h-4zm6 10h4v4h-4zm-4 7h4v4h-4zM3 15h4v4H3z",
    pointer: "M4 3 9 21l3-7 8-3zM13 14l6 7",
    send: "M4 12h12l-4-4m0 8 4-4M10 3h11v18H10",
    doc: "M5 2h9l5 5v15H5ZM14 2v6h5M8 12h8m-8 4h5",
    book: "M4 3h16v18H4zM4 9h16M4 15h16M10 3v18",
    scan: "M3 9V3h6M15 3h6v6m0 6v6h-6M9 21H3v-6M1 12h22M7 8h10M7 16h7",
    help: "M12 22a10 10 0 1 1 0-20 10 10 0 1 1 0 20ZM9 9a3 3 0 1 1 4.2 2.7Q12 12 12 14m0 3v.1",
    move: "M12 2v20M2 12h20M9 5l3-3 3 3M9 19l3 3 3-3M5 9l-3 3 3 3m14-6 3 3-3 3",
    trash: "M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15m-8 4v7m4-7v7",
    time: "M12 22a10 10 0 1 1 0-20 10 10 0 1 1 0 20ZM12 6v6l4 2",
    layers: "M2 8l10-5 10 5-10 5ZM2 12l10 5 10-5M2 16l10 5 10-5",
    copy: "M8 8h13v13H8ZM16 5V3H3v13h2",
    edit: "M4 15 16 3l5 5L9 20l-6 1zM13 6l5 5",
    eye: "M2 12Q12-3 22 12 12 27 2 12ZM15 12a3 3 0 1 0-6 0 3 3 0 1 0 6 0",
  };
  const ico = (id, w = 17) =>
    `<svg aria-hidden="true" width="${w}" height="${w}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[id]}"/></svg>`;
  const esc = (x) =>
    String(x ?? "").replace(
      /[&<>"']/g,
      (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
    );
  let expire;
  function note(s) {
    const n = $("toast");
    n.textContent = s;
    n.hidden = false;
    clearTimeout(expire);
    expire = setTimeout(() => (n.hidden = true), 4900);
  }
  function save(file, content, type = "application/octet-stream") {
    const a = document.createElement("a"),
      u = URL.createObjectURL(new Blob([content], { type }));
    a.href = u;
    a.download = file;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 30000);
  }
  function modal(title, html) {
    let m = $("modal");
    m.setAttribute("aria-label", title);
    m.innerHTML = `<div class="modhead"><h2>${esc(title)}</h2><button class="quiet" id="dismiss" aria-label="${tr("Close", "关闭")}">${ico("close")}</button></div><div class="modbody">${html}</div>`;
    $("dismiss").onclick = () => m.close();
    if (!m.open) m.showModal();
    return m;
  }
  const tool = (id, i, txt, on = false) =>
    `<button class="tool" id="${id}" title="${esc(txt)}" aria-label="${esc(txt)}" aria-pressed="${on}">${ico(i, 18)}</button>`;
  return { $, q, tr, language, toggle, esc, ico, samples, note, save, modal, tool };
})();
