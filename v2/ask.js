/* Ask The Knowledge Base: a small chat panel that answers from the Knowledge Base text.
   Opens from the Quick Actions menu on every page. No network call to any service: the
   answers file (knowledge-base-data.js) loads from this site on the first question.
   The chat keeps no history after the page closes. */
(function () {
  var VARS = ['--bg', '--card', '--wid', '--ink', '--mut', '--line', '--accent', '--onaccent', '--rad', '--side', '--sideink'];
  var MAIL = ['geridanalfred.garcia', 'gmail.com'].join('@');
  var STOP = {}; 'a an the is are was were be been do does did can could should would will i me my we our you your it its to of in on at for from with and or but if how what where when why which who whom this that these those there here about into as by so than then up out not any some please tell show help want need get have has had'.split(' ').forEach(function (w) { STOP[w] = 1; });
  var SYN = { login: ['sign'], logon: ['sign'], logout: ['sign'], password: ['sign'], google: ['sign'], mobile: ['phone'], cellphone: ['phone'], iphone: ['phone'], android: ['phone'], bug: ['problem'], error: ['problem', 'failed'], broken: ['problem'], wrong: ['problem'], fix: ['problem'], stuck: ['problem'], blank: ['empty'], slow: ['problem'], todo: ['task'], todos: ['task'], ticket: ['task'], owner: ['assigned'], assign: ['assigned'], csv: ['export'], download: ['export'], excel: ['export'], permission: ['access'], permissions: ['access'], role: ['access'], admin: ['access'], invite: ['access'], dark: ['theme'], light: ['theme'], color: ['theme'], font: ['text'], bigger: ['text'], timezone: ['time', 'zone'], tz: ['zone'], notification: ['bell'], notifications: ['bell'], alert: ['bell'], history: ['change', 'log'], audit: ['change', 'log'], roadmap: ['pipeline'], tour: ['guided'], walkthrough: ['guided'], tutorial: ['guided'], shortcut: ['quick', 'key'], shortcuts: ['quick', 'key'], hotkey: ['key'], find: ['search'], lookup: ['search'], filter: ['filters'], edit: ['change'], update: ['change'], delete: ['dropped', 'archived'], remove: ['dropped', 'archived'], finished: ['done'], complete: ['done'], completed: ['done'], overdue: ['late'], lead: ['leads'], linkedin: ['content'], post: ['content'], posts: ['content'], comment: ['comments'], review: ['content'], help: ['support'], email: ['support'], contact: ['support'] };
  var CSS = '.opsask{position:fixed;right:20px;bottom:20px;z-index:9994;width:380px;max-width:calc(100vw - 24px);height:540px;max-height:calc(100vh - 24px);display:flex;flex-direction:column;background:var(--card,#fff);color:var(--ink,#131a2a);border:1px solid var(--line,#dfe3ec);border-radius:14px;box-shadow:0 14px 40px rgba(10,20,40,.3);overflow:hidden;font:400 13px/1.5 Inter,sans-serif;animation:opsaskin 180ms cubic-bezier(.2,0,0,1)}' +
    '@keyframes opsaskin{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}' +
    '.opsask-h{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 14px;background:var(--side,#111a2e);color:var(--sideink,#fff)}.opsask-h strong{font-size:14px;color:#fff}.opsask-h span{display:block;font-size:11.5px;opacity:.7}' +
    '.opsask button{font:inherit;color:inherit;cursor:pointer}.opsask-h button{border:1px solid rgba(255,255,255,.3);background:transparent;color:#fff;border-radius:8px;min-height:30px;padding:2px 10px;font-size:12.5px}' +
    '.opsask-m{flex:1;overflow-y:auto;padding:14px;display:flex;flex-direction:column;gap:10px;background:var(--bg,#fff)}' +
    '.opsask-b{max-width:92%;padding:9px 12px;border-radius:12px;border:1px solid var(--line,#dfe3ec);background:var(--card,#fff);align-self:flex-start}.opsask-b.u{align-self:flex-end;background:var(--accent,#2f4bd8);color:var(--onaccent,#fff);border-color:var(--accent,#2f4bd8)}' +
    '.opsask-b p{margin:0 0 8px}.opsask-b p:last-child{margin-bottom:0}.opsask-b ul,.opsask-b ol{margin:0 0 8px;padding:0;list-style:none;display:grid;gap:5px}.opsask-b li{display:flex;gap:8px;align-items:flex-start}' +
    '.opsask-b li svg{flex:none;margin-top:3px;color:var(--accent,#2f4bd8)}.opsask-b ol{counter-reset:s}.opsask-b ol li{counter-increment:s}.opsask-b ol li:before{content:counter(s);flex:none;width:18px;height:18px;border-radius:50%;background:var(--wid,#f3f5f8);color:var(--accent,#2f4bd8);font-size:11px;font-weight:700;display:grid;place-items:center;margin-top:1px}' +
    '.opsask-note{margin:8px 0 0!important;padding:7px 10px;border-left:3px solid var(--accent,#2f4bd8);background:var(--wid,#f3f5f8);border-radius:0 8px 8px 0;font-size:12.5px}.opsask-src{font-size:11.5px;color:var(--mut,#5b657a)}' +
    '.opsask-chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}.opsask-chip{border:1px solid var(--line,#dfe3ec);background:var(--wid,#f3f5f8);border-radius:999px;min-height:30px;padding:3px 12px;font-size:12.5px;text-align:left}.opsask-chip:hover{border-color:var(--accent,#2f4bd8);color:var(--accent,#2f4bd8)}.opsask-chip.go{border-color:var(--accent,#2f4bd8);color:var(--accent,#2f4bd8);font-weight:600}' +
    '.opsask-f{display:flex;gap:8px;padding:10px;border-top:1px solid var(--line,#dfe3ec);background:var(--card,#fff)}.opsask-f input{flex:1;min-width:0;height:40px;border:1px solid var(--line,#dfe3ec);border-radius:8px;background:var(--bg,#fff);color:inherit;padding:0 12px;font:inherit;font-size:13.5px}' +
    '.opsask-f input:focus,.opsask button:focus-visible{outline:2px solid var(--accent,#2f4bd8);outline-offset:1px}.opsask-f button{border:0;background:var(--accent,#2f4bd8);color:var(--onaccent,#fff);border-radius:8px;min-height:40px;padding:0 16px;font-weight:650}' +
    '@media (max-width:900px){.opsask{right:8px;bottom:8px;height:min(560px,calc(100vh - 16px))}}';
  var CHECK = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  var panel = null, idx = null, df = {}, msgs = null, opener = null, keyFn = null;

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function fix(s) { return String(s).split('{{email}}').join(MAIL); }
  function stem(w) { return w.length > 4 ? w.replace(/(ing|ed|es|s)$/, '') : (w.length > 3 ? w.replace(/s$/, '') : w); }
  function toks(s) { return (s.toLowerCase().match(/[a-z0-9]+/g) || []).filter(function (w) { return !STOP[w]; }); }
  function near(a, b) {
    if (Math.abs(a.length - b.length) > 1) return false;
    if (a.length === b.length) {
      for (var k = 0; k < a.length - 1; k++) if (a[k] !== b[k]) return (a[k] === b[k + 1] && a[k + 1] === b[k] && a.slice(k + 2) === b.slice(k + 2)) || a.slice(k + 1) === b.slice(k + 1);
      return true;
    }
    var i = 0, j = 0, e = 0;
    while (i < a.length && j < b.length) { if (a[i] === b[j]) { i++; j++; continue; } if (++e > 1) return false; if (a.length > b.length) i++; else j++; }
    return e + (a.length - i) + (b.length - j) <= 1;
  }
  // Damerau distance (swapped neighbours count as one typo), stopping early above the limit.
  function dist(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    var d = [], i, j;
    for (i = 0; i <= a.length; i++) { d[i] = [i]; }
    for (j = 1; j <= b.length; j++) d[0][j] = j;
    for (i = 1; i <= a.length; i++) for (j = 1; j <= b.length; j++) {
      var c = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
    return d[a.length][b.length];
  }
  var vocab = null;
  function limit(w) { return w.length <= 3 ? 0 : w.length <= 6 ? 1 : 2; }
  // Replaces each unknown word with the closest word the answers use (2 typos allowed on words of 7 letters or more).
  function correct(question) {
    return (question.toLowerCase().match(/[a-z0-9]+/g) || []).map(function (w) {
      if (vocab[w] || STOP[w] || SYN[w] || limit(w) === 0) return w;
      var best = null, bd = 9, bc = 0;
      Object.keys(vocab).forEach(function (v) {
        var d = dist(w, v, limit(w));
        if (d <= limit(w) && (d < bd || (d === bd && vocab[v] > bc))) { best = v; bd = d; bc = vocab[v]; }
      });
      return best || w;
    }).join(' ');
  }
  var INTENTS = [
    { re: /\b(contact|email|mail|reach|message|talk|speak|write|ask|call)\b.*\b(geri|support|help|someone|somebody|human|person|admin|owner)\b|\b(geri|support|human|person)\b.*\b(contact|email|mail|reach|message|talk|speak)\b/, q: 'How do I contact support?' },
    { re: /\b(report|submit|raise)\b.*\b(bug|problem|issue)\b|\b(request|suggest)\b.*\bfeature\b/, q: 'How do I report a problem or ask for a feature?' }
  ];
  function blockText(b) { return b.p || b.note || (b.ul || b.ol || []).join(' '); }
  function build(KB) {
    idx = [];
    KB.categories.forEach(function (c) {
      c.items.forEach(function (it) {
        var blocks = it.a.map(function (b) { var o = {}; Object.keys(b).forEach(function (k) { o[k] = Array.isArray(b[k]) ? b[k].map(fix) : fix(b[k]); }); return o; });
        var qs = {}, bs = {}; toks(it.q).forEach(function (w) { qs[stem(w)] = 1; }); toks(it.q + ' ' + blocks.map(blockText).join(' ')).forEach(function (w) { bs[stem(w)] = 1; });
        idx.push({ id: c.id + '--' + it.q.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60), q: it.q, cat: c.title, blocks: blocks, qs: qs, bs: bs });
      });
    });
    idx.forEach(function (r) { Object.keys(r.bs).forEach(function (w) { df[w] = (df[w] || 0) + 1; }); });
    vocab = {};
    KB.categories.forEach(function (c) { c.items.forEach(function (it) { toks(it.q + ' ' + it.a.map(blockText).join(' ')).forEach(function (w) { vocab[w] = (vocab[w] || 0) + 1; }); }); });
    vocab.geri = vocab.geri || 1;
  }
  function idf(w) { return Math.log(1 + idx.length / (1 + (df[w] || 0))); }
  function rank(question) {
    var groups = toks(question).map(function (w) { return [stem(w)].concat((SYN[w] || []).map(stem)); });
    if (!groups.length) return [];
    return idx.map(function (r) {
      var score = 0, hit = 0;
      groups.forEach(function (g) {
        var best = 0;
        g.forEach(function (w, k) {
          var f = k ? 0.8 : 1, s = r.qs[w] ? 3 : r.bs[w] ? 1 : 0;
          if (!s && w.length >= 5) s = Object.keys(r.qs).some(function (y) { return near(w, y); }) ? 2.4 : Object.keys(r.bs).some(function (y) { return near(w, y); }) ? 0.8 : 0;
          best = Math.max(best, s * f * idf(w));
        });
        if (best > 0) hit++;
        score += best;
      });
      return { r: r, score: score, cover: hit / groups.length };
    }).filter(function (x) { return x.score > 0; }).sort(function (a, b) { return b.score - a.score; });
  }
  function block(b) {
    if (b.p) return '<p>' + esc(b.p) + '</p>';
    if (b.note) return '<p class="opsask-note">' + esc(b.note) + '</p>';
    if (b.ul) return '<ul>' + b.ul.map(function (x) { return '<li>' + CHECK + '<span>' + esc(x) + '</span></li>'; }).join('') + '</ul>';
    if (b.ol) return '<ol>' + b.ol.map(function (x) { return '<li><span>' + esc(x) + '</span></li>'; }).join('') + '</ol>';
    return '';
  }
  function say(who, html) { var d = document.createElement('div'); d.className = 'opsask-b ' + who; d.innerHTML = html; msgs.appendChild(d); msgs.scrollTop = msgs.scrollHeight; return d; }
  function chips(box, list) {
    var w = document.createElement('div'); w.className = 'opsask-chips';
    list.forEach(function (c) { var b = document.createElement('button'); b.type = 'button'; b.className = 'opsask-chip' + (c.go ? ' go' : ''); b.textContent = c.label; b.addEventListener('click', c.run); w.appendChild(b); });
    box.appendChild(w); msgs.scrollTop = msgs.scrollHeight;
  }
  function frame() { return document.querySelector('iframe[title="Knowledge Base"]'); }
  function showInList(r) {
    close();
    var f = frame();
    if (!f && window.OpsKbNav) window.OpsKbNav();
    var n = 0, t = setInterval(function () {
      var fr = frame(); n++;
      try {
        if (fr && fr.contentDocument && fr.contentDocument.getElementById(r.id)) { clearInterval(t); fr.contentWindow.location.hash = '#' + r.id; return; }
      } catch (e) {}
      if (n > 80) clearInterval(t);
    }, 50);
  }
  function answer(r) {
    var box = say('b', '<p class="opsask-src">From: ' + esc(r.cat) + ' &#8250; ' + esc(r.q) + '</p>' + r.blocks.map(block).join(''));
    chips(box, [{ label: 'Show In The List', go: true, run: function () { showInList(r); } }]);
    return box;
  }
  function suggest(box, list) { chips(box, list.map(function (r) { return { label: r.q, run: function () { ask(r.q); } }; })); }
  var SMALL = [[/^(hi|hello|hey|yo|good (morning|afternoon|evening))\b/, 'Hello. Ask how any page of the dashboard works, or pick a question below.', 1], [/^(thanks|thank you|thx|ty|cheers)\b/, 'You are welcome. Ask another question any time.'], [/^(bye|goodbye|see you)\b/, 'Goodbye.']];
  function starters(box) {
    var want = ['How do I sign in?', 'How does Bulk Edit work?', 'What do the sync labels mean?', 'How do I contact support?'];
    suggest(box, idx.filter(function (r) { return want.indexOf(r.q) >= 0; }));
  }
  function ask(q) {
    q = q.trim(); if (!q) return;
    say('u', esc(q));
    var low = q.toLowerCase();
    for (var i = 0; i < SMALL.length; i++) if (SMALL[i][0].test(low)) { var b = say('b', '<p>' + esc(SMALL[i][1]) + '</p>'); if (SMALL[i][2]) starters(b); return; }
    var fixed = correct(q), r = rank(fixed), top = r[0];
    for (var n = 0; n < INTENTS.length; n++) if (INTENTS[n].re.test(fixed)) {
      var hit = idx.filter(function (x) { return x.q === INTENTS[n].q; })[0];
      if (hit) { top = { r: hit, score: 99, cover: 1 }; r = [top].concat(r.filter(function (x) { return x.r !== hit; })); }
      break;
    }
    if (!top || top.cover < 0.5 || top.score < 1.5) {
      var box = say('b', '<p>I could not find an answer to that in the Knowledge Base. Try different words, or select Support at the top of the page.</p>');
      var cats = []; idx.forEach(function (x) { if (cats.indexOf(x.cat) < 0) cats.push(x.cat); });
      chips(box, cats.map(function (c) { return { label: c, run: function () { ask(c); } }; }));
      return;
    }
    var out = answer(top.r);
    var rel = r.slice(1).filter(function (x) { return x.score >= top.score * 0.45; }).slice(0, 3).map(function (x) { return x.r; });
    if (rel.length) { var p = document.createElement('p'); p.className = 'opsask-src'; p.style.margin = '10px 0 0'; p.textContent = 'Related questions'; out.appendChild(p); suggest(out, rel); }
  }
  function close() {
    if (!panel) return;
    document.removeEventListener('keydown', keyFn, true);
    panel.remove(); panel = null; msgs = null;
    if (opener && opener.focus && document.contains(opener)) opener.focus();
  }
  function show() {
    if (!document.getElementById('opsask-style')) { var st = document.createElement('style'); st.id = 'opsask-style'; st.textContent = CSS; document.head.appendChild(st); }
    opener = document.activeElement;
    panel = document.createElement('section'); panel.className = 'opsask'; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Ask The Knowledge Base');
    var app = document.querySelector('.app') || document.body, cs = getComputedStyle(app);
    VARS.forEach(function (v) { var x = cs.getPropertyValue(v); if (x) panel.style.setProperty(v, x); });
    panel.innerHTML = '<div class="opsask-h"><div><strong>Ask The Knowledge Base</strong><span>Answers come from this page, with no outside service.</span></div><button type="button" data-x>Close</button></div>' +
      '<div class="opsask-m" aria-live="polite"></div><form class="opsask-f" autocomplete="off"><input type="text" placeholder="Ask how something works" aria-label="Your question"><button type="submit">Send</button></form>';
    document.body.appendChild(panel);
    msgs = panel.querySelector('.opsask-m');
    var input = panel.querySelector('input');
    panel.querySelector('[data-x]').addEventListener('click', close);
    panel.querySelector('form').addEventListener('submit', function (e) { e.preventDefault(); var v = input.value; input.value = ''; ask(v); });
    keyFn = function (e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } };
    document.addEventListener('keydown', keyFn, true);
    var b = say('b', '<p>Hi. I answer from the Knowledge Base on this page. Ask your question in your own words.</p>'); starters(b);
    input.focus();
  }
  function open() {
    if (panel) { panel.querySelector('input').focus(); return; }
    if (idx) return show();
    var begin = function () { build(window.OpsKB); show(); };
    if (window.OpsKB) return begin();
    var s = document.createElement('script'); s.src = 'knowledge-base-data.js'; s.onload = begin;
    s.onerror = function () { window.alert('The Knowledge Base could not load. Reload the page and try again.'); };
    document.head.appendChild(s);
  }
  window.OpsAsk = { open: open, close: close };
})();
