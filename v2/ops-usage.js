// Usage tab model for the Operations Dashboard (v01.00.31). v01.00.33: the By person table and the Person list include every enabled person from the roster. Plain functions, no page or database code.
// The page calls OpsUsage.build(...) and shows the result. Days are Pacific dates (YYYY-MM-DD).
(function (root) {
  var FREE_READS = 50000, FREE_WRITES = 20000, MAX_DAYS = 90, HEALTH_MS = 15 * 60 * 1000;
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  var SIZES = [10, 15, 25, 50];

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function parse(ymd) { var p = String(ymd).split('-'); return Date.UTC(+p[0], +p[1] - 1, +p[2]); }
  function fmtYmd(ms) { var d = new Date(ms); return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()); }
  function addDays(ymd, n) { return fmtYmd(parse(ymd) + n * 86400000); }
  function diffDays(a, b) { return Math.round((parse(a) - parse(b)) / 86400000); }
  function dow(ymd) { return new Date(parse(ymd)).getUTCDay(); }
  function dayLabel(ymd) { var p = ymd.split('-'); return MON[+p[1] - 1] + ' ' + (+p[2]); }
  function dayLabelYear(ymd) { return dayLabel(ymd) + ', ' + ymd.slice(0, 4); }
  function num(n) { return Math.round(n).toLocaleString('en-US'); }
  function pacificToday(nowMs) {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(nowMs == null ? Date.now() : nowMs));
  }

  // Preset to range. today is the current Pacific day.
  function range(preset, today, custom) {
    if (preset === 'yesterday') return { from: addDays(today, -1), to: addDays(today, -1) };
    if (preset === 'week') return { from: addDays(today, -6), to: today };
    if (preset === 'month') return { from: addDays(today, -29), to: today };
    if (preset === 'custom' && custom) return { from: custom.from, to: custom.to };
    return { from: today, to: today };
  }
  // Returns an empty text when the custom dates are usable, or the message to show.
  function validateCustom(from, to, today) {
    if (!from || !to) return 'Choose a From date and a To date.';
    if (from > to) return 'The From date must be on or before the To date.';
    if (to > today) return 'The To date cannot be after today.';
    if (from < addDays(today, -MAX_DAYS)) return 'The earliest From date is ' + dayLabelYear(addDays(today, -MAX_DAYS)) + '.';
    return '';
  }

  // The 35 day grid: 5 week rows, the last row holds today, the first column follows Week Starts On.
  function gridStart(today, weekStart) {
    var first = weekStart === 'Monday' ? 1 : 0;
    var back = (dow(today) - first + 7) % 7;
    return addDays(addDays(today, -back), -28);
  }
  // The earliest day the page needs to load for a range, so the heatmap always has its 35 days.
  function neededFrom(rangeFrom, today, weekStart) {
    var g = gridStart(today, weekStart);
    return rangeFrom < g ? rangeFrom : g;
  }

  // Same footer logic as the Contacts page.
  function pager(count, size, page) {
    size = SIZES.indexOf(Number(size)) >= 0 ? Number(size) : 10;
    var pages = Math.max(1, Math.ceil(count / size));
    var p = Math.min(Math.max(1, page || 1), pages);
    var raw = pages <= 7 ? Array.from({ length: pages }, function (_, i) { return i + 1; })
      : Array.from(new Set([1, p - 1, p, p + 1, pages])).filter(function (n) { return n >= 1 && n <= pages; }).sort(function (a, b) { return a - b; });
    var numbers = [];
    raw.forEach(function (n, i) {
      if (i && n - raw[i - 1] > 1) numbers.push({ label: '…', ellipsis: true, n: 0 });
      numbers.push({ label: String(n), active: n === p, ellipsis: false, n: n });
    });
    return { size: size, pages: pages, page: p, from: (p - 1) * size, to: p * size, numbers: numbers, label: 'Page ' + p + ' of ' + pages, prevOff: p <= 1, nextOff: p >= pages };
  }

  function colors(dark) {
    return dark
      ? { green: '#32d74b', greenT: '#32d74b', amber: '#ffb340', amberT: '#ffb340', red: '#ff6961', redT: '#ff8a84', redBg: '#3a1f1f', track: '#2c3545', steps: [['#232c42', '#a6b0c2'], ['#2f4170', '#e8ecf3'], ['#41609f', '#ffffff'], ['#5f86d6', '#0f131a'], ['#ff6961', '#0f131a']] }
      : { green: '#1f9d55', greenT: '#157a40', amber: '#c98500', amberT: '#8a5300', red: '#d93025', redT: '#b3261e', redBg: '#fdeceb', track: '#e6e9f0', steps: [['#e8edfc', '#131a2a'], ['#c3d0f7', '#131a2a'], ['#8fa6ee', '#0b1020'], ['#4f6fe0', '#ffffff'], ['#d93025', '#ffffff']] };
  }
  // Heatmap step from a whole percent: 0 to 19, 20 to 39, 40 to 59, 60 to 79, 80 or more.
  function step(pct) { return pct < 20 ? 0 : pct < 40 ? 1 : pct < 60 ? 2 : pct < 80 ? 3 : 4; }
  function meter(pct, C) { return pct < 50 ? [C.green, C.greenT] : pct < 80 ? [C.amber, C.amberT] : [C.red, C.redT]; }
  function plural(n, one, many) { return num(n) + ' ' + (Math.round(n) === 1 ? one : many); }
  function pctOf(v, total) { return total > 0 ? Math.round(v / total * 100) : 0; }

  function timeIn(ms, zone, nowMs) {
    var f = function (o) { return new Intl.DateTimeFormat('en-US', Object.assign({ timeZone: zone }, o)).format(new Date(ms)); };
    var ymd = function (m) { return new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(m)); };
    var t = f({ hour: 'numeric', minute: '2-digit' });
    return ymd(ms) === ymd(nowMs) ? t : f({ month: 'short', day: 'numeric' }) + ', ' + t;
  }

  // The model for one render. o: { today, nowMs, preset, from, to, person ('all' or an email), data, dark, weekStart, zone, sizeP, pageP, sizeD, pageD }
  function build(o) {
    var C = colors(!!o.dark), data = o.data || { users: [], daily: [], status: null, counts: null };
    var from = o.from, to = o.to, today = o.today, nowMs = o.nowMs || Date.now(), zone = o.zone || 'America/Chicago';
    var single = from === to;
    var status = data.status;
    var syncWaiting = !status || typeof status.fsReads !== 'number';

    // Per day maps for every person, then for the selected person.
    var dailyBy = {}; (data.daily || []).forEach(function (d) { dailyBy[d.day] = d; });
    var byDay = {}, people = {};
    (data.users || []).forEach(function (u) {
      var d = byDay[u.day] = byDay[u.day] || { all: { opens: 0, docs: 0, actions: 0 }, by: {} };
      d.all.opens += u.opens; d.all.docs += u.docsLoaded; d.all.actions += u.actions;
      var b = d.by[u.email] = d.by[u.email] || { opens: 0, docs: 0, actions: 0, last: 0 };
      b.opens += u.opens; b.docs += u.docsLoaded; b.actions += u.actions; b.last = Math.max(b.last, u.lastSeen || 0);
      var pp = people[u.email] = people[u.email] || { email: u.email, name: u.name || u.email.split('@')[0], lastDay: '' };
      if (u.day >= pp.lastDay) { pp.lastDay = u.day; pp.name = u.name || pp.name; }
    });
    // The roster (copied by the sync script from the access records) lists every enabled person, so a person with no visit shows with zeros.
    (data.roster || []).forEach(function (x) {
      if (x.enabled && x.email && !people[x.email]) people[x.email] = { email: x.email, name: x.name || x.email.split('@')[0], lastDay: '' };
      else if (x.enabled && x.email && people[x.email] && x.name && !people[x.email].lastDay) people[x.email].name = x.name;
    });
    function dayInfo(ymd) {
      var d = byDay[ymd] || { all: { opens: 0, docs: 0, actions: 0 }, by: {} }, dd = dailyBy[ymd];
      var bridge = dd && typeof dd.bridgeReads === 'number' ? dd.bridgeReads : null;
      return { day: ymd, opens: d.all.opens, docs: d.all.docs, actions: d.all.actions, by: d.by, bridge: bridge, writes: dd && typeof dd.bridgeWrites === 'number' ? dd.bridgeWrites : null, est: d.all.docs + (bridge || 0) };
    }
    var personKey = o.person && o.person !== 'all' ? o.person : '';
    var personName = personKey ? (people[personKey] ? people[personKey].name : personKey.split('@')[0]) : '';
    var cap = function (s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; };
    personName = cap(personName);

    var rangeDays = []; for (var d = to; d >= from; d = addDays(d, -1)) rangeDays.push(d);
    var infos = rangeDays.map(dayInfo);
    var sum = function (f) { return infos.reduce(function (a, x) { return a + f(x); }, 0); };
    var tot = { opens: sum(function (x) { return x.opens; }), docs: sum(function (x) { return x.docs; }), actions: sum(function (x) { return x.actions; }), bridge: sum(function (x) { return x.bridge || 0; }) };
    var anyBridge = infos.some(function (x) { return x.bridge !== null; });
    var totEst = tot.docs + tot.bridge;
    var anyWrites = infos.some(function (x) { return x.writes !== null; });
    var writesTotal = sum(function (x) { return x.writes || 0; });

    // Health pill.
    var health;
    var lastOk = status && status.lastOkAt ? status.lastOkAt : 0, lastRun = status && status.lastRunAt ? status.lastRunAt : 0;
    if (!status) health = { key: 'none', word: 'No sync recorded yet', line: '', error: '' };
    else {
      var bad = !!(status.error && String(status.error).length) || !lastOk || nowMs - lastOk > HEALTH_MS;
      health = {
        key: bad ? 'bad' : 'ok', word: bad ? 'Needs attention' : 'Healthy',
        line: 'Last run ' + (lastRun ? timeIn(lastRun, zone, nowMs) : 'unknown') + '. Last successful run ' + (lastOk ? timeIn(lastOk, zone, nowMs) : 'none yet') + '.',
        error: status.error ? String(status.error).slice(0, 300) : ''
      };
    }
    health.dot = health.key === 'ok' ? C.green : health.key === 'bad' ? C.red : '#8a93a6';
    health.color = health.key === 'ok' ? C.greenT : health.key === 'bad' ? C.redT : 'var(--mut)';
    health.bg = health.key === 'bad' ? C.redBg : 'var(--wid)';
    health.errBg = C.redBg; health.errColor = C.redT;

    // Tiles.
    function tile(title, big, of, pct, note, wait, limit) {
      var m = pct == null ? ['', ''] : meter(pct, C);
      return { title: title, big: big, of: of || '', hasOf: !!of, hasBar: pct != null && !wait, pct: pct == null ? '' : pct + '%', pctColor: m[1], barColor: m[0], barW: pct == null ? '0%' : Math.min(100, pct) + '%', barLabel: pct == null ? '' : pct + ' percent of the free amount used', note: note || '', hasNote: !!note, wait: !!wait, hasBig: !wait, track: C.track };
    }
    var tiles = [];
    var syncNote = function (dash, sync) { return syncWaiting || !anyBridge ? 'Dashboard reads only: ' + num(dash) + '. Sync reads appear after the new sync script.' : 'Dashboard reads: ' + num(dash) + '. Sync: ' + num(sync) + '.'; };
    if (personKey) {
      var pd = 0, po = 0, pa = 0;
      infos.forEach(function (x) { var b = x.by[personKey]; if (b) { pd += b.docs; po += b.opens; pa += b.actions; } });
      tiles.push(tile('Reads by ' + personName + ' (estimate)', num(pd), '', null, pctOf(pd, totEst) + '% of all reads in the range.'));
      tiles.push(tile('Dashboard opens', num(po), '', null, ''));
      tiles.push(tile('Actions', num(pa), '', null, ''));
      var personTot = { opens: po, docs: pd, actions: pa };
    } else if (single) {
      var when = from === today ? 'today' : from === addDays(today, -1) ? 'yesterday' : 'on ' + dayLabel(from);
      tiles.push(tile('Reads ' + when + ' (estimate)', num(totEst), 'of ' + num(FREE_READS) + ' free', pctOf(totEst, FREE_READS), syncNote(tot.docs, tot.bridge)));
      var w1 = infos[0].writes;
      tiles.push(w1 === null ? tile('Writes ' + when + ' (sync)', '', '', null, 'Waiting for the new sync script', true) : tile('Writes ' + when + ' (sync)', num(w1), 'of ' + num(FREE_WRITES) + ' free', pctOf(w1, FREE_WRITES), ''));
    } else {
      var best = infos.reduce(function (a, x) { return x.est > a.est ? x : a; }, { est: -1 });
      var over = infos.filter(function (x) { return pctOf(x.est, FREE_READS) >= 80; }).length;
      var per = infos.length ? Math.round(totEst / infos.length) : 0;
      tiles.push(tile('Reads in the range (estimate)', num(totEst), '', null, 'About ' + num(per) + ' a day. ' + syncNote(tot.docs, tot.bridge)));
      tiles.push(tile('Busiest day', num(Math.max(0, best.est)), 'of ' + num(FREE_READS) + ' free', pctOf(Math.max(0, best.est), FREE_READS), (best.day ? dayLabel(best.day) + '. ' : '') + (over ? over + (over === 1 ? ' day passed' : ' days passed') + ' 80% of the free amount.' : 'No day passed 80% of the free amount.')));
      tiles.push(anyWrites ? tile('Writes in the range (sync)', num(writesTotal), '', null, '') : tile('Writes in the range (sync)', '', '', null, 'Waiting for the new sync script', true));
    }

    // By person.
    var rows = [];
    var ids = personKey ? [personKey] : Object.keys(people);
    ids.forEach(function (email) {
      var r = { name: personName && email === personKey ? personName : cap(people[email] ? people[email].name : email), email: email, opens: 0, docs: 0, actions: 0, last: 0 };
      infos.forEach(function (x) { var b = x.by[email]; if (b) { r.opens += b.opens; r.docs += b.docs; r.actions += b.actions; r.last = Math.max(r.last, b.last); } });
      rows.push(r);
    });
    rows.sort(function (a, b) { return b.docs - a.docs || a.name.localeCompare(b.name); });
    var personRows = rows.map(function (r) {
      var sh = pctOf(r.docs, totEst);
      return { name: r.name, italic: false, opens: num(r.opens), docs: num(r.docs), reads: num(r.docs), actions: num(r.actions), last: r.last ? timeIn(r.last, zone, nowMs) : 'No visit', share: sh, shareText: sh + '%', shareW: Math.min(100, sh) + '%', hasShare: true, mine: r.email, fs: 'normal', color: 'inherit', nameFw: '600', meta: plural(r.opens, 'open', 'opens') + ', ' + plural(r.actions, 'action', 'actions') };
    });
    if (!personKey) {
      var sysWait = syncWaiting || !anyBridge;
      var ssh = pctOf(tot.bridge, totEst);
      personRows.push({ name: 'System (sync)', italic: true, opens: 'n/a', docs: 'n/a', reads: sysWait ? 'Waiting' : num(tot.bridge), actions: 'n/a', last: sysWait ? 'Waiting for the new sync script' : (lastRun ? 'Last run ' + timeIn(lastRun, zone, nowMs) : 'n/a'), share: ssh, shareText: sysWait ? 'Waiting' : ssh + '%', shareW: sysWait ? '0%' : Math.min(100, ssh) + '%', hasShare: !sysWait, mine: '', fs: 'italic', color: 'var(--mut)', nameFw: '400', meta: '' });
    }
    var pp = pager(personRows.length, o.sizeP, o.pageP);
    var pTotal = personKey ? { name: 'Total (' + personName + ' only)', opens: num(personTot.opens), docs: num(personTot.docs), reads: num(personTot.docs), actions: num(personTot.actions) }
      : { name: 'Total', opens: num(tot.opens), docs: num(tot.docs), reads: num(totEst), actions: num(tot.actions) };
    var personNoun = personRows.length === 1 ? 'person' : 'people';

    // By day. A single day range shows the heatmap on the desktop page, and the last 14 days on the phone page.
    var dayList = single ? Array.from({ length: 14 }, function (_, i) { return addDays(today, -i); }).map(dayInfo) : infos;
    var dayRows = dayList.map(function (x) {
      var p = personKey ? (x.by[personKey] || { opens: 0, docs: 0 }) : null;
      var est = personKey ? p.docs : x.est;
      var sh = personKey ? pctOf(p.docs, x.est) : pctOf(x.est, FREE_READS);
      return {
        label: dayLabel(x.day) + (x.day === today ? ' (today)' : ''), short: dayLabel(x.day), bold: x.day === today, fw: x.day === today ? '600' : '400', syncColor: x.bridge === null ? 'var(--mut)' : 'inherit',
        opens: num(personKey ? p.opens : x.opens), opensText: plural(personKey ? p.opens : x.opens, 'open', 'opens'), docs: num(personKey ? p.docs : x.docs),
        sync: x.bridge === null ? 'Waiting' : num(x.bridge), syncWait: x.bridge === null, reads: num(est), share: sh, shareText: sh + '%', shareW: Math.min(100, sh) + '%', day: x.day
      };
    });
    var dp = pager(dayRows.length, o.sizeD, o.pageD);
    var dayNoun = dayRows.length === 1 ? 'day' : 'days';

    // Heatmap.
    var gs = gridStart(today, o.weekStart), heat = { weeks: [], dows: [], legend: [] }, first = o.weekStart === 'Monday' ? 1 : 0;
    for (var i = 0; i < 7; i++) heat.dows.push(DOW[(first + i) % 7]);
    for (var wk = 0; wk < 5; wk++) {
      var week = { label: dayLabel(addDays(gs, wk * 7)), cells: [] };
      for (var k = 0; k < 7; k++) {
        var ymd = addDays(gs, wk * 7 + k), dn = String(+ymd.slice(8));
        if (ymd > today) { week.cells.push({ day: ymd, num: dn, future: true, filled: false, aria: dayLabel(ymd) + ', no data yet', bg: 'transparent', fg: C.track, border: '1px dashed ' + (o.dark ? '#2c3545' : '#dfe3ec'), outline: 'none', pct: '', t1: '', t2: '', t3: '' }); continue; }
        var x = dayInfo(ymd), est = personKey ? (x.by[personKey] ? x.by[personKey].docs : 0) : x.est, opensN = personKey ? (x.by[personKey] ? x.by[personKey].opens : 0) : x.opens;
        var pc = pctOf(est, FREE_READS), st = C.steps[step(pc)];
        var t1 = dayLabel(ymd), t2 = num(est) + ' reads, ' + pc + '% of the free amount', t3 = opensN + (opensN === 1 ? ' open' : ' opens');
        week.cells.push({ day: ymd, num: dn, future: false, filled: true, aria: t1 + ', ' + t2 + ', ' + t3, bg: st[0], fg: st[1], border: '1px solid transparent', pct: pc + '%', t1: t1, t2: t2, t3: t3, step: step(pc),
          outline: ymd === today ? '2px solid ' + (o.dark ? '#e8ecf3' : '#131a2a') : (single && ymd === from ? '2px solid ' + (o.dark ? '#8fb4ff' : '#2f4bd8') : 'none') });
      }
      heat.weeks.push(week);
    }
    ['0 to 19%', '20 to 39%', '40 to 59%', '60 to 79%', '80% or more'].forEach(function (n, j) { heat.legend.push({ name: n, bg: C.steps[j][0] }); });

    // Record counts.
    var cn = data.counts || {};
    var counts = [['tasks', 'tasks'], ['contacts', 'contacts'], ['deals', 'deals'], ['log', 'Change Log lines']].filter(function (c) { return typeof cn[c[0]] === 'number'; })
      .map(function (c) { return { n: num(cn[c[0]]), label: c[1] }; });

    return {
      range: { from: from, to: to, single: single, label: single ? dayLabel(from) : dayLabel(from) + ' to ' + dayLabel(to) },
      personName: personName, personOpts: Object.keys(people).map(function (e) { return { v: e, label: cap(people[e].name) }; }).sort(function (a, b) { return a.label.localeCompare(b.label); }),
      health: health, syncWaiting: syncWaiting, tiles: tiles,
      persons: { rows: personRows.slice(pp.from, pp.to), total: pTotal, pager: pp, count: personRows.length, countLabel: personRows.length + ' ' + personNoun, note: personKey ? 'The System (sync) row shows when All people is selected.' : '', title: 'By person' },
      days: { rows: dayRows.slice(dp.from, dp.to), pager: dp, count: dayRows.length, countLabel: dayRows.length + ' ' + dayNoun, title: personKey ? 'By day, ' + personName : single ? 'By day, recent days' : 'By day' },
      heat: heat, counts: counts, colors: C
    };
  }

  var api = { FREE_READS: FREE_READS, FREE_WRITES: FREE_WRITES, MAX_DAYS: MAX_DAYS, SIZES: SIZES, range: range, validateCustom: validateCustom, neededFrom: neededFrom, gridStart: gridStart, pager: pager, build: build, addDays: addDays, diffDays: diffDays, dayLabel: dayLabel, dayLabelYear: dayLabelYear, pacificToday: pacificToday, step: step, num: num };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.OpsUsage = api;
})(typeof window !== 'undefined' ? window : globalThis);
