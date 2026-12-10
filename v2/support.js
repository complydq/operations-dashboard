/* Support panel for the Operations Dashboard.
   Opens a small dialog with the support address, a Copy button, and an Open Email App link.
   The email subject carries the page name. The address is assembled here, so the plain text
   never sits in the page markup. The panel never sends or saves anything. */
(function () {
  var USER = 'geridanalfred.garcia', HOST = 'gmail.com';
  var ZONES = { 'Central Time': 'America/Chicago', 'Eastern Time': 'America/New_York', 'Pacific Time': 'America/Los_Angeles', 'Philippine Time': 'Asia/Manila' };
  var VARS = ['--bg', '--card', '--wid', '--ink', '--mut', '--line', '--accent', '--onaccent', '--rad'];
  var css = '.opsup-dim{position:fixed;inset:0;z-index:9996;background:rgba(15,23,41,.55);display:flex;align-items:center;justify-content:center;padding:16px}' +
    '.opsup{width:min(440px,100%);box-sizing:border-box;background:var(--card,#fff);color:var(--ink,#131a2a);border:1px solid var(--line,#dfe3ec);border-radius:12px;padding:20px;box-shadow:0 14px 40px rgba(10,20,40,.35);font:400 14px/1.5 Inter,sans-serif;display:flex;flex-direction:column;gap:12px;animation:opsupin 180ms cubic-bezier(.2,0,0,1)}' +
    '@keyframes opsupin{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}' +
    '.opsup h2{margin:0;font-size:17px}.opsup .mut{color:var(--mut,#5b657a);font-size:13px}' +
    '.opsup-row{display:flex;gap:8px;align-items:stretch}.opsup-addr{flex:1;min-width:0;border:1px solid var(--line,#dfe3ec);border-radius:var(--rad,8px);background:var(--wid,#f3f5f8);padding:9px 12px;font-weight:600;overflow-wrap:anywhere}' +
    '.opsup button,.opsup a.opsup-go{font:inherit;color:inherit;cursor:pointer;background:var(--card,#fff);border:1px solid var(--line,#dfe3ec);border-radius:var(--rad,8px);min-height:38px;padding:7px 13px;text-decoration:none;display:inline-flex;align-items:center;justify-content:center}' +
    '.opsup button:focus-visible,.opsup a:focus-visible{outline:2px solid var(--accent,#2f4bd8);outline-offset:1px}' +
    '.opsup a.opsup-go{background:var(--accent,#2f4bd8);border-color:var(--accent,#2f4bd8);color:var(--onaccent,#fff);font-weight:600}' +
    '.opsup-foot{display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end}';
  var state = null;

  function address() { return USER + '@' + HOST; }
  function when(tz) {
    try {
      return new Intl.DateTimeFormat('en-US', { timeZone: ZONES[tz] || ZONES['Central Time'], month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date()) + ' ' + (tz || 'Central Time');
    } catch (e) { return ''; }
  }
  function compose(ctx) {
    var page = (ctx && ctx.page) || 'Operations Dashboard';
    var body = 'Page: ' + page + '\r\n\r\nWhat I expected:\r\n\r\n\r\nWhat happened:\r\n\r\n\r\nTime: ' + when(ctx && ctx.tz) + '\r\nSigned-in email: ' + ((ctx && ctx.email) || '');
    return { to: address(), subject: 'Operations Dashboard Support: ' + page, body: body };
  }
  function copy(text, btn, label) {
    function done(ok) { var old = label; btn.textContent = ok ? 'Copied' : 'Select And Copy Manually'; setTimeout(function () { btn.textContent = old; }, 1600); }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function () { done(true); }, function () { fallback(); });
    else fallback();
    function fallback() {
      var t = document.createElement('textarea'); t.value = text; t.style.position = 'fixed'; t.style.opacity = '0'; document.body.appendChild(t); t.select();
      var ok = false; try { ok = document.execCommand('copy'); } catch (e) {} document.body.removeChild(t); done(ok);
    }
  }
  function close() {
    if (!state) return;
    document.removeEventListener('keydown', state.key, true);
    state.dim.remove();
    var back = state.opener; state = null;
    if (back && back.focus) back.focus();
  }
  function open(ctx) {
    if (state) return;
    if (!document.getElementById('opsup-style')) { var st = document.createElement('style'); st.id = 'opsup-style'; st.textContent = css; document.head.appendChild(st); }
    var m = compose(ctx), opener = document.activeElement;
    var dim = document.createElement('div'); dim.className = 'opsup-dim';
    var app = document.querySelector('.app') || document.body, cs = getComputedStyle(app);
    VARS.forEach(function (v) { var x = cs.getPropertyValue(v); if (x) dim.style.setProperty(v, x); });
    var href = 'mailto:' + m.to + '?subject=' + encodeURIComponent(m.subject) + '&body=' + encodeURIComponent(m.body);
    dim.innerHTML = '<div class="opsup" role="dialog" aria-modal="true" aria-labelledby="opsup-t">' +
      '<h2 id="opsup-t">Contact Support</h2>' +
      '<div class="mut">Page: <span data-p></span></div>' +
      '<div class="opsup-row"><div class="opsup-addr" data-a aria-label="Support email address"></div><button type="button" data-ca>Copy Address</button></div>' +
      '<div class="opsup-foot"><button type="button" data-cm>Copy Message</button><a class="opsup-go" data-go>Open Email App</a><button type="button" data-x>Close</button></div></div>';
    dim.querySelector('[data-p]').textContent = (ctx && ctx.page) || 'Operations Dashboard';
    dim.querySelector('[data-a]').textContent = m.to;
    dim.querySelector('[data-go]').setAttribute('href', href);
    document.body.appendChild(dim);
    var btnA = dim.querySelector('[data-ca]'), btnM = dim.querySelector('[data-cm]');
    btnA.addEventListener('click', function () { copy(m.to, btnA, 'Copy Address'); });
    btnM.addEventListener('click', function () { copy('Subject: ' + m.subject + '\r\n\r\n' + m.body, btnM, 'Copy Message'); });
    dim.querySelector('[data-x]').addEventListener('click', close);
    dim.addEventListener('mousedown', function (e) { if (e.target === dim) close(); });
    var focusable = function () { return Array.prototype.slice.call(dim.querySelectorAll('button,a[href]')); };
    var key = function (e) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return; }
      if (e.key !== 'Tab') return;
      var f = focusable(), i = f.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
    };
    document.addEventListener('keydown', key, true);
    state = { dim: dim, key: key, opener: opener };
    btnA.focus();
  }
  window.OpsSupport = { open: open, close: close, address: address, compose: compose };
})();
