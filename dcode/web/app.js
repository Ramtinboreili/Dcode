/* Dcode web UI — dependency-free, works fully offline. */
(() => {
  "use strict";

  // =====================================================================
  // Helpers
  // =====================================================================
  const $ = (sel, el = document) => el.querySelector(sel);
  const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  function h(tag, attrs = {}, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === null || v === undefined || v === false) continue;
      if (k === "class") el.className = v;
      else if (k === "html") el.innerHTML = v;
      else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? "" : v);
    }
    for (const kid of kids.flat()) {
      if (kid === null || kid === undefined || kid === false) continue;
      el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
    }
    return el;
  }
  async function api(method, path, body) {
    const res = await fetch(path, {
      method, credentials: "same-origin",
      headers: { "Content-Type": "application/json", "X-Dcode": "1" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    let data = {};
    try { data = await res.json(); } catch (_) { /* empty body */ }
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  }
  let toastTimer;
  function toast(msg, isError = false) {
    const t = $("#toast");
    t.replaceChildren(icon(isError ? "alert" : "check"), msg);
    t.className = "toast" + (isError ? " error" : "");
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (t.hidden = true), 2600);
  }
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (_) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (_) { /* private mode */ } },
  };
  const base = (p) => String(p || "").split("/").filter(Boolean).pop() || p || "";
  const ago = (iso) => {
    const t = Date.parse(iso);
    if (!t) return "";
    const s = (Date.now() - t) / 1000;
    if (s < 60) return "just now";
    if (s < 3600) return Math.floor(s / 60) + "m ago";
    if (s < 86400) return Math.floor(s / 3600) + "h ago";
    return Math.floor(s / 86400) + "d ago";
  };
  // Mirror of dcode.config.slugify_thread_name — thread files are keyed by it.
  const threadId = (name) => String(name || "").trim().replace(/[^A-Za-z0-9_-]/g, "-").split("-").filter(Boolean).join("-");
  const prettyThread = (name) => /^\d{8}-\d{6}$/.test(name || "") ? "New chat" : name;
  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); }
    catch (_) {
      const ta = h("textarea", { style: "position:fixed;opacity:0" }, text);
      document.body.append(ta); ta.select(); document.execCommand("copy"); ta.remove();
    }
    toast("Copied to clipboard");
  }

  // =====================================================================
  // Icons (inline SVG, lucide-style) and the Dcode logo
  // =====================================================================
  const P = {
    edit: '<path d="M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.4 2.6a2.1 2.1 0 0 1 3 3L12 15l-4 1 1-4Z"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    brain: '<path d="M12 5a3 3 0 1 0-5.997.125 4 4 0 0 0-2.526 5.77 4 4 0 0 0 .556 6.588A4 4 0 1 0 12 18Z"/><path d="M12 5a3 3 0 1 1 5.997.125 4 4 0 0 1 2.526 5.77 4 4 0 0 1-.556 6.588A4 4 0 1 1 12 18Z"/><path d="M12 5v13"/>',
    settings: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
    monitor: '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/>',
    up: '<path d="M12 19V5M5 12l7-7 7 7" stroke-width="2.3"/>',
    stop: '<rect x="4" y="4" width="16" height="16" rx="3" fill="currentColor" stroke="none"/>',
    chevron: '<path d="m6 9 6 6 6-6"/>',
    right: '<path d="m9 6 6 6-6 6"/>',
    sidebar: '<rect x="3" y="3" width="18" height="18" rx="2.5"/><path d="M9 3v18"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    copy: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>',
    file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>',
    pencil: '<path d="M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/>',
    filePlus: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M12 12v6M9 15h6"/>',
    folder: '<path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.7-.9l-.8-1.2A2 2 0 0 0 7.9 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
    terminal: '<path d="m4 17 6-6-6-6M12 19h8"/>',
    trash: '<path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>',
    git: '<circle cx="6" cy="6" r="2.5"/><circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="8" r="2.5"/><path d="M6 8.5v7M18 10.5c0 4-6 3-10.5 6"/>',
    compass: '<circle cx="12" cy="12" r="10"/><path d="m16.2 7.8-2.1 6.3-6.3 2.1 2.1-6.3z"/>',
    code: '<path d="m16 18 6-6-6-6M8 6l-6 6 6 6"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
    flask: '<path d="M9 3h6M10 3v6L4.5 18.5A2 2 0 0 0 6.2 21.5h11.6a2 2 0 0 0 1.7-3L14 9V3"/><path d="M7 15h10"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/>',
    alert: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/><path d="M12 9v4M12 17h.01"/>',
    info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
    bug: '<rect x="7" y="6" width="10" height="14" rx="5"/><path d="M12 20v-9M3 13h4M17 13h4M4 7l3 2M20 7l-3 2M4 19l3-2M20 19l-3-2M9 4l1.5 2M15 4l-1.5 2"/>',
    refresh: '<path d="M3 12a9 9 0 0 1 15.5-6.3L21 8M21 3v5h-5M21 12a9 9 0 0 1-15.5 6.3L3 16M3 21v-5h5"/>',
    review: '<path d="M11 6h10M11 12h10M11 18h10M3 6l1.5 1.5L7 5M3 12l1.5 1.5L7 11M3 18l1.5 1.5L7 17"/>',
    cpu: '<rect x="5" y="5" width="14" height="14" rx="2"/><path d="M9 9h6v6H9zM9 2v3M15 2v3M9 19v3M15 19v3M19 9h3M19 15h3M2 9h3M2 15h3"/>',
    users: '<circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0M16 3.1a4 4 0 0 1 0 7.8M22 21a7 7 0 0 0-5-6.7"/>',
    layers: '<path d="m12 2 10 5-10 5L2 7z"/><path d="m2 17 10 5 10-5M2 12l10 5 10-5"/>',
    lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    zap: '<path d="M13 2 3 14h9l-1 8 10-12h-9z"/>',
    globe: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15 15 0 0 1 0 20 15 15 0 0 1 0-20"/>',
    palette: '<circle cx="12" cy="12" r="10"/><circle cx="8" cy="10" r="1.2" fill="currentColor"/><circle cx="12" cy="7.5" r="1.2" fill="currentColor"/><circle cx="16" cy="10" r="1.2" fill="currentColor"/><path d="M12 22a3 3 0 0 1 0-6h2a4 4 0 0 0 4-4"/>',
    bookmark: '<path d="M19 21l-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>',
    book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/>',
    sparkles: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9z"/>',
    download: '<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>',
    upload: '<path d="M12 15V3M7 8l5-5 5 5M5 21h14"/>',
    page: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M7 6.5h.01M10 6.5h.01"/>',
    diagram: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/><path d="M6.5 10v4a3 3 0 0 0 3 3H14"/>',
    doc: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>',
    table: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M9 4v16"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
    external: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
    database: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
    play: '<path d="M7 4.5v15l12-7.5z"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    plug: '<path d="M9 2v6M15 2v6M6 8h12v4a6 6 0 0 1-12 0zM12 18v4"/>',
    ticket: '<path d="M3 8a2 2 0 0 0 2-2h14a2 2 0 0 0 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 0-2 2H5a2 2 0 0 0-2-2v-2a2 2 0 0 0 0-4z"/><path d="M13 6v2M13 11v2M13 16v2"/>',
  };
  const svg = (name) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${P[name] || P.info}</svg>`;
  const icon = (name, cls = "i") => h("span", { class: cls, html: svg(name) });
  // Fill static placeholders: <span class="i" data-icon="...">
  $$("[data-icon]").forEach((el) => (el.innerHTML = svg(el.dataset.icon)));
  [["#sb-close", "sidebar"], ["#sb-open", "sidebar"], ["#btn-review", "review"], ["#btn-export", "download"], ["#import-chat", "upload"], ["#send", "up"], ["#stop", "stop"],
    ["#pane-copy", "copy"], ["#pane-download", "download"], ["#pane-close", "x"], ["#pane-link", "link"], ["#pane-page", "external"]]
    .forEach(([sel, name]) => ($(sel).innerHTML = svg(name)));
  $$("[data-close]").forEach((el) => { if (el.classList.contains("icon-btn")) el.innerHTML = svg("x"); });

  /** The Dcode mark: ╱────╲ │ D > │ ╲────╱ — a chamfered frame, a D and a prompt cursor. */
  function logo(cls = "") {
    const frame = "M11 2 H53 L62 11 V29 L53 38 H11 L2 29 V11 Z";
    return `<svg class="logo ${cls}" viewBox="0 0 64 40" aria-hidden="true">
      <path class="frame" d="${frame}"/>
      <path class="sweep" pathLength="200" d="${frame}"/>
      <path class="glyph" d="M14 12 H19.5 C25 12 28 15.6 28 20 C28 24.4 25 28 19.5 28 H14 Z"/>
      <path class="glyph" d="M33 14 L39 20 L33 26"/>
      <rect class="cursor" x="42" y="25" width="8" height="3.4" rx="1.7"/>
    </svg>`;
  }
  $("#brand-logo").innerHTML = logo("dyn");

  // =====================================================================
  // Markdown (minimal, safe — escapes first)
  // =====================================================================
  function inline(s) {
    return s
      .replace(/`([^`]+)`/g, (_, c) => `<code>${c}</code>`)
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/(^|[^*\w])\*([^*\n]+)\*/g, "$1<em>$2</em>")
      .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
  }
  function md(src) {
    const lines = esc(src || "").split("\n");
    const out = [];
    let i = 0;
    while (i < lines.length) {
      const line = lines[i];
      const fence = line.match(/^\s*```\s*([\w+#.-]*)/);
      if (fence) {
        const buf = [];
        i++;
        while (i < lines.length && !/^\s*```/.test(lines[i])) buf.push(lines[i++]);
        i++;
        out.push(`<div class="codeblock"><div class="codeblock-head"><span>${fence[1] || "code"}</span>` +
          `<button type="button" data-copy><span class="i">${svg("copy")}</span>Copy</button></div>` +
          `<pre><code>${buf.join("\n")}</code></pre></div>`);
        continue;
      }
      const head = line.match(/^(#{1,4})\s+(.*)/);
      if (head) { const n = Math.min(3, head[1].length); out.push(`<h${n}>${inline(head[2])}</h${n}>`); i++; continue; }
      if (/^\s*[-*+]\s+/.test(line) || /^\s*\d+[.)]\s+/.test(line)) {
        const ordered = /^\s*\d+[.)]\s+/.test(line);
        const re = ordered ? /^\s*\d+[.)]\s+/ : /^\s*[-*+]\s+/;
        const items = [];
        while (i < lines.length && re.test(lines[i])) items.push(`<li>${inline(lines[i++].replace(re, ""))}</li>`);
        out.push(ordered ? `<ol>${items.join("")}</ol>` : `<ul>${items.join("")}</ul>`);
        continue;
      }
      if (/^&gt;\s?/.test(line)) {
        const buf = [];
        while (i < lines.length && /^&gt;\s?/.test(lines[i])) buf.push(lines[i++].replace(/^&gt;\s?/, ""));
        out.push(`<blockquote>${inline(buf.join("<br>"))}</blockquote>`);
        continue;
      }
      if (!line.trim()) { i++; continue; }
      const para = [];
      while (i < lines.length && lines[i].trim() && !/^(\s*```|#{1,4}\s|\s*[-*+]\s|\s*\d+[.)]\s|&gt;)/.test(lines[i])) para.push(lines[i++]);
      out.push(`<p>${inline(para.join("<br>"))}</p>`);
    }
    return out.join("");
  }
  document.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-copy]");
    if (btn) copyText(btn.closest(".codeblock").querySelector("code").textContent);
  });

  // =====================================================================
  // Humanized tool steps
  // =====================================================================
  const short = (s, n = 60) => { s = String(s ?? ""); return s.length > n ? s.slice(0, n - 1) + "…" : s; };
  function parseArgs(a) { if (typeof a === "string") { try { return JSON.parse(a); } catch (_) { return {}; } } return a || {}; }
  /** [icon, present-tense label, past-tense label] for a tool call. Labels are trusted HTML (args escaped). */
  function describe(name, rawArgs) {
    const a = parseArgs(rawArgs);
    const c = (t) => `<code>${esc(short(t, 52))}</code>`;
    const where = !a.path || a.path === "." ? "the project" : c(a.path);
    const range = a.start_line ? ` · lines ${a.start_line}–${a.end_line || "…"}` : "";
    switch (name) {
      case "read_file": return ["file", `Reading ${c(a.path)}`, `Read ${c(a.path)}${range}`];
      case "edit_file": return ["pencil", `Editing ${c(a.path)}`, `Edited ${c(a.path)}`];
      case "write_file": return ["filePlus", `Writing ${c(a.path)}`, `Wrote ${c(a.path)}`];
      case "list_files": return ["folder", `Looking around ${where}`, `Looked around ${where}`];
      case "search_in_files": return ["search", `Searching for ${c(a.pattern)}`, `Searched for ${c(a.pattern)}`];
      case "run_command": return a.background
        ? ["terminal", `Starting ${c(a.command)} in the background`, `Started ${c(a.command)} in the background`]
        : ["terminal", `Running ${c(a.command)}`, `Ran ${c(a.command)}`];
      case "job_status": return ["terminal", `Checking job #${esc(a.id ?? "")}`, a.id ? `Checked job #${esc(a.id)}` : "Listed background jobs"];
      case "job_stop": return ["terminal", `Stopping job #${esc(a.id)}`, `Stopped job #${esc(a.id)}`];
      case "create_directory": return ["folder", `Creating ${c(a.path)}`, `Created folder ${c(a.path)}`];
      case "delete_file": return ["trash", `Deleting ${c(a.path)}`, `Deleted ${c(a.path)}`];
      case "git_status": return ["git", "Checking git status", "Checked git status"];
      case "git_diff": return ["git", "Looking at the changes", "Looked at the changes"];
      case "git_log": return ["git", "Reading recent commits", "Read recent commits"];
      case "git_commit": return ["git", `Committing “${esc(short(a.message, 50))}”`, `Committed “${esc(short(a.message, 50))}”`];
      case "memory_save": return ["bookmark", `Remembering ${c(a.name)}`, `Remembered ${c(a.name)}`];
      case "memory_search": return ["brain", `Searching memory for ${c(a.query)}`, `Searched memory for ${c(a.query)}`];
      case "artifact_save": return ["sparkles", `Creating “${esc(short(a.title, 50))}”`, `Created “${esc(short(a.title, 50))}”`];
      case "artifact_get": return ["sparkles", a.id ? `Opening artifact ${c(a.id)}` : "Listing artifacts", a.id ? `Opened artifact ${c(a.id)}` : "Listed artifacts"];
      case "skill_use": return ["zap", `Using the ${c(a.name)} skill`, `Used the ${c(a.name)} skill`];
      case "skill_save": return ["zap", `Writing skill ${c(a.name)}`, `Wrote skill ${c(a.name)}`];
      case "db_schema": return ["database", a.table ? `Reading the structure of ${c(a.table)}` : `Reading the tables of ${c(a.connection || "the database")}`,
        a.table ? `Read the structure of ${c(a.table)}` : `Read the tables of ${c(a.connection || "the database")}`];
      case "db_query": return a.save_as
        ? ["database", `Exporting rows to ${c(a.save_as)}`, `Exported rows to ${c(a.save_as)}`]
        : ["database", `Querying ${c(a.connection)}: ${c(a.sql)}`, `Queried ${c(a.connection)}: ${c(a.sql)}`];
      case "mcp_tools": return ["plug", a.tool ? `Reading how ${c(a.tool)} works` : `Listing the tools of ${c(a.server || "the MCP servers")}`,
        a.tool ? `Read how ${c(a.tool)} works` : `Listed the tools of ${c(a.server || "the MCP servers")}`];
      case "mcp_call": return ["plug", `Using ${c(a.tool)} from ${c(a.server)}`, `Used ${c(a.tool)} from ${c(a.server)}`];
      default: return ["zap", `Using ${c(name)}`, `Used ${c(name)}`];
    }
  }
  const MODES = {
    accept_edits: ["Accept edits", "Edit freely, ask before commands", "var(--primary)"],
    auto: ["Auto", "Never ask", "var(--success)"],
    plan: ["Plan", "Read-only — propose a plan first", "var(--plan)"],
    manual: ["Manual", "Ask before every edit and command", "var(--muted)"],
  };
  const ROLES = { explore: ["Explorer", "compass"], code: ["Coder", "code"], review: ["Reviewer", "eye"], test: ["Tester", "flask"] };
  const roleOf = (agentId) => String(agentId || "").replace(/-\d+$/, "");

  // =====================================================================
  // State
  // =====================================================================
  const S = {
    sessions: [], threads: [], mode: null, id: null, es: null, lastSeq: 0,
    busy: false, info: null, thread: null, ended: false, user: "",
    turn: null, activity: null, live: null, agents: {}, tools: {}, approvals: {}, hasContent: false, lastActions: null,
    cfg: null, tab: "general", skills: [], memories: [], models: null,
    helperList: [], helperUsed: new Set(), histHelper: null,
  };
  const T = () => $("#transcript");

  // =====================================================================
  // Theme
  // =====================================================================
  const THEMES = ["system", "light", "dark"];
  const themeIcon = { system: "monitor", light: "sun", dark: "moon" };
  function getTheme() { const t = store.get("dcode-theme"); return THEMES.includes(t) ? t : "system"; }
  function setTheme(t) {
    store.set("dcode-theme", t);
    if (t === "system") delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = t;
    $("#theme-toggle").innerHTML = svg(themeIcon[t]);
    $("#theme-toggle").title = `Theme: ${t} (click to change)`;
    if (!$("#settings-modal").hidden && S.tab === "general") renderSettings();
  }
  $("#theme-toggle").addEventListener("click", () => setTheme(THEMES[(THEMES.indexOf(getTheme()) + 1) % 3]));
  setTheme(getTheme());

  // =====================================================================
  // Sidebar
  // =====================================================================
  const app = $("#app");
  const isMobile = () => matchMedia("(max-width: 900px)").matches;
  function toggleSidebar(open) {
    if (isMobile()) app.classList.toggle("sb-open", open);
    else { app.classList.toggle("sb-collapsed", !open); store.set("dcode-sb", open ? "1" : "0"); }
  }
  if (store.get("dcode-sb") === "0") app.classList.add("sb-collapsed");
  $("#sb-close").addEventListener("click", () => toggleSidebar(false));
  $("#sb-open").addEventListener("click", () => toggleSidebar(true));
  $("#scrim").addEventListener("click", () => toggleSidebar(false));

  async function refreshSessions() {
    try { S.sessions = await api("GET", "/api/sessions"); } catch (_) { return; }
    $("#live-count").textContent = S.sessions.length;
    if (S.mode === "session" && S.id && !S.sessions.some((s) => s.id === S.id) && !S.ended) sessionEnded();
    const cur = S.sessions.find((s) => s.id === S.id);
    if (cur && S.mode === "session") { S.info = { ...S.info, ...cur, busy: S.busy }; renderHeader(); }
    renderSidebar();
    if (!S.mode && S.sessions.length && !location.hash.slice(1)) location.hash = "s=" + S.sessions[0].id;
  }
  async function refreshThreads() {
    try { S.threads = await api("GET", "/api/threads"); } catch (_) { return; }
    renderSidebar();
  }
  function bucket(iso) {
    const t = Date.parse(iso);
    if (!t) return "Older";
    const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const diff = (day(new Date()) - day(new Date(t))) / 86400000;
    if (diff < 1) return "Today";
    if (diff < 2) return "Yesterday";
    if (diff < 7) return "Previous 7 days";
    if (diff < 30) return "Previous 30 days";
    return "Older";
  }
  function renderSidebar() {
    const live = $("#live-list");
    live.replaceChildren();
    if (!S.sessions.length) live.append(h("div", { class: "sb-empty" }, "No sessions running. Start one with ", h("code", {}, "dcode"), " in a terminal."));
    for (const s of S.sessions) {
      const dot = (s.approvals || []).length ? "live-dot wait" : s.busy ? "live-dot busy" : "live-dot";
      live.append(h("a", { class: "row" + (S.mode === "session" && S.id === s.id ? " active" : ""), href: "#s=" + s.id, title: s.cwd },
        h("span", { class: dot }),
        h("span", { class: "row-main" },
          h("div", { class: "row-title" }, prettyThread(s.thread_name) || s.id),
          h("div", { class: "row-sub" }, `${base(s.cwd)} · ${s.model || ""}`))));
    }
    const q = $("#thread-filter").value.trim().toLowerCase();
    const liveNames = new Set(S.sessions.map((s) => threadId(s.thread_name)));
    const groups = {};
    for (const t of S.threads) {
      if (liveNames.has(t.id)) continue; // already shown as a live session
      if (q && !`${t.name} ${t.cwd} ${t.model}`.toLowerCase().includes(q)) continue;
      (groups[bucket(t.updated_at)] ||= []).push(t);
    }
    const wrap = $("#thread-groups");
    wrap.replaceChildren();
    let any = false;
    for (const g of ["Today", "Yesterday", "Previous 7 days", "Previous 30 days", "Older"]) {
      if (!groups[g]) continue;
      any = true;
      wrap.append(h("div", { class: "sb-group" }, h("div", { class: "sb-label" }, g),
        ...groups[g].map((t) => {
          const del = h("button", { class: "icon-btn del", title: "Delete chat", "aria-label": "Delete chat", html: svg("trash"),
            onclick: async (e) => {
              e.preventDefault(); e.stopPropagation();
              if (!confirm(`Delete “${prettyThread(t.name)}”? This can't be undone.`)) return;
              try { await api("DELETE", "/api/threads/" + encodeURIComponent(t.id)); if (S.mode === "thread" && S.id === t.id) location.hash = ""; refreshThreads(); }
              catch (err) { toast(err.message, true); }
            } });
          return h("a", { class: "row" + (S.mode === "thread" && S.id === t.id ? " active" : ""), href: "#t=" + t.id, title: t.cwd },
            h("span", { class: "row-main" }, h("div", { class: "row-title" }, prettyThread(t.name)),
              h("div", { class: "row-sub" }, `${base(t.cwd) || "—"} · ${t.count} messages`)), del);
        })));
    }
    if (!any) wrap.append(h("div", { class: "sb-group" }, h("div", { class: "sb-label" }, "History"),
      h("div", { class: "sb-empty" }, q ? "No chats match your search." : "Your past chats will appear here.")));
  }
  $("#thread-filter").addEventListener("input", renderSidebar);

  // =====================================================================
  // Views
  // =====================================================================
  function route() {
    const hash = location.hash.slice(1);
    const params = new URLSearchParams(hash.includes("=") ? hash : "");
    app.classList.remove("sb-open");
    const [page, sub] = hash.split(":");
    if (["settings", "memory", "artifacts", "db", "cron", "jira"].includes(page) || params.get("a")) {
      // Deep link to a dialog / artifact over the current (or first live) session.
      if (!S.mode && S.sessions.length) openSession(S.sessions[0].id);
      if (params.get("a")) return openArtifact(params.get("a"));
      if (page === "db") return openDatabases(sub);
      if (page === "cron") return openCron(sub);
      if (page === "jira") return openJira(sub);
      return page === "settings" ? openSettings(sub) : page === "memory" ? openMemory() : openArtifacts();
    }
    if (params.get("s")) openSession(params.get("s"));
    else if (params.get("t")) openThread(params.get("t"));
    else if (S.sessions.length) location.hash = "s=" + S.sessions[0].id;
    else { closeStream(); Object.assign(S, { mode: null, id: null, info: null, thread: null }); resetTranscript(); renderHeader(); renderComposer(); renderSidebar(); }
  }
  function resetTranscript() {
    T().replaceChildren();
    Object.assign(S, { turn: null, activity: null, live: null, agents: {}, tools: {}, approvals: {}, hasContent: false, lastActions: null,
      helperUsed: new Set(), histHelper: null });
    renderWelcome();
  }
  function closeStream() { if (S.es) { S.es.close(); S.es = null; } }

  function openSession(id) {
    if (S.mode === "session" && S.id === id && S.es) return;
    closeStream();
    Object.assign(S, { mode: "session", id, lastSeq: 0, ended: false, busy: false, thread: null });
    S.info = S.sessions.find((s) => s.id === id) || null;
    $("#banner").hidden = true;
    resetTranscript();
    renderHeader(); renderComposer(); renderSidebar();
    connect();
    if (!isMobile()) setTimeout(() => $("#input").focus(), 50);
  }
  function connect() {
    const id = S.id;
    const es = new EventSource(`/api/s/${id}/events?since=${S.lastSeq}`);
    S.es = es;
    es.onmessage = (msg) => {
      let ev;
      try { ev = JSON.parse(msg.data); } catch (_) { return; }
      if (ev.seq <= S.lastSeq) return;
      S.lastSeq = ev.seq;
      render(ev, false);
    };
    es.onerror = () => {
      es.close();
      if (S.es !== es) return;
      S.es = null;
      setTimeout(async () => {
        if (await hubReplaced()) return;
        if (S.mode === "session" && S.id === id && !S.ended) connect();
      }, 1500);
    };
  }
  // The stream drops when a newer Dcode build replaced the hub: this page's code is the old
  // one then, so load the new page (same chat) instead of rendering with old code.
  async function hubReplaced() {
    try {
      const hub = await api("GET", "/api/hub");
      if (S.build && hub.build && hub.build !== S.build) { location.reload(); return true; }
    } catch (_) { /* hub still restarting: the next retry asks again */ }
    return false;
  }
  function sessionEnded() {
    S.ended = true; S.busy = false;
    closeStream();
    finishTurn();
    const name = S.info?.thread_name;
    const banner = $("#banner");
    banner.replaceChildren(icon("info"), h("span", {}, "This session has ended. The conversation is saved. "),
      name ? h("a", { href: "#t=" + threadId(name) }, "Open saved chat") : "");
    banner.hidden = false;
    renderHeader(); renderComposer();
    refreshThreads();
  }
  async function openThread(id) {
    closeStream();
    Object.assign(S, { mode: "thread", id, ended: false, busy: false, info: null, thread: null });
    $("#banner").hidden = true;
    resetTranscript();
    renderSidebar();
    let data;
    try { data = await api("GET", "/api/threads/" + encodeURIComponent(id)); }
    catch (_) { T().replaceChildren(h("div", { class: "empty-state" }, icon("info"), "This chat couldn't be found.")); renderHeader(); renderComposer(); return; }
    S.thread = data;
    S.helperList = data.helpers || [];
    renderHeader();
    for (const item of data.items) render(item, true);
    finishTurn();
    renderComposer();
    thread.scrollTop = thread.scrollHeight;
  }

  // ---------- header ----------
  function ring(pct) {
    const c = 2 * Math.PI * 7;
    return `<svg viewBox="0 0 18 18"><circle class="track" cx="9" cy="9" r="7" fill="none" stroke-width="2.4"/>` +
      `<circle class="bar" cx="9" cy="9" r="7" fill="none" stroke-width="2.4" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - pct / 100)}"/></svg>`;
  }
  function renderHeader() {
    const s = S.info;
    const live = S.mode === "session" && !S.ended;
    $("#model-name").textContent = s?.model || S.thread?.model || "Dcode";
    $("#model-btn").disabled = !live;
    $("#model-btn .chev").hidden = !live;
    const title = S.mode === "thread" ? (S.thread ? prettyThread(S.thread.name) : "") : s ? prettyThread(s.thread_name) : "";
    const cwd = s?.cwd || S.thread?.cwd;
    const tt = $("#topbar-title");
    tt.textContent = title ? `${title}${cwd ? "  ·  " + base(cwd) : ""}` : "";
    tt.title = live ? "Double-click to rename" : "";
    const waiting = live && (s?.approvals || []).length;
    const status = $("#status");
    status.hidden = !(live && (S.busy || waiting));
    status.className = "status" + (waiting ? " wait" : "");
    const onlyQuestions = waiting && (s.approvals || []).every((a) => a.kind === "question");
    status.replaceChildren(h("span", { class: "dot" }), waiting ? (onlyQuestions ? "Has a question for you" : "Needs your approval") : "Working");
    const ctx = $("#ctx");
    if (live && s?.context_window) {
      const pct = Math.min(100, Math.round((100 * (s.context_used || 0)) / s.context_window));
      ctx.hidden = false;
      ctx.innerHTML = ring(pct) + `<span>${pct}%</span>`;
      ctx.title = `Context used: ~${(s.context_used || 0).toLocaleString()} of ${s.context_window.toLocaleString()} tokens`;
    } else ctx.hidden = true;
    $("#btn-review").hidden = !(live && s?.git?.is_repo);
    $("#btn-export").hidden = !(S.mode === "thread" ? S.thread : live && S.hasContent);
    $$(".logo.dyn").forEach((l) => l.classList.toggle("busy", !!(live && S.busy)));
  }
  $("#topbar-title").addEventListener("dblclick", async () => {
    if (S.mode !== "session" || S.ended) return;
    const name = prompt("Rename this chat", prettyThread(S.info?.thread_name) || "");
    if (name && name.trim()) {
      try { await api("POST", `/api/s/${S.id}/rename`, { name: name.trim() }); } catch (e) { toast(e.message, true); }
    }
  });
  $("#btn-review").addEventListener("click", () => sendText("/review"));

  // ---------- export / import a chat ----------
  $("#btn-export").addEventListener("click", (e) => {
    e.stopPropagation();
    $$(".chat-menu").forEach((m) => m.remove());
    const id = S.mode === "thread" ? S.id : threadId(S.info?.thread_name);
    const item = (fmt, label, meta) => h("a", { class: "menu-item", href: `/api/threads/${encodeURIComponent(id)}/export?format=${fmt}`, download: "" },
      icon("download"), h("span", { class: "row-main" }, h("div", {}, label), h("div", { class: "meta" }, meta)));
    const menu = h("div", { class: "menu chat-menu" }, h("div", { class: "menu-label" }, "Export this chat"),
      item("md", "Markdown", "Readable anywhere, good for notes and tickets"),
      item("html", "HTML page", "One file, no scripts, opens offline"),
      item("json", "JSON", "Everything; import it on another machine"));
    e.currentTarget.parentElement.append(menu);
    setTimeout(() => document.addEventListener("click", () => menu.remove(), { once: true }), 0);
  });
  $("#import-chat").addEventListener("click", () => $("#import-file").click());
  $("#import-file").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    try {
      const done = await api("POST", "/api/threads/import", JSON.parse(await file.text()));
      toast(`Imported “${done.name}”`);
      await refreshThreads();
      location.hash = "t=" + done.id;
    } catch (err) { toast(err instanceof SyntaxError ? "That file isn't a Dcode chat export (JSON)." : err.message, true); }
  });

  // ---------- model menu ----------
  async function openModelMenu() {
    const menu = $("#model-menu");
    if (!menu.hidden) { menu.hidden = true; return; }
    menu.hidden = false;
    menu.replaceChildren(h("div", { class: "menu-label" }, h("span", { class: "spin" }), " Loading models…"));
    try { S.cfg = await api("GET", "/api/config"); } catch (_) { /* keep cached */ }
    let error = "";
    if (!S.models) {
      try { const r = await api("GET", "/api/models"); S.models = r.models || []; error = r.error || ""; }
      catch (e) { S.models = []; error = e.message; }
    }
    const current = S.info?.model;
    const locked = (S.cfg?.env_locked || []).includes("model");
    const all = [...new Set([current, ...S.models].filter(Boolean))];
    const pick = async (body) => {
      try { await api("POST", `/api/s/${S.id}/model`, body); Object.assign(S.info, body); renderHeader(); if (body.model) toast(`Now using ${body.model}`); }
      catch (e) { toast(e.message, true); }
    };
    const search = h("input", { placeholder: locked ? "Model is set by DCODE_MODEL" : `Search ${all.length} models or type a name…`, disabled: locked ? true : null });
    const list = h("div", { class: "menu-scroll" });
    const draw = () => {
      const q = search.value.trim().toLowerCase();
      const items = all.filter((m) => !q || m.toLowerCase().includes(q));
      list.replaceChildren(...items.slice(0, 200).map((m) => h("button", {
        class: "menu-item", onclick: () => { if (!locked && m !== current) pick({ model: m }); menu.hidden = true; },
      }, icon("cpu"), h("span", { class: "row-title" }, m), m === current ? icon("check", "i check") : "")));
      if (q && !all.some((m) => m.toLowerCase() === q) && !locked) {
        list.append(h("button", { class: "menu-item", onclick: () => { pick({ model: search.value.trim() }); menu.hidden = true; } },
          icon("plus"), h("span", { class: "row-title" }, `Use “${search.value.trim()}”`)));
      }
      if (!items.length && !q) list.append(h("div", { class: "menu-empty" }, error ? `Couldn't load the model list (${short(error, 70)}). Type a model name above.` : "No models found. Type a model name above."));
    };
    search.addEventListener("input", draw);
    search.addEventListener("keydown", (e) => {
      if (e.key === "Enter") { const first = list.querySelector(".menu-item"); if (first) first.click(); }
    });
    draw();
    menu.replaceChildren(
      h("div", { class: "menu-search" }, icon("search"), search),
      list,
      h("div", { class: "menu-sep" }),
      h("div", { class: "menu-label" }, "Reasoning effort"),
      seg(["none", "low", "medium", "high"], S.info?.reasoning_effort || "medium", (v) => pick({ reasoning_effort: v })),
    );
    if (!locked) setTimeout(() => search.focus(), 30);
  }
  $("#model-btn").addEventListener("click", (e) => { e.stopPropagation(); if (S.mode === "session" && !S.ended) openModelMenu(); });
  document.addEventListener("click", (e) => {
    if (!e.target.closest("#model-picker")) $("#model-menu").hidden = true;
    if (!e.target.closest(".mode-wrap")) $$(".mode-menu").forEach((m) => (m.hidden = true));
  });

  // ---------- welcome ----------
  function greeting() {
    const hr = new Date().getHours();
    const part = hr < 5 ? "Working late" : hr < 12 ? "Good morning" : hr < 18 ? "Good afternoon" : "Good evening";
    const name = S.user ? S.user.charAt(0).toUpperCase() + S.user.slice(1) : "";
    return name ? `${part}, ${name}` : part;
  }
  const SUGGESTIONS = [
    ["compass", "Explain this codebase", "A quick tour of the structure", "Give me a short tour of this codebase: the structure, main entry points, and how the pieces fit together."],
    ["bug", "Find likely bugs", "Spot risky code and edge cases", "Look through the code for likely bugs or risky patterns. List the top issues with file:line references."],
    ["flask", "Write tests", "Cover the most important logic", "Find the most important untested logic and write focused tests for it."],
    ["review", "Review my changes", "Check the current git diff", "/review"],
  ];
  function renderWelcome() {
    if (S.hasContent || S.mode === "thread") return;
    const live = S.mode === "session" && !S.ended;
    const folder = base(S.info?.cwd);
    T().replaceChildren(h("div", { class: "welcome", id: "welcome" },
      h("div", { html: logo("dyn" + (S.busy ? " busy" : "")) }).firstElementChild,
      h("h1", {}, live ? greeting() : "Welcome to Dcode"),
      live
        ? h("p", { html: `I'm ready to work in <code>${esc(folder || "your project")}</code>. What should we build today?` })
        : h("p", { html: "Start <code>dcode</code> in a terminal and your session shows up here. You can also open a past chat from the sidebar." }),
      live ? h("div", { class: "suggestions" }, ...SUGGESTIONS.map(([ic, title, sub, prompt]) =>
        h("button", { class: "suggestion", onclick: () => sendText(prompt) }, icon(ic), h("div", {}, h("b", {}, title), h("span", {}, sub))))) : ""));
  }
  function clearWelcome() { if (!S.hasContent) { S.hasContent = true; $("#welcome")?.remove(); } }

  // =====================================================================
  // Event rendering
  // =====================================================================
  const thread = $("#thread");
  function nearBottom() { return thread.scrollHeight - thread.scrollTop - thread.clientHeight < 160; }
  function scrollDown(force) { if (force || nearBottom()) thread.scrollTop = thread.scrollHeight; }

  function ensureTurn() {
    if (S.turn) return S.turn;
    clearWelcome();
    const body = h("div", { class: "turn-body" });
    const el = h("div", { class: "turn assistant" }, h("div", { class: "turn-avatar", html: logo("dyn" + (S.busy ? " busy" : "")) }), body);
    T().append(el);
    S.turn = { el, body };
    return S.turn;
  }
  function finishTurn() {
    closeActivity();
    removeThinking();
    if (S.live) { S.live.classList.remove("caret"); S.live = null; }
    // Only the newest assistant avatar stays "alive".
    const avatars = $$(".turn-avatar .logo", T());
    avatars.forEach((l, i) => { if (i < avatars.length - 1 || !S.busy) l.classList.remove("busy"); if (i < avatars.length - 1) l.classList.remove("dyn"); });
  }
  function showThinking() {
    if (!S.busy || S.mode !== "session") return;
    const turn = ensureTurn();
    if (!turn.body.querySelector(".thinking")) turn.body.append(h("div", { class: "thinking", "aria-label": "Thinking" }, h("i"), h("i"), h("i")));
  }
  function removeThinking() { $$(".thinking", T()).forEach((n) => n.remove()); }
  function closeActivity() {
    const a = S.activity;
    if (!a) return;
    a.done = true;
    updateActivity(a);
    S.activity = null;
  }
  function updateActivity(a) {
    const n = a.steps.length;
    // A step can outlive its group (e.g. a command waiting for approval).
    const running = a.steps.some((s) => s.running);
    const label = running
      ? (a.steps.filter((s) => s.running).pop()?.present || "Working") + "…"
      : n === 1 ? a.steps[0].past : `Worked through ${n} steps`;
    a.summary.replaceChildren(running ? h("span", { class: "spin" }) : icon("right", "i chev"), h("span", { html: label }));
    a.el.classList.toggle("single", n === 1);  // one step: its own row says it all, no group title above it
  }
  function activityFor(turn) {
    if (!S.activity) {
      const summary = h("summary", {});
      const steps = h("div", { class: "steps" });
      // Open, and it stays open when the steps finish: what ran stays on screen, like in the terminal.
      const el = h("details", { class: "activity", open: true }, summary, steps);
      turn.body.append(el);
      S.activity = { el, summary, list: steps, steps: [], done: false };
    }
    return S.activity;
  }
  function stepRow(name, args, history) {
    const [ic, present, past] = describe(name, args);
    const pre = h("pre", {}, "Waiting for output…");
    const res = h("span", { class: "res" });
    const el = h("details", { class: "step" + (history ? "" : " running") },
      h("summary", {}, history ? icon(ic, "si") : h("span", { class: "si", html: '<span class="spin"></span>' }), h("span", { class: "label", html: history ? past : present }), res), pre);
    return { el, pre, res, ic, present, past, name, running: !history };
  }
  // Commands keep their output on screen once they finish (first lines, the rest one click away),
  // the way the terminal prints them. Other tools stay one line, their result a click away.
  const PEEK_TOOLS = new Set(["run_command", "git_diff", "git_status"]);
  const PEEK_LINES = 3;
  function finishStep(step, output) {
    step.running = false;
    step.el.classList.remove("running");
    step.el.querySelector(".si").replaceWith(icon(step.ic, "si"));
    step.el.querySelector(".label").innerHTML = step.past;
    const out = output || "(no output)";
    step.pre.textContent = out;
    const lines = out.replace(/\n+$/, "").split("\n");
    const skipped = /^(Blocked|Tool error|Command cancelled|Deletion cancelled|Git commit cancelled|Interrupted)/.test(out);
    step.res.textContent = skipped ? "skipped" : lines.length > 1 ? `${lines.length} lines` : "";
    if (!PEEK_TOOLS.has(step.name)) return;
    step.el.open = true;
    step.el.classList.add("peek");
    if (lines.length <= PEEK_LINES) return;
    step.pre.textContent = lines.slice(0, PEEK_LINES).join("\n");
    const more = h("button", { class: "more", type: "button", onclick: () => { step.pre.textContent = out; more.remove(); } },
      `+${lines.length - PEEK_LINES} more lines`);
    step.pre.after(more);
  }

  function render(ev, history) {
    const agent = ev.agent || "main";
    const sub = agent !== "main" ? S.agents[agent] : null;
    switch (ev.type) {
      case "user_message": {
        finishTurn();
        S.turn = null;
        clearWelcome();
        T().append(h("div", { class: "turn user" }, h("div", { class: "bubble" }, ev.text),
          ev.source === "cli" ? h("span", { class: "via" }, "sent from the terminal") : ""));
        if (!history) { showThinking(); scrollDown(true); }
        break;
      }
      case "assistant_delta": {
        if (agent !== "main") break;
        const turn = ensureTurn();
        removeThinking();
        closeActivity();
        if (!S.live) { S.live = h("div", { class: "md live caret" }); turn.body.append(S.live); }
        S.live.textContent += ev.text;
        scrollDown();
        break;
      }
      case "assistant_note":
        if (agent !== "main") break;
        if (S.live) { S.live.remove(); S.live = null; }
        removeThinking();
        closeActivity();
        ensureTurn().body.append(h("div", { class: "md note", html: md(ev.text) }));
        break;
      case "assistant_message": {
        if (agent !== "main") break;
        if (S.live) { S.live.remove(); S.live = null; }
        removeThinking();
        closeActivity();
        if (!ev.text) break;
        const turn = ensureTurn();
        const stat = h("span", { class: "stat" });
        const actions = h("div", { class: "msg-actions" },
          h("button", { class: "icon-btn", title: "Copy", "aria-label": "Copy", html: svg("copy"), onclick: () => copyText(ev.text) }), stat);
        turn.body.append(h("div", { class: "md", html: md(ev.text) }), actions);
        S.lastActions = stat;
        scrollDown();
        break;
      }
      case "tool_call": {
        if (ev.name === "delegate" && history) {  // a saved chat: rebuild the helper's card from its call
          const a = parseArgs(ev.args);
          const rec = S.helperList.find((x) => !S.helperUsed.has(x.id) && x.role === a.role && x.task === a.task);
          const id = rec ? rec.id : "past-" + ev.id;
          if (rec) S.helperUsed.add(rec.id);
          render({ type: "agent_start", agent: id, role: a.role, task: a.task, saved: !!rec }, true);
          if (rec) render({ type: "agent_end", agent: id, ok: rec.status === "done", report: rec.report, steps: rec.steps }, true);
          else S.histHelper = { call: ev.id, agent: id };
          break;
        }
        if (["delegate", "todo_write", "ask_user"].includes(ev.name)) break; // shown as a helper / checklist / question card instead
        if (S.live && agent === "main") { S.live.remove(); S.live = null; }
        const step = stepRow(ev.name, ev.args, history);
        if (ev.by === "user") {  // "!command": the user ran it, not Dcode
          step.present = step.present.replace(/^Running/, "Running your command");
          step.past = step.past.replace(/^Ran/, "You ran");
          step.el.querySelector(".label").innerHTML = step.present;
        }
        if (ev.id) S.tools[agent + "/" + ev.id] = step;
        if (sub) { sub.steps.append(step.el); sub.count++; break; }
        const turn = ensureTurn();
        removeThinking();
        activityFor(turn);
        S.activity.steps.push(step);
        step.activity = S.activity;
        S.activity.list.append(step.el);
        updateActivity(S.activity);
        scrollDown();
        break;
      }
      case "tool_result": {
        if (history && S.histHelper && S.histHelper.call === ev.id) {  // no saved steps: at least show the report
          render({ type: "agent_end", agent: S.histHelper.agent, ok: true, report: String(ev.output || "").replace(/^\[[^\]]* report\]\n/, "") }, true);
          S.histHelper = null;
          break;
        }
        const step = ev.id && S.tools[agent + "/" + ev.id];
        if (!step) break;
        finishStep(step, ev.output);
        if (step.activity) updateActivity(step.activity);
        if (ev.name === "artifact_save") {
          const m = /Saved artifact '(.*)' \(id: ([a-z0-9-]+), kind: (\w+), version (\d+)/.exec(ev.output || "");
          if (m) {
            const existing = S.cards && S.cards[m[2]];
            if (existing && existing.isConnected) {  // same artifact saved again: refresh its card, no new one
              existing.querySelector(".art-sub").textContent = `${kindLabel(m[3])} · v${m[4]} · click to open`;
            } else {
              (S.cards ||= {})[m[2]] = artifactCard({ title: m[1], id: m[2], kind: m[3], version: m[4] }, sub ? sub.body : ensureTurn().body);
            }
          }
        }
        break;
      }
      case "thinking": {
        // The model's reasoning: one more (closed) step, so it never reads like the answer.
        const text = String(ev.text || "").trim();
        if (!text || (agent !== "main" && !sub)) break;
        const count = text.split("\n").length;
        const el = h("details", { class: "step thought" },
          h("summary", {}, icon("brain", "si"), h("span", { class: "label" }, "Thought it through"),
            h("span", { class: "res" }, count > 1 ? `${count} lines` : "")), h("pre", {}, text));
        if (sub) { sub.steps.append(el); break; }
        const a = activityFor(ensureTurn());
        a.steps.push({ el, running: false, present: "Thinking", past: "Thought it through" });
        a.list.append(el);
        updateActivity(a);
        scrollDown();
        break;
      }
      case "agent_start": {
        const turn = ensureTurn();
        removeThinking();
        closeActivity();
        const custom = String(ev.role || roleOf(ev.agent) || "Helper");
        const [roleName, ic] = ROLES[ev.role] || ROLES[roleOf(ev.agent)] || [custom.charAt(0).toUpperCase() + custom.slice(1).replace(/[-_]/g, " "), "users"];
        const state = h("span", { class: "agent-state" }, h("span", { class: "spin" }), "Working");
        const steps = h("div", { class: "steps" });
        const body = h("div", { class: "agent-body" }, steps);
        const title = h("div", { class: "agent-title" }, `${roleName} is on it`);
        // Its own session: every step it took, in a dialog (also after the chat is reopened).
        const open = history && !ev.saved ? "" : h("button", { class: "icon-btn agent-open", title: "Open this helper's session", "aria-label": "Open this helper's session",
          html: svg("external"), onclick: (e) => { e.stopPropagation(); openHelper(ev.agent); } });
        const card = h("div", { class: "agent collapsed" },
          h("div", { class: "agent-head", role: "button", tabindex: "0", onclick: () => card.classList.toggle("collapsed") },
            h("span", { class: "agent-badge" }, icon(ic)),
            h("div", { class: "agent-meta" }, title, h("div", { class: "agent-task", title: ev.task }, ev.task)),
            state, open),
          body);
        S.agents[ev.agent] = { card, body, steps, state, title, count: 0, roleName };
        turn.body.append(card);
        scrollDown();
        break;
      }
      case "agent_end": {
        const a = S.agents[ev.agent];
        if (!a) break;
        a.title.textContent = ev.ok ? `${a.roleName} finished` : `${a.roleName} stopped`;
        a.state.className = "agent-state" + (ev.ok ? " ok" : "");
        const n = a.count || ev.steps || 0;
        a.state.replaceChildren(icon(ev.ok ? "check" : "info"), n ? `${n} step${n > 1 ? "s" : ""}` : ev.ok ? "Done" : "Stopped");
        if (ev.report && ev.report !== "interrupted") a.body.append(h("div", { class: "report" }, h("div", { class: "md", html: md(ev.report) })));
        if (!history) showThinking();
        break;
      }
      case "approval_request": {
        if (history) break;
        const turn = ensureTurn();
        removeThinking();
        closeActivity();
        if (ev.kind === "question") { questionCard(ev, turn); break; }
        const what = { run_command: "run a command", delete_file: "delete a file", git_commit: "make a git commit", edit_file: "change a file",
          rule: "do something a rule says to confirm", outside_workspace: "use a file outside the project",
          db_write: "change a database", mcp_tool: "use an external tool" }[ev.kind] || ev.kind;
        const who = agent !== "main" ? ` for the ${(ROLES[roleOf(agent)] || ["helper"])[0]}` : "";
        const verdict = h("span", { class: "verdict" });
        const decide = async (approved, scope) => {
          try { await api("POST", `/api/s/${S.id}/approve`, { id: ev.id, approved, scope }); } catch (e) { toast(e.message, true); }
        };
        const allow = h("button", { class: "btn primary sm", onclick: () => decide(true) }, icon("check"), "Allow");
        // Database changes are asked one by one: there is no "for this session".
        const always = ev.kind === "db_write" ? h("span") : h("button", { class: "btn sm", onclick: () => decide(true, "session") }, "Allow for this session");
        const deny = h("button", { class: "btn sm ghost", onclick: () => decide(false) }, "Deny");
        const subline = h("div", { class: "approval-sub" }, "Nothing runs until you allow it. You can also answer in the terminal.");
        const card = h("div", { class: "approval" },
          h("div", { class: "approval-head" }, icon("shield"), `Dcode wants to ${what}${who}`),
          subline, h("pre", {}, ev.detail),
          h("div", { class: "approval-actions" }, allow, always, deny, verdict));
        // The step this approval holds up: the newest of this agent's steps still running.
        const waiting = Object.entries(S.tools).reverse().find(([k, s]) => k.startsWith(agent + "/") && s.running);
        S.approvals[ev.id] = { card, allow, always, deny, verdict, subline, step: waiting ? waiting[1] : null };
        turn.body.append(card);
        if (S.info) { S.info.approvals = [...(S.info.approvals || []), ev]; renderHeader(); }
        scrollDown(true);
        break;
      }
      case "approval_resolved": {
        if (S.info) { S.info.approvals = (S.info.approvals || []).filter((x) => x.id !== ev.id); renderHeader(); }
        const a = S.approvals[ev.id];
        if (!a) break;
        if (a.question) {
          a.card.classList.add("done");
          a.actions.replaceChildren(h("span", { class: "verdict" + (ev.approved ? " ok" : "") }, icon(ev.approved ? "check" : "info"),
            ev.approved ? `Answered${ev.by === "cli" ? " in the terminal" : ""}: ${ev.answer}` : ev.by === "interrupt" ? "Not answered (task stopped)" : "Skipped — Dcode will decide"));
          if (!history) showThinking();
          break;
        }
        a.card.classList.add("done");
        a.allow.remove(); a.always.remove(); a.deny.remove(); a.subline.remove();
        a.verdict.className = "verdict" + (ev.approved ? " ok" : "");
        const by = ev.by === "cli" ? " in the terminal" : ev.by === "interrupt" ? " (task stopped)" : "";
        a.verdict.replaceChildren(icon(ev.approved ? "check" : "x"), `${ev.approved ? "Allowed" : "Denied"}${by}`);
        if (a.step && a.step.el.isConnected) {  // the card folds into one line under its step, the output follows
          a.step.el.querySelector("summary").after(h("div", { class: "decision" + (ev.approved ? " ok" : "") },
            icon(ev.approved ? "check" : "x"), `${ev.approved ? "Allowed" : "Denied"}${by}`));
          a.step.el.open = true;
          a.card.remove();
        }
        if (!history && ev.approved) showThinking();
        break;
      }
      case "status":
        S.busy = !!ev.busy;
        if (S.info) S.info.busy = S.busy;
        if (!S.busy) finishTurn();
        else if (!history) showThinking();
        renderHeader(); renderComposer();
        break;
      case "usage": {
        if (agent !== "main") break;
        const pct = ev.context_window ? Math.min(100, Math.round((100 * ev.context_used) / ev.context_window)) : 0;
        if (S.lastActions) {
          const bits = [`${ev.elapsed}s`];
          const files = ev.files_changed || [];
          if (files.length) bits.push(`${files.length} file${files.length > 1 ? "s" : ""} changed`);
          if (ev.commands) bits.push(`${ev.commands} command${ev.commands > 1 ? "s" : ""}${ev.commands_failed ? ` (${ev.commands_failed} failed)` : ""}`);
          if (ev.helpers) bits.push(`${ev.helpers} helper${ev.helpers > 1 ? "s" : ""}`);
          bits.push(`${pct}% context`);
          S.lastActions.textContent = bits.join(" · ");
          if (files.length) S.lastActions.title = files.join("\n");
          if (!files.length) S.lastActions.title = `${(ev.prompt || 0).toLocaleString()} tokens in · ${(ev.completion || 0).toLocaleString()} out · ${ev.model}`;
        }
        if (S.info) { S.info.context_used = ev.context_used; renderHeader(); }
        break;
      }
      case "compaction":
        if (agent === "main") eventLine("", "refresh", `Tidied up the conversation to save space${ev.summarized ? " (older messages summarized)" : ""}`);
        break;
      case "mode":
        if (S.info) { S.info.mode = ev.mode; renderComposer(); }
        break;
      case "plan_ready": {
        if (history) break;
        const turn = ensureTurn();
        const actions = h("div", { class: "approval-actions" },
          h("button", { class: "btn primary sm", onclick: () => decidePlan("accept_edits") }, icon("check"), "Implement it"),
          h("button", { class: "btn sm", onclick: () => decidePlan("manual") }, "Implement, ask before edits"),
          h("button", { class: "btn sm ghost", onclick: () => decidePlan("keep") }, "Keep planning"));
        const card = h("div", { class: "approval plan-card" },
          h("div", { class: "approval-head" }, icon("review"), "Ready to implement this plan?"),
          h("div", { class: "approval-sub" }, "Dcode was in plan mode and hasn't changed anything yet."), actions);
        S.planCard = { card, actions };
        turn.body.append(card);
        scrollDown(true);
        break;
      }
      case "plan_resolved":
        if (S.planCard) {
          S.planCard.card.classList.add("done");
          S.planCard.actions.replaceChildren(h("span", { class: "verdict ok" }, icon(ev.decision === "keep" ? "info" : "check"),
            ev.decision === "keep" ? "Kept planning" : "Approved — implementing"));
          S.planCard = null;
        }
        break;
      case "job_started":
        eventLine("", "terminal", `Background job #${ev.id} started: ${short(ev.command, 90)}`);
        break;
      case "job_exited":
        eventLine(String(ev.state).startsWith("exited (0)") || ev.state === "stopped" ? "success" : "warning", "terminal",
          `Background job #${ev.id} ${ev.state}: ${short(ev.command, 80)}`);
        break;
      case "undo":
        eventLine("success", "refresh", `Undid “${ev.label}”: restored ${(ev.files || []).join(", ") || "nothing"}`);
        break;
      case "redo":
        eventLine("success", "refresh", `Brought back “${ev.label}”: ${(ev.files || []).join(", ") || "nothing"}`);
        break;
      case "check":
        eventLine("warning", "alert", `Check found ${ev.count > 1 ? ev.count + " problems" : "a problem"} in ${ev.path} — Dcode will fix ${ev.count > 1 ? "them" : "it"}: ${short(String(ev.problems || "").split("\n")[0], 100)}`);
        break;
      case "todos": {
        if (agent !== "main") break;
        const items = ev.items || [];
        const done = items.filter((i) => i.status === "done").length;
        const card = h("div", { class: "todos" },
          h("div", { class: "todos-head" }, icon("check"), "Checklist", h("span", { class: "meta" }, `${done}/${items.length} done`)),
          ...items.map((i) => h("div", { class: "todo " + i.status }, h("span", { class: "todo-box" }, i.status === "done" ? icon("check") : ""), h("span", {}, i.text))));
        if (S.todoCard && S.todoCard.isConnected && S.turn && S.turn.body.contains(S.todoCard)) S.todoCard.replaceWith(card);
        else { closeActivity(); ensureTurn().body.append(card); }
        S.todoCard = card;
        scrollDown();
        break;
      }
      case "mentions": {
        const files = [...(ev.attached || [])];
        if (files.length) eventLine("", "file", `Attached ${files.join(", ")}`);
        break;
      }
      case "skill_saved":
        eventLine("success", "zap", `New skill saved: ${ev.name}`);
        break;
      case "approval_auto":
        eventLine("", "shield", `Allowed automatically for this session: ${short(ev.detail, 80)}`);
        break;
      case "artifact_saved":
        refreshArtifactCount();
        if (S.pane && S.pane.id === ev.id) openArtifact(ev.id, S.pane.tab);
        break;
      case "memory_saved":
        eventLine("success", "bookmark", `Saved to memory: ${ev.name}`);
        break;
      case "notice":
        if (/Recovered tool call/.test(ev.text)) break; // internal detail
        eventLine(ev.level, ev.level === "warning" ? "alert" : "info", ev.text.replace(/^Interrupt requested.*/, "Stopping…"));
        break;
      case "error":
        eventLine("error", "alert", ev.text);
        break;
      case "route":
        eventLine("info", "info", `Reasoning model for this task: ${ev.model} (${ev.reason})`);
        break;
      case "config":
        if (S.info) { Object.assign(S.info, { model: ev.model, reasoning_effort: ev.reasoning_effort }); if (ev.context_window) S.info.context_window = ev.context_window; renderHeader(); }
        S.models = null;
        break;
      case "thread":
        if (S.info) { S.info.thread_name = ev.name; renderHeader(); }
        if (ev.action === "new" || ev.action === "resume") {
          S.helperList = ev.helpers || [];
          resetTranscript();
          if (ev.items) { for (const item of ev.items) render(item, true); finishTurn(); S.turn = null; }
          scrollDown(true);
        }
        refreshThreads(); refreshSessions();
        break;
      default:
        break;
    }
  }
  async function openHelper(id) {
    const body = $("#helper-body");
    openModal("#helper-modal");
    $("#helper-title").textContent = "Helper session";
    body.replaceChildren(h("div", { class: "empty-state" }, h("span", { class: "spin" })));
    let run;
    try {
      run = await api("GET", S.mode === "thread" ? `/api/threads/${encodeURIComponent(S.id)}/helpers/${encodeURIComponent(id)}`
        : `/api/s/${S.id}/helpers/${encodeURIComponent(id)}`);
    } catch (e) { return body.replaceChildren(h("div", { class: "empty-state" }, icon("info"), "This helper's steps were not kept.")); }
    const custom = String(run.role || "Helper");
    const [roleName, ic] = ROLES[run.role] || [custom.charAt(0).toUpperCase() + custom.slice(1).replace(/[-_]/g, " "), "users"];
    $("#helper-title").replaceChildren(icon(ic), ` ${roleName} · ${run.id}`);
    const bits = [run.status === "running" ? "still working" : run.status === "done" ? "finished" : "stopped",
      `${run.steps} step${run.steps === 1 ? "" : "s"}`];
    if (run.seconds) bits.push(spent(run.seconds));
    if (run.tokens_in) bits.push(`${tokens(run.tokens_in)} tokens in · ${tokens(run.tokens_out)} out`);
    if (run.model) bits.push(run.model);
    const steps = h("div", { class: "steps" });
    const calls = {};
    for (const item of run.items || []) {
      if (item.type === "tool_call") {
        const step = stepRow(item.name, item.args, true);
        step.pre.textContent = "(no result recorded)";
        calls[item.id] = step;
        steps.append(step.el);
      } else if (item.type === "tool_result") {
        if (calls[item.id]) finishStep(calls[item.id], item.output);
      } else if (item.type === "thinking") {
        steps.append(h("details", { class: "step thought" }, h("summary", {}, icon("brain", "si"), h("span", { class: "label" }, "Thought it through")), h("pre", {}, item.text)));
      } else if (item.type === "assistant_note") {
        steps.append(h("div", { class: "md note", html: md(item.text) }));
      } else {
        steps.append(h("div", { class: "event " + (item.type === "error" ? "error" : item.level || "") }, icon(item.type === "error" || item.level === "warning" ? "alert" : "info"), h("span", {}, item.text)));
      }
    }
    body.replaceChildren(
      h("div", { class: "helper-task" }, h("div", { class: "menu-label" }, "Task"), h("div", { class: "bubble" }, run.task)),
      h("div", { class: "meta helper-meta" }, bits.join(" · ")),
      (run.items || []).length ? steps : h("div", { class: "empty-state" }, icon("info"), "It answered without using a tool."),
      run.report && run.report !== "interrupted" ? h("div", { class: "report" }, h("div", { class: "menu-label" }, "Report to Dcode"), h("div", { class: "md", html: md(run.report) })) : "",
      run.status === "running" ? h("button", { class: "btn sm", onclick: () => openHelper(id) }, icon("refresh"), "Refresh") : "");
  }
  function questionCard(ev, turn) {
    const answer = async (text) => {
      try { await api("POST", `/api/s/${S.id}/approve`, { id: ev.id, approved: !!text, answer: text || "" }); } catch (e) { toast(e.message, true); }
    };
    const own = textInput("", () => {}, { placeholder: "Or type your answer…" });
    own.addEventListener("keydown", (e) => { if (e.key === "Enter" && own.value.trim()) { e.preventDefault(); answer(own.value.trim()); } });
    const actions = h("div", { class: "question-actions" },
      ...(ev.options || []).map((o) => h("button", { class: "btn sm", onclick: () => answer(o) }, o)),
      h("div", { class: "with-btn" }, own, h("button", { class: "btn primary sm", onclick: () => own.value.trim() && answer(own.value.trim()) }, "Send"),
        h("button", { class: "btn sm ghost", onclick: () => answer("") }, "Skip")));
    const card = h("div", { class: "approval question" },
      h("div", { class: "approval-head" }, icon("info"), "Dcode has a question"),
      h("div", { class: "question-text" }, ev.detail), actions);
    S.approvals[ev.id] = { card, actions, question: true };
    turn.body.append(card);
    if (S.info) { S.info.approvals = [...(S.info.approvals || []), ev]; renderHeader(); }
    scrollDown(true);
    own.focus();
  }
  function eventLine(cls, ic, text) {
    closeActivity();
    (S.turn ? S.turn.body : T()).append(h("div", { class: "event " + (cls || "") }, icon(ic), h("span", {}, text)));
    scrollDown();
  }

  // =====================================================================
  // Composer
  // =====================================================================
  const input = $("#input");
  function autosize() { input.style.height = "auto"; input.style.height = Math.min(input.scrollHeight, 240) + "px"; renderSend(); }
  function renderSend() {
    const live = S.mode === "session" && !S.ended;
    const hasText = !!input.value.trim();
    $("#stop").hidden = !(live && S.busy && !hasText);
    $("#send").hidden = !$("#stop").hidden;
    $("#send").disabled = !(live && hasText);
  }
  function renderComposer() {
    const live = S.mode === "session" && !S.ended;
    $("#composer").hidden = !live;
    $("#disclaimer").hidden = !live;
    const bar = $("#resume-bar");
    bar.hidden = live || S.mode !== "thread" || !S.thread;
    if (!bar.hidden) {
      bar.replaceChildren();
      if (!S.sessions.length) bar.append(icon("info"), h("span", { class: "grow" }, "This is a saved chat. Start ", h("code", {}, "dcode"), " in a terminal to continue it."));
      else {
        const sel = h("select", { class: "select" }, ...S.sessions.map((s) => h("option", { value: s.id }, `${prettyThread(s.thread_name)} — ${base(s.cwd)}`)));
        bar.append(icon("refresh"), h("span", { class: "grow" }, "Pick up where you left off in a live session"), sel,
          h("button", { class: "btn primary sm", onclick: async () => {
            try { await api("POST", `/api/s/${sel.value}/resume`, { thread_id: S.id }); location.hash = "s=" + sel.value; }
            catch (e) { toast(e.message.includes("busy") ? "That session is busy right now." : e.message, true); }
          } }, "Continue"));
      }
    }
    const left = $("#composer-left");
    left.replaceChildren();
    const mode = S.info?.mode || "accept_edits";
    $("#composer").style.setProperty("--mode", (MODES[mode] || MODES.accept_edits)[2]);
    $("#composer").dataset.mode = mode;
    if (live) {
      const wrap = h("div", { class: "mode-wrap" });
      const menu = h("div", { class: "menu mode-menu", hidden: true },
        h("div", { class: "menu-label" }, "Mode"),
        ...Object.entries(MODES).map(([key, [label, desc, color]]) => h("button", {
          type: "button", class: "menu-item", onclick: async () => {
            menu.hidden = true;
            try { await api("POST", `/api/s/${S.id}/mode`, { mode: key }); S.info.mode = key; renderComposer(); }
            catch (e) { toast(e.message, true); }
          } }, h("span", { class: "mode-dot", style: `background:${color}` }),
          h("span", { class: "row-main" }, h("div", {}, label), h("div", { class: "meta" }, desc)),
          key === mode ? icon("check", "i check") : "")));
      const chip = h("button", { type: "button", class: "chip-btn mode-chip", title: "Change mode (Shift+Tab in the terminal)",
        onclick: (e) => { e.stopPropagation(); menu.hidden = !menu.hidden; } },
        h("span", { class: "mode-dot", style: `background:${(MODES[mode] || MODES.accept_edits)[2]}` }), (MODES[mode] || MODES.accept_edits)[0]);
      wrap.append(chip, menu);
      left.append(wrap);
    }
    if (live && S.info?.cwd) left.append(h("span", { class: "chip-btn", title: S.info.cwd }, icon("folder"), base(S.info.cwd)));
    if (live && S.info?.git?.is_repo) left.append(h("button", { type: "button", class: "chip-btn", onclick: () => sendText("/review") }, icon("review"), "Review changes"));
    input.placeholder = S.busy ? "Dcode is working… you can queue another message" : "Message Dcode…  (@file · /command · !shell)";
    renderSend();
  }
  input.addEventListener("input", autosize);

  // ---------- @file and /command suggestions ----------
  const suggest = $("#suggest");
  const WEB_COMMANDS = [["/review", "Review the uncommitted changes"], ["/compact", "Summarize the chat to free context"],
    ["/undo", "Undo the file changes from the last task"], ["/redo", "Bring back what the last /undo removed"], ["/mode", "Switch mode: manual, accept, auto, plan"],
    ["/new", "Start a new chat"], ["/rename", "Rename this chat"], ["/init", "Write AGENTS.md for this project"]];
  const sug = { items: [], sel: 0, token: "", kind: "", seq: 0 };
  function hideSuggest() { suggest.hidden = true; sug.items = []; }
  async function updateSuggest() {
    if (S.mode !== "session" || S.ended) return hideSuggest();
    const before = input.value.slice(0, input.selectionStart);
    const seq = ++sug.seq;
    if (/^\/\S*$/.test(before) && before === input.value) {
      const custom = ((S.info && S.info.commands) || []).map((c) => ["/" + c.name, c.description || "Custom command"]);
      sug.kind = "command"; sug.token = before;
      return showSuggest([...WEB_COMMANDS, ...custom].filter(([c]) => c.startsWith(before)).slice(0, 10));
    }
    const m = /(?:^|\s)@(\S*)$/.exec(before);
    if (!m) return hideSuggest();
    sug.kind = "file"; sug.token = m[1];
    try {
      const r = await api("GET", `/api/s/${S.id}/files?q=${encodeURIComponent(m[1])}`);
      const atStart = input.value.trimStart() === before.trimStart() && before.trimStart() === "@" + m[1];
      const helpers = atStart ? (r.helpers || []).map((a) => ["@" + a.name, "helper · " + short(a.description, 50)]) : [];
      if (seq === sug.seq) showSuggest([...helpers, ...(r.files || []).map((f) => ["@" + f, f.endsWith("/") ? "folder" : "file"])].slice(0, 10));
    } catch (_) { hideSuggest(); }
  }
  function showSuggest(items) {
    sug.items = items; sug.sel = 0;
    if (!items.length) return hideSuggest();
    drawSuggest();
    suggest.hidden = false;
  }
  function drawSuggest() {
    suggest.replaceChildren(...sug.items.map(([label, meta], i) => h("button", {
      type: "button", role: "option", class: "menu-item" + (i === sug.sel ? " active" : ""),
      onmousedown: (e) => { e.preventDefault(); sug.sel = i; pickSuggest(); } },
      icon(sug.kind === "file" ? (meta === "folder" ? "folder" : meta.startsWith("helper") ? "users" : "file") : "zap"),
      h("span", { class: "row-main" }, label), h("span", { class: "meta" }, meta))));
    suggest.children[sug.sel]?.scrollIntoView({ block: "nearest" });
  }
  function pickSuggest() {
    const [label] = sug.items[sug.sel] || [];
    if (!label) return;
    const caret = input.selectionStart;
    const before = input.value.slice(0, caret), after = input.value.slice(caret);
    const head = sug.kind === "command" ? label + " "
      : before.slice(0, before.length - sug.token.length - 1) + label + (label.endsWith("/") ? "" : " ");
    input.value = head + after;
    input.selectionStart = input.selectionEnd = head.length;
    hideSuggest(); autosize(); input.focus();
    if (label.endsWith("/")) updateSuggest();  // keep drilling into the folder
  }
  input.addEventListener("input", updateSuggest);
  input.addEventListener("click", updateSuggest);
  input.addEventListener("blur", () => setTimeout(hideSuggest, 120));

  input.addEventListener("keydown", (e) => {
    if (!suggest.hidden && sug.items.length) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        sug.sel = (sug.sel + (e.key === "ArrowDown" ? 1 : -1) + sug.items.length) % sug.items.length;
        return drawSuggest();
      }
      if (e.key === "Tab" || (e.key === "Enter" && !e.shiftKey && !e.isComposing && sug.kind === "file")) { e.preventDefault(); return pickSuggest(); }
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); return hideSuggest(); }
      if (e.key === "Enter" && !e.shiftKey && !e.isComposing && sug.kind === "command" && input.value.trim() !== sug.items[sug.sel][0]) {
        e.preventDefault(); pickSuggest(); input.value = input.value.trim(); hideSuggest(); return $("#composer").requestSubmit();
      }
    }
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); hideSuggest(); $("#composer").requestSubmit(); }
  });
  $("#composer").addEventListener("submit", (e) => { e.preventDefault(); const t = input.value.trim(); if (t) { input.value = ""; autosize(); sendText(t); } });
  $("#stop").addEventListener("click", () => api("POST", `/api/s/${S.id}/interrupt`, {}).catch((e) => toast(e.message, true)));
  async function decidePlan(decision) {
    try { await api("POST", `/api/s/${S.id}/plan`, { decision }); } catch (e) { toast(e.message, true); }
  }
  async function sendText(text) {
    if (S.mode !== "session" || S.ended) return;
    try {
      const [cmd, ...rest] = text.split(" ");
      const arg = rest.join(" ").trim();
      if (cmd === "/compact") return void (await api("POST", `/api/s/${S.id}/compact`, { focus: arg }));
      if (cmd === "/init") return void (await api("POST", `/api/s/${S.id}/init`, {}));
      if (cmd === "/undo") {
        const r = await api("POST", `/api/s/${S.id}/undo`, {});
        return toast(r.ok ? `Restored ${r.files.length} file(s)` : "Nothing to undo", !r.ok);
      }
      if (cmd === "/redo") {
        const r = await api("POST", `/api/s/${S.id}/redo`, {});
        return toast(r.ok ? `Brought back ${r.files.length} file(s)` : "Nothing to redo", !r.ok);
      }
      if (cmd === "/mode") {
        const key = arg.toLowerCase().replace(/[\s-]+/g, "_");
        await api("POST", `/api/s/${S.id}/mode`, { mode: key === "accept" ? "accept_edits" : key });
        return;
      }
      if (text === "/new" || text === "/reset") await api("POST", `/api/s/${S.id}/new`, {});
      else if (text.startsWith("/rename ")) await api("POST", `/api/s/${S.id}/rename`, { name: text.slice(8) });
      else if (text.startsWith("/") && text !== "/review") {
        try { await api("POST", `/api/s/${S.id}/command`, { name: cmd.slice(1), args: arg }); }
        catch (e) {
          if (!/Unknown command/.test(e.message)) throw e;
          toast("Here you can use /review, /init, /compact, /undo, /redo, /mode, /new, /rename and your own commands (.dcode/commands). Everything else is in Settings.");
        }
      }
      else await api("POST", `/api/s/${S.id}/message`, { text });
    } catch (e) { toast(e.message, true); input.value = text; autosize(); }
  }
  async function newChat() {
    const id = S.mode === "session" && !S.ended ? S.id : S.sessions[0]?.id;
    if (!id) return toast("Start dcode in a terminal first", true);
    try { await api("POST", `/api/s/${id}/new`, {}); if (S.id !== id || S.mode !== "session") location.hash = "s=" + id; input.focus(); }
    catch (e) { toast(e.message.includes("busy") ? "Dcode is busy. Stop the current task first." : e.message, true); }
  }
  $("#new-chat").addEventListener("click", newChat);
  $("#brand").addEventListener("click", (e) => { e.preventDefault(); if (S.sessions[0]) location.hash = "s=" + (S.mode === "session" && !S.ended ? S.id : S.sessions[0].id); });

  // =====================================================================
  // Dialogs
  // =====================================================================
  function openModal(id) { $(id).hidden = false; }
  function closeModals() { $$(".modal").forEach((m) => (m.hidden = true)); }
  $$(".modal").forEach((m) => {
    m.addEventListener("mousedown", (e) => { if (e.target === m) m.hidden = true; });
    $$("[data-close]", m).forEach((b) => b.addEventListener("click", () => (m.hidden = true)));
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (!$$(".modal").every((m) => m.hidden) || !$("#model-menu").hidden) { closeModals(); $("#model-menu").hidden = true; }
      else if (S.pane) closePane();
    }
    if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === "o") { e.preventDefault(); newChat(); }
    if (e.key === "/" && document.activeElement === document.body && !$("#composer").hidden) { e.preventDefault(); input.focus(); }
  });

  // ---------- controls ----------
  function seg(options, value, onpick, icons) {
    const wrap = h("div", { class: "seg", role: "radiogroup" });
    for (const opt of options) {
      const b = h("button", { type: "button", class: String(opt) === String(value) ? "on" : "", role: "radio" },
        icons ? icon(icons[opt]) : "", String(opt).charAt(0).toUpperCase() + String(opt).slice(1));
      b.addEventListener("click", () => { $$("button", wrap).forEach((x) => x.classList.remove("on")); b.classList.add("on"); onpick(opt); });
      wrap.append(b);
    }
    return wrap;
  }
  function toggle(checked, onchange) {
    const el = h("input", { type: "checkbox", role: "switch" });
    el.checked = !!checked;
    el.addEventListener("change", () => onchange(el.checked));
    return h("label", { class: "switch" }, el, h("span"));
  }
  const setRow = (title, desc, control) => h("div", { class: "set-row" }, h("div", {}, h("div", { class: "t" }, title), desc ? h("div", { class: "d" }, desc) : ""), h("div", { class: "ctl" }, control));
  const section = (title, desc, ...kids) => h("div", { class: "set-section" }, h("h3", {}, title), desc ? h("p", { class: "desc" }, desc) : "", ...kids);
  const field = (label, control, helpEl) => h("div", { class: "field" }, h("label", {}, label), control, helpEl || "");
  const help = (text) => h("div", { class: "help" }, text);
  function textInput(value, onchange, attrs = {}) {
    const el = h("input", { class: "input", value: value ?? "", ...attrs });
    el.addEventListener("input", () => onchange(attrs.type === "number" ? Number(el.value) : el.value));
    return el;
  }
  function lockable(key, el) {
    if (!(S.cfg?.env_locked || []).includes(key)) return el;
    $$("input,button", el).forEach((x) => (x.disabled = true));
    if (el.tagName === "INPUT" || el.tagName === "SELECT") el.disabled = true;
    return h("div", {}, el, h("div", { class: "help lock" }, icon("lock"), `Set by DCODE_${key.toUpperCase()} in the environment`));
  }

  // ---------- settings ----------
  const TABS = [
    ["general", "General", "palette"], ["model", "Model", "cpu"], ["agents", "Helpers", "users"],
    ["memory", "Memory & context", "layers"], ["permissions", "Permissions", "shield"], ["skills", "Skills", "zap"], ["ui", "Web UI", "globe"],
    ["mcp", "External tools", "plug"], ["usage", "Usage", "chart"],
  ];
  async function openSettings(tab) {
    if (tab) S.tab = tab;
    openModal("#settings-modal");
    $("#settings-body").replaceChildren(h("div", { class: "empty-state" }, h("span", { class: "spin" })));
    try {
      S.cfg = await api("GET", "/api/config"); S.skills = await api("GET", "/api/skills");
      S.helpers = await api("GET", "/api/agents" + (S.info?.cwd ? "?cwd=" + encodeURIComponent(S.info.cwd) : ""));
      S.mcpLive = S.mode === "session" && !S.ended ? await api("GET", `/api/s/${S.id}/mcp`).catch(() => []) : [];
    }
    catch (e) { toast(e.message, true); return; }
    renderSettings();
  }
  function renderSettings() {
    const c = S.cfg;
    if (!c) return;
    c.permissions ||= {}; c.experimental ||= {}; c.agents ||= {}; c.memory ||= {}; c.ui ||= {}; c.enabled_skills ||= [];
    $("#settings-tabs").replaceChildren(...TABS.map(([id, label, ic]) =>
      h("button", { class: S.tab === id ? "active" : "", onclick: () => { S.tab = id; renderSettings(); } }, icon(ic), label)));
    const body = $("#settings-body");
    body.replaceChildren();
    body.scrollTop = 0;
    if (S.tab === "general") {
      const cur = getTheme();
      body.append(
        section("Appearance", "Choose how Dcode looks. System follows your computer's setting.",
          h("div", { class: "theme-cards" }, ...THEMES.map((t) => h("button", { class: "theme-card" + (t === cur ? " on" : ""), onclick: () => setTheme(t) },
            h("div", { class: `prev prev-${t}` }, h("i", { class: "a" }), h("i", { class: "b" })),
            h("div", { class: "lbl" }, icon(themeIcon[t]), t.charAt(0).toUpperCase() + t.slice(1)))))),
        section("Keyboard shortcuts", null,
          setRow("New chat", null, h("span", { class: "tag" }, "⌘/Ctrl ⇧ O")),
          setRow("Focus the message box", null, h("span", { class: "tag" }, "/")),
          setRow("Send · new line", null, h("span", { class: "tag" }, "Enter · Shift Enter")),
          setRow("Close dialogs and menus", null, h("span", { class: "tag" }, "Esc"))));
    } else if (S.tab === "model") {
      const models = h("datalist", { id: "model-options" });
      const fetchBtn = h("button", { class: "btn", type: "button", onclick: async () => {
        fetchBtn.disabled = true;
        try {
          const r = await api("GET", "/api/models");
          models.replaceChildren(...(r.models || []).map((m) => h("option", { value: m })));
          toast(r.error ? "Couldn't list models: " + r.error : `${(r.models || []).length} models available`, !!r.error);
        } finally { fetchBtn.disabled = false; }
      } }, icon("refresh"), "Fetch list");
      body.append(
        section("Connection", "Any OpenAI-compatible server works: Ollama, vLLM, llama.cpp, LM Studio, TGI and more.",
          field("Server URL", lockable("base_url", textInput(c.base_url, (v) => (c.base_url = v), { placeholder: "http://localhost:11434/v1" }))),
          field("API key", lockable("api_key", textInput("", (v) => (c.api_key = v), { type: "password", placeholder: c.has_api_key ? `${c.api_key} (saved)` : "Any value works for local servers" })),
            help("Leave empty to keep the saved key."))),
        section("Model", null,
          field("Model name", lockable("model", h("div", { class: "with-btn" }, textInput(c.model, (v) => (c.model = v), { list: "model-options" }), fetchBtn))),
          models,
          field("Reasoning effort", lockable("reasoning_effort", seg(c.reasoning_efforts || ["none", "low", "medium", "high"], c.reasoning_effort, (v) => (c.reasoning_effort = v))),
            help("Dcode sends it the way the model's family expects. Fields a server refuses are dropped automatically.")),
          field("Model family", lockable("family", familySelect(c)),
            help(`Each family reasons and calls tools its own way. Detected: ${c.family_detected || "unknown"}. Pick one only when the name doesn't say, e.g. a fine-tune.`)),
          h("div", { class: "grid2" },
            field("Context window", lockable("context_window", textInput(c.context_window, (v) => (c.context_window = v), { type: "number", min: 2048, step: 1024 })),
              help("In tokens. Match your server, e.g. 32768.")),
            field("Max reply length", lockable("max_output_tokens", textInput(c.max_output_tokens, (v) => (c.max_output_tokens = v), { type: "number", min: 256, step: 256 })),
              help("Tokens reserved for each answer."))),
          setRow("Stream replies", "Show words as they arrive.", toggle(c.stream !== false, (v) => (c.stream = v)))),
        modelsSection(c));
    } else if (S.tab === "agents") {
      body.append(section("Helpers", "Dcode can hand focused jobs to helpers that start with a clean slate. Only their short report comes back, which keeps small-context models sharp.",
        setRow("Use helpers", "Explorer, Coder, Reviewer and Tester.", toggle(c.agents.enabled !== false, (v) => (c.agents.enabled = v))),
        setRow("Helpers working at once", "Read-only helpers can run in parallel if your server handles concurrent requests.", seg([1, 2, 3, 4], c.agents.max_parallel ?? 2, (v) => (c.agents.max_parallel = v))),
        setRow("Steps per helper", "How long a helper may work before reporting back.", textInput(c.agents.max_steps ?? 16, (v) => (c.agents.max_steps = v), { type: "number", min: 2, max: 100, style: "width:90px" })),
        field("Helper model", textInput(c.agents.helper_model || "", (v) => (c.agents.helper_model = v.trim()), { placeholder: `Same as the main model (${c.model})` }),
          help("Run helpers on another model, e.g. a small fast one for searching code: a model on the same server, or a name from Settings → Model → More models."))));
      const list = h("div");
      for (const a of S.helpers || []) {
        const tags = [a.scope === "builtin" ? h("span", { class: "tag blue" }, "built-in") : h("span", { class: "tag" }, a.scope),
          a.model ? h("span", { class: "tag" }, a.model) : "", a.read_only ? h("span", { class: "tag" }, "read-only") : h("span", { class: "tag" }, "can change files")];
        list.append(h("div", { class: "skill" },
          h("div", { class: "skill-head" }, icon((ROLES[a.name] || [0, "users"])[1]), h("span", { class: "skill-name" }, "@" + a.name, ...tags),
            a.scope === "user" ? h("button", { class: "btn sm ghost icon", title: "Delete", "aria-label": "Delete", onclick: async () => {
              if (!confirm(`Delete the ${a.name} helper?`)) return;
              await api("DELETE", "/api/agents/" + encodeURIComponent(a.name)); openSettings("agents");
            } }, icon("trash")) : ""),
          h("div", { class: "skill-desc" }, a.description),
          a.path ? h("div", { class: "skill-desc mono-path" }, a.path) : ""));
      }
      const nName = textInput("", () => {}, { placeholder: "ansible-reviewer" });
      const nDesc = textInput("", () => {}, { placeholder: "When should Dcode use this helper?" });
      const nTools = textInput("", () => {}, { placeholder: "read-only (default), edit, or e.g. read_file, run_command" });
      const nModel = textInput("", () => {}, { placeholder: "optional, e.g. qwen2.5-coder:7b" });
      const nBody = h("textarea", { class: "textarea", rows: 5, placeholder: "You review Ansible code. Check every task for…" });
      body.append(
        section("Your helpers", "Start a message with @name to use one directly, or let Dcode pick. Add your own as Markdown files in ~/.dcode/agents or a project's .dcode/agents folder; a file named like a built-in (explore, code, review, test) changes it.", list),
        section("New helper", null,
          h("div", { class: "grid2" }, field("Name", nName), field("Model", nModel)),
          field("Description", nDesc), field("Tools", nTools), field("Instructions", nBody),
          h("button", { class: "btn", onclick: async () => {
            if (!nName.value.trim() || !nDesc.value.trim()) return toast("Give the helper a name and a description", true);
            try {
              await api("POST", "/api/agents", { name: nName.value, description: nDesc.value, tools: nTools.value, model: nModel.value, prompt: nBody.value });
              toast("Helper added"); openSettings("agents");
            } catch (e) { toast(e.message, true); }
          } }, icon("plus"), "Add helper")));
    } else if (S.tab === "memory") {
      body.append(
        section("Memory", "Dcode remembers project conventions, your preferences and what happened in past sessions, all stored locally as plain text.",
          setRow("Remember things", "Let Dcode save and look up memories.", toggle(c.memory.enabled !== false, (v) => (c.memory.enabled = v))),
          setRow("Recall automatically", "Bring relevant memories into each new task.", toggle(c.memory.auto_recall !== false, (v) => (c.memory.auto_recall = v))),
          setRow("Recall budget", "Max tokens of memory per task.", textInput(c.memory.budget_tokens ?? 1200, (v) => (c.memory.budget_tokens = v), { type: "number", min: 0, step: 100, style: "width:100px" })),
          h("div", { style: "margin-top:12px" }, h("button", { class: "btn", onclick: () => { closeModals(); openMemory(); } }, icon("brain"), "Manage memories"))),
        section("Context", "When a chat gets long, Dcode first trims old tool output, then summarizes older messages, so it never runs out of room. Set the window size on the Model tab."));
    } else if (S.tab === "permissions") {
      const perms = { read_file: ["Read files", "Look at files in the project."], write_file: ["Edit files", "Create and change files."], run_command: ["Run commands", "Always asks before running."], delete_file: ["Delete files", "Always asks before deleting."], create_directory: ["Create folders", null], search_in_files: ["Search the code", null] };
      const exp = { auto_approve_commands: ["Run commands without asking", "Only for trusted, sandboxed machines."], auto_commit: ["Offer a commit after edits", null], multi_file_edit: ["Multi-file edits", "Hint the model it may change several files at once."], streaming_tools: ["Full tool output in the terminal", null] };
      body.append(
        section("What Dcode may do", "Abilities you turn off are hidden from the model completely.",
          ...Object.entries(perms).map(([k, [t, d]]) => setRow(t, d, toggle(c.permissions[k] !== false, (v) => (c.permissions[k] = v))))),
        rulesSection(c),
        hooksSection(c),
        section("Checks after edits", "Dcode checks each file right after changing it (syntax errors, undefined names) and fixes what it finds. Uses tools you already have, like ruff, node or bash.",
          setRow("Check files after edits", null, toggle((c.checks || {}).enabled !== false, (v) => ((c.checks ||= {}).enabled = v))),
          setRow("Also format them", "Runs ruff or black, gofmt, rustfmt, or the project's own prettier.", toggle(!!(c.checks || {}).format, (v) => ((c.checks ||= {}).format = v)))),
        section("Databases", "Guards for saved database connections. What a connection may do is decided by the database user you connect with.",
          setRow("Let Dcode query them", "Off: only you use the connections, in the Databases screen and with /db.", toggle((c.db || {}).enabled !== false, (v) => ((c.db ||= {}).enabled = v))),
          setRow("Rows per query", null, textInput((c.db || {}).row_limit ?? 200, (v) => ((c.db ||= {}).row_limit = v), { type: "number", min: 1, style: "width:110px" })),
          setRow("Seconds per query", "Longer statements are cancelled.", textInput((c.db || {}).timeout ?? 30, (v) => ((c.db ||= {}).timeout = v), { type: "number", min: 1, style: "width:110px" })),
          setRow("Export limit: rows", null, textInput((c.db || {}).export_max_rows ?? 1000000, (v) => ((c.db ||= {}).export_max_rows = v), { type: "number", min: 1, style: "width:130px" })),
          setRow("Export limit: MB", "Bigger tables are refused, or cut here if you insist.", textInput((c.db || {}).export_max_mb ?? 200, (v) => ((c.db ||= {}).export_max_mb = v), { type: "number", min: 1, style: "width:110px" }))),
        section("Artifacts", null, setRow("Create artifacts", "Let Dcode save pages, diagrams and reports to the Artifacts library.", toggle((c.artifacts || {}).enabled !== false, (v) => ((c.artifacts ||= {}).enabled = v)))),
        section("Advanced", null, ...Object.entries(exp).map(([k, [t, d]]) => setRow(t, d, toggle(!!c.experimental[k], (v) => (c.experimental[k] = v))))));
    } else if (S.tab === "skills") {
      const pinned = new Set(c.enabled_skills.map((n) => n.replace(/\.md$/, "")));
      const list = h("div");
      if (!S.skills.length) list.append(h("div", { class: "empty-state" }, icon("zap"), "No skills yet."));
      for (const sk of S.skills) {
        const desc = textInput(sk.description, () => {}, { placeholder: "One line: when should Dcode use this?" });
        const ta = h("textarea", { class: "textarea", rows: 8 }, sk.content);
        const editor = h("div", { class: "skill-edit", hidden: true }, desc, ta,
          h("div", { class: "with-btn", style: "justify-content:flex-end" },
            h("button", { class: "btn sm ghost", onclick: () => (editor.hidden = true) }, "Cancel"),
            h("button", { class: "btn sm primary", onclick: async () => {
              try { await api("POST", "/api/skills", { name: sk.name, description: desc.value, content: ta.value }); toast("Skill saved"); S.skills = await api("GET", "/api/skills"); renderSettings(); }
              catch (e) { toast(e.message, true); }
            } }, "Save")));
        list.append(h("div", { class: "skill" },
          h("div", { class: "skill-head" }, icon("zap"), h("span", { class: "skill-name" }, sk.name,
            sk.builtin ? h("span", { class: "tag blue" }, "built-in") : "", sk.scope === "project" ? h("span", { class: "tag" }, "project") : ""),
            h("button", { class: "btn sm ghost", onclick: () => (editor.hidden = !editor.hidden) }, "Edit"),
            h("button", { class: "btn sm ghost icon", title: "Delete", "aria-label": "Delete", onclick: async () => {
              if (!confirm(`Delete the ${sk.name} skill?`)) return;
              await api("DELETE", "/api/skills/" + encodeURIComponent(sk.name)); S.skills = await api("GET", "/api/skills"); renderSettings();
            } }, icon("trash")),
            h("span", { title: "Pin: always include in the prompt" }, toggle(pinned.has(sk.name), (on) => {
              const names = new Set(c.enabled_skills.map((n) => n.replace(/\.md$/, "")));
              on ? names.add(sk.name) : names.delete(sk.name);
              c.enabled_skills = [...names];
            }))),
          h("div", { class: "skill-desc" }, sk.description || "No description"),
          editor));
      }
      const live = S.mode === "session" && !S.ended;
      const ask = textInput("", () => {}, { placeholder: "e.g. a skill for writing Ansible playbooks the way my team does" });
      const nName = textInput("", () => {}, { placeholder: "skill-name" });
      const nDesc = textInput("", () => {}, { placeholder: "When should Dcode use it?" });
      const nBody = h("textarea", { class: "textarea", rows: 5, placeholder: "- Step or rule one\n- Step or rule two" });
      body.append(
        section("Skills", "Playbooks that shape how Dcode works. Dcode picks a matching skill by itself; pinned skills are always included (keep pins few on small models).", list),
        section("Ask Dcode to write a skill", live ? "Describe what the skill should do and Dcode writes it for you." : "Open a live session to have Dcode write a skill.",
          h("div", { class: "with-btn" }, ask, h("button", { class: "btn primary", disabled: live ? null : true, onclick: () => {
            const what = ask.value.trim(); if (!what) return;
            closeModals();
            sendText(`Create a new reusable skill with skill_save: ${what}. Keep it short (5–10 bullet points), practical and specific.`);
          } }, icon("sparkles"), "Create"))),
        section("Write one yourself", "Or drop a .md file into ~/.dcode/skills (or a project's .dcode/skills folder).",
          h("div", { class: "grid2" }, field("Name", nName), field("Description", nDesc)),
          field("Instructions (Markdown)", nBody),
          h("button", { class: "btn", onclick: async () => {
            if (!nName.value.trim()) return toast("Give the skill a name", true);
            try { await api("POST", "/api/skills", { name: nName.value, description: nDesc.value, content: nBody.value }); toast("Skill added"); S.skills = await api("GET", "/api/skills"); renderSettings(); }
            catch (e) { toast(e.message, true); }
          } }, icon("plus"), "Add skill")));
    } else if (S.tab === "mcp") {
      body.append(mcpSection(c));
    } else if (S.tab === "usage") {
      usageSection(body);
    } else if (S.tab === "ui") {
      body.append(section("Web UI", "Opens with your first dcode session and closes after the last one exits. Your chats and memory stay on disk.",
        setRow("Enable the web UI", "Or start dcode with --no-ui.", toggle(c.ui.enabled !== false, (v) => (c.ui.enabled = v))),
        setRow("Open the browser automatically", null, toggle(!!c.ui.open_browser, (v) => (c.ui.open_browser = v))),
        setRow("Port", "Takes effect next time the UI starts. Empty means automatic.", textInput(c.ui.port || "", (v) => (c.ui.port = v), { type: "number", placeholder: "auto", style: "width:110px" }))),
        section("Terminal", "How the dcode terminal shows a task. The same switches as /thinking, /details and /notify.",
          setRow("Show the model's reasoning", "Printed dimmed above the answer. It is never sent back to the model.", toggle(!!c.ui.show_thinking, (v) => (c.ui.show_thinking = v))),
          setRow("Show tool calls and results", "Off: only answers, questions and the end-of-task line. Ctrl+O still expands the last task.", toggle(c.ui.show_details !== false, (v) => (c.ui.show_details = v))),
          setRow("When a long task ends or Dcode needs you", "Bell rings the terminal. Desktop also sends a notification where the terminal supports it.",
            seg(["off", "bell", "desktop"], c.ui.notify || "off", (v) => (c.ui.notify = v)))));
    }
  }
  const tokens = (n) => n >= 1e6 ? (n / 1e6).toFixed(1) + "M" : n >= 1e4 ? Math.round(n / 1e3) + "K" : n >= 1e3 ? (n / 1e3).toFixed(1) + "K" : String(n);
  const spent = (s) => { s = Math.round(s); return s >= 3600 ? `${Math.floor(s / 3600)}h ${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}m` : s >= 60 ? `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, "0")}s` : `${s}s`; };
  async function usageSection(body) {
    const days = S.usageDays ?? 30;
    body.append(h("div", { class: "empty-state" }, h("span", { class: "spin" })));
    let u;
    try { u = await api("GET", "/api/stats?days=" + days); } catch (e) { return body.replaceChildren(h("div", { class: "empty-state" }, icon("alert"), e.message)); }
    if (S.tab !== "usage") return;
    const pick = seg(["7", "30", "90", "0"], String(days), (v) => { S.usageDays = Number(v); renderSettings(); });
    pick.querySelectorAll("button").forEach((b) => { b.textContent = b.textContent === "0" ? "All" : b.textContent + " days"; });
    const tile = (value, label) => h("div", { class: "stat-tile" }, h("b", {}, value), h("span", {}, label));
    const bars = (rows, value, label) => {
      const peak = Math.max(1, ...rows.map(value));
      return h("div", { class: "bars" }, ...rows.map((r) => h("div", { class: "bar-row", title: r.name },
        h("span", { class: "bar-name" }, base(r.name) || r.name), h("span", { class: "bar-track" }, h("i", { style: `width:${Math.max(2, 100 * value(r) / peak)}%` })),
        h("span", { class: "bar-val" }, label(r)))));
    };
    const peakDay = Math.max(1, ...u.daily.map((d) => d.tasks));
    body.replaceChildren(
      section("Usage", "Counted on this machine from the tasks Dcode finished: numbers only, never prompts or file contents. Nothing is sent anywhere.",
        h("div", { class: "set-row" }, h("div", { class: "t" }, u.since ? `Since ${u.since}` : "Period"), h("div", { class: "ctl" }, pick)),
        u.tasks ? h("div", { class: "stat-tiles" },
          tile(u.tasks.toLocaleString(), `task${u.tasks === 1 ? "" : "s"} in ${u.chats} chat${u.chats === 1 ? "" : "s"}`),
          tile(u.tokens_in ? `${tokens(u.tokens_in)} / ${tokens(u.tokens_out)}` : "—", u.tokens_in ? "tokens in / out" : "tokens (not reported by the server)"),
          tile(spent(u.seconds), "working time"),
          tile(u.tool_calls.toLocaleString(), `tool calls · ${u.files_changed} files changed`))
          : h("div", { class: "empty-state" }, icon("chart"), "No tasks recorded in this period yet.")),
      u.tasks ? section("Last days", null, h("div", { class: "day-chart" }, ...u.daily.map((d) =>
        h("div", { class: "day", title: `${d.name}: ${d.tasks} task${d.tasks === 1 ? "" : "s"}` },
          h("i", { style: `height:${d.tasks ? Math.max(6, 100 * d.tasks / peakDay) : 0}%` }), h("span", {}, d.name.slice(8)))))) : "",
      u.models.length ? section("By model", null, bars(u.models, (r) => r.tasks, (r) => `${r.tasks} · ${tokens(r.tokens_in)} in`)) : "",
      u.projects.length ? section("By project", null, bars(u.projects, (r) => r.tasks, (r) => `${r.tasks} · ${spent(r.seconds)}`)) : "",
      u.tools.length ? section("Most used tools", null, bars(u.tools, (r) => r.calls, (r) => String(r.calls))) : "");
  }
  function familySelect(c) {
    const el = h("select", { class: "select", style: "max-width:260px" },
      h("option", { value: "auto" }, "Auto (from the model name)"),
      ...(c.families || []).map((f) => h("option", { value: f.key }, f.label)));
    el.value = c.family || "auto";
    el.addEventListener("change", () => (c.family = el.value));
    return el;
  }

  function modelsSection(c) {
    c.models ||= {};
    c.models.profiles ||= {};
    const profiles = c.models.profiles;
    const rows = h("div", { class: "mcp-rows" });
    const jobs = h("div");
    const picker = (key) => {
      const el = h("select", { class: "select", style: "max-width:260px" },
        h("option", { value: "" }, `Main model (${c.model})`),
        ...Object.entries(profiles).map(([name, p]) => h("option", { value: name }, `${name} · ${p.model}`)));
      if (c.models[key] && !profiles[c.models[key]]) el.append(h("option", { value: c.models[key] }, c.models[key]));
      el.value = c.models[key] || "";
      el.addEventListener("change", () => (c.models[key] = el.value));
      return el;
    };
    const draw = () => {
      rows.replaceChildren(...Object.entries(profiles).map(([name, p]) => h("div", { class: "mcp-row" },
        h("div", { class: "mcp-head" }, h("b", {}, name), h("span", { class: "grow" }),
          h("button", { class: "btn sm ghost icon", title: "Remove", "aria-label": "Remove", onclick: () => {
            delete profiles[name];
            for (const key of ["reasoning", "utility"]) if (c.models[key] === name) c.models[key] = "";
            draw();
          } }, icon("x"))),
        h("div", { class: "grid2" },
          field("Model name", textInput(p.model, (v) => (p.model = v.trim()))),
          field("Server URL", textInput(p.base_url || "", (v) => (p.base_url = v.trim()), { placeholder: `Same server (${c.base_url})` }))),
        h("div", { class: "grid2" },
          field("Context window", textInput(p.context_window || "", (v) => (p.context_window = v || undefined), { type: "number", min: 2048, step: 1024, placeholder: String(c.context_window) })),
          field("API key", textInput("", (v) => (p.api_key = v), { type: "password", placeholder: p.api_key ? `${p.api_key} (saved)` : "Same as the main key" }))))));
      if (!Object.keys(profiles).length) rows.append(h("div", { class: "skill-desc" }, "No other models yet."));
      jobs.replaceChildren(
        setRow("Reasoning model", "A stronger model for tasks that need careful thought. Plans are always made by the main model.", picker("reasoning")),
        setRow("Send tasks to it", "Auto: Dcode decides for each task. Off: never. Always: every task.", seg(["auto", "off", "always"], c.models.router || "auto", (v) => (c.models.router = v))),
        setRow("Small jobs", "Chat titles, commit messages and the check that sorts tasks. A small fast model fits.", picker("utility")));
    };
    draw();
    const name = textInput("", () => {}, { placeholder: "name, e.g. thinker", style: "max-width:170px" });
    const model = textInput("", () => {}, { placeholder: "model name on its server, e.g. qwen2.5-coder:32b" });
    return section("More models",
      "Give each job the model that suits it. A model can live on its own server (one vLLM deployment serves one model). " +
      "Helpers have their own setting under Helpers; it accepts these names too.",
      rows,
      h("div", { class: "with-btn", style: "margin:10px 0 14px" }, name, model,
        h("button", { class: "btn sm", type: "button", onclick: () => {
          const key = name.value.trim().toLowerCase().replace(/[^a-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "");
          if (!key || key === "main" || !model.value.trim()) return toast("Give the model a short name (not “main”) and its model name", true);
          profiles[key] = { model: model.value.trim() };
          name.value = ""; model.value = ""; draw();
        } }, icon("plus"), "Add")),
      jobs);
  }
  function mcpSection(c) {
    c.mcp ||= { servers: {} };
    c.mcp.servers ||= {};
    const servers = c.mcp.servers;
    const live = Object.fromEntries((S.mcpLive || []).map((s) => [s.name, s]));
    const rows = h("div", { class: "mcp-rows" });
    const draw = () => {
      rows.replaceChildren(...Object.entries(servers).map(([name, spec]) => {
        const now = live[name];
        const state = spec.enabled === false ? "off" : now ? now.state : "saved";
        const command = Array.isArray(spec.command) ? spec.command.join(" ") : String(spec.command || "");
        return h("div", { class: "mcp-row" },
          h("div", { class: "mcp-head" },
            h("b", {}, name), h("span", { class: "tag mcp-" + state }, state === "ready" ? `ready · ${now.tools.length} tools` : state),
            h("span", { class: "grow" }),
            seg(["ask", "allow"], spec.approve || "ask", (v) => (spec.approve = v)),
            toggle(spec.enabled !== false, (v) => { spec.enabled = v; draw(); }),
            h("button", { class: "btn sm ghost icon", title: "Remove", "aria-label": "Remove", onclick: () => { delete servers[name]; draw(); } }, icon("x"))),
          h("code", { class: "rule-pat", title: command }, command),
          now?.error ? h("div", { class: "mcp-error" }, now.error) : "",
          now?.tools?.length ? h("div", { class: "skill-desc" }, now.tools.map((t) => t.name).join(" · ")) : "");
      }));
      if (!Object.keys(servers).length) rows.append(h("div", { class: "skill-desc" }, "No servers yet."));
    };
    draw();
    const name = textInput("", () => {}, { placeholder: "name, e.g. files", style: "max-width:170px" });
    const cmd = textInput("", () => {}, { placeholder: "command that starts the server, e.g. python3 /opt/mcp/files.py /srv/data" });
    return section("External tools (MCP servers)",
      "Programs on this machine that give Dcode extra tools, started with each session and spoken to over standard input and output. " +
      "Only tool names go into the model's prompt; it reads a tool's details when it needs them, so many tools cost little context. " +
      "“Ask” confirms each call (except in auto mode); “Allow” runs them without asking. Adding a server runs its command: add only programs you trust.",
      rows,
      h("div", { class: "with-btn", style: "margin-top:10px" }, name, cmd,
        h("button", { class: "btn sm", onclick: () => {
          const key = name.value.trim().toLowerCase().replace(/[^a-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "");
          if (!key || !cmd.value.trim()) return toast("Give the server a name and the command that starts it", true);
          servers[key] = { command: cmd.value.trim(), approve: "ask", enabled: true };
          name.value = ""; cmd.value = ""; draw();
        } }, icon("plus"), "Add")),
      h("p", { class: "desc", style: "margin-top:12px" }, "Save to start them. A live session shows each server's state and tools here. In the terminal: /mcp."));
  }
  function hooksSection(c) {
    c.hooks ||= [];
    const EVENTS = { before_tool: "Before a tool (exit non-zero to block it)", after_tool: "After a tool", task_done: "When a task is done", approval_needed: "When Dcode needs an answer" };
    const rows = h("div", { class: "rule-rows" });
    const draw = () => {
      rows.replaceChildren(...c.hooks.map((hk, i) => h("div", { class: "rule-row" },
        h("span", { class: "tag" }, hk.on.replace("_", " ")), hk.match ? h("span", { class: "tag" }, hk.match) : "",
        h("code", { class: "rule-pat", title: hk.command }, hk.command),
        h("button", { class: "btn sm ghost icon", title: "Remove", "aria-label": "Remove", onclick: () => { c.hooks.splice(i, 1); draw(); } }, icon("x")))));
      if (!c.hooks.length) rows.append(h("div", { class: "skill-desc" }, "No hooks yet."));
    };
    draw();
    const ev = h("select", { class: "select" }, ...Object.entries(EVENTS).map(([k, label]) => h("option", { value: k }, label)));
    const match = textInput("", () => {}, { placeholder: "only for tool… (optional)", style: "max-width:200px" });
    const cmd = textInput("", () => {}, { placeholder: "shell command, e.g. notify-send Dcode done" });
    return section("Hooks", "Run your own shell commands at key moments: block risky tools, keep an audit log, get a desktop notification. Details arrive as DCODE_* environment variables and JSON on stdin.",
      rows,
      h("div", { class: "with-btn", style: "margin-top:10px" }, ev, match),
      h("div", { class: "with-btn", style: "margin-top:8px" }, cmd,
        h("button", { class: "btn sm", onclick: () => {
          if (!cmd.value.trim()) return toast("Type the command to run", true);
          const hook = { on: ev.value, command: cmd.value.trim() };
          if (match.value.trim() && ev.value.endsWith("_tool")) hook.match = match.value.trim();
          c.hooks.push(hook); cmd.value = ""; match.value = ""; draw();
        } }, icon("plus"), "Add")));
  }
  function rulesSection(c) {
    c.rules ||= { commands: {}, files: {}, outside_workspace: "ask" };
    const DEC = ["allow", "ask", "deny"];
    const table = (key, placeholder) => {
      const rows = h("div", { class: "rule-rows" });
      const draw = () => {
        rows.replaceChildren(...Object.entries(c.rules[key] || {}).map(([pat, dec]) => h("div", { class: "rule-row" },
          h("code", { class: "rule-pat", title: pat }, pat),
          seg(DEC, dec, (v) => { c.rules[key][pat] = v; }),
          h("button", { class: "btn sm ghost icon", title: "Remove", "aria-label": "Remove", onclick: () => { delete c.rules[key][pat]; draw(); } }, icon("x")))));
        if (!rows.children.length) rows.append(h("div", { class: "skill-desc" }, "No rules yet."));
      };
      draw();
      const pat = textInput("", () => {}, { placeholder });
      const add = h("button", { class: "btn sm", onclick: () => {
        const v = pat.value.trim(); if (!v) return;
        (c.rules[key] ||= {})[v] = "ask"; pat.value = ""; draw();
      } }, icon("plus"), "Add");
      return h("div", {}, rows, h("div", { class: "with-btn", style: "margin-top:8px" }, pat, add));
    };
    return section("Rules", "Exceptions to the mode, by pattern (* matches anything; the last match wins). Allow runs without asking, ask always asks (even in auto mode), deny refuses. Projects can add stricter rules in .dcode/rules.json.",
      field("Commands", table("commands", "e.g. git status*  or  rm -rf *")),
      field("Files", table("files", "e.g. *.pem  or  secrets/*"), help(".env files are protected by default.")),
      setRow("Files outside the project", null, seg(DEC, c.rules.outside_workspace || "ask", (v) => (c.rules.outside_workspace = v))));
  }
  $("#settings-save").addEventListener("click", async () => {
    const c = { ...S.cfg };
    if (!c.api_key || c.api_key.includes("•")) delete c.api_key;
    for (const k of [...(c.env_locked || []), "has_api_key", "reasoning_efforts", "env_locked", "families", "family_detected"]) delete c[k];
    try {
      const r = await api("PUT", "/api/config", c);
      toast(r.sessions_reloaded ? `Saved · ${r.sessions_reloaded} live session${r.sessions_reloaded > 1 ? "s" : ""} updated` : "Saved");
      closeModals(); S.models = null; refreshSessions();
    } catch (e) { toast(e.message, true); }
  });
  $("#open-settings").addEventListener("click", () => openSettings());

  // ---------- memory ----------
  const projLabel = (key) => key === "global" ? "Everywhere" : key.replace("projects/", "").replace(/-[0-9a-f]{8}$/, "");
  async function openMemory() {
    openModal("#memory-modal");
    $("#memory-form").hidden = true;
    try { S.memories = await api("GET", "/api/memory"); } catch (e) { toast(e.message, true); return; }
    const scopes = [...new Set(S.memories.map((m) => m.scope_key))];
    const sel = $("#memory-scope");
    const prev = sel.value;
    sel.replaceChildren(h("option", { value: "" }, "All memories"), ...scopes.map((s) => h("option", { value: s }, s === "global" ? "Everywhere (global)" : "Project · " + projLabel(s))));
    sel.value = scopes.includes(prev) ? prev : "";
    renderMemory();
  }
  function renderMemory() {
    const q = $("#memory-filter").value.trim().toLowerCase();
    const scope = $("#memory-scope").value;
    const list = $("#memory-list");
    list.replaceChildren();
    const items = S.memories.filter((m) => (!scope || m.scope_key === scope) && (!q || `${m.name} ${m.description} ${m.body} ${(m.tags || []).join(" ")}`.toLowerCase().includes(q)));
    if (!items.length) list.append(h("div", { class: "empty-state" }, icon("brain"), S.memories.length ? "No memories match." : "Nothing remembered yet. Dcode saves things as it learns, or you can add one."));
    for (const m of items) {
      const bodyEl = h("div", { class: "mem-body", hidden: true }, m.body);
      list.append(h("div", { class: "mem" },
        h("div", { class: "mem-head" },
          h("span", { class: "mem-name" }, m.name),
          h("span", { class: "tag" + (m.scope_key === "global" ? " blue" : "") }, projLabel(m.scope_key)),
          ...(m.tags || []).map((t) => h("span", { class: "tag" }, t)),
          h("span", { class: "grow" }), h("span", { class: "when" }, ago(m.updated)),
          h("button", { class: "btn sm ghost", onclick: () => (bodyEl.hidden = !bodyEl.hidden) }, "View"),
          h("button", { class: "btn sm ghost icon", title: "Forget", "aria-label": "Forget", onclick: async () => {
            if (!confirm(`Forget “${m.name}”?`)) return;
            await api("DELETE", `/api/memory/${encodeURIComponent(m.scope_key)}/${encodeURIComponent(m.name)}`);
            openMemory();
          } }, icon("trash"))),
        m.description ? h("div", { class: "mem-desc" }, m.description) : "",
        bodyEl));
    }
  }
  $("#memory-filter").addEventListener("input", renderMemory);
  $("#memory-scope").addEventListener("change", renderMemory);
  $("#memory-add").addEventListener("click", () => {
    const form = $("#memory-form");
    if (!form.hidden) { form.hidden = true; return; }
    const scopes = [...new Set(["global", ...S.memories.map((m) => m.scope_key)])];
    const data = { scope_key: "global", name: "", description: "", content: "" };
    const scopeSel = h("select", { class: "select" }, ...scopes.map((s) => h("option", { value: s }, s === "global" ? "Everywhere (global)" : "Project · " + projLabel(s))));
    scopeSel.addEventListener("change", () => (data.scope_key = scopeSel.value));
    const content = h("textarea", { class: "textarea", rows: 4, placeholder: "What should Dcode remember?" });
    content.addEventListener("input", () => (data.content = content.value));
    form.replaceChildren(
      h("div", { class: "grid2" }, field("Name", textInput("", (v) => (data.name = v), { placeholder: "e.g. test-command" })), field("Applies to", scopeSel)),
      field("Memory", content),
      h("div", { class: "with-btn", style: "justify-content:flex-end" },
        h("button", { class: "btn ghost", onclick: () => (form.hidden = true) }, "Cancel"),
        h("button", { class: "btn primary", onclick: async () => {
          try { await api("POST", "/api/memory", data); toast("Saved to memory"); openMemory(); }
          catch (e) { toast(e.message, true); }
        } }, "Save")));
    form.hidden = false;
  });
  $("#open-memory").addEventListener("click", openMemory);

  // =====================================================================
  // Artifacts
  // =====================================================================
  const KIND = {
    html: ["page", "Web page"], svg: ["diagram", "Diagram"], markdown: ["doc", "Document"], csv: ["table", "Table"], code: ["code", "Code"],
  };
  const EXT_KIND = { html: "html", htm: "html", svg: "svg", md: "markdown", markdown: "markdown", txt: "markdown", csv: "csv" };
  const kindIcon = (k) => (KIND[k] || KIND.code)[0];
  const kindLabel = (k, lang) => k === "code" && lang ? `${lang} code` : (KIND[k] || KIND.code)[1];
  const artifactLink = (id) => `${location.origin}/a/${encodeURIComponent(id)}`;
  const liveSession = () => S.mode === "session" && !S.ended;

  function artifactCard(meta, target) {
    const card = h("div", { class: "artifact-card", role: "button", tabindex: "0", onclick: () => openArtifact(meta.id) },
      h("span", { class: "art-ico" }, icon(kindIcon(meta.kind))),
      h("div", { class: "art-meta" }, h("div", { class: "art-title" }, meta.title),
        h("div", { class: "art-sub" }, `${kindLabel(meta.kind)}${meta.version ? ` · v${meta.version}` : ""} · click to open`)),
      h("a", { class: "icon-btn", href: artifactLink(meta.id), target: "_blank", rel: "noopener", title: "Open as a page",
        html: svg("external"), onclick: (e) => e.stopPropagation() }),
      h("span", { class: "btn sm" }, "Open"));
    target.append(card);
    scrollDown();
    return card;
  }
  // Sandboxed preview: no same-origin access, no network (CSP), scripts allowed for interactivity.
  const CSP = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data: blob:; media-src data: blob:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; font-src data:">`;
  function sandboxDoc(kind, content) {
    if (kind === "svg") return `<!doctype html><html><head><meta charset="utf-8">${CSP}<style>html,body{margin:0;height:100%;background:#fff}body{display:grid;place-items:center;padding:16px;box-sizing:border-box}svg{max-width:100%;max-height:100%;height:auto}</style></head><body>${content}</body></html>`;
    if (/<head[^>]*>/i.test(content)) return content.replace(/<head[^>]*>/i, (m) => m + CSP);
    return `<!doctype html><html><head><meta charset="utf-8">${CSP}</head><body>${content}</body></html>`;
  }
  function sandboxFrame(kind, content, title) {
    const frame = h("iframe", { sandbox: "allow-scripts allow-modals", title: title || "artifact", referrerpolicy: "no-referrer" });
    frame.srcdoc = sandboxDoc(kind, content);
    return frame;
  }
  function parseCSV(text) {
    const rows = []; let row = [], cell = "", q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) { if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') q = false; else cell += ch; }
      else if (ch === '"') q = true;
      else if (ch === ",") { row.push(cell); cell = ""; }
      else if (ch === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
      else if (ch !== "\r") cell += ch;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }
  function csvTable(content) {
    const [headRow, ...rest] = parseCSV(content).slice(0, 2000);
    return h("div", { class: "csv-wrap" }, h("table", { class: "csv" },
      h("thead", {}, h("tr", {}, ...(headRow || []).map((c) => h("th", {}, c)))),
      h("tbody", {}, ...rest.map((r) => h("tr", {}, ...r.map((c) => h("td", {}, c)))))));
  }

  // ---------- viewer pane ----------
  async function openArtifact(id, tab, version) {
    let a;
    try { a = await api("GET", `/api/artifacts/${encodeURIComponent(id)}${version ? `?version=${version}` : ""}`); }
    catch (e) { return toast("That artifact is gone: " + e.message, true); }
    closeModals();
    const visual = ["html", "svg", "markdown", "csv"].includes(a.kind);
    const older = version && version !== a.versions;
    S.pane = { id, tab: tab || (visual ? "preview" : "code"), data: a, version: older ? version : null };
    if (older && S.pane.tab === "edit") S.pane.tab = visual ? "preview" : "code";
    app.classList.add("pane-open");
    $("#artifact-pane").hidden = false;
    $("#pane-ico").replaceChildren(icon(kindIcon(a.kind)));
    $("#pane-title").textContent = a.title;
    $("#pane-sub").textContent = `${kindLabel(a.kind, a.language)} · v${a.versions} · ${ago(a.updated)}`;
    // Link back to the chat that made it (live session if it's still open, else the saved thread).
    const chat = $("#pane-chat");
    const liveFor = S.sessions.find((x) => a.thread && x.thread_name === a.thread);
    chat.hidden = !a.thread;
    if (a.thread) {
      chat.textContent = ` · from “${prettyThread(a.thread)}”`;
      chat.href = liveFor ? `#s=${liveFor.id}` : `#t=${threadId(a.thread)}`;
    }
    const sel = $("#pane-version");
    sel.hidden = a.history.length < 2;
    sel.replaceChildren(...a.history.slice().reverse().map((v) => h("option", { value: v.version },
      `v${v.version}${v.current ? " · latest" : ""} · ${ago(v.updated)}`)));
    sel.value = String(older ? version : a.versions);
    const banner = $("#pane-banner");
    banner.hidden = !older;
    if (older) banner.replaceChildren(icon("refresh"), h("span", { class: "grow" }, `Viewing v${version} of ${a.versions}.`),
      h("button", { class: "btn sm primary", onclick: async () => {
        try { await api("POST", `/api/artifacts/${encodeURIComponent(id)}/restore`, { version }); toast(`Restored v${version} as a new version`); openArtifact(id); refreshArtifactCount(); }
        catch (e) { toast(e.message, true); }
      } }, "Restore this version"),
      h("button", { class: "btn sm ghost", onclick: () => openArtifact(id, S.pane.tab) }, "Back to latest"));
    $("#pane-download").href = `/api/artifacts/${encodeURIComponent(id)}/raw`;
    $("#pane-page").href = artifactLink(id);
    const tabs = $("#pane-tabs");
    const names = (visual ? ["preview", "code"] : ["code"]).concat(older ? [] : ["edit"]);
    tabs.replaceChildren(...names.map((t) => h("button", { type: "button", class: S.pane.tab === t ? "on" : "",
      onclick: () => openArtifact(id, t, S.pane.version) }, { preview: "Preview", code: "Code", edit: "Edit" }[t])));
    const body = $("#pane-body");
    body.replaceChildren();
    if (S.pane.tab === "edit") {
      const ta = h("textarea", { class: "pane-editor", spellcheck: "false" }, a.content);
      body.append(h("div", { class: "pane-edit" }, ta, h("div", { class: "pane-edit-bar" },
        h("span", { class: "grow muted" }, "Saving creates a new version; older ones stay in the history."),
        h("button", { class: "btn sm ghost", onclick: () => openArtifact(id, visual ? "preview" : "code") }, "Cancel"),
        h("button", { class: "btn sm primary", onclick: async () => {
          try { await api("PUT", `/api/artifacts/${encodeURIComponent(id)}/content`, { content: ta.value }); toast("Saved as a new version"); openArtifact(id, visual ? "preview" : "code"); }
          catch (e) { toast(e.message, true); }
        } }, "Save"))));
      ta.focus();
    } else if (S.pane.tab === "code" || !visual) body.append(h("pre", { class: "code" }, h("code", {}, a.content)));
    else if (a.kind === "markdown") body.append(h("div", { class: "md", html: md(a.content) }));
    else if (a.kind === "csv") body.append(csvTable(a.content));
    else body.append(sandboxFrame(a.kind, a.content, a.title));
    $("#pane-ask").hidden = !liveSession() || !!older;
  }
  function closePane() { S.pane = null; $("#artifact-pane").hidden = true; app.classList.remove("pane-open"); }
  $("#pane-close").addEventListener("click", closePane);
  $("#pane-copy").addEventListener("click", () => S.pane && copyText(S.pane.data.content));
  $("#pane-link").addEventListener("click", () => S.pane && copyText(artifactLink(S.pane.id)));
  $("#pane-version").addEventListener("change", (e) => S.pane && openArtifact(S.pane.id, S.pane.tab, Number(e.target.value)));
  $("#pane-title").addEventListener("click", () => S.pane && renameArtifact(S.pane.id, S.pane.data.title));
  $("#pane-ask").addEventListener("submit", (e) => {
    e.preventDefault();
    const inp = $("#pane-ask-input");
    const ask = inp.value.trim();
    if (!ask || !S.pane) return;
    inp.value = "";
    sendText(`Update the artifact "${S.pane.data.title}" (id: ${S.pane.id}): ${ask}. Read it with artifact_get, then save it with artifact_save using the same id.`);
    toast("Sent to Dcode — the artifact updates when it's done");
  });
  async function renameArtifact(id, current) {
    const title = prompt("Rename artifact", current);
    if (!title || title.trim() === current) return;
    try { await api("PATCH", `/api/artifacts/${encodeURIComponent(id)}`, { title: title.trim() }); if (S.pane?.id === id) openArtifact(id, S.pane.tab); refreshArtifactCount().then(renderArtifactGrid); }
    catch (e) { toast(e.message, true); }
  }

  // ---------- library ----------
  async function refreshArtifactCount() {
    try { S.artifacts = await api("GET", "/api/artifacts"); } catch (_) { return; }
    const pill = $("#artifact-count");
    pill.textContent = S.artifacts.length;
    pill.hidden = !S.artifacts.length;
  }
  async function openArtifacts() {
    openModal("#artifacts-modal");
    await refreshArtifactCount();
    renderArtifactGrid();
  }
  const thumbCache = new Map();
  const thumbObserver = "IntersectionObserver" in window ? new IntersectionObserver((entries) => {
    for (const entry of entries) if (entry.isIntersecting) { thumbObserver.unobserve(entry.target); fillThumb(entry.target); }
  }, { rootMargin: "120px" }) : null;
  async function fillThumb(el) {
    const { id, kind } = el.dataset;
    let content = thumbCache.get(id);
    if (content === undefined) {
      try { content = (await api("GET", `/api/artifacts/${encodeURIComponent(id)}`)).content; } catch (_) { return; }
      thumbCache.set(id, content);
    }
    if (kind === "html" || kind === "svg") {
      const frame = sandboxFrame(kind, content, "preview");
      frame.className = "thumb-frame";
      frame.tabIndex = -1;
      el.replaceChildren(frame);
    } else {
      el.replaceChildren(h("pre", { class: "thumb-text" }, content.slice(0, 600)));
    }
  }
  function tileMenu(a) {
    const close = () => menu.remove();
    const item = (ic, label, fn, danger) => h("button", { type: "button", class: "menu-item" + (danger ? " danger" : ""),
      onclick: (e) => { e.stopPropagation(); close(); fn(); } }, icon(ic), label);
    const menu = h("div", { class: "menu tile-menu" },
      item("eye", "Open", () => openArtifact(a.id)),
      item("external", "Open as a page", () => window.open(artifactLink(a.id), "_blank", "noopener")),
      item("copy", "Copy link", () => copyText(artifactLink(a.id))),
      item("pencil", "Rename", () => renameArtifact(a.id, a.title)),
      item("plus", "Duplicate", async () => { await api("POST", `/api/artifacts/${encodeURIComponent(a.id)}/duplicate`, {}); toast("Duplicated"); await refreshArtifactCount(); renderArtifactGrid(); }),
      item("download", "Download", () => { location.href = `/api/artifacts/${encodeURIComponent(a.id)}/raw`; }),
      h("div", { class: "menu-sep" }),
      item("trash", "Delete", async () => {
        if (!confirm(`Delete “${a.title}” and all its versions?`)) return;
        await api("DELETE", `/api/artifacts/${encodeURIComponent(a.id)}`);
        if (S.pane?.id === a.id) closePane();
        thumbCache.delete(a.id);
        await refreshArtifactCount(); renderArtifactGrid();
      }, true));
    setTimeout(() => document.addEventListener("click", close, { once: true }), 0);
    return menu;
  }
  function renderArtifactGrid() {
    const q = $("#artifact-filter").value.trim().toLowerCase();
    const kind = $("#artifact-kind").value;
    const sort = $("#artifact-sort").value;
    const grid = $("#artifact-grid");
    grid.replaceChildren();
    let items = (S.artifacts || []).filter((a) => (!kind || a.kind === kind) && (!q || `${a.title} ${a.id} ${a.thread}`.toLowerCase().includes(q)));
    items = items.slice().sort((x, y) => sort === "name" ? x.title.localeCompare(y.title)
      : sort === "created" ? String(y.created).localeCompare(String(x.created)) : String(y.updated).localeCompare(String(x.updated)));
    if (!items.length) grid.append(h("div", { class: "empty-state", style: "grid-column:1/-1" }, icon("sparkles"),
      (S.artifacts || []).length ? "No artifacts match." : "No artifacts yet. Click New, or ask Dcode in any chat for a page, diagram or report."));
    for (const a of items) {
      const thumb = h("div", { class: "art-thumb", "data-id": a.id, "data-kind": a.kind }, icon(kindIcon(a.kind)));
      const more = h("button", { type: "button", class: "icon-btn", title: "More", "aria-label": "More actions", html: svg("chevron") });
      const tile = h("div", { class: "art-tile", role: "button", tabindex: "0", onclick: () => openArtifact(a.id) },
        thumb,
        h("div", { class: "art-tile-body" },
          h("span", { class: "art-ico small" }, icon(kindIcon(a.kind))),
          h("div", { class: "art-meta" }, h("div", { class: "art-title" }, a.title),
            h("div", { class: "art-sub" }, `${kindLabel(a.kind, a.language)} · v${a.versions} · ${ago(a.updated)}`)),
          more));
      more.addEventListener("click", (e) => { e.stopPropagation(); $$(".tile-menu").forEach((m) => m.remove()); tile.append(tileMenu(a)); });
      grid.append(tile);
      if (thumbObserver) thumbObserver.observe(thumb); else fillThumb(thumb);
    }
  }
  $("#artifact-filter").addEventListener("input", renderArtifactGrid);
  $("#artifact-kind").addEventListener("change", renderArtifactGrid);
  $("#artifact-sort").addEventListener("change", renderArtifactGrid);
  $("#open-artifacts").addEventListener("click", openArtifacts);

  // ---------- new artifact ----------
  let newTab = "ask";
  function openNewArtifact(tab) {
    newTab = tab || newTab;
    openModal("#new-artifact-modal");
    renderNewArtifact();
  }
  function renderNewArtifact() {
    $$("#new-tabs button").forEach((b) => b.classList.toggle("on", b.dataset.tab === newTab));
    const body = $("#new-body");
    body.replaceChildren();
    const kindSel = (value) => h("select", { class: "select" }, ...Object.entries(KIND).map(([k, [, label]]) => {
      const o = h("option", { value: k }, label); if (k === value) o.selected = true; return o;
    }));
    if (newTab === "ask") {
      const live = liveSession() || S.sessions.length;
      const what = h("textarea", { class: "textarea", rows: 5, placeholder: "e.g. A dashboard of the services in docker-compose.yml with their ports and health checks" });
      const kind = kindSel("html");
      body.append(
        h("p", { class: "lead" }, live ? "Describe what you want. Dcode builds it in the current session and it appears in your library." : "Start dcode in a terminal to have it build artifacts."),
        field("What should Dcode build?", what), field("Kind", kind),
        h("div", { class: "with-btn", style: "justify-content:flex-end" },
          h("button", { class: "btn primary", disabled: live ? null : true, onclick: async () => {
            const text = what.value.trim(); if (!text) return toast("Describe the artifact first", true);
            if (!liveSession()) location.hash = "s=" + S.sessions[0].id;
            closeModals();
            setTimeout(() => sendText(`Create a new ${KIND[kind.value][1].toLowerCase()} artifact (kind: ${kind.value}) with artifact_save: ${text}. Make it polished and self-contained.`), liveSession() ? 0 : 600);
            toast("Dcode is building it — watch the chat");
          } }, icon("sparkles"), "Build it")));
      setTimeout(() => what.focus(), 30);
    } else if (newTab === "write") {
      const title = textInput("", () => {}, { placeholder: "Title" });
      const kind = kindSel("markdown");
      const lang = textInput("", () => {}, { placeholder: "e.g. python (for code)" });
      const content = h("textarea", { class: "textarea mono", rows: 12, placeholder: "Paste or write the content…", spellcheck: "false" });
      body.append(field("Title", title), h("div", { class: "grid2" }, field("Kind", kind), field("Language", lang)), field("Content", content),
        h("div", { class: "with-btn", style: "justify-content:flex-end" },
          h("button", { class: "btn primary", onclick: () => createArtifact(title.value, kind.value, lang.value, content.value) }, "Create")));
      setTimeout(() => title.focus(), 30);
    } else {
      const file = h("input", { type: "file", class: "input", accept: ".html,.htm,.svg,.md,.markdown,.txt,.csv,.json,.yaml,.yml,.py,.js,.ts,.sh,.go,.rs,.java,.tf,.sql,.css,.xml,.ini,.toml,.conf" });
      const hint = h("p", { class: "lead" }, "Pick a file from your computer. HTML, SVG, Markdown and CSV get a live preview; anything else is stored as code.");
      body.append(hint, field("File", file), h("div", { class: "with-btn", style: "justify-content:flex-end" },
        h("button", { class: "btn primary", onclick: async () => {
          const f = file.files && file.files[0];
          if (!f) return toast("Choose a file first", true);
          if (f.size > 2_000_000) return toast("That file is larger than 2 MB", true);
          const ext = (f.name.split(".").pop() || "").toLowerCase();
          const kind = EXT_KIND[ext] || "code";
          createArtifact(f.name.replace(/\.[^.]+$/, ""), kind, kind === "code" ? ext : "", await f.text());
        } }, "Upload")));
    }
  }
  async function createArtifact(title, kind, language, content) {
    if (!content.trim()) return toast("The content is empty", true);
    try {
      const meta = await api("POST", "/api/artifacts", { title: title.trim() || "Untitled", kind, language: language.trim(), content });
      closeModals(); toast("Artifact created"); await refreshArtifactCount(); openArtifact(meta.id);
    } catch (e) { toast(e.message, true); }
  }
  $$("#new-tabs button").forEach((b) => b.addEventListener("click", () => { newTab = b.dataset.tab; renderNewArtifact(); }));
  $("#artifact-new").addEventListener("click", () => openNewArtifact("ask"));


  // =====================================================================
  // Databases (a small DBeaver: connections, tables, SQL, export)
  // =====================================================================
  const D = { list: [], drivers: {}, engines: {}, ports: {}, limits: {}, name: null, schema: null, error: "", table: null,
    tab: "sql", view: "browse", filter: "", sql: {}, result: null, data: null, busy: false, pending: null, form: null };
  const fmtN = (n) => n === null || n === undefined ? "?" : Number(n).toLocaleString();
  const shortN = (n) => n === null || n === undefined ? "?" : n >= 1e9 ? (n / 1e9).toFixed(1) + "B" : n >= 1e6 ? (n / 1e6).toFixed(1) + "M" : n >= 1e3 ? (n / 1e3).toFixed(1) + "K" : String(n);
  const dbConn = () => D.list.find((c) => c.name === D.name);
  const dbApi = (method, tail, body) => api(method, `/api/db/${encodeURIComponent(D.name)}/${tail}`, body);
  const sqlName = (t) => {
    const q = D.schema?.engine === "mysql" ? "`" : '"';
    return [t.schema, t.name].filter(Boolean).map((x) => q + x.split(q).join(q + q) + q).join(".");
  };

  async function openDatabases(name) {
    openModal("#db-modal");
    try { Object.assign(D, await api("GET", "/api/db")); D.list = D.connections || []; }
    catch (e) { toast(e.message, true); return; }
    const wanted = name || D.name || store.get("dcode-db");
    if (!D.list.length) return dbForm(null);
    selectDb(D.list.some((c) => c.name === wanted) ? wanted : D.list[0].name);
  }
  async function selectDb(name, refresh) {
    Object.assign(D, { name, schema: null, error: "", table: null, result: null, data: null, pending: null, view: "browse", busy: false });
    if (D.tab !== "summary") D.tab = "sql";
    store.set("dcode-db", name);
    renderDb();
    try { D.schema = await dbApi("GET", "schema" + (refresh ? "?refresh=1" : "")); }
    catch (e) { D.error = e.message; }
    if (D.name === name) renderDb();
  }
  function renderDb() { renderDbSide(); renderDbMain(); }

  function renderDbSide() {
    const side = $("#db-side");
    const pick = h("select", { class: "select", "aria-label": "Connection" },
      ...D.list.map((c) => { const o = h("option", { value: c.name }, c.name); if (c.name === D.name) o.selected = true; return o; }));
    pick.addEventListener("change", () => selectDb(pick.value));
    const conn = dbConn();
    const head = h("div", { class: "db-conn" },
      h("div", { class: "with-btn" }, D.list.length ? pick : h("span", { class: "muted grow" }, "No connections yet"),
        h("button", { class: "icon-btn", title: "New connection", "aria-label": "New connection", html: svg("plus"), onclick: () => dbForm(null) })),
      conn ? h("div", { class: "db-target", title: conn.target }, conn.target) : "",
      conn ? h("div", { class: "with-btn" },
        h("button", { class: "btn sm ghost", onclick: () => dbForm(conn) }, icon("pencil"), "Edit"),
        h("button", { class: "btn sm ghost", onclick: () => selectDb(D.name, true) }, icon("refresh"), "Reload"),
        conn.read_only ? h("span", { class: "tag", title: "Dcode never changes this database" }, "read-only") : "") : "");
    const filter = h("input", { class: "input", placeholder: "Filter tables", value: D.filter, "aria-label": "Filter tables" });
    const list = h("div", { class: "db-tables" });
    const draw = () => {
      const q = D.filter.trim().toLowerCase();
      const tables = (D.schema?.tables || []).filter((t) => !q || t.label.toLowerCase().includes(q));
      list.replaceChildren(...tables.slice(0, 600).map((t) => h("button", {
        class: "db-table" + (D.table && D.table.label === t.label ? " active" : ""), title: t.comment || t.label,
        onclick: () => openTable(t) },
        icon(t.type === "view" ? "eye" : "table"), h("span", { class: "row-main" }, t.label),
        h("span", { class: "meta" }, t.rows === null ? "" : shortN(t.rows)))));
      if (D.schema && !tables.length) list.append(h("div", { class: "sb-empty" }, q ? "No table matches." : "This user can't read any table here."));
      if (tables.length > 600) list.append(h("div", { class: "sb-empty" }, `Showing 600 of ${tables.length}. Filter to narrow.`));
    };
    filter.addEventListener("input", () => { D.filter = filter.value; draw(); });
    draw();
    side.replaceChildren(head, D.schema ? filter : "", !D.schema && !D.error && D.name ? h("div", { class: "sb-empty" }, h("span", { class: "spin" }), " Reading the schema…") : "", list);
  }

  function openTable(t) {
    D.table = t; D.view = "browse"; D.data = null;
    if (!["data", "structure"].includes(D.tab)) D.tab = "data";
    renderDb();
    if (D.tab === "data") loadTableData();
  }
  async function loadTableData() {
    const t = D.table;
    D.data = { loading: true }; renderDbMain();
    try { D.data = await dbApi("POST", "query", { sql: `SELECT * FROM ${sqlName(t)}`, limit: 100 }); }
    catch (e) { D.data = { error: e.message }; }
    if (D.table === t && D.tab === "data") renderDbMain();
  }

  function dbGrid(res) {
    if (!res.rows.length) return h("div", { class: "empty-state" }, icon("table"), "No rows.");
    const numeric = res.columns.map((_, i) => res.rows.every((r) => r[i] === null || typeof r[i] === "number"));
    return h("div", { class: "db-grid" }, h("table", { class: "csv" },
      h("thead", {}, h("tr", {}, h("th", { class: "rownum" }, "#"), ...res.columns.map((c) => h("th", {}, c)))),
      h("tbody", {}, ...res.rows.map((r, n) => h("tr", {}, h("td", { class: "rownum" }, n + 1), ...r.map((v, i) =>
        v === null ? h("td", { class: "null" }, "NULL")
          : h("td", { class: numeric[i] ? "num" : "", title: typeof v === "string" && v.length > 60 ? v : null }, String(v))))))));
  }
  const resultNote = (res) => h("div", { class: "db-note" + (res.truncated ? " warn" : "") },
    res.truncated ? icon("alert") : icon("check"),
    res.truncated ? `Showing the first ${fmtN(res.rows.length)} rows — there are more. Narrow the query, or export it to get everything.`
      : `${fmtN(res.rows.length)} row${res.rows.length === 1 ? "" : "s"}`, h("span", { class: "meta" }, ` · ${res.elapsed}s`));

  async function runSql(confirmed) {
    const sql = (D.sql[D.name] || "").trim();
    if (!sql || D.busy) return;
    D.busy = true; D.pending = null; renderDbMain();
    try {
      const res = await dbApi("POST", "query", { sql, confirmed: confirmed === true, limit: D.limit || 200 });
      if (res.needs_confirmation) D.pending = res; else D.result = res;
      if (res.kind === "write") { toast(res.rowcount >= 0 ? `Done — ${fmtN(res.rowcount)} row${res.rowcount === 1 ? "" : "s"} affected` : "Done"); dbApi("GET", "schema?refresh=1").then((sc) => { D.schema = sc; renderDbSide(); }).catch(() => {}); }
    } catch (e) { D.result = { error: e.message }; }
    D.busy = false; renderDbMain();
  }

  async function dbExport(body) {
    toast("Exporting…");
    try {
      let r = await dbApi("POST", "export", body);
      if (r.too_heavy) {
        if (!confirm(r.message + "\n\nExport anyway, cut at the limits?")) return;
        r = await dbApi("POST", "export", { ...body, force: true });
      }
      toast(r.truncated ? `Exported ${fmtN(r.rows)} rows (${r.size}) — incomplete: ${r.stopped}` : `Exported ${fmtN(r.rows)} ${body.what === "schema" ? "tables" : "rows"} (${r.size})`, !!r.truncated);
      location.href = r.url;
      if (D.tab === "summary") renderDbMain();
    } catch (e) { toast(e.message, true); }
  }
  function exportMenu(anchor) {
    $$(".db-menu").forEach((m) => m.remove());
    const item = (label, body, off) => h("button", { type: "button", class: "menu-item", disabled: off ? true : null,
      onclick: () => { menu.remove(); dbExport(body); } }, icon("download"), label);
    const t = D.table, sql = (D.sql[D.name] || "").trim();
    const menu = h("div", { class: "menu db-menu" },
      t ? item(`${t.label} as CSV`, { what: "table", table: t.label }) : "",
      t ? item(`${t.label} as JSON lines`, { what: "table", table: t.label, format: "jsonl" }) : "",
      item("The SQL query's full result (CSV)", { what: "query", sql }, !sql),
      h("div", { class: "menu-sep" }),
      item("Structure only (Markdown)", { what: "schema" }),
      item("Whole database (zip of CSVs)", { what: "database" }));
    anchor.parentElement.append(menu);
    setTimeout(() => document.addEventListener("click", () => menu.remove(), { once: true }), 0);
  }

  function renderDbMain() {
    const main = $("#db-main");
    if (D.view === "form") return main.replaceChildren(dbFormView());
    if (!D.name) return main.replaceChildren(h("div", { class: "empty-state" }, icon("database"), "Add a connection to get started."));
    if (D.error) return main.replaceChildren(h("div", { class: "db-pad" }, h("div", { class: "db-note error" }, icon("alert"), D.error),
      h("div", { class: "with-btn", style: "margin-top:12px" }, h("button", { class: "btn", onclick: () => dbForm(dbConn()) }, icon("pencil"), "Edit connection"),
        h("button", { class: "btn", onclick: () => selectDb(D.name, true) }, icon("refresh"), "Try again"))));
    if (!D.schema) return main.replaceChildren(h("div", { class: "empty-state" }, h("span", { class: "spin" }), "Connecting…"));
    const tabs = [["sql", "SQL"], ["data", "Data"], ["structure", "Structure"], ["summary", "Summary"]];
    const bar = h("div", { class: "db-bar" },
      h("div", { class: "seg" }, ...tabs.map(([id, label]) => h("button", { type: "button", class: D.tab === id ? "on" : "",
        disabled: (id === "data" || id === "structure") && !D.table ? true : null,
        onclick: () => { D.tab = id; renderDbMain(); if (id === "data" && !D.data) loadTableData(); } }, label))),
      h("span", { class: "db-crumb" }, D.table && D.tab !== "sql" && D.tab !== "summary" ? D.table.label : ""),
      h("span", { class: "grow" }),
      h("div", { class: "db-menu-wrap" }, h("button", { class: "btn sm", onclick: (e) => { e.stopPropagation(); exportMenu(e.currentTarget); } }, icon("download"), "Export")));
    const body = h("div", { class: "db-body" });
    if (D.tab === "sql") body.append(...dbSqlView());
    else if (D.tab === "data") body.append(D.data?.loading || !D.data ? h("div", { class: "empty-state" }, h("span", { class: "spin" }))
      : D.data.error ? h("div", { class: "db-note error" }, icon("alert"), D.data.error) : h("div", { class: "db-result" }, resultNote(D.data), dbGrid(D.data)));
    else if (D.tab === "structure") body.append(dbStructureView(D.table));
    else body.append(dbSummaryView());
    main.replaceChildren(bar, body);
    if (D.tab === "sql") $("#db-sql")?.focus();
  }

  function dbSqlView() {
    const conn = dbConn();
    const ta = h("textarea", { class: "textarea mono db-sql", id: "db-sql", rows: 6, spellcheck: "false",
      placeholder: "SELECT …   (Ctrl/⌘ + Enter runs it)" }, D.sql[D.name] || "");
    ta.addEventListener("input", () => { D.sql[D.name] = ta.value; });
    ta.addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); runSql(); } });
    const limit = h("select", { class: "select", title: "Rows to show", style: "width:auto" },
      ...[50, 200, 1000, 5000].map((n) => { const o = h("option", { value: n }, `${fmtN(n)} rows`); if (n === (D.limit || 200)) o.selected = true; return o; }));
    limit.addEventListener("change", () => { D.limit = Number(limit.value); });
    const tools = h("div", { class: "db-tools" },
      h("button", { class: "btn primary sm", disabled: D.busy ? true : null, onclick: () => runSql() }, D.busy ? h("span", { class: "spin" }) : icon("play"), D.busy ? "Running…" : "Run"),
      limit,
      h("span", { class: "muted grow" }, conn?.read_only ? "Read-only connection: changes are refused." : "Reads run read-only. A statement that changes data asks you first."));
    const out = [ta, tools];
    if (D.pending) {
      out.push(h("div", { class: "approval db-confirm" },
        h("div", { class: "approval-head" }, icon("shield"), "This statement changes the database"),
        h("div", { class: "approval-sub" }, `Nothing has run yet. It will run as the database user on ${D.pending.target}.`),
        h("pre", {}, D.pending.statement),
        h("div", { class: "approval-actions" },
          h("button", { class: "btn sm danger", onclick: () => runSql(true) }, icon("check"), "Run this change"),
          h("button", { class: "btn sm ghost", onclick: () => { D.pending = null; renderDbMain(); } }, "Cancel"))));
    } else if (D.result?.error) out.push(h("div", { class: "db-note error" }, icon("alert"), D.result.error));
    else if (D.result?.kind === "write") out.push(h("div", { class: "db-note" }, icon("check"),
      D.result.rowcount >= 0 ? `Done — ${fmtN(D.result.rowcount)} row${D.result.rowcount === 1 ? "" : "s"} affected` : "Done", h("span", { class: "meta" }, ` · ${D.result.elapsed}s`)));
    else if (D.result) out.push(h("div", { class: "db-result" }, resultNote(D.result), dbGrid(D.result)));
    else out.push(h("div", { class: "empty-state" }, icon("database"), "Pick a table on the left, or write a query and run it."));
    return out;
  }

  function dbStructureView(t) {
    const refs = {};
    for (const k of t.keys) { const m = /FOREIGN KEY \("?([\w$]+)"?\) REFERENCES ([^\s(]+)\s*\(([^)]+)\)/.exec(k); if (m) refs[m[1]] = `${m[2]}.${m[3]}`.replace(/"/g, ""); }
    const facts = [t.type, `${t.columns.length} columns`, t.rows !== null ? `about ${fmtN(t.rows)} rows` : "", t.bytes !== null ? shortBytes(t.bytes) : ""].filter(Boolean).join(" · ");
    return h("div", { class: "db-pad" },
      h("div", { class: "muted", style: "margin-bottom:10px" }, facts, t.comment ? ` — ${t.comment}` : ""),
      h("div", { class: "db-grid" }, h("table", { class: "csv" },
        h("thead", {}, h("tr", {}, ...["Column", "Type", "Null", "Default", "Key"].map((x) => h("th", {}, x)))),
        h("tbody", {}, ...t.columns.map((c) => h("tr", {}, h("td", {}, h("b", {}, c.name)), h("td", { class: "mono" }, c.type), h("td", {}, c.nullable ? "yes" : "no"),
          h("td", { class: "mono" }, c.default ?? ""), h("td", {}, c.pk ? h("span", { class: "tag blue" }, "primary key") : refs[c.name] ? h("span", { class: "tag" }, "→ " + refs[c.name]) : "")))))),
      t.keys.length ? section("Keys", null, ...t.keys.map((k) => h("div", { class: "db-line mono" }, k))) : "",
      t.indexes.length ? section("Indexes", null, ...t.indexes.map((k) => h("div", { class: "db-line mono" }, k))) : "",
      h("div", { class: "with-btn", style: "margin-top:14px" },
        h("button", { class: "btn sm", onclick: () => { D.sql[D.name] = `SELECT *\nFROM ${sqlName(t)}\nLIMIT 100`; D.tab = "sql"; renderDbMain(); } }, icon("code"), "Query this table")));
  }
  const shortBytes = (b) => b === null || b === undefined ? "?" : b >= 1073741824 ? (b / 1073741824).toFixed(1) + " GB" : b >= 1048576 ? (b / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(b / 1024)) + " KB";

  function dbSummaryView() {
    const wrap = h("div", { class: "db-pad" }, h("div", { class: "empty-state" }, h("span", { class: "spin" })));
    Promise.all([dbApi("GET", "summary"), api("GET", "/api/db/exports")]).then(([m, files]) => {
      const tile = (label, value) => h("div", { class: "db-tile" }, h("b", {}, value), h("span", {}, label));
      const top = Math.max(1, ...m.largest.map((x) => x.bytes || x.rows || 0));
      const lim = D.limits;
      const ask = `Summarize the database connection "${D.name}" for me. Start with db_schema, then run a few small aggregate queries (counts, date ranges, top groups) with db_query. Report: what the data is about, the main tables and how they relate, sizes, and anything that looks wrong (missing keys, empty or oversized tables). Don't change anything.`;
      wrap.replaceChildren(
        h("div", { class: "muted", style: "margin-bottom:12px" }, `${m.target} · ${m.version}`),
        h("div", { class: "db-tiles" }, tile("size", m.size), tile("tables", fmtN(m.tables)), tile("views", fmtN(m.views)), tile("rows (estimate)", shortN(m.rows_estimate)), tile("columns", fmtN(m.columns)), tile("foreign keys", fmtN(m.foreign_keys))),
        m.heavy.length ? h("div", { class: "db-note warn" }, icon("alert"), `Heavy (above the export limits): ${m.heavy.join(", ")}. Query these with WHERE / LIMIT; a full export is refused or cut.`) : "",
        section("Largest tables", null, ...m.largest.map((x) => h("div", { class: "db-bar-row" }, h("span", { class: "row-main" }, x.table),
          h("span", { class: "db-meter" }, h("i", { style: `width:${Math.max(2, Math.round(100 * (x.bytes || x.rows || 0) / top))}%` })),
          h("span", { class: "meta" }, `${x.rows === null ? "?" : shortN(x.rows)} rows · ${x.size}`)))),
        m.without_primary_key.length ? section("Tables without a primary key", null, h("div", { class: "db-line" }, m.without_primary_key.join(", "))) : "",
        section("Ask Dcode", liveSession() ? "Dcode reads the structure and runs small read-only queries, then writes you a summary in the chat." : "Open a live session to have Dcode summarize this database.",
          h("button", { class: "btn primary", disabled: liveSession() ? null : true, onclick: () => { closeModals(); sendText(ask); } }, icon("sparkles"), "Summarize this database")),
        section("Guards", `A query shows at most ${fmtN(lim.row_limit)} rows by default and is cancelled after ${lim.timeout} seconds. An export stops at ${fmtN(lim.export_max_rows)} rows or ${lim.export_max_mb} MB. Change these in Settings → Permissions → Databases.`),
        files.length ? section("Exported files", "Kept in ~/.dcode/db/exports until you delete them.", ...files.slice(0, 30).map((f) => h("div", { class: "rule-row" },
          h("a", { class: "rule-pat", href: "/api/db/exports/" + encodeURIComponent(f.file) }, f.file), h("span", { class: "meta" }, f.size),
          h("button", { class: "btn sm ghost icon", title: "Delete", "aria-label": "Delete", onclick: async () => { await api("DELETE", "/api/db/exports/" + encodeURIComponent(f.file)); renderDbMain(); } }, icon("trash"))))) : "");
    }).catch((e) => wrap.replaceChildren(h("div", { class: "db-note error" }, icon("alert"), e.message)));
    return wrap;
  }

  // ---------- connection form ----------
  function dbForm(conn) {
    D.view = "form";
    D.form = conn ? { ...conn, password: "" } : { name: "", engine: "postgres", host: "localhost", port: "", database: "", user: "", password: "", password_env: "", ssl: "auto", read_only: false, note: "" };
    D.form.existing = !!conn;
    renderDb();
  }
  function dbFormView() {
    const f = D.form;
    const set = (k) => (v) => { f[k] = v; };
    const engine = h("select", { class: "select" }, ...Object.entries(D.engines || {}).map(([k, label]) => {
      const o = h("option", { value: k, disabled: D.drivers[k] === false ? true : null }, label + (D.drivers[k] === false ? " (driver not in this build)" : ""));
      if (k === f.engine) o.selected = true; return o;
    }));
    engine.addEventListener("change", () => { f.engine = engine.value; renderDbMain(); });
    const ssl = h("select", { class: "select" }, ...[["auto", "Automatic (use TLS when the server offers it)"], ["require", "Require TLS"], ["verify", "Require TLS and verify the certificate"], ["off", "No TLS"]]
      .map(([k, label]) => { const o = h("option", { value: k }, label); if (k === (f.ssl || "auto")) o.selected = true; return o; }));
    ssl.addEventListener("change", () => { f.ssl = ssl.value; });
    const payload = () => ({ ...f, port: f.port || D.ports[f.engine] || 0 });
    const status = h("span", { class: "muted grow" });
    const fields = f.engine === "sqlite"
      ? [field("Database file", textInput(f.database, set("database"), { placeholder: "/path/to/data.db" }))]
      : [h("div", { class: "grid2" }, field("Host", textInput(f.host, set("host"), { placeholder: "db.internal" })),
          field("Port", textInput(f.port || "", set("port"), { type: "number", placeholder: String(D.ports[f.engine] || "") }))),
        h("div", { class: "grid2" }, field("Database", textInput(f.database, set("database"), { placeholder: f.engine === "mysql" ? "empty = every database you can see" : "postgres" })),
          field("User", textInput(f.user, set("user"), { placeholder: "a read-only user is a good default" }), help("Dcode gets exactly this user's rights."))),
        h("div", { class: "grid2" }, field("Password", textInput("", set("password"), { type: "password", autocomplete: "new-password", placeholder: f.has_password ? "•••••••• (saved)" : "" }), help("Stored only on this machine, in a file only you can read.")),
          field("…or take it from an environment variable", textInput(f.password_env || "", set("password_env"), { placeholder: "e.g. PGPASSWORD" }))),
        field("Encryption", ssl)];
    return h("div", { class: "db-pad db-form" },
      h("h3", {}, f.existing ? `Edit ${f.name}` : "New connection"),
      h("div", { class: "grid2" }, field("Name", textInput(f.name, set("name"), { placeholder: "e.g. billing-prod", disabled: f.existing ? true : null })), field("Kind", engine)),
      ...fields,
      setRow("Read-only in Dcode", "Refuse every change through this connection, even ones you would approve.", toggle(f.read_only, set("read_only"))),
      field("Note", textInput(f.note || "", set("note"), { placeholder: "optional: what this database is" })),
      h("div", { class: "with-btn", style: "margin-top:6px" },
        h("button", { class: "btn", onclick: async (e) => {
          const b = e.currentTarget; b.disabled = true; status.textContent = "Connecting…";
          try { const r = await api("POST", "/api/db/test", payload()); status.textContent = `Connected — ${r.version} · ${r.ms} ms${r.tls ? " · encrypted" : ""}`; }
          catch (err) { status.textContent = err.message; }
          b.disabled = false;
        } }, icon("zap"), "Test"),
        status,
        f.existing ? h("button", { class: "btn danger", onclick: async () => {
          if (!confirm(`Remove the connection “${f.name}”? The database itself is not touched.`)) return;
          await api("DELETE", "/api/db/" + encodeURIComponent(f.name)); D.name = null; openDatabases();
        } }, icon("trash"), "Remove") : "",
        D.list.length ? h("button", { class: "btn ghost", onclick: () => { D.view = "browse"; renderDb(); } }, "Cancel") : "",
        h("button", { class: "btn primary", onclick: async () => {
          try { const saved = await api("POST", "/api/db", payload()); toast("Connection saved"); D.name = saved.name; openDatabases(saved.name); }
          catch (err) { toast(err.message, true); }
        } }, "Save")));
  }
  $("#open-db").addEventListener("click", () => openDatabases());

  // =====================================================================
  // Scheduled jobs (cron)
  // =====================================================================
  const C = { jobs: [], id: null, form: null, runs: [], run: null, log: "", timer: null, modes: [] };
  const when = (iso) => iso ? iso.replace("T", " ").slice(0, 16) : "";
  const RUN_STATE = { ok: ["check", "ok"], running: ["refresh", "run"], failed: ["alert", "bad"], timeout: ["alert", "bad"],
    stopped: ["x", "warn"], skipped: ["info", "warn"], interrupted: ["info", "warn"] };
  const PRESETS = [["*/15 * * * *", "Every 15 minutes"], ["0 * * * *", "Every hour"], ["30 2 * * *", "Every day at 02:30"],
    ["0 9 * * 1-5", "Weekdays at 09:00"], ["0 3 * * 0", "Sundays at 03:00"], ["0 4 1 * *", "The 1st of each month at 04:00"]];
  const cronJob = () => C.jobs.find((j) => j.id === C.id);

  async function refreshCron() {
    try { const r = await api("GET", "/api/cron"); C.jobs = r.jobs || []; C.modes = r.modes || []; } catch (_) { return; }
    const on = C.jobs.filter((j) => j.enabled).length;
    const pill = $("#cron-count");
    pill.textContent = on; pill.hidden = !on;
  }
  async function openCron(id) {
    openModal("#cron-modal");
    await refreshCron();
    if (id && C.jobs.some((j) => j.id === id)) C.id = id;
    if (!cronJob()) C.id = C.jobs[0]?.id || null;
    C.form = null; C.run = null;
    if (!C.jobs.length) cronForm(null);
    await loadRuns();
    renderCron();
    clearInterval(C.timer);
    C.timer = setInterval(async () => {
      if ($("#cron-modal").hidden) return clearInterval(C.timer);
      if (C.form && document.activeElement && $("#cron-main").contains(document.activeElement)) return; // don't redraw under the cursor
      await refreshCron(); await loadRuns(); renderCron();
    }, 3000);
  }
  async function loadRuns() {
    if (!C.id) { C.runs = []; return; }
    try { C.runs = await api("GET", `/api/cron/${encodeURIComponent(C.id)}/runs`); } catch (_) { C.runs = []; }
    if (C.run && !C.runs.some((r) => r.id === C.run)) C.run = null;
    if (!C.run && C.runs.length) C.run = (C.runs.find((r) => r.log) || {}).id || null;
    if (C.run) { try { C.log = (await api("GET", `/api/cron/${encodeURIComponent(C.id)}/log?run=${encodeURIComponent(C.run)}`)).text; } catch (_) { C.log = ""; } }
  }
  function runBadge(status) {
    const [ic, cls] = RUN_STATE[status] || ["info", "warn"];
    return h("span", { class: "run-badge " + cls }, status === "running" ? h("span", { class: "spin" }) : icon(ic), status);
  }
  function renderCron() {
    const side = $("#cron-side");
    side.replaceChildren(
      h("button", { class: "btn", onclick: () => cronForm(null) }, icon("plus"), "New job"),
      h("div", { class: "db-tables" }, ...C.jobs.map((j) => h("button", { class: "cron-job" + (j.id === C.id && !C.form?.isNew ? " active" : ""),
        onclick: async () => { C.id = j.id; C.form = null; C.run = null; await loadRuns(); renderCron(); } },
        h("span", { class: "live-dot" + (j.running ? " busy" : j.enabled ? "" : " off") }),
        h("span", { class: "row-main" }, h("div", { class: "row-title" }, j.name),
          h("div", { class: "row-sub" }, j.enabled ? `${j.schedule_text} · next ${when(j.next_run).slice(5)}` : "off")),
        j.last_run ? runBadge(j.last_run.status) : ""))),
      h("div", { class: "sb-empty" }, "Jobs run in the background, even with no terminal open. Times are this machine's local time."));
    const main = $("#cron-main");
    if (C.form) return main.replaceChildren(cronFormView());
    const j = cronJob();
    if (!j) return main.replaceChildren(h("div", { class: "empty-state" }, icon("clock"), "No scheduled jobs yet."));
    const act = async (path, body, msg) => { try { await api("POST", `/api/cron/${encodeURIComponent(j.id)}/${path}`, body || {}); if (msg) toast(msg); await refreshCron(); await loadRuns(); renderCron(); } catch (e) { toast(e.message, true); } };
    const bar = h("div", { class: "db-bar" },
      h("span", { class: "db-crumb" }, j.name), h("span", { class: "tag" + (j.kind === "prompt" ? " blue" : "") }, j.kind === "prompt" ? "Dcode prompt" : "command"),
      h("span", { class: "muted" }, j.enabled ? `${j.schedule_text} · next run ${when(j.next_run)}` : "switched off"),
      h("span", { class: "grow" }),
      h("span", { title: j.enabled ? "On" : "Off" }, toggle(j.enabled, (v) => act("toggle", { enabled: v }))),
      j.running ? h("button", { class: "btn sm danger", onclick: () => act("stop", {}, "Stopping…") }, icon("stop"), "Stop")
        : h("button", { class: "btn sm primary", onclick: () => act("run", {}, "Started") }, icon("play"), "Run now"),
      h("button", { class: "btn sm", onclick: () => cronForm(j) }, icon("pencil"), "Edit"));
    const what = h("div", { class: "db-pad cron-what" },
      h("pre", {}, j.command),
      h("div", { class: "muted" }, [j.cwd ? `in ${j.cwd}` : "", j.kind === "prompt" ? `mode: ${(MODES[j.mode] || [j.mode])[0]}` : "", `time limit ${Math.round(j.timeout / 60)} min`, `schedule: ${j.schedule}`].filter(Boolean).join(" · ")));
    const runs = h("div", { class: "cron-runs" }, ...C.runs.map((r) => h("button", { class: "cron-run" + (r.id === C.run ? " active" : ""), disabled: r.log ? null : true,
      onclick: async () => { C.run = r.id; await loadRuns(); renderCron(); } },
      runBadge(r.status), h("span", { class: "row-main" }, when(r.started)),
      h("span", { class: "meta" }, [r.duration !== null && r.duration !== undefined ? r.duration + "s" : "", r.trigger === "manual" ? "by hand" : ""].filter(Boolean).join(" · ")))));
    const log = h("pre", { class: "cron-log" }, C.run ? (C.log || "(no output yet)") : "");
    main.replaceChildren(bar, what, C.runs.length
      ? h("div", { class: "cron-split" }, runs, log)
      : h("div", { class: "empty-state" }, icon("clock"), "This job hasn't run yet. Its output will be kept here."));
    log.scrollTop = log.scrollHeight;
  }
  function cronForm(job) {
    C.form = job ? { ...job } : { isNew: true, name: "", kind: "command", schedule: "0 * * * *", command: "", cwd: S.info?.cwd || "", mode: "accept_edits", timeout: 3600, enabled: true };
    renderCron();
  }
  function cronFormView() {
    const f = C.form;
    const set = (k) => (v) => { f[k] = v; };
    const hint = h("div", { class: "help" }, "");
    const preview = async () => {
      try {
        const r = await api("GET", "/api/cron/preview?schedule=" + encodeURIComponent(f.schedule || ""));
        hint.className = "help"; hint.textContent = `Runs ${r.text}. Next: ${r.next.map(when).join(", ") || "never"}`;
      } catch (e) { hint.className = "help lock"; hint.textContent = e.message; }
    };
    const sched = textInput(f.schedule, (v) => { f.schedule = v; preview(); }, { class: "input mono", placeholder: "minute hour day month weekday", spellcheck: "false" });
    const presets = h("select", { class: "select", style: "width:auto" }, h("option", { value: "" }, "Common schedules…"), ...PRESETS.map(([v, label]) => h("option", { value: v }, label)));
    presets.addEventListener("change", () => { if (presets.value) { f.schedule = sched.value = presets.value; preview(); } });
    preview();
    const body = h("textarea", { class: "textarea mono", rows: 5, spellcheck: "false",
      placeholder: f.kind === "prompt" ? "e.g. Check the nginx error log for new problems since yesterday and write a short report to reports/nginx.md" : "e.g. pg_dump -Fc shop > /backups/shop-$(date +%F).dump" }, f.command);
    body.addEventListener("input", () => { f.command = body.value; });
    const kind = seg(["command", "prompt"], f.kind, (v) => { f.kind = v; renderCron(); });
    $$("button", kind).forEach((b, i) => (b.lastChild.textContent = ["Shell command", "Dcode prompt"][i]));
    const mode = h("select", { class: "select" }, ...[["plan", "Read only (plan)"], ["accept_edits", "May edit files"], ["auto", "May edit files and run commands"]]
      .map(([k, label]) => { const o = h("option", { value: k }, label); if (k === f.mode) o.selected = true; return o; }));
    mode.addEventListener("change", () => { f.mode = mode.value; });
    return h("div", { class: "db-pad db-form" },
      h("h3", {}, f.isNew ? "New scheduled job" : `Edit ${f.name}`),
      h("div", { class: "grid2" }, field("Name", textInput(f.name, set("name"), { placeholder: "e.g. nightly backup" })), field("What runs", kind)),
      field("Schedule", h("div", { class: "with-btn" }, sched, presets), hint),
      field(f.kind === "prompt" ? "What should Dcode do?" : "Command", body,
        f.kind === "prompt" ? help("Dcode works on its own: nobody is there to approve anything, so whatever would ask is refused. Choose below what it may do.") : help("Runs through the shell as you, like crontab. Output and exit code are kept for each run.")),
      h("div", { class: "grid2" },
        field(f.kind === "prompt" ? "Project folder" : "Folder (optional)", textInput(f.cwd || "", set("cwd"), { placeholder: f.kind === "prompt" ? "/path/to/project" : "your home folder" })),
        f.kind === "prompt" ? field("It may…", mode) : field("Time limit (minutes)", textInput(Math.round((f.timeout || 3600) / 60), (v) => { f.timeout = Math.max(1, v) * 60; }, { type: "number", min: 1 }))),
      f.kind === "prompt" ? field("Time limit (minutes)", textInput(Math.round((f.timeout || 3600) / 60), (v) => { f.timeout = Math.max(1, v) * 60; }, { type: "number", min: 1, style: "max-width:160px" })) : "",
      setRow("Switched on", "Off keeps the job and its logs but doesn't run it.", toggle(f.enabled, set("enabled"))),
      h("div", { class: "with-btn", style: "margin-top:8px" }, h("span", { class: "grow" }),
        !f.isNew ? h("button", { class: "btn danger", onclick: async () => {
          if (!confirm(`Delete the job “${f.name}” and its logs?`)) return;
          await api("DELETE", "/api/cron/" + encodeURIComponent(f.id)); C.id = null; openCron();
        } }, icon("trash"), "Delete") : "",
        C.jobs.length ? h("button", { class: "btn ghost", onclick: () => { C.form = null; renderCron(); } }, "Cancel") : "",
        h("button", { class: "btn primary", onclick: async () => {
          try { const saved = await api("POST", "/api/cron", { ...f, id: f.isNew ? "" : f.id }); toast("Job saved"); openCron(saved.id); }
          catch (e) { toast(e.message, true); }
        } }, "Save")));
  }
  $("#open-cron").addEventListener("click", () => openCron());

  // =====================================================================
  // Jira: new issues planned into subtasks, worked on when you say go
  // =====================================================================
  const J = { data: null, key: null, form: null, run: null, log: "", timer: null };
  const JIRA_STATE = {
    existing: ["info", "", "Before Dcode"], new: ["sparkles", "run", "New"], planning: ["refresh", "run", "Planning"],
    planned: ["review", "warn", "Waiting for your go"], plan_failed: ["alert", "bad", "Plan failed"], queued: ["clock", "run", "Queued"],
    working: ["refresh", "run", "Working"], done: ["check", "ok", "Done"], failed: ["alert", "bad", "Failed"], stopped: ["x", "warn", "Stopped"],
  };
  const STEP_STATE = { todo: ["clock", ""], working: ["refresh", "run"], done: ["check", "ok"], failed: ["alert", "bad"] };
  const jiraIssue = () => (J.data?.issues || []).find((i) => i.key === J.key);
  function jiraBadge(state) {
    const [ic, cls, label] = JIRA_STATE[state] || ["info", "", state];
    return h("span", { class: "run-badge " + cls }, ["planning", "working"].includes(state) ? h("span", { class: "spin" }) : icon(ic), label);
  }
  async function refreshJira() {
    try { J.data = await api("GET", "/api/jira"); } catch (_) { return; }
    const waiting = J.data.counts?.waiting || 0;
    const pill = $("#jira-count");
    pill.textContent = waiting; pill.hidden = !waiting;
    pill.title = waiting ? `${waiting} planned issue(s) waiting for your go` : "";
  }
  async function openJira(key) {
    openModal("#jira-modal");
    await refreshJira();
    J.form = null; J.run = null;
    const issues = (J.data?.issues || []);
    if (key && issues.some((i) => i.key === key.toUpperCase())) J.key = key.toUpperCase();
    if (!jiraIssue()) J.key = (issues.find((i) => i.state !== "existing") || {}).key || null;
    if (!J.data?.settings?.url) jiraForm();
    await loadJiraLog();
    renderJira();
    clearInterval(J.timer);
    J.timer = setInterval(async () => {
      if ($("#jira-modal").hidden) return clearInterval(J.timer);
      if (J.form) return; // don't redraw a form being filled in
      await refreshJira(); await loadJiraLog(); renderJira();
    }, 3000);
  }
  async function loadJiraLog() {
    const issue = jiraIssue();
    const runs = issue?.runs || [];
    if (J.run && !runs.some((r) => r.id === J.run)) J.run = null;
    const run = J.run || runs[runs.length - 1]?.id;
    if (!issue || !run) { J.log = ""; return; }
    try { J.log = (await api("GET", `/api/jira/issues/${encodeURIComponent(issue.key)}/log?run=${encodeURIComponent(run)}`)).text; } catch (_) { J.log = ""; }
  }
  function renderJira() {
    const d = J.data || { issues: [], settings: {}, status: {} };
    const st = d.settings || {};
    const issues = d.issues || [];
    const fresh = issues.filter((i) => i.state !== "existing");
    const older = issues.filter((i) => i.state === "existing");
    const row = (i) => h("button", { class: "cron-job" + (i.key === J.key && !J.form ? " active" : ""),
      onclick: async () => { J.key = i.key; J.form = null; J.run = null; await loadJiraLog(); renderJira(); } },
      h("span", { class: "row-main" }, h("div", { class: "row-title" }, h("span", { class: "mono jira-key" }, i.key), " ", i.summary),
        h("div", { class: "row-sub jira-sub" }, i.state === "existing" ? "" : jiraBadge(i.state), [i.type, i.status].filter(Boolean).join(" · "))));
    const watch = st.enabled ? (d.status?.last_error ? "can't reach Jira" : `watching · checked ${when(d.status?.last_poll).slice(11) || "soon"}`) : "paused";
    $("#jira-side").replaceChildren(
      h("div", { class: "with-btn" },
        h("button", { class: "btn grow", onclick: () => jiraForm() }, icon("settings"), "Settings"),
        st.enabled ? h("button", { class: "btn icon", title: "Check Jira now", "aria-label": "Check Jira now", onclick: async () => {
          try { await api("POST", "/api/jira/poll", {}); toast("Checking Jira…"); setTimeout(async () => { await refreshJira(); renderJira(); }, 2500); } catch (e) { toast(e.message, true); }
        } }, icon("refresh")) : ""),
      st.url ? h("div", { class: "sb-empty jira-watch" + (d.status?.last_error ? " bad" : "") }, h("span", { class: "live-dot" + (st.enabled ? "" : " off") }), watch) : "",
      h("div", { class: "db-tables" }, ...fresh.map(row),
        older.length ? h("details", { class: "jira-older" }, h("summary", {}, `Before Dcode was connected (${older.length})`), ...older.map(row)) : ""),
      h("div", { class: "sb-empty" }, st.url ? "New issues are planned into subtasks. Nothing in your project changes until you start the work."
        : "Connect Jira: new issues assigned to you get a plan of subtasks, and Dcode does them when you say go."));
    const main = $("#jira-main");
    if (J.form) return main.replaceChildren(jiraFormView());
    if (d.status?.last_error && !jiraIssue()) return main.replaceChildren(h("div", { class: "empty-state" }, icon("alert"), d.status.last_error));
    const issue = jiraIssue();
    if (!issue) return main.replaceChildren(h("div", { class: "empty-state" }, icon("ticket"),
      st.enabled ? "No new issues yet. Dcode checks your Jira in the background, even with no terminal open." : "Turn the watcher on in Settings to start."));
    main.replaceChildren(jiraIssueView(issue));
    const log = $(".cron-log", main);
    if (log) log.scrollTop = log.scrollHeight;
  }
  function jiraIssueView(i) {
    const st = J.data?.settings || {};
    const act = async (what, msg) => {
      try { await api("POST", `/api/jira/issues/${encodeURIComponent(i.key)}/${what}`, {}); if (msg) toast(msg); await refreshJira(); await loadJiraLog(); renderJira(); }
      catch (e) { toast(e.message, true); }
    };
    const busy = ["planning", "queued", "working"].includes(i.state);
    const steps = i.subtasks || [];
    const canWork = steps.length && !busy && steps.some((s) => s.state !== "done");
    const modeText = st.mode === "auto" ? "may edit files and run commands without asking" : "may edit files; anything else it would ask for is refused";
    const start = () => {
      if (!confirm(`Start the work on ${i.key}?\n\nDcode works through ${steps.filter((s) => s.state !== "done").length} subtask(s) on its own, in ${(st.folders || {})[i.project] || (st.folders || {})["*"] || "the project folder"}.\nIt ${modeText}.`)) return;
      act("work", "Work started");
    };
    const bar = h("div", { class: "db-bar" },
      h("a", { class: "db-crumb mono jira-link", href: i.url, target: "_blank", rel: "noopener", title: "Open in Jira" }, i.key, icon("external")),
      jiraBadge(i.state), h("span", { class: "muted" }, [i.type, i.status].filter(Boolean).join(" · ")),
      h("span", { class: "grow" }),
      busy ? h("button", { class: "btn sm danger", onclick: () => act("stop", "Stopping…") }, icon("stop"), "Stop")
        : h("button", { class: "btn sm", onclick: () => act("plan", "Planning…") }, icon("refresh"), steps.length ? "Plan again" : "Plan"),
      canWork ? h("button", { class: "btn sm primary", onclick: start }, icon("play"), i.state === "failed" || i.state === "stopped" ? "Continue" : "Start work") : "",
      !busy ? h("button", { class: "btn sm ghost icon", title: "Hide from this list", "aria-label": "Hide from this list", onclick: () => act("dismiss") }, icon("x")) : "");
    const head = h("div", { class: "db-pad jira-head" },
      h("h3", {}, i.summary),
      i.note ? h("div", { class: "help" + (["failed", "plan_failed"].includes(i.state) ? " lock" : "") }, i.note) : "",
      i.description ? h("details", { class: "jira-desc" }, h("summary", {}, "Description"), h("pre", {}, i.description)) : "");
    const plan = steps.length ? h("ol", { class: "jira-steps" }, ...steps.map((s) => {
      const [ic, cls] = STEP_STATE[s.state] || STEP_STATE.todo;
      return h("li", { class: "jira-step " + (s.state || "todo") },
        h("span", { class: "step-dot " + cls }, s.state === "working" ? h("span", { class: "spin" }) : icon(ic)),
        h("div", { class: "row-main" }, h("div", { class: "row-title" }, s.key ? h("span", { class: "mono jira-key" }, s.key) : "", " ", s.summary),
          s.detail ? h("div", { class: "row-sub" }, s.detail) : ""));
    })) : h("div", { class: "empty-state small" }, icon("review"), i.state === "planning" ? "Dcode is reading the issue and the project…" : "No plan yet.");
    const runs = (i.runs || []).slice().reverse();
    const runList = h("div", { class: "cron-runs" }, ...runs.map((r) => h("button", { class: "cron-run" + (r.id === (J.run || runs[0]?.id) ? " active" : ""),
      onclick: async () => { J.run = r.id; await loadJiraLog(); renderJira(); } },
      runBadge(r.status), h("span", { class: "row-main" }, r.kind === "plan" ? "Plan" : `Subtask ${(r.subtask ?? 0) + 1}`),
      h("span", { class: "meta" }, [when(r.started).slice(5), r.duration != null ? r.duration + "s" : ""].filter(Boolean).join(" · ")))));
    bar.classList.add("jira-bar");
    return h("div", { class: "jira-view" }, bar, head, h("div", { class: "db-pad" }, h("div", { class: "jira-label" }, "Subtasks"), plan),
      runs.length ? h("div", { class: "cron-split" }, runList, h("pre", { class: "cron-log" }, J.log || "(no output yet)")) : "");
  }
  function jiraForm() {
    const s = J.data?.settings || {};
    J.form = { ...s, token: "", types: (s.types || []).join(", "),
      folderRows: Object.entries(s.folders || {}).map(([project, folder]) => ({ project, folder })) };
    if (!J.form.folderRows.length) J.form.folderRows.push({ project: "", folder: S.info?.cwd || "" });
    renderJira();
  }
  function jiraFormView() {
    const f = J.form;
    const set = (k) => (v) => { f[k] = v; };
    const payload = () => ({ enabled: f.enabled, url: f.url, auth: f.auth, user: f.user, jql: f.jql, types: f.types, interval: f.interval,
      subtasks: f.subtasks, mode: f.mode, go_word: f.go_word, close_parent: f.close_parent, done_status: f.done_status, verify: f.verify,
      ca_file: f.ca_file, timeout: f.timeout, ...(f.token ? { token: f.token } : {}),
      folders: Object.fromEntries(f.folderRows.filter((r) => r.project && r.folder).map((r) => [r.project.trim().toUpperCase(), r.folder.trim()])) });
    const result = h("div", { class: "help" }, "");
    const auth = h("select", { class: "select" }, ...[["bearer", "Personal access token (Jira Data Center / Server)"], ["basic", "User + API token (Jira Cloud)"]]
      .map(([k, label]) => { const o = h("option", { value: k }, label); if (k === (f.auth || "bearer")) o.selected = true; return o; }));
    auth.addEventListener("change", () => { f.auth = auth.value; renderJira(); });
    const mode = h("select", { class: "select" }, ...[["accept_edits", "May edit files"], ["auto", "May edit files and run commands"]]
      .map(([k, label]) => { const o = h("option", { value: k }, label); if (k === f.mode) o.selected = true; return o; }));
    mode.addEventListener("change", () => { f.mode = mode.value; });
    const folders = h("div", { class: "jira-folders" }, ...f.folderRows.map((r, n) => h("div", { class: "with-btn" },
      textInput(r.project, (v) => { r.project = v; }, { class: "input mono", placeholder: "OPS or *", style: "max-width:110px", "aria-label": "Project key" }),
      textInput(r.folder, (v) => { r.folder = v; }, { class: "input mono", placeholder: "/path/to/the/project", "aria-label": "Folder" }),
      h("button", { class: "icon-btn", title: "Remove", "aria-label": "Remove", onclick: () => { f.folderRows.splice(n, 1); renderJira(); } }, icon("trash")))),
      h("button", { class: "btn sm ghost", onclick: () => { f.folderRows.push({ project: "", folder: "" }); renderJira(); } }, icon("plus"), "Add a project"));
    return h("div", { class: "db-pad db-form" },
      h("h3", {}, "Connect Jira"),
      section("Sign-in", "Dcode reads and updates Jira as you. The token is stored on this machine only (readable by you alone) and is never shown again.",
        field("Jira address", textInput(f.url || "", set("url"), { placeholder: "https://jira.example.com", spellcheck: "false" })),
        field("Sign in with", auth),
        f.auth === "basic" ? field("User (on Jira Cloud: your email)", textInput(f.user || "", set("user"), { autocomplete: "username" })) : "",
        field(f.auth === "basic" ? "API token" : "Personal access token", textInput("", set("token"), { type: "password", autocomplete: "new-password",
          placeholder: f.token_set ? "•••••••• saved: type a new one to replace it" : "paste the token" })),
        h("div", { class: "grid2" }, setRow("Check the certificate", "Turn off only for an internal Jira whose certificate you trust.", toggle(f.verify !== false, set("verify"))),
          field("CA file (optional)", textInput(f.ca_file || "", set("ca_file"), { class: "input mono", placeholder: "/etc/pki/internal-ca.pem" }))),
        h("div", { class: "with-btn" }, h("button", { class: "btn", onclick: async () => {
          result.className = "help"; result.textContent = "Trying…";
          try {
            const r = await api("POST", "/api/jira/test", payload());
            result.className = r.ok ? "help ok" : "help lock";
            result.textContent = r.ok ? `Signed in as ${r.me.name || r.me.login}. The query finds ${r.matches} open issue(s) now.` : r.error;
          } catch (e) { result.className = "help lock"; result.textContent = e.message; }
        } }, icon("plug"), "Test the connection"), result)),
      section("What triggers Dcode", "An issue that matches this query and appears after you connect is planned into subtasks. Sub-tasks themselves never trigger anything.",
        field("Query (JQL)", textInput(f.jql || "", set("jql"), { class: "input mono", spellcheck: "false" })),
        h("div", { class: "grid2" },
          field("Issue types (empty: all)", textInput(f.types || "", set("types"), { placeholder: "Task, Bug, Story" })),
          field("Check every (seconds)", textInput(f.interval || 120, set("interval"), { type: "number", min: 30 }))),
        setRow("Add the subtasks in Jira", "Off keeps the plan in Dcode only.", toggle(f.subtasks !== false, set("subtasks")))),
      section("Where the code is", "Each Jira project's folder on this machine. * is every other project. Without a folder, Dcode can plan from the issue's text but can't do the work.", folders),
      section("Doing the work", "Only after your go: Start work here, /jira go KEY in the terminal, or a comment from your own Jira account with the go word.",
        h("div", { class: "grid2" }, field("It may…", mode, help("Nobody is there to approve: whatever this doesn't allow is refused and the subtask stops.")),
          field("Go word in a Jira comment (empty: off)", textInput(f.go_word ?? "dcode go", set("go_word")))),
        h("div", { class: "grid2" }, field("Time limit per subtask (minutes)", textInput(Math.round((f.timeout || 3600) / 60), (v) => { f.timeout = Math.max(1, v) * 60; }, { type: "number", min: 1 })),
          field("Done status (optional)", textInput(f.done_status || "", set("done_status"), { placeholder: "the first 'done' status" }))),
        setRow("Close the issue when all subtasks are done", "Off leaves it for your review.", toggle(!!f.close_parent, set("close_parent")))),
      setRow("Watch Jira", "Dcode's background service checks Jira even with no terminal open.", toggle(!!f.enabled, set("enabled"))),
      h("div", { class: "with-btn", style: "margin-top:8px" }, h("span", { class: "grow" }),
        J.data?.settings?.url ? h("button", { class: "btn ghost", onclick: () => { J.form = null; renderJira(); } }, "Cancel") : "",
        h("button", { class: "btn primary", onclick: async () => {
          try { await api("PUT", "/api/jira/settings", payload()); toast("Jira settings saved"); J.form = null; await refreshJira(); renderJira(); }
          catch (e) { toast(e.message, true); }
        } }, "Save")));
  }
  $("#open-jira").addEventListener("click", () => openJira());

  // =====================================================================
  // Boot
  // =====================================================================
  async function boot() {
    try {
      const hub = await api("GET", "/api/hub");
      S.build = hub.build || "";
      S.user = hub.user || "";
      $("#user-name").textContent = S.user || "Local user";
      $("#user-avatar").textContent = (S.user || "D").charAt(0).toUpperCase();
    } catch (_) { /* unauthorized → server shows its own page */ }
    await Promise.all([refreshSessions(), refreshThreads(), refreshArtifactCount(), refreshCron()]);
    window.addEventListener("hashchange", route);
    route();
    setInterval(refreshSessions, 2500);
    setInterval(refreshThreads, 10000);
  }
  boot();
})();
