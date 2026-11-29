/**
 * Frontend invariants that a syntax check cannot catch:
 *  - every DOM id the app scripts look up must exist in index.html (typos fail silently)
 *  - maskKey() must behave identically in the app scripts and _worker.js
 *  - the CSP invariants (no inline <script>, no style="" attribute)
 *
 * These parse the files instead of running a browser, so they stay fast and run
 * on every `npm test`.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (name) => readFileSync(new URL(`../public/${name}`, import.meta.url), "utf8");
const html = read("index.html");
// app.js is split into public/js/*.js plus the app.js entry, and style.css into
// style-*.css sections. Read them in the exact order index.html loads them so
// text assertions and function-slice assertions behave like the single-file era.
const scriptSrcs = [...html.matchAll(/<script\s+src="\/([^"]+)"><\/script>/g)]
  .map((m) => m[1])
  .filter((src) => src !== "boot.js");
const app = scriptSrcs.map(read).join("\n");
const css = [...html.matchAll(/<link\s+rel="stylesheet"\s+href="\/([^"]+)"/g)]
  .map((m) => m[1])
  .map(read)
  .join("\n");
const worker = read("_worker.js");

test("every DOM id referenced by app.js exists in index.html", () => {
  const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
  const refs = [...app.matchAll(/\$\("([^"]+)"\)/g)].map((m) => m[1]);
  const missing = [...new Set(refs)].filter((id) => !ids.has(id));
  assert.deepEqual(missing, [], `app.js references missing ids: ${missing.join(", ")}`);
});

test("maskKey() is identical in app.js and _worker.js", () => {
  const body = (source) => {
    const start = source.indexOf("function maskKey");
    assert.ok(start >= 0, "maskKey not found");
    const end = source.indexOf("\n}", start);
    return source
      .slice(start, end + 2)
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith("//"))
      .join(" ");
  };
  assert.equal(body(app), body(worker));
});

test("the page keeps the CSP invariants", () => {
  assert.ok(!/<script(?![^>]*\bsrc=)/i.test(html), "no inline <script> in index.html");
  assert.ok(!/\sstyle="/i.test(html), 'no style="" attribute in index.html');
  assert.ok(!/\sstyle="/i.test(app), 'app.js must not build style="" attributes');
});

test("every loaded stylesheet uses only /* */ comments", () => {
  // `//` is not a CSS comment. At the top of a stylesheet the browser silently
  // swallows it together with the next rule (or an entire @media block) — no
  // console error, styling just vanishes. This is exactly the bug the 2026-11
  // style.css split shipped with, so guard every loaded stylesheet.
  const sheets = [...html.matchAll(/<link\s+rel="stylesheet"\s+href="\/([^"]+)"/g)].map((m) => m[1]);
  assert.ok(sheets.length > 1, "index.html should load the split stylesheets");
  for (const src of sheets) {
    assert.doesNotMatch(read(src), /(^|\n)\s*\/\//, `${src} must not contain // line comments (invalid CSS)`);
  }
});

test("proxy assets referenced by the page exist in style.css", () => {
  for (const cls of [
    "proxy-toolbar",
    "proxy-toolbar-row",
    "proxy-summary",
    "proxy-key-grid",
    "proxy-key-card",
    "proxy-toast-stack",
    "proxy-toast",
    "proxy-toast-msg",
    "proxy-toast-close",
    "proxy-pagination",
    "proxy-page-btn",
    "proxy-page-box",
    "proxy-page-input",
    "proxy-page-sep",
    "proxy-page-total",
    "keys-toolbar",
    "keys-search",
    "keys-search-wrap",
    "keys-search-count",
    "keys-search-next",
    "keys-highlight",
    "keys-highlight-inner",
    "editor-confirm",
  ]) {
    assert.ok(css.includes(`.${cls}`), `style.css is missing .${cls}`);
  }
});

test("dead keys filter panel is always visible without manual add row or toggle", () => {
  const filterMatch = html.match(/<div\s+id="dk-filter-panel"\s+class="([^"]+)"/);
  assert.ok(filterMatch, "dk-filter-panel markup not found");
  assert.ok(
    !filterMatch[1].split(/\s+/).includes("hidden"),
    "dk-filter-panel must not start hidden",
  );
  for (const removedId of [
    "dk-host",
    "dk-key",
    "dk-expired",
    "dk-add-btn",
    "dk-filter-toggle",
    "dk-filter-count",
    "dk-form-error",
    "dk-f-from",
    "dk-f-reset",
  ]) {
    assert.ok(!html.includes(`id="${removedId}"`), `index.html still has #${removedId}`);
    assert.ok(!app.includes(`"${removedId}"`), `app.js still references #${removedId}`);
  }
  for (const dateId of ["dk-f-to", "logs-f-to"]) {
    const tag = html.match(new RegExp(`<input[^>]*\\bid="${dateId}"[^>]*>`));
    assert.ok(tag, `#${dateId} input not found`);
    assert.match(tag[0], /\btype="text"/, `#${dateId} must be type="text" to hide yyyy/mm/dd`);
    assert.doesNotMatch(tag[0], /\bplaceholder=/, `#${dateId} must not have a placeholder`);
  }
  const dkSection = html.match(/<section id="tab-deadkeys"[\s\S]*?<\/section>/);
  assert.ok(dkSection, "#tab-deadkeys not found");
  const headMatch = dkSection[0].match(/<div class="panel-head">([\s\S]*?)<\/div>\s*<div id="dk-filter-panel"/);
  assert.ok(headMatch, "tab-deadkeys panel-head not found");
  const delBtn = headMatch[1].match(/<button[\s\S]*?id="dk-bulk-del-btn"[\s\S]*?>/);
  assert.ok(delBtn, "dk-bulk-del-btn must live in panel-head of tab-deadkeys");
  assert.match(delBtn[0], /\bbtn-danger-solid\b/, "dk-bulk-del-btn must use btn-danger-solid (red background, white text)");
  assert.doesNotMatch(delBtn[0], /\bbtn-danger\b(?!-solid)/, "dk-bulk-del-btn must not use ghost/tinted btn-danger");

  const filterPanelBlock = dkSection[0].match(/<div id="dk-filter-panel"[^>]*>([\s\S]*?)<\/div>\s*<div id="dk-loading"/);
  assert.ok(filterPanelBlock, "dk-filter-panel inner markup not found");
  const hostIdx = filterPanelBlock[1].indexOf('id="dk-f-host"');
  const codeIdx = filterPanelBlock[1].indexOf('id="dk-f-code"');
  const keyIdx = filterPanelBlock[1].indexOf('id="dk-f-key"');
  const toIdx = filterPanelBlock[1].indexOf('id="dk-f-to"');
  assert.ok(
    hostIdx >= 0 && codeIdx > hostIdx && keyIdx > codeIdx && toIdx > keyIdx,
    "dead-keys filter order must be 供应商 -> 状态码 -> Key 搜寻 -> 时间早于",
  );
  assert.match(filterPanelBlock[1], /<span class="field-label">状态码<\/span>[\s\S]*?id="dk-f-code"/);
  assert.match(filterPanelBlock[1], /<label class="field-label" for="dk-f-to">时间早于<\/label>/);
});

test("proxy toolbar keeps an outer frame with inner spacing", () => {
  const block = css.match(/\.proxy-toolbar\s*\{([^}]+)\}/);
  assert.ok(block, ".proxy-toolbar rule not found");
  assert.match(block[1], /\bborder\s*:/, ".proxy-toolbar needs a border");
  assert.match(block[1], /\bpadding\s*:/, ".proxy-toolbar needs inner padding");
  assert.ok(css.includes(".proxy-key-card-btns"), "style.css is missing .proxy-key-card-btns");
  assert.ok(css.includes(".proxy-key-state-tag"), "style.css is missing .proxy-key-state-tag");
  assert.ok(css.includes(".proxy-summary-group"), "style.css is missing .proxy-summary-group");
  assert.ok(css.includes(".proxy-summary-num"), "style.css is missing .proxy-summary-num");
  const numRule = css.match(/\.proxy-summary-num\s*\{([^}]+)\}/);
  assert.ok(numRule, ".proxy-summary-num rule not found");
  assert.doesNotMatch(numRule[1], /\bmin-width\s*:/, ".proxy-summary-num must grow naturally rightwards without fixed min-width");
  assert.doesNotMatch(numRule[1], /\btext-align\s*:\s*right/, ".proxy-summary-num must not right-pad single digits");
});

test("shared button borders, select height, and mobile compact button rules stay aligned", () => {
  assert.match(css, /\.btn\s*\{[^}]*border:\s*1px solid transparent/s);
  assert.match(css, /\.input-text,\s*\.input-select\s*\{[^}]*height:\s*var\(--control-h\)/s);
  const mobileBlock = css.slice(css.indexOf("@media (max-width: 640px)"));
  assert.match(mobileBlock, /\.btn-xs\s*\{/);
  assert.match(mobileBlock, /\.btn-icon\s*\{/);
  for (const dead of [
    ".copy-textarea--horizontal",
    ".inv-models-details",
    ".config-form",
    ".config-cols",
    ".field--inline",
    ".modal-footer--editor",
  ]) {
    assert.ok(!css.includes(dead), `dead CSS rule ${dead} should stay removed`);
  }
});

test("async tab loaders guard stale requests and proxy batch keeps key order", () => {
  assert.match(app, /reqSeq\s*:\s*\{/);
  assert.match(app, /loadProxyState\(\{\s*preserveOrder:\s*true\s*\}\)/);
  assert.doesNotMatch(app, /preserveResults/);
  assert.match(app, /clearProxyNotice\(\{\s*keepGlobal:\s*true\s*\}\)/);
});

test("dead keys provider labels, responsive key masking, and flat desktop select rules stay intact", () => {
  assert.ok(!html.includes("供应商域名"), "index.html should use 供应商 instead of 供应商域名");
  assert.ok(!html.includes("域名供应商"), "index.html should use 供应商 instead of 域名供应商");
  assert.ok(!app.includes("域名供应商"), "app.js should use 供应商 instead of 域名供应商");
  assert.ok(!app.includes("全部域名"), "app.js should use 全部供应商 instead of 全部域名");

  assert.match(app, /function maskKeyMobile\(/);
  assert.match(app, /function dkProviderLabel\([\s\S]*?providerDisplayName\(/);
  assert.match(app, /dk-key-desktop/);
  assert.match(app, /dk-key-mobile/);
  assert.ok(css.includes(".custom-select-trigger"), "style.css is missing .custom-select-trigger");
  assert.ok(css.includes(".custom-select-menu"), "style.css is missing .custom-select-menu");
  const mobileBlock = css.slice(css.indexOf("@media (max-width: 640px)"));
  assert.match(mobileBlock, /\.dk-key-desktop\s*\{\s*display:\s*none/s);
  assert.match(mobileBlock, /\.dk-key-mobile\s*\{\s*display:\s*inline/s);
});

test("the design-comparison preview pages stay removed", () => {
  // The /select-preview and /summary-preview pages were design-phase helpers
  // deleted in 2026-11; as static assets they must never come back silently.
  for (const name of [
    "select-preview.html",
    "select-preview.css",
    "select-preview.js",
    "summary-preview.html",
    "summary-preview.css",
    "summary-preview.js",
  ]) {
    let exists = true;
    try {
      read(name);
    } catch {
      exists = false;
    }
    assert.ok(!exists, `public/${name} should stay deleted`);
  }
});

test("the 404 page stays CSP-clean and links home", () => {
  // With public/404.html present, Cloudflare Pages answers every unknown
  // static path with a real 404 instead of the SPA fallback to index.html.
  // The page is served through the same CSP as the app, so it must keep the
  // same invariants: no inline script, no inline <style>, no style="".
  const page = read("404.html");
  assert.ok(!/<script(?![^>]*\bsrc=)/i.test(page), "404.html must not have inline <script>");
  assert.ok(!/<style[\s>]/i.test(page), "404.html must not have inline <style> (CSP style-src 'self')");
  assert.ok(!/\sstyle="/i.test(page), '404.html must not have style="" attributes');
  assert.match(page, /<a\s[^>]*href="\/"[^>]*>/, "404.html must link back to the app");
});

test("proxy toolbar places recover-all button next to test-disabled and scopes by fp", () => {
  const groupMatch = html.match(/<div\s+class="proxy-action-group">([\s\S]*?)<\/div>/);
  assert.ok(groupMatch, "proxy-action-group not found");
  const testDisabledIdx = groupMatch[1].indexOf('id="proxy-test-disabled"');
  const recoverAllIdx = groupMatch[1].indexOf('id="proxy-recover-all"');
  assert.ok(
    testDisabledIdx >= 0 && recoverAllIdx > testDisabledIdx,
    "proxy-recover-all must sit right after proxy-test-disabled",
  );
  assert.match(app, /async function recoverAllProxyKeys\(/);
  assert.match(app, /body:\s*\{\s*fp:\s*currentProvider\.fp,\s*all:\s*true\s*\}/);
});

test("Batch 1 simplifications remove dead-key editor, gateway_provider, and _uiKey", () => {
  for (const id of ["ed-gateway-provider", "dkedit-overlay", "dkedit-save-btn", "dke-host"]) {
    assert.ok(!html.includes(`id="${id}"`), `index.html still has #${id}`);
  }
  for (const token of ["_uiKey", "assignProxyUiKeys", "openDkEdit", "saveDkEdit", "providerHosts("]) {
    assert.ok(!app.includes(token), `app.js still contains ${token}`);
  }
  for (const cls of [".dk-edit-col", ".input-errcode", ".dk-actions"]) {
    assert.ok(!css.includes(cls), `style.css still contains ${cls}`);
  }
  assert.ok(!worker.includes("handlePutDeadKey"), "_worker.js still has handlePutDeadKey");
  assert.ok(!worker.includes("collectConfiguredKeysForHost"), "_worker.js still has collectConfiguredKeysForHost");
  assert.match(app, /已存在相同的 \$\{pType\} 与 API Base 服务商/);
});

test("Direct proxy removes AI Gateway fields while keeping proxy settings in settings modal", () => {
  for (const id of [
    "set-proxy-password",
    "set-proxy-fail-threshold",
    "set-proxy-max-retries",
    "set-proxy-timeout-ms",
  ]) {
    assert.ok(html.includes(`id="${id}"`), `index.html missing #${id}`);
  }
  for (const removedId of [
    "set-gateway-logs-url",
    "set-gateway-token",
    "set-gateway-token-toggle",
    "set-gateway-token-copy",
    "proxy-logs",
  ]) {
    assert.ok(!html.includes(`id="${removedId}"`), `index.html must not keep #${removedId}`);
    assert.ok(!app.includes(removedId), `app.js must not reference #${removedId}`);
  }
  assert.ok(css.includes(".settings-grid-3"), "style.css missing .settings-grid-3");
  assert.doesNotMatch(worker, /env\.(?:AI_GATEWAY_|PROXY_)/, "_worker.js must not read env gateway/proxy vars");
  assert.ok(!worker.includes("metadataKeyTag"), "_worker.js still has metadataKeyTag");
  assert.ok(!worker.includes("parseGatewayLogsUrl"), "_worker.js must not keep parseGatewayLogsUrl");
  assert.ok(!worker.includes("cf-aig-metadata"), "_worker.js must not send cf-aig-metadata");
  assert.ok(!app.includes("GATEWAY_LOGS_URL_RE"), "app.js must not keep GATEWAY_LOGS_URL_RE");
});

test("Batch 3 removes refresh buttons, checkpoint bars, avg TTFT, and unifies copy icon buttons", () => {
  for (const id of ["refresh-results-btn", "dk-refresh-btn", "proxy-refresh-btn"]) {
    assert.ok(!html.includes(`id="${id}"`), `index.html still has #${id}`);
    assert.ok(!app.includes(id), `app.js still references ${id}`);
  }
  const resultsMatch = html.match(/<section id="tab-results"[\s\S]*?<\/section>/);
  assert.ok(resultsMatch, "#tab-results section not found");
  assert.ok(resultsMatch[0].includes('id="run-now-btn"'), "run-now-btn must live inside #tab-results");
  assert.ok(resultsMatch[0].includes('id="results-running-badge"'), "results-running-badge missing from #tab-results");
  assert.ok(html.includes('id="proxy-url-copy"'), "index.html missing #proxy-url-copy");
  assert.ok(css.includes(".proxy-url-wrap"), "style.css missing .proxy-url-wrap");
  assert.ok(css.includes(".results-title-row"), "style.css missing .results-title-row");
  for (const deadToken of ["hasUsableCheckpoint", "renderCheckpointBar", "copyProxyUrl", "avg TTFT", "一键复制"]) {
    assert.ok(!app.includes(deadToken), `app.js still contains ${deadToken}`);
  }
  assert.ok(!css.includes(".checkpoint-bar"), "style.css still contains .checkpoint-bar");
});

test("review fixes keep confirm labels fp-aware, URLs http(s)-guarded, and remove dead code", () => {
  const py = readFileSync(new URL("../async_test_keys.py", import.meta.url), "utf8");
  assert.match(
    app,
    /dkConfirmList\.innerHTML[\s\S]*dkProviderLabel\(r\)/,
    "openDkConfirm must pass full dead-key record `r` to dkProviderLabel",
  );
  assert.doesNotMatch(app, /dkProviderLabel\(r\.provider_host\)/);
  assert.ok(!app.includes("beside 重新读取"), "app.js still has stale refresh comment");
  assert.ok(!worker.includes("does not write the ledger"), "_worker.js still has stale P9 comment");
  assert.match(app, /const HTTP_URL_RE\s*=\s*\/\^https\?:\\\/\\\/\\S\+\/i/);
  assert.match(app, /HTTP_URL_RE\.test\(url\)/, "applySettingsToUI must validate github_url scheme");
  assert.ok(!py.includes("compute_fingerprint"), "async_test_keys.py still has unused compute_fingerprint");
  assert.ok(!py.includes("import hashlib"), "async_test_keys.py still has unused hashlib import");
});

test("editor modal marks required fields, places error left of save button, and portals info tooltip above select menu", () => {
  const editorSection = html.match(/<div id="editor-overlay"[\s\S]*?<\/section>\s*<\/div>/);
  assert.ok(editorSection, "#editor-overlay markup not found");
  const editorMarkup = editorSection[0];

  const reqMatches = [...editorMarkup.matchAll(/<span class="field-label-title"[^>]*>([\s\S]*?)<span[^>]*class="field-required"[^>]*>\*<\/span\s*>/g)];
  const reqTitles = reqMatches.map((m) => m[1].trim());
  assert.deepEqual(reqTitles, ["接口格式", "API Base URL", "测试路径", "API Keys", "模型"]);
  assert.match(editorMarkup, /额外请求体/);
  assert.match(editorMarkup, /请求头/);
  assert.match(editorMarkup, /最大并发/);
  assert.match(html, /代理转发密钥/);
  assert.doesNotMatch(html, /代理转发密码/);

  const footerMatch = editorMarkup.match(/<div class="modal-footer modal-footer-stack">([\s\S]*?)<\/div>\s*<\/section>/);
  assert.ok(footerMatch, "editor modal-footer stack not found");
  const confirmIdx = footerMatch[1].indexOf('id="editor-confirm"');
  const rowIdx = footerMatch[1].indexOf('class="modal-footer-row"');
  const errIdx = footerMatch[1].indexOf('id="editor-error"');
  const saveIdx = footerMatch[1].indexOf('id="editor-save-btn"');
  assert.ok(confirmIdx >= 0 && rowIdx > confirmIdx, "editor-confirm must sit above modal-footer-row");
  assert.ok(errIdx >= 0 && saveIdx > errIdx, "editor-error must sit left of editor-save-btn inside modal-footer");
  assert.match(footerMatch[1], /\bmodal-footer-error\b/, "editor-error must carry modal-footer-error class");
  for (const removedId of ["editor-confirm-msg", "editor-confirm-ok", "editor-confirm-cancel"]) {
    assert.ok(!html.includes(`id="${removedId}"`), `index.html must not keep #${removedId}`);
  }
  assert.match(app, /dom\.editorError\.textContent = `即将删除 \$\{removed\.length\} 支密钥；确认后才会储存。`/);
  assert.match(app, /dom\.editorSave\.classList\.add\("btn-danger-solid"\)/);
  assert.match(app, /dom\.editorSave\.classList\.remove\("btn-danger-solid"\)/);

  const btnFont = css.match(/(?:^|\r?\n)\.btn\s*\{[^}]*font-size:\s*([^;]+);/);
  const errFont = css.match(/\.modal-footer-error\s*\{[^}]*font-size:\s*([^;]+);/s);
  assert.ok(btnFont && errFont, ".btn and .modal-footer-error font-size rules must exist");
  assert.equal(errFont[1].trim(), btnFont[1].trim(), "modal-footer-error font-size must match .btn");

  const menuZ = css.match(/\.custom-select-menu\s*\{[^}]*z-index:\s*(\d+)/s);
  const portalZ = css.match(/\.info-tooltip--portal\s*\{[^}]*z-index:\s*(\d+)/s);
  assert.ok(menuZ && portalZ, ".custom-select-menu and .info-tooltip--portal z-index rules must exist");
  assert.ok(Number(portalZ[1]) > Number(menuZ[1]), ".info-tooltip--portal z-index must sit above .custom-select-menu");

  assert.match(css, /\.modal-footer\s*\{[^}]*flex-shrink:\s*0;/s);
  assert.match(css, /\.editor-confirm-list\s*\{[^}]*max-height:\s*8rem;/s);

  assert.match(app, /function initInfoTooltips\(/);
  assert.match(app, /initInfoTooltips\(\);/);
  assert.match(app, /document\.body\.appendChild\(tip\)/);
  assert.match(app, /e\.target\.closest\("\.custom-select, \.info-icon"\)/);
});

test("editor and settings modals replace inline hint text with info tooltips and support multiline models", () => {
  const editorMatch = html.match(/<div id="editor-overlay"[\s\S]*?<!-- App settings modal -->/);
  const settingsMatch = html.match(/<div id="settings-overlay"[\s\S]*?<!-- Sample modal -->/);
  assert.ok(editorMatch && settingsMatch, "editor and settings modals must exist");

  assert.doesNotMatch(editorMatch[0], /<small\s+class="muted"/, "editor modal must not have inline <small class=\"muted\"> hints");
  assert.doesNotMatch(settingsMatch[0], /<small\s+class="muted"/, "settings modal must not have inline <small class=\"muted\"> hints");

  const editorTips = [...editorMatch[0].matchAll(/class="info-tooltip"/g)];
  const settingsTips = [...settingsMatch[0].matchAll(/class="info-tooltip"/g)];
  assert.equal(editorTips.length, 7, "editor modal should have 7 info tooltips");
  assert.equal(settingsTips.length, 1, "settings modal should have 1 info tooltip (proxy password)");
  assert.match(editorMatch[0], /id="ed-extra-body-status"/, "Extra Body live JSON status must stay intact");

  assert.match(app, /function normalizeModels[\s\S]*?\.split\(\/\[,\\r\\n\]\+\/\)/);
  assert.match(app, /function splitModels[\s\S]*?\.split\(\/\[,\\r\\n\]\+\/\)/);
  assert.match(app, /modelCount = splitModels\(p\.models\)\.length/);
  assert.match(app, /positionInfoTooltip[\s\S]*?icon\.closest\("\.modal-body"\)/);
  assert.match(app, /dom\.edModels\.addEventListener\("blur"/);
  assert.match(app, /dom\.edKeys\.addEventListener\("blur"/);
  const saveBody = app.slice(app.indexOf("async function saveEditor()"), app.indexOf("async function deleteProvider("));
  assert.doesNotMatch(saveBody, /dom\.edModels\.value\s*=/, "saveEditor should only validate, not rewrite edModels display");
  assert.doesNotMatch(saveBody, /dom\.edKeys\.value\s*=/, "saveEditor should only validate, not rewrite edKeys display");
});

test("dead keys host menu uses Name - Format, date filters stay empty, proxy summary uses segmented readout + count tooltips, and results copy buttons sit on titles", () => {
  const fillHostFn = app.slice(app.indexOf("function fillHostSelect"), app.indexOf("function fillCodeSelect"));
  assert.match(fillHostFn, /providerFormatLabel\(e\.provider,\s*e\.host\)/);
  assert.doesNotMatch(fillHostFn, /e\.multiOnHost/);

  assert.doesNotMatch(app, /todayFilterDate/);
  const summaryCss = css.match(/\.proxy-summary\s*\{([^}]+)\}/);
  assert.ok(summaryCss, ".proxy-summary rule not found");
  assert.match(summaryCss[1], /\bgap:\s*0\.75rem;/);
  const summaryLabelCss = css.match(/\.proxy-toolbar-label,\s*\.proxy-summary-label,\s*\.proxy-model-label\s*\{([^}]+)\}/);
  assert.ok(summaryLabelCss, "shared toolbar label rule not found");
  assert.match(summaryLabelCss[1], /\bcolor:\s*var\(--text-muted\);/);
  assert.match(summaryLabelCss[1], /\bfont-size:\s*var\(--text-sm\);/);
  assert.match(summaryLabelCss[1], /\bfont-weight:\s*600;/);

  // The two toolbar rows must read as parallel columns: the 测试模型 heading
  // is 33.6px wider than the 供应商 label (extra glyph + info icon), so the
  // provider select compensates at 15rem + 2.1rem = 17.1rem and both rows'
  // groups end on the same x — 转发地址 and 密钥状态 line up vertically with
  // no blank gap after the 供应商 label.
  const providerColCss = css.match(/\.proxy-provider-col\s*\{([^}]+)\}/);
  assert.ok(providerColCss, ".proxy-provider-col rule not found");
  assert.match(providerColCss[1], /\bflex:\s*0 0 17\.1rem;/,
    "provider select must be the model select's 15rem + 2.1rem label compensation");
  assert.doesNotMatch(css, /\.proxy-provider-group > \.proxy-toolbar-label\s*\{/,
    "the 供应商 label must keep its natural width (no blank label box)");

  const rowProvider = html.match(/<div class="proxy-toolbar-row proxy-toolbar-row--provider">([\s\S]*?)<\/div>\s*<div class="proxy-toolbar-row proxy-toolbar-row--model">/);
  assert.ok(rowProvider, "proxy-toolbar-row--provider not found");
  assert.match(rowProvider[1], /class="proxy-toolbar-label"[^>]*for="proxy-provider">供应商<\/label>[\s\S]*?id="proxy-provider"/);
  assert.match(rowProvider[1], /class="proxy-toolbar-label">转发地址<\/span>[\s\S]*?id="proxy-url"/);

  for (const dead of ["proxy-save-model", "saveProxyTestModel", "proxySaveModel"]) {
    assert.ok(!html.includes(dead), `index.html must not keep ${dead}`);
    assert.ok(!app.includes(dead), `app.js must not keep ${dead}`);
    assert.ok(!css.includes(dead), `style.css must not keep ${dead}`);
  }
  const proxyHeadDesc = html.match(/<section id="tab-proxy"[\s\S]*?<p class="muted">([\s\S]*?)<\/p>/);
  assert.ok(proxyHeadDesc, "#tab-proxy subtitle not found");
  assert.equal(proxyHeadDesc[1].trim(), "密钥自动轮用，连续失败达门槛后禁用。");
  assert.doesNotMatch(proxyHeadDesc[1], /<br/);

  const modelHeading = html.match(/<span class="proxy-model-heading">([\s\S]*?)<\/span>\s*<select id="proxy-test-model"/);
  assert.ok(modelHeading, ".proxy-model-heading next to #proxy-test-model not found");
  assert.match(modelHeading[1], /class="info-icon"[\s\S]*<span class="info-tooltip">点击测试按钮后才储存测试模型<\/span>/);
  const rowModel = html.match(/<div class="proxy-toolbar-row proxy-toolbar-row--model">([\s\S]*?)<\/div>\s*<\/div>\s*<div id="proxy-key-grid"/);
  assert.ok(rowModel, "proxy-toolbar-row--model not found");
  const modelGroupIdx = rowModel[1].indexOf('class="proxy-model-group"');
  const summaryIdx = rowModel[1].indexOf('id="proxy-summary"');
  const actionGroupIdx = rowModel[1].indexOf('class="proxy-action-group"');
  assert.ok(modelGroupIdx >= 0 && summaryIdx > modelGroupIdx && actionGroupIdx > summaryIdx,
    "row 2 order must be 测试模型 -> 密钥状态 -> action buttons");
  const desktopModelCss = css.slice(0, css.indexOf("/* ── RWD"));
  assert.match(desktopModelCss, /\.proxy-action-group\s*\{\s*margin-left:\s*auto;\s*\}/);
  assert.doesNotMatch(desktopModelCss, /\.proxy-model-group\s*\{[^}]*margin-left:\s*auto/s);
  const mobileCss = css.slice(css.indexOf("/* ── RWD"));
  assert.match(mobileCss, /\.topbar-actions\s*\{[^}]*\bmargin-top:\s*auto;/s);
  assert.match(mobileCss, /\.proxy-url-group,[\s\S]*?flex:\s*none;[^}]*flex-direction:\s*column;/s);
  assert.match(app, /deferWrite \? \{ defer_write: true \} : \{\}/);

  const recoverFn = app.slice(app.indexOf("async function recoverProxyKey("), app.indexOf("async function recoverAllProxyKeys("));
  assert.doesNotMatch(recoverFn, /confirm\(/, "single-key recoverProxyKey must recover directly without confirm");
  assert.match(app, /providersEqual\(existingProviders\[index\],\s*entry\)/);
  assert.match(app, /settingsPatchUnchanged\(state\.settings,\s*patch\)/);
  const summaryGroupCss = css.match(/\.proxy-summary-group\s*\{([^}]+)\}/);
  assert.ok(summaryGroupCss, ".proxy-summary-group rule not found");
  assert.match(summaryGroupCss[1], /\bgap:\s*0\.75rem;/);
  assert.doesNotMatch(summaryGroupCss[1], /\bbackground\s*:/);
  assert.doesNotMatch(summaryGroupCss[1], /\bborder\s*:/);
  assert.match(css, /\.proxy-summary-cell\s*\{[^}]*\bheight:\s*var\(--control-h\);/s);
  assert.match(css, /\.proxy-summary-cell\s*\{[^}]*\bjustify-content:\s*center;/s);
  assert.match(css, /\.proxy-summary-cell\s*\{[^}]*\bwidth:\s*calc\(3ch \+ 1\.5rem \+ 2px\);/s);
  assert.match(css, /\.proxy-summary-cell\s*\{[^}]*\btext-align:\s*center;/s);
  assert.doesNotMatch(css, /\.proxy-summary-cell\s*\{[^}]*\bmin-width\s*:/s);
  assert.match(css, /\.proxy-summary-ok\s*\{[^}]*background:\s*rgba\(34,\s*197,\s*94,\s*0\.15\);[^}]*border:\s*1px solid rgba\(34,\s*197,\s*94,\s*0\.3\);/s);
  assert.match(css, /\.proxy-summary-fail\s*\{[^}]*background:\s*rgba\(239,\s*68,\s*68,\s*0\.15\);[^}]*border:\s*1px solid rgba\(239,\s*68,\s*68,\s*0\.3\);/s);
  assert.doesNotMatch(app, /9999\+/);
  assert.match(app, /MAX_PROVIDER_KEYS\s*=\s*999/);
  assert.doesNotMatch(app, /proxy-test-result|proxyLastResults|renderProxyTestResult/);
  assert.match(app, /MAX_PROXY_TOASTS\s*=\s*3/);
  assert.match(app, /PROXY_TOAST_OK_MS\s*=\s*5000/);
  assert.match(app, /PROXY_TOAST_FAIL_MS\s*=\s*20000/);
  assert.match(css, /\.proxy-toast-msg\s*\{[^}]*-webkit-line-clamp:\s*2;/s);
  assert.match(app, /data-proxy-disable=/);
  const proxyActionsSrc = read("js/proxy-actions.js");
  assert.doesNotMatch(proxyActionsSrc, /setProxyNotice\s*\(/);
  assert.match(proxyActionsSrc, /正在测试密钥/);
  assert.match(proxyActionsSrc, /正在测试有效密钥/);
  assert.match(proxyActionsSrc, /正在测试无效密钥/);
  assert.match(proxyActionsSrc, /PROXY_TEST_TIMEOUT_MS\s*=\s*20000/);
  assert.match(proxyActionsSrc, /请求超时（20 秒）/);
  assert.match(proxyActionsSrc, /pending:\s*true/);
  assert.match(proxyActionsSrc, /测试完成，\$\{ok\} 个成功，\$\{fail\} 个失败。/);
  assert.doesNotMatch(proxyActionsSrc, /`HTTP \$\{status\}/);
  const recoverAllFn = proxyActionsSrc.slice(proxyActionsSrc.indexOf("async function recoverAllProxyKeys("));
  assert.match(recoverAllFn, /confirm\(/, "recoverAllProxyKeys must ask confirm before bulk recovery");
  const disableFn = proxyActionsSrc.slice(
    proxyActionsSrc.indexOf("async function disableProxyKey("),
    proxyActionsSrc.indexOf("async function recoverProxyKey("),
  );
  assert.match(disableFn, /confirm\(/, "disableProxyKey must ask confirm before writing");

  const urlCopyBtn = html.match(/<button[^>]*id="proxy-url-copy"[^>]*>/);
  assert.ok(urlCopyBtn, "#proxy-url-copy button not found");
  assert.match(urlCopyBtn[0], /\bproxy-url-copy\b/);
  assert.doesNotMatch(urlCopyBtn[0], /\bbtn-xs\b/);
  assert.match(css, /\.btn\.proxy-url-copy\s*\{[^}]*width:\s*var\(--control-h\);[^}]*height:\s*var\(--control-h\);/s);
  assert.match(css, /\.btn\.proxy-url-copy svg\s*\{[^}]*width:\s*1\.15rem;[^}]*height:\s*1\.15rem;/s);

  const summaryFn = app.slice(app.indexOf("function renderProxyToolbar("), app.indexOf("function updateProxyCardButtonsDisabled("));
  assert.match(summaryFn, /"密钥状态"/);
  assert.match(summaryFn, /makeCount\("proxy-summary-ok",\s*available,\s*"有效数量"\)/);
  assert.match(summaryFn, /makeCount\("proxy-summary-fail",\s*disabled,\s*"无效数量"\)/);

  const resultBodyFn = app.slice(app.indexOf("function renderResultBody("), app.indexOf("function renderPerfTable("));
  assert.doesNotMatch(resultBodyFn, /section-badges|section-count-ok|section-count-fail/);
  assert.match(resultBodyFn, /<div class="section-title">API Keys<\/div>/);
  assert.match(resultBodyFn, /<div class="section-title">模型<\/div>/);
  assert.match(resultBodyFn, /模型性能/);
  assert.doesNotMatch(resultBodyFn, /copy-block/);
  assert.doesNotMatch(resultBodyFn, /lined-editor/);

  const keyGroupsFn = app.slice(app.indexOf("function renderApiKeyGroups("), app.indexOf("function openErrorDetail("));
  assert.match(keyGroupsFn, /copyTitle:\s*"复制 KEY"/);
  assert.doesNotMatch(keyGroupsFn, /复制本组全部 KEY/);
});

test("editor deduplicates keys/models keeping first occurrence, results CTA updated, KV hides proxy UI, and settings fields reordered with secret controls", () => {

  // 1. Key/Model deduplication preserving first occurrence
  const sliceFn = (startMarker, endMarker) =>
    app.slice(app.indexOf(startMarker), app.indexOf(endMarker));
  const normBlock = sliceFn(
    "function splitUniqueDelimited(",
    "/** Newline list helper",
  );
  const { normalizeKeys, normalizeModels } = new Function(
    `${normBlock}\nreturn { normalizeKeys, normalizeModels };`,
  )();
  assert.equal(normalizeKeys("k1\n k2 \n\nk1\nk3\nk2"), "k1\nk2\nk3");
  assert.equal(normalizeModels("gpt-4o, m2\ngpt-4o\r\nm3, m2"), "gpt-4o\nm2\nm3");

  // 2. Results header CTA text
  assert.match(html, /id="run-now-btn"[^>]*>立即执行 \/ 查看记录<span class="btn-ext"/);

  // 3. KV mode hides proxy & logs tabs, panels, and settings block + skips proxy fields on save
  assert.ok(html.includes('id="settings-proxy-fields"'), "index.html missing #settings-proxy-fields");
  assert.match(css, /\.settings-proxy-fields\s*\{[^}]*flex-direction:\s*column;[^}]*gap:\s*1\.25rem;/s);
  assert.match(app, /function isKvStorageMode\(\)/);
  assert.match(app, /if \(\(name === "proxy" \|\| name === "logs"\) && isKvStorageMode\(\)\)/);
  assert.match(app, /dom\.proxyTabBtn\.classList\.toggle\("hidden",\s*kvMode\)/);
  assert.match(app, /dom\.logsTabBtn\.classList\.toggle\("hidden",\s*kvMode\)/);
  assert.match(app, /dom\.settingsProxyFields\.classList\.toggle\("hidden",\s*kvMode\)/);
  assert.match(app, /if \(isKvStorageMode\(\)\) \{\s*dom\.proxyLoading\.classList\.add\("hidden"\);\s*return false;/s);

  // 4 & 5. Settings field order (Discord before GitHub, Proxy Password before grid-3) + secret eye/copy controls
  const settingsBody = html.match(/<div id="settings-overlay"[\s\S]*?<div class="modal-body">([\s\S]*?)<\/div>\s*<div class="modal-footer">/);
  assert.ok(settingsBody, "#settings-overlay .modal-body not found");
  const body = settingsBody[1];
  const discordIdx = body.indexOf('id="set-discord-url"');
  const githubIdx = body.indexOf('id="set-github-url"');
  const proxyWrapIdx = body.indexOf('id="settings-proxy-fields"');
  const passIdx = body.indexOf('id="set-proxy-password"');
  const gridIdx = body.indexOf('class="settings-grid-3"');
  assert.ok(discordIdx >= 0 && githubIdx > discordIdx, "Discord Webhook URL must sit before GitHub Actions URL");
  assert.ok(proxyWrapIdx > githubIdx, "#settings-proxy-fields must sit after GitHub Actions URL");
  assert.ok(passIdx > proxyWrapIdx && gridIdx > passIdx,
    "Proxy settings order inside #settings-proxy-fields must be Proxy Password -> grid-3");
  assert.match(app, /icon\.closest\("\.proxy-toolbar"\)/);
  assert.match(app, /PROXY_PAGE_SIZE\s*=\s*9/);
  assert.match(css, /\.proxy-page-btn\s*\{[^}]*width:\s*var\(--control-h\);[^}]*height:\s*var\(--control-h\);[^}]*justify-content:\s*center;/s);
  assert.match(css, /\.proxy-page-input\s*\{[^}]*width:\s*3ch;[^}]*text-align:\s*right;/s);
  assert.match(css, /\.proxy-page-total\s*\{[^}]*width:\s*3ch;[^}]*text-align:\s*left;/s);

  for (const secretId of ["set-proxy-password"]) {
    assert.ok(body.includes(`id="${secretId}-toggle"`), `missing #${secretId}-toggle`);
    assert.ok(body.includes(`id="${secretId}-copy"`), `missing #${secretId}-copy`);
    const copyTag = body.match(new RegExp(`<button[^>]*id="${secretId}-copy"[^>]*>`));
    assert.ok(copyTag && /\bproxy-url-copy\b/.test(copyTag[0]), `#${secretId}-copy must share .proxy-url-copy square geometry`);
  }
  assert.match(app, /const EYE_ICON_SVG\s*=/);
  assert.match(app, /const EYE_OFF_ICON_SVG\s*=[\s\S]*?<line x1="1" y1="1" x2="23" y2="23"><\/line>/);
  assert.match(css, /\.input-secret::-ms-reveal/);
  assert.match(css, /\.input-secret-toggle\s*\{/);
  assert.match(app, /openModal\(dom\.settingsOverlay,\s*dom\.setDiscordUrl\)/);
});

test("proxy hides providers without alias, runs batch probes in parallel with single test-commit, and styles select scrollbar", () => {
  const html = read("index.html");
  const css = read("style-forms.css");
  const baseCss = read("style.css");
  const proxyJs = read("js/proxy.js");

  assert.match(proxyJs, /function proxyProviders\(\)/);
  assert.match(proxyJs, /String\(p\.alias \|\| ""\)\.trim\(\)/);
  assert.doesNotMatch(proxyJs, /尚未设定转发别名|填写转发别名（alias）/);
  assert.match(proxyJs, /dom\.proxyTestModel\.disabled\s*=\s*!enabled;\s*renderProxyModelSelect\(p,\s*keepModelChoice\);/);
  assert.match(proxyJs, /const da = a\.k\.disabled \? 1 : 0;[\s\S]*return da - db \|\| a\.idx - b\.idx;/);
  assert.match(proxyJs, /preserveOrder &&[\s\S]*state\.proxyCardOrder/);
  assert.doesNotMatch(proxyJs, /此服务商已停用，请先在「来源管理」启用/);
  assert.doesNotMatch(proxyJs, /来源管理未填 Models|请先在「来源管理」填写 Models/);

  const proxyActionsJs = read("js/proxy-actions.js");
  assert.doesNotMatch(proxyActionsJs, /await runOne\(keys\[0\]\)/, "batch test must not block on solo first key");
  assert.match(proxyActionsJs, /persistTestModelParallel\(/);
  assert.match(proxyActionsJs, /\/api\/proxy\/test-commit/);
  assert.match(proxyActionsJs, /loadProxyState\(\{ preserveOrder: true \}\)/);
  assert.match(read("js/auth.js"), /state\.proxySelected\s*=\s*null;[\s\S]*state\.proxyCardOrder\s*=\s*null;/);
  assert.match(read("app.js"), /if \(activeTab !== "config"\)\s*\{\s*switchTab\(activeTab\);\s*\}/);
  assert.match(proxyActionsJs, /beforeProvider\.test_model\s*=\s*result\.model;[\s\S]*renderProxyToolbar\(\);/);
  assert.doesNotMatch(proxyActionsJs, /请先在「来源管理」填写 Models/);
  assert.match(html, /<option value="google">google<\/option>/);
  assert.match(html, /id="ed-test-path" class="input-text"/);
  assert.match(read("js/providers.js"), /syncEditorTestPathVisibility/);
  assert.match(proxyJs, /data-proxy-test="\$\{escAttr\(id\)\}"[^>]*\$\{cardTestTitleAttr\}/);
  assert.match(proxyJs, /data-proxy-disable="\$\{escAttr\(id\)\}"[^>]*\$\{cardManageTitleAttr\}/);
  assert.match(proxyJs, /data-proxy-recover="\$\{escAttr\(id\)\}"[^>]*\$\{cardManageTitleAttr\}/);

  assert.match(css, /\.input-text,\s*\.input-select\s*\{[^}]*height:\s*var\(--control-h\);[^}]*padding:\s*0 0\.9rem;/);
  assert.match(css, /\.input-mono,\s*\.custom-header-row \.input-text\s*\{[^}]*font-family:\s*var\(--mono\);/);
  assert.match(baseCss, /\*::after\s*\{[^}]*scrollbar-width:\s*thin;/s);
  assert.match(baseCss, /\*::-webkit-scrollbar\s*\{/);

  const dkJs = read("js/dead-keys.js");
  assert.doesNotMatch(dkJs, /全部供应商|全部 Code/);
  assert.doesNotMatch(html, /模糊匹配|搜索密钥，标橘色/);
  assert.doesNotMatch(read("js/providers.js"), /placeholder\s*=\s*"值"/);
  assert.match(read("style-modals.css"), /code\s*\{[^}]*font-size:\s*1em;/);
});

test("5th navbar tab 请求记录, live per-second proxyTimeLabel, stateSeq polling, api_base URL guard, and mock.json fp alignment", () => {
  // 5th tab & log detail modal markup + CSS
  assert.match(html, /<button class="tab-btn" data-tab="logs" type="button">\s*请求记录\s*<\/button>/);
  assert.match(html, /自动记录经由代理转发的请求详情与串流重组结果（每页 20 笔，最多保留 99 页）。/);
  for (const id of [
    "tab-logs",
    "logs-filter-panel",
    "logs-f-alias",
    "logs-f-status",
    "logs-f-key",
    "logs-f-model",
    "logs-f-to",
    "logs-pagination",
    "logdetail-overlay",
    "logdetail-close-btn",
    "logdetail-content",
  ]) {
    assert.ok(html.includes(`id="${id}"`), `index.html missing #${id}`);
  }
  for (const removedId of [
    "logs-refresh-btn",
    "logs-clear-btn",
    "logs-f-reset",
    "logdetail-subtitle",
  ]) {
    assert.ok(!html.includes(`id="${removedId}"`), `index.html must not include #${removedId}`);
    assert.ok(!app.includes(`"${removedId}"`), `JS must not reference #${removedId}`);
  }
  assert.ok(!app.includes("logsRefreshBtn"), "JS must not reference removed logsRefreshBtn");
  assert.ok(!app.includes("clearProxyLogs"), "JS must not contain manual clearProxyLogs");
  for (const cls of [
    "logs-table",
    "logs-time-col",
    "logs-alias-col",
    "logs-status-col",
    "logs-model-col",
    "logs-key-col",
    "logs-latency-col",
    "logs-stream-col",
    "logs-action-col",
    "logdetail-route-box",
    "logdetail-meta-grid",
  ]) {
    assert.ok(css.includes(`.${cls}`), `stylesheets missing .${cls}`);
  }
  const actionColRule = css.match(/\.data-table th\.logs-action-col,\s*\.data-table td\.logs-action-col\s*\{([^}]+)\}/);
  assert.ok(actionColRule, ".logs-action-col rule not found");
  assert.match(actionColRule[1], /\btext-align:\s*center;/, ".logs-action-col must center header and action cell");

  const proxyLogsJs = read("js/proxy-logs.js");
  assert.match(
    proxyLogsJs,
    /<th class="logs-time-col" scope="col">时间<\/th>\s*<th class="logs-alias-col" scope="col">供应商<\/th>\s*<th class="logs-status-col" scope="col">状态码<\/th>\s*<th class="logs-model-col" scope="col">模型<\/th>\s*<th class="logs-key-col" scope="col">密钥<\/th>\s*<th class="logs-latency-col" scope="col">耗时<\/th>\s*<th class="logs-stream-col" scope="col">串流<\/th>\s*<th class="logs-action-col" scope="col">详情<\/th>/,
    "logs table header order must be 时间 供应商 状态码 模型 密钥 耗时 串流 详情",
  );
  assert.match(proxyLogsJs, /请求格式[\s\S]*?请求上游[\s\S]*?User Agent[\s\S]*?时间[\s\S]*?供应商 \/ 格式[\s\S]*?状态码[\s\S]*?模型[\s\S]*?密钥[\s\S]*?TTFB \/ 总耗时[\s\S]*?串流[\s\S]*?边缘节点/);
  assert.match(proxyLogsJs, /renderPayloadSection\("请求内容",\s*reqFormatted\)/);
  assert.match(proxyLogsJs, /renderPayloadSection\("响应内容",\s*resFormatted\)/);
  assert.match(proxyLogsJs, /<option value="ok">成功<\/option>[\s\S]*?<option value="fail">失败<\/option>/);
  assert.doesNotMatch(proxyLogsJs, /Request Payload|Response Payload|SSE 重组|尝试历程|logs-attempts-col|成功 \(2xx\)|失败 \(非 2xx\)|0 \(网络\/超时\)/);
  assert.doesNotMatch(
    proxyLogsJs.slice(proxyLogsJs.indexOf("function renderLogDetailModal")),
    /log\.error/,
    "renderLogDetailModal must not render a standalone red log.error banner",
  );

  // Evaluate proxyTimeLabel directly for 1..59s, minutes, hours, days
  const proxyJs = read("js/proxy.js");
  const fnStart = proxyJs.indexOf("function proxyTimeLabel(");
  const fnEnd = proxyJs.indexOf("function proxyTimeTitle(");
  const proxyTimeLabel = new Function(
    `${proxyJs.slice(fnStart, fnEnd)}\nreturn proxyTimeLabel;`,
  )();
  const now = Date.now();
  assert.equal(proxyTimeLabel(null), "从未");
  assert.equal(proxyTimeLabel(now), "1 秒前");
  assert.equal(proxyTimeLabel(now - 7000), "7 秒前");
  assert.equal(proxyTimeLabel(now - 59000), "59 秒前");
  assert.equal(proxyTimeLabel(now - 61000), "1 分钟前");
  assert.equal(proxyTimeLabel(now - 3700_000), "1 小时前");

  assert.match(proxyJs, /PROXY_LIVE_TICK_MS\s*=\s*1000/);
  assert.match(proxyJs, /PROXY_STATE_POLL_MS\s*=\s*2000/);
  assert.match(proxyJs, /since_seq=/);
  assert.match(proxyJs, /data-last-used="/);
  assert.match(proxyJs, /function tryPatchProxyCardsInPlace\(/);
  assert.match(proxyJs, /state\.reqSeq\.proxy !== reqSnap/);

  const proxyActionsJs = read("js/proxy-actions.js");
  assert.match(proxyActionsJs, /fp:\s*targetFp/);
  assert.match(proxyActionsJs, /probeSkipped:\s*true/);
  assert.match(proxyActionsJs, /if \(result && !result\.probeSkipped\)/);

  assert.match(proxyLogsJs, /function resolveLogPlainKeyLocally\(/);
  assert.match(proxyLogsJs, /async function copyLogKeyById\(/);
  assert.match(proxyLogsJs, /data-log-copy-id=/);

  const settingsJs = read("js/settings.js");
  assert.match(
    settingsJs,
    /applyFetchedSettings\(data\);[\s\S]*?await ensureProviderFps\(\(state\.settings \|\| \{\}\)\.providers \|\| \[\]\);[\s\S]*?syncMockSettings\(state\.settings\);/,
    "loadConfig must populate fpCache before syncMockSettings so mock.dead_keys are not wiped",
  );
  const providersJs = read("js/providers.js");
  assert.match(providersJs, /function validateFrontendApiBase\(/);
  assert.match(providersJs, /function isFrontendPrivateIp\(/);
  assert.match(providersJs, /FRONTEND_PROXY_ALIAS_RE/);

  // mock.json invariants: clean api_base, no ai_gateway_*, fp-keyed results & dead_keys, populated proxy_logs
  const mockJson = JSON.parse(read("mock.json"));
  assert.equal("ai_gateway_logs_url" in mockJson.settings, false);
  assert.equal("ai_gateway_token" in mockJson.settings, false);
  assert.equal(mockJson.settings.providers[0].api_base, "https://dashscope.aliyuncs.com/compatible-mode");
  assert.equal(mockJson.settings.providers[1].api_base, "https://api.anthropic.com");
  for (const key of Object.keys(mockJson.results)) {
    assert.match(key, /^[0-9a-f]{64}$/, `mock.json results key ${key} must be a SHA-256 fp`);
  }
  for (const dk of mockJson.dead_keys) {
    assert.match(dk.fp, /^[0-9a-f]{64}$/, `mock.json dead_key ${dk.id} must carry SHA-256 fp`);
  }
  assert.ok(Array.isArray(mockJson.proxy_logs) && mockJson.proxy_logs.length >= 3);
});

test("rename 来源管理, results mono (none) + line numbers + 6/3 key masking, extra body blur format, and keys search next/counter", () => {
  // 1. 来源设定 -> 来源管理 across frontend & worker
  assert.doesNotMatch(html, /来源设定|來源設定/);
  assert.doesNotMatch(app, /来源设定|來源設定/);
  assert.doesNotMatch(css, /来源设定|來源設定/);
  assert.doesNotMatch(worker, /来源设定|來源設定/);
  assert.match(html, /<h2>来源管理<\/h2>/);
  assert.match(html, /data-tab="config"[^>]*>\s*来源管理\s*<\/button>/);

  // 2. Results empty state: mono (none)
  const resultsJs = read("js/results.js");
  assert.match(resultsJs, /if \(!cards\.length\) return `<p class="mono-list muted">\(none\)<\/p>`;/);

  // 3. Results group count reserves 3-digit width & Models editor enforces 999 limit + newline tooltip
  assert.match(css, /\.group-count\s*\{[^}]*min-width:\s*3ch;[^}]*text-align:\s*center;/s);
  assert.match(read("js/providers.js"), /MAX_PROVIDER_MODELS\s*=\s*999/);
  assert.match(read("js/providers.js"), /modelCount > MAX_PROVIDER_MODELS/);
  assert.match(html, /一行一个或逗号分隔，保存时会自动转为一行一个/);

  // 4. Extra Body blur JSON format
  const appJs = read("app.js");
  assert.match(appJs, /dom\.edExtraBody\.addEventListener\("blur",[\s\S]*?JSON\.stringify\(JSON\.parse\(val\), null, 2\)/);

  // 5. Results valid keys and invalid keys display masked (前 6 後 3) while copy keeps raw keys
  assert.match(resultsJs, /<span class="inv-key-mono">\$\{esc\(text\)\}<\/span>/);
  assert.match(resultsJs, /text:\s*maskKey\(apiKey\)/);
  assert.match(resultsJs, /copyVal:\s*apiKey/);
  assert.match(resultsJs, /<div class="inv-group-header"[\s\S]*?\$\{detailBtn\}/);
  assert.doesNotMatch(html, /id="errdetail-overlay"/);

  // 6. Keys search: remove clear button, add X / Y counter + next-match arrow button + scroll to first line or bottom
  assert.ok(!html.includes('id="ed-keys-search-clear"'), "clear button must be removed");
  assert.ok(html.includes('id="ed-keys-search-count"'), "search count readout missing");
  assert.ok(html.includes('id="ed-keys-search-next"'), "search next button missing");
  assert.ok(!css.includes(".keys-search-clear"), "stale .keys-search-clear rule must be removed");

  const providersJs = read("js/providers.js");
  const findStart = providersJs.indexOf("function findKeysMatches(");
  const findEnd = providersJs.indexOf("function syncKeysHighlight(");
  const findKeysMatches = new Function(
    `${providersJs.slice(findStart, findEnd)}\nreturn findKeysMatches;`,
  )();
  assert.deepEqual(findKeysMatches("sk-aaa\nsk-bbb\nsk-AAA-2", "aaa"), [
    { start: 3, end: 6 },
    { start: 17, end: 20 },
  ]);
  assert.deepEqual(findKeysMatches("sk-aaa", "   "), []);
  assert.match(providersJs, /countEl\.textContent = `\$\{currentPos\} \/ \$\{matches\.length\}`;/);
  assert.match(providersJs, /ta\.scrollTop = Math\.min\(targetTop, maxScrollTop\);/);
  assert.doesNotMatch(providersJs, /selectionStart/, "providers.js must not highlight on text selection");
  assert.doesNotMatch(providersJs, /selectionchange/, "providers.js must not listen to selectionchange");
});

test("results rendering consumes pre-grouped invalid_groups only and separates error code and message with a space", () => {
  const commonJs = read("js/common.js");
  const textUtilsJs = read("js/text-utils.js");
  const resultsJs = read("js/results.js");
  const mockJson = JSON.parse(read("mock.json"));

  // Frontend no longer duplicates normalizeMessage() or legacy invalid_records compatibility
  assert.ok(!commonJs.includes("function normalizeMessage("));
  assert.ok(!resultsJs.includes("invalid_records"));

  // mock.json uses pre-grouped invalid_groups
  const firstMockResult = Object.values(mockJson.results).find((v) => v.exists).results;
  assert.ok(Array.isArray(firstMockResult.invalid_groups));
  assert.equal("invalid_records" in firstMockResult, false);

  const fnStart = resultsJs.indexOf("function getInvalidGroups(");
  const fnEnd = resultsJs.indexOf("// ── Error detail modal");
  const helperCode = [
    'const COPY_ICON_SVG = "<svg></svg>";',
    commonJs.slice(
      commonJs.indexOf("function esc("),
      commonJs.indexOf("// Fixed YYYY-MM-DD"),
    ),
    textUtilsJs.slice(
      textUtilsJs.indexOf("function maskKey("),
      textUtilsJs.indexOf("function maskKeyMobile("),
    ),
    resultsJs.slice(fnStart, fnEnd),
    "return { getInvalidGroups, renderApiKeyGroups, renderModelGroups };",
  ].join("\n");
  const { getInvalidGroups, renderApiKeyGroups, renderModelGroups } = new Function(helperCode)();

  const grouped = getInvalidGroups({
    invalid_groups: [
      {
        error_code: 402,
        error_reason: "test (123)",
        error_detail: { message: "test (123)" },
        api_keys: ["sk-111111aaaa111", "sk-222222bbbb222"],
      },
      {
        error_code: 401,
        error_reason: "different cause",
        error_detail: null,
        api_keys: ["sk-333333cccc333"],
      },
    ],
  });
  assert.equal(grouped.length, 2);
  assert.equal(
    grouped.reduce((sum, g) => sum + g.api_keys.length, 0),
    3,
  );
  const htmlOut = renderApiKeyGroups(["sk-444444dddd444"], grouped);
  assert.match(htmlOut, />2XX</);
  assert.match(htmlOut, /group-count count-ok">1</);
  assert.match(htmlOut, /sk-444\*\*\*444/);
  assert.doesNotMatch(htmlOut, />2XX<[\s\S]*?复制错误讯息[\s\S]*?>402 test/);
  assert.doesNotMatch(htmlOut, /data-errdetail/);
  assert.match(htmlOut, /data-copy-val="test \(123\)"/);
  assert.match(htmlOut, /data-copy-val="different cause"/);
  assert.match(htmlOut, />402 test \(123\)</);
  assert.match(htmlOut, />401 different cause</);
  assert.doesNotMatch(htmlOut, /402 ·|401 ·/);
  assert.match(htmlOut, /sk-111\*\*\*111/);
  assert.match(htmlOut, /sk-222\*\*\*222/);
  assert.match(htmlOut, /data-copy-val="sk-444444dddd444"/);
  assert.match(htmlOut, /data-copy-val="sk-111111aaaa111"/);
  assert.match(htmlOut, /data-copy-val="sk-222222bbbb222"/);
  assert.doesNotMatch(htmlOut, /data-copy-val="sk-111111aaaa111\nsk-222222bbbb222"/);
  assert.equal(renderApiKeyGroups([], []), '<p class="mono-list muted">(none)</p>');
  assert.deepEqual(getInvalidGroups({}), []);

  const modelsOut = renderModelGroups(["gpt-4o", "gpt-4.1"], ["o3"]);
  assert.match(modelsOut, />有效</);
  assert.match(modelsOut, />失效</);
  assert.doesNotMatch(modelsOut, />有效模型</);
  assert.doesNotMatch(modelsOut, />失效模型</);
  assert.match(modelsOut, /group-count count-ok">2</);
  assert.match(modelsOut, /group-count count-fail">1</);
  assert.doesNotMatch(modelsOut, /copy-btn/);
  assert.equal(renderModelGroups([], []), '<p class="mono-list muted">(none)</p>');
});

test("modernized Preact frontend bundle complies with strict CSP and native dialog invariants", () => {
  let bundle = "";
  try {
    bundle = read("dist/bundle.js");
  } catch (err) {
    assert.fail("public/dist/bundle.js must exist after build");
  }

  // Must not build style="" attributes (CSP invariant)
  assert.ok(!/\sstyle="/i.test(bundle), "Preact bundle must not build style=\"\" attributes (CSP style-src 'self')");

  // Uses native <dialog> element
  assert.ok(bundle.includes("dialog"), "Preact bundle must reference native <dialog>");
  assert.ok(bundle.includes("showModal") || bundle.includes("native-dialog"), "Preact bundle must support native dialog showModal");
});
