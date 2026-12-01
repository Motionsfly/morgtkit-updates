/* MorgtKit by Motionsfly - GitHub update checker (v2).
   Two things:
     1) a slim "Update available" bar at the bottom when GitHub has a newer version (auto, once a day);
     2) an UPDATES section with a "Check for updates" button inside the About popup (gear/logo > About).
   Reads version.json from your GitHub repo (js/update-config.js). Read-only, privacy-safe, silent when offline. */
(function (W, D) {
  'use strict';
  var C = W.MK_UPDATE || {};
  if (!C.user || C.user === 'YOUR_GITHUB_USERNAME' || !C.repo) { return; }
  var CURRENT = String(C.current || '0.0.0');
  var RAW = 'https://raw.githubusercontent.com/' + C.user + '/' + C.repo + '/' + (C.branch || 'main') + '/version.json';
  var LS_CHECK = 'mk.upd.lastcheck', LS_DISMISS = 'mk.upd.dismiss', LS_LAST = 'mk.upd.latest', DAY = 864e5;

  function get(k) { try { return W.localStorage.getItem(k); } catch (e) { return null; } }
  function set(k, v) { try { W.localStorage.setItem(k, v); } catch (e) {} }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function openUrl(u) { try { W.cep.util.openURLInDefaultBrowser(u); } catch (e) { try { W.open(u); } catch (e2) {} } }
  function newer(a, b) {
    var x = String(a).split('.').map(Number), y = String(b).split('.').map(Number);
    for (var i = 0; i < Math.max(x.length, y.length); i++) { var p = x[i] || 0, q = y[i] || 0; if (p > q) { return true; } if (p < q) { return false; } }
    return false;
  }
  function ago(ts) {
    if (!ts) { return 'never'; }
    var s = Math.max(0, Date.now() - ts), m = 6e4, h = 36e5;
    if (s < m) { return 'just now'; }
    if (s < h) { return Math.floor(s / m) + ' min ago'; }
    if (s < DAY) { return Math.floor(s / h) + ' h ago'; }
    return Math.floor(s / DAY) + ' d ago';
  }

  function fetchJSON(url, cb) {
    var bust = (url.indexOf('?') < 0 ? '?' : '&') + 't=' + Date.now();
    var https = null; try { https = (W.cep_node && W.cep_node.require ? W.cep_node.require : W.require)('https'); } catch (e) {}
    if (https) {
      try {
        var rq = https.get(url + bust, function (rs) {
          if (rs.statusCode !== 200) { rs.resume(); return cb(null); }
          var b = ''; rs.on('data', function (c) { b += c; }); rs.on('end', function () { try { cb(JSON.parse(b)); } catch (e) { cb(null); } });
        });
        rq.on('error', function () { cb(null); });
        rq.setTimeout(12000, function () { try { rq.abort(); } catch (e) {} cb(null); });
        return;
      } catch (e2) {}
    }
    try {
      var x = new XMLHttpRequest(); x.open('GET', url + bust); x.timeout = 12000;
      x.onload = function () { if (x.status === 200) { try { cb(JSON.parse(x.responseText)); } catch (e) { cb(null); } } else { cb(null); } };
      x.onerror = x.ontimeout = function () { cb(null); };
      x.send();
    } catch (e3) { cb(null); }
  }

  /* ---------------------------------------------------------------- bottom bar */
  function bar(info) {
    if (D.getElementById('mk-upd-bar')) { return; }
    var b = D.createElement('div'); b.id = 'mk-upd-bar';
    b.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:2147482000;display:flex;align-items:center;gap:10px;padding:9px 12px;background:linear-gradient(90deg,var(--accent-deep,#255196),var(--accent,#3b82f6));color:#fff;font:600 11.5px/1.35 -apple-system,Segoe UI,Roboto,Arial,sans-serif;box-shadow:0 -4px 16px rgba(0,0,0,.35)';
    var t = D.createElement('div'); t.style.cssText = 'flex:1;min-width:0';
    t.innerHTML = '<b>Update available &middot; v' + esc(info.version) + '</b>' + (info.notes ? '<div style="opacity:.9;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + esc(info.notes) + '</div>' : '');
    var go = D.createElement('button'); go.textContent = 'Update'; go.style.cssText = 'flex:none;border:0;border-radius:7px;padding:6px 14px;background:#fff;color:var(--accent-deep,#255196);font:700 11px/1 inherit;cursor:pointer';
    go.onclick = function () { openUrl(info.url || ('https://github.com/' + C.user + '/' + C.repo + '/releases')); };
    var x = D.createElement('button'); x.innerHTML = '&times;'; x.title = 'Dismiss'; x.style.cssText = 'flex:none;border:0;border-radius:7px;width:26px;height:26px;background:rgba(255,255,255,.18);color:#fff;font:700 15px/1 inherit;cursor:pointer';
    x.onclick = function () { set(LS_DISMISS, info.version); b.parentNode && b.parentNode.removeChild(b); };
    b.appendChild(t); b.appendChild(go); b.appendChild(x);
    (D.body || D.documentElement).appendChild(b);
  }

  /* ---------------------------------------------------------------- shared check */
  var LATEST = null; /* last fetched info */
  function runCheck(force, done) {
    var last = +get(LS_CHECK) || 0;
    if (!force && Date.now() - last < DAY) {
      /* within throttle: reuse last known */
      var v = get(LS_LAST);
      if (v) { LATEST = { version: v }; }
      if (done) { done(LATEST); }
      return;
    }
    fetchJSON(RAW, function (info) {
      set(LS_CHECK, String(Date.now()));
      if (info && info.version) { LATEST = info; set(LS_LAST, info.version); }
      if (info && info.version && newer(info.version, CURRENT) && get(LS_DISMISS) !== String(info.version)) { bar(info); }
      if (done) { done(info); }
    });
  }

  /* ---------------------------------------------------------------- About-tab UPDATES card */
  function cardHTML() {
    return '<div id="mk-upd-card" style="margin:0 0 12px;padding:12px 13px;border-radius:12px;background:var(--surface-2,#1c1f28);border:1px solid var(--line,rgba(255,255,255,.08))">' +
      '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px"><span style="font-size:10px;letter-spacing:.08em;font-weight:800;opacity:.65">UPDATES</span>' +
      '<span id="mk-upd-badge" style="font-size:10px;font-weight:800;padding:2px 10px;border-radius:99px;background:rgba(255,255,255,.1);opacity:.85">—</span></div>' +
      '<div style="display:flex;justify-content:space-between;font-size:11.5px;margin:3px 0"><span style="opacity:.6">Installed</span><b>v' + esc(CURRENT) + '</b></div>' +
      '<div style="display:flex;justify-content:space-between;font-size:11.5px;margin:3px 0"><span style="opacity:.6">Last check</span><span id="mk-upd-last" style="opacity:.8">' + ago(+get(LS_CHECK) || 0) + '</span></div>' +
      '<button id="mk-upd-btn" style="width:100%;margin-top:9px;border:0;border-radius:9px;padding:9px;background:var(--accent,#3b82f6);color:#fff;font:700 11.5px/1 inherit;cursor:pointer">Check for updates</button>' +
      '<div id="mk-upd-note" style="font-size:10.5px;opacity:.75;margin-top:7px;text-align:center;line-height:1.4"></div></div>';
  }
  function badge(el, text, kind) {
    if (!el) { return; }
    el.textContent = text;
    var bg = kind === 'ok' ? 'rgba(52,211,153,.18)' : kind === 'new' ? 'rgba(var(--accent-rgb,59,130,246),.2)' : 'rgba(255,255,255,.1)';
    var col = kind === 'ok' ? '#34d399' : kind === 'new' ? 'var(--accent,#3b82f6)' : 'inherit';
    el.style.background = bg; el.style.color = col; el.style.opacity = '1';
  }
  function paintResult(info) {
    var badgeEl = D.getElementById('mk-upd-badge'), note = D.getElementById('mk-upd-note'), btn = D.getElementById('mk-upd-btn'), lastEl = D.getElementById('mk-upd-last');
    if (lastEl) { lastEl.textContent = ago(+get(LS_CHECK) || 0); }
    if (!badgeEl) { return; }
    if (info && info.version && newer(info.version, CURRENT)) {
      badge(badgeEl, 'Update available', 'new');
      if (note) { note.innerHTML = '<b>v' + esc(info.version) + '</b>' + (info.notes ? ' &middot; ' + esc(info.notes) : ''); }
      if (btn) { btn.textContent = 'Download update'; btn.onclick = function () { openUrl(info.url || ('https://github.com/' + C.user + '/' + C.repo + '/releases')); }; }
    } else if (info && info.version) {
      badge(badgeEl, 'Up to date', 'ok');
      if (note) { note.textContent = 'You have the latest version.'; }
      if (btn) { btn.textContent = 'Check for updates'; btn.onclick = onCheckClick; }
    } else {
      badge(badgeEl, 'Offline', '');
      if (note) { note.textContent = 'Could not reach the update server. Check your internet.'; }
      if (btn) { btn.textContent = 'Check for updates'; btn.onclick = onCheckClick; }
    }
  }
  function onCheckClick() {
    var badgeEl = D.getElementById('mk-upd-badge'), btn = D.getElementById('mk-upd-btn');
    badge(badgeEl, 'Checking…', '');
    if (btn) { btn.disabled = true; }
    runCheck(true, function (info) { if (btn) { btn.disabled = false; } paintResult(info); });
  }
  function injectCard() {
    if (lastHub !== 'about') { return; }
    var body = D.getElementById('hubBody'); if (!body || !body.firstChild) { return; }
    if (D.getElementById('mk-upd-card')) { return; }
    var wrap = D.createElement('div'); wrap.innerHTML = cardHTML();
    body.insertBefore(wrap.firstChild, body.firstChild);
    D.getElementById('mk-upd-btn').onclick = onCheckClick;
    /* show last known result immediately, then a throttled silent refresh */
    var v = get(LS_LAST); if (v) { paintResult({ version: v }); }
    runCheck(false, function (info) { if (D.getElementById('mk-upd-card')) { paintResult(info); } });
  }

  /* ---------------------------------------------------------------- wiring */
  var lastHub = 'about';
  D.addEventListener('click', function (e) {
    var t = e.target.closest ? e.target.closest('[data-hub]') : null;
    if (t) { lastHub = t.getAttribute('data-hub'); setTimeout(injectCard, 40); return; }
    if (e.target.closest && e.target.closest('#hdrLogo')) { lastHub = 'about'; setTimeout(injectCard, 90); }
  }, true);
  (function watchBody() {
    var body = D.getElementById('hubBody');
    if (!body) { return setTimeout(watchBody, 500); }
    if (W.MutationObserver) { new W.MutationObserver(function () { if (lastHub === 'about') { setTimeout(injectCard, 15); } }).observe(body, { childList: true }); }
  })();

  /* public hook */
  W.MKUpdate = { check: function () { runCheck(true, paintResult); } };

  /* initial silent auto-check (once a day) */
  if (D.readyState === 'loading') { D.addEventListener('DOMContentLoaded', function () { setTimeout(function () { runCheck(false); }, 2500); }); }
  else { setTimeout(function () { runCheck(false); }, 2500); }
})(window, document);
