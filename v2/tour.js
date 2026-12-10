/* Guided Tour for the Operations Dashboard.
   Spotlight on one control at a time, a tip card beside it, Back, Next and Skip Tour.
   Modeled on the Content Review tour. The tour never saves anything. */
(function () {
  var KEY = 'ops-tour-done';
  var css = '.otdim{position:fixed;background:rgba(15,23,41,.66);z-index:9990}.otring{position:fixed;z-index:9991;border:3px solid var(--accent,#2f4bd8);border-radius:10px;pointer-events:none;box-shadow:0 0 0 4px rgba(47,75,216,.3)}.otblock{position:fixed;z-index:9992;background:transparent;cursor:not-allowed}.ottip{position:fixed;z-index:9995;width:min(360px,92vw);box-sizing:border-box;background:var(--card,#fff);color:var(--ink,#1f2937);border-radius:12px;padding:18px 18px 16px;box-shadow:0 12px 40px rgba(0,0,0,.35);font:400 15px/1.5 Inter,sans-serif}.ottip[hidden],.otdim[hidden],.otring[hidden],.otblock[hidden]{display:none}.ottip.otc{left:50%;top:50%;transform:translate(-50%,-50%)}.ottip h2{margin:0 0 6px;font:700 20px/1.25 Inter,sans-serif}.ottip p{margin:0 0 10px}.ottip .otstep{font-size:12px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;opacity:.7}.ottip .othint{font-weight:600}.ottip .otrow{display:flex;gap:8px;align-items:center;justify-content:space-between;margin-top:6px}.ottip .otbtns{display:flex;gap:8px}@keyframes otfade{from{opacity:0}to{opacity:1}}.ottip{animation:otfade 220ms cubic-bezier(.2,0,0,1);transition:left 260ms cubic-bezier(.2,0,0,1),top 260ms cubic-bezier(.2,0,0,1)}.otdim,.otring{transition:left 260ms cubic-bezier(.2,0,0,1),top 260ms cubic-bezier(.2,0,0,1),width 260ms cubic-bezier(.2,0,0,1),height 260ms cubic-bezier(.2,0,0,1)}@media (prefers-reduced-motion:reduce){.ottip,.otdim,.otring{animation:none;transition:none}}';
  function q(s) { return document.querySelector(s); }
  function vis(e) {
    if (!e) return false;
    var r = e.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    for (var n = e; n && n !== document.body; n = n.parentElement) {
      var cs = getComputedStyle(n);
      if (cs.display === 'none' || cs.visibility === 'hidden') return false;
    }
    return true;
  }
  function first(sel) { var l = document.querySelectorAll(sel); for (var i = 0; i < l.length; i++) if (vis(l[i])) return l[i]; return null; }
  function navBtn(text) {
    var l = document.querySelectorAll('button.nav');
    for (var i = 0; i < l.length; i++) if (vis(l[i]) && l[i].innerText.trim().indexOf(text) === 0) return l[i];
    return null;
  }
  function taskRow() {
    var l = document.querySelectorAll('button.item');
    for (var i = 0; i < l.length; i++) if (vis(l[i]) && !l[i].closest('.brand') && l[i].offsetWidth > 300 && !/^(Notifications|No |[\u2013\u2212+-]\s)/.test(l[i].innerText.trim()) && l[i].style.background !== 'transparent') return l[i];
    return null;
  }
  function goPage(text) { var b = navBtn(text); if (b) b.click(); }
  var steps = [
    { title: 'Welcome', body: 'This is the Operations Dashboard. This tour points at each main control. Nothing you do in the tour is saved.' },
    { title: 'Navigation', body: 'The left side lists every view. Overview shows the big picture. Businesses filters tasks by company. GoHighLevel holds contacts, deals and appointments.', el: function () { var b = q('.brand'); return b && b.parentElement; } },
    { title: 'All Tasks', body: 'Every task from the dashboard and from GoHighLevel lives here.', hint: 'Click All Tasks.', el: function () { return navBtn('All Tasks'); }, hit: true, wait: 400, skipIf: function () { return !navBtn('All Tasks'); } },
    { title: 'Search', body: 'Type a few letters of a title, a note or a contact name. Small typos still find the task.', el: function () { return first('input[aria-label="Search tasks"]'); }, skipIf: function () { return !first('input[aria-label="Search tasks"]'); } },
    { title: 'Filters', body: 'Narrow the list by where a task came from or who owns it.', el: function () { return first('select[aria-label="Source filter"]') || first('select[aria-label="Owner filter"]'); }, skipIf: function () { return !(first('select[aria-label="Source filter"]') || first('select[aria-label="Owner filter"]')); } },
    { title: 'A Task', body: 'Each row is one task. Select a row to open its details: change the status, add subtasks and add notes.', hint: 'Click a task.', el: taskRow, hit: true, wait: 450, skipIf: function () { return !taskRow(); } },
    { title: 'Task Details', body: 'Status, subtasks and notes save as you go. Dashboard tasks save right away. GoHighLevel tasks show a sync label after every save.', el: function () { return first('input[aria-label="New subtask"]') && first('input[aria-label="New subtask"]').closest('.card') || first('select'); }, skipIf: function () { return !first('input[aria-label="New subtask"]'); } },
    { title: 'Quick Actions', body: 'The round button in the corner opens Quick Actions: add a task, jump to a view or search tasks and contacts from anywhere.', el: function () { return first('button[aria-label="Quick Actions"]'); }, skipIf: function () { return !first('button[aria-label="Quick Actions"]'); } },
    { title: 'Notifications', body: 'The bell lists changes other people made. The dot clears once you read them.', el: function () { var b = document.querySelectorAll('button[aria-label]'); for (var i = 0; i < b.length; i++) if (/notif|unread|bell/i.test(b[i].getAttribute('aria-label')) && vis(b[i])) return b[i]; return null; }, skipIf: function () { var b = document.querySelectorAll('button[aria-label]'); for (var i = 0; i < b.length; i++) if (/notif|unread|bell/i.test(b[i].getAttribute('aria-label')) && vis(b[i])) return false; return true; } },
    { title: 'Replay The Tour', body: 'Press Guided Tour whenever you want to see this again.', el: function () { var b = document.querySelectorAll('button'); for (var i = 0; i < b.length; i++) if (b[i].innerText.trim() === 'Guided Tour' && vis(b[i])) return b[i]; return null; }, skipIf: function () { var b = document.querySelectorAll('button'); for (var i = 0; i < b.length; i++) if (b[i].innerText.trim() === 'Guided Tour' && vis(b[i])) return false; return true; } },
    { title: 'You Are Ready', body: 'That is the whole tour. Pick a task and get started.' }
  ];
  var on = false, i = 0, dir = 1, nodes = null, timer = 0, adv = false, opener = null;
  function build() {
    if (nodes) return nodes;
    var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    var dims = [0, 1, 2, 3].map(function () { var d = document.createElement('div'); d.className = 'otdim'; d.hidden = true; d.setAttribute('aria-hidden', 'true'); return d; });
    var ring = document.createElement('div'); ring.className = 'otring'; ring.hidden = true; ring.setAttribute('aria-hidden', 'true');
    var tip = document.createElement('div'); tip.className = 'ottip'; tip.hidden = true; tip.setAttribute('role', 'dialog'); tip.setAttribute('aria-label', 'Guided Tour');
    dims.forEach(function (d) { document.body.appendChild(d); }); document.body.appendChild(ring); document.body.appendChild(tip);
    tip.addEventListener('click', function (e) {
      var b = e.target.closest('[data-a]'); if (!b) return; var a = b.getAttribute('data-a');
      if (a === 'skip') stop(); else if (a === 'back') go(i - 1); else if (i >= steps.length - 1) stop(); else if (steps[i].hit && target()) target().click(); else go(i + 1);
    });
    nodes = { dims: dims, ring: ring, tip: tip }; return nodes;
  }
  function target() { var s = steps[i], e = s.el ? s.el() : null; return vis(e) ? e : null; }
  function paint() {
    if (!on) return;
    var n = nodes, s = steps[i], el = target(), w = innerWidth, h = innerHeight;
    if (!el) {
      n.dims[0].style.cssText = 'left:0;top:0;width:' + w + 'px;height:' + h + 'px';
      n.dims.slice(1).forEach(function (d) { d.style.cssText = 'width:0;height:0'; });
      n.dims.forEach(function (d) { d.hidden = false; }); n.ring.hidden = true;
      n.tip.classList.add('otc'); n.tip.style.left = ''; n.tip.style.top = ''; n.tip.hidden = false; return;
    }
    n.tip.classList.remove('otc');
    var r = el.getBoundingClientRect(), p = 6;
    var l = Math.max(0, r.left - p), t = Math.max(0, r.top - p), rt = Math.min(w, r.right + p), b = Math.min(h, r.bottom + p);
    n.dims[0].style.cssText = 'left:0;top:0;width:' + w + 'px;height:' + t + 'px';
    n.dims[1].style.cssText = 'left:0;top:' + b + 'px;width:' + w + 'px;height:' + Math.max(0, h - b) + 'px';
    n.dims[2].style.cssText = 'left:0;top:' + t + 'px;width:' + l + 'px;height:' + (b - t) + 'px';
    n.dims[3].style.cssText = 'left:' + rt + 'px;top:' + t + 'px;width:' + Math.max(0, w - rt) + 'px;height:' + (b - t) + 'px';
    n.ring.style.cssText = 'left:' + l + 'px;top:' + t + 'px;width:' + (rt - l) + 'px;height:' + (b - t) + 'px';
    n.dims.forEach(function (d) { d.hidden = false; }); n.ring.hidden = false; n.tip.hidden = false;
    var th = n.tip.offsetHeight, tw = n.tip.offsetWidth, x = Math.max(8, Math.min(l, w - tw - 8)), y;
    if (b + 12 + th < h - 8) y = b + 12;
    else if (t - 12 - th > 8) y = t - 12 - th;
    else if (l - 12 - tw > 8) { x = l - 12 - tw; y = Math.max(8, Math.min(t, h - th - 8)); }
    else if (rt + 12 + tw < w - 8) { x = rt + 12; y = Math.max(8, Math.min(t, h - th - 8)); }
    else { x = Math.max(8, (w - tw) / 2); y = (t + b) / 2 > h / 2 ? 8 : h - th - 8; }
    n.tip.style.left = x + 'px'; n.tip.style.top = y + 'px';
  }
  function render() {
    var s = steps[i];
    if (s.skipIf && s.skipIf()) { i = Math.max(0, Math.min(steps.length - 1, i + dir)); return render(); }
    adv = false;
    var last = i === steps.length - 1, first_ = i === 0, label = first_ || last ? 'Guided Tour' : 'Step ' + i + ' Of ' + (steps.length - 2);
    nodes.tip.innerHTML = '<p class="otstep">' + label + '</p><h2>' + s.title + '</h2><p>' + s.body + '</p>' + (s.hint ? '<p class="othint">' + s.hint + '</p>' : '') +
      '<div class="otrow"><button type="button" data-a="skip">' + (last ? 'Close' : 'Skip Tour') + '</button><div class="otbtns">' + (i > 0 && !last ? '<button type="button" data-a="back">Back</button>' : '') +
      '<button type="button" class="pri" data-a="next">' + (first_ ? 'Start Tour' : last ? 'Start Working' : 'Next') + '</button></div></div>';
    var el = target();
    if (el) { var r = el.getBoundingClientRect(); if (r.top < 70 || r.bottom > innerHeight - 40) el.scrollIntoView({ block: 'center' }); }
    paint();
    var nx = nodes.tip.querySelector('[data-a=next]'); if (nx) nx.focus({ preventScroll: true });
  }
  function go(n) { if (n < 0 || n >= steps.length) return; dir = n >= i ? 1 : -1; i = n; render(); }
  function onClick(e) {
    if (!on || adv) return; var s = steps[i]; if (!s.hit) return;
    var el = target(); if (!el || !el.contains(e.target)) return;
    adv = true; setTimeout(function () { if (on && steps[i] === s) go(i + 1); }, s.wait || 400);
  }
  function onKey(e) { if (on && e.key === 'Escape') { e.stopPropagation(); stop(); } }
  function stop() {
    if (!on) return; on = false; clearInterval(timer);
    nodes.dims.forEach(function (d) { d.hidden = true; }); nodes.ring.hidden = true; nodes.tip.hidden = true;
    try { localStorage.setItem(KEY, '1'); } catch (e) {}
    document.removeEventListener('click', onClick, true); document.removeEventListener('keydown', onKey, true);
    removeEventListener('resize', paint); removeEventListener('scroll', paint, true);
    goPage('Overview'); scrollTo(0, 0);
    if (opener && document.contains(opener)) opener.focus({ preventScroll: true });
  }
  function start() {
    if (on) return; build(); opener = document.activeElement; goPage('Overview');
    i = 0; dir = 1; on = true; document.addEventListener('click', onClick, true); document.addEventListener('keydown', onKey, true);
    addEventListener('resize', paint); addEventListener('scroll', paint, true);
    setTimeout(function () { if (on) render(); }, 150);
    clearInterval(timer); timer = setInterval(paint, 200);
  }
  window.OpsTour = { start: start, stop: stop };
})();
