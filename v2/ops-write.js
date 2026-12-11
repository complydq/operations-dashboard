// Write back model for the Operations Dashboard (v01.00.34: tasks, notes, contacts, deals, appointments). Plain functions, no page or database code.
// The page collects edits as a draft, shows a summary window, and turns the confirmed draft into queue items for the sync script.
(function (root) {
  var FIELD_LABEL = { title: 'Title', desc: 'Description', due: 'Due Date', status: 'Status' };
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function dueText(ymd) {
    if (!ymd) return 'No due date';
    var p = String(ymd).split('-');
    if (p.length !== 3) return String(ymd);
    return MON[+p[1] - 1] + ' ' + (+p[2]) + ', ' + p[0];
  }
  function clip(s, n) { s = String(s == null ? '' : s); return s.length > n ? s.slice(0, n) + '...' : s; }
  function shown(field, v) {
    if (field === 'due') return dueText(v);
    if (field === 'desc') return v ? clip(v, 200) : 'No description';
    if (field === 'title') return v ? clip(v, 200) : 'No title';
    return v == null || v === '' ? 'None' : String(v);
  }

  // Only the fields that differ from the saved task count as changes. A GHL task has the statuses Open and Done.
  function taskChanges(task, draft) {
    var out = {};
    ['title', 'desc', 'due', 'status'].forEach(function (k) {
      if (draft && Object.prototype.hasOwnProperty.call(draft, k) && String(draft[k] == null ? '' : draft[k]) !== String(task[k] == null ? '' : task[k])) out[k] = draft[k];
    });
    return out;
  }

  // Returns '' when the draft can be saved, or the message to show.
  function validateTask(task, changes) {
    if (Object.prototype.hasOwnProperty.call(changes, 'title') && !String(changes.title).trim()) return 'The title cannot be empty.';
    if (Object.prototype.hasOwnProperty.call(changes, 'due') && changes.due && !/^\d{4}-\d{2}-\d{2}$/.test(changes.due)) return 'Enter the due date as a full date.';
    if (Object.prototype.hasOwnProperty.call(changes, 'status') && ['Open', 'Done'].indexOf(changes.status) < 0) return 'GoHighLevel tasks use the statuses Open and Done.';
    return '';
  }

  function taskRows(task, changes) {
    return ['title', 'desc', 'due', 'status'].filter(function (k) { return Object.prototype.hasOwnProperty.call(changes, k); })
      .map(function (k) { return { field: FIELD_LABEL[k], from: shown(k, task[k]), to: shown(k, changes[k]) }; });
  }

  // The queue items for an edit of an existing GHL task. One update for title, description, and due date, then complete or reopen.
  function taskItems(task, changes) {
    var items = [], base = { account: task.account, contactId: task.cid || '', taskId: task.id };
    var payload = {};
    ['title', 'desc', 'due'].forEach(function (k) { if (Object.prototype.hasOwnProperty.call(changes, k)) payload[k] = changes[k] == null ? '' : changes[k]; });
    if (Object.keys(payload).length) {
      if (Object.prototype.hasOwnProperty.call(changes, 'due')) payload.baseDue = task.due || '';
      items.push(Object.assign({ type: 'task.update', payload: payload }, base));
    }
    if (Object.prototype.hasOwnProperty.call(changes, 'status')) items.push(Object.assign({ type: changes.status === 'Done' ? 'task.complete' : 'task.reopen', payload: {} }, base));
    return items;
  }

  function createItem(contact, fields) {
    return { type: 'task.create', account: contact.account, contactId: contact.id, taskId: '', payload: { title: String(fields.title || '').trim(), desc: String(fields.desc || ''), due: fields.due || '' } };
  }
  function createRows(contact, fields) {
    return [{ field: 'Contact', from: '', to: contact.name || contact.id }, { field: 'Title', from: '', to: shown('title', fields.title) }, { field: 'Description', from: '', to: shown('desc', fields.desc) }, { field: 'Due Date', from: '', to: shown('due', fields.due) }];
  }
  function validateCreate(contact, fields) {
    if (!contact || !contact.id || !contact.account) return 'Choose a GoHighLevel contact.';
    if (!String(fields.title || '').trim()) return 'The title cannot be empty.';
    if (fields.due && !/^\d{4}-\d{2}-\d{2}$/.test(fields.due)) return 'Enter the due date as a full date.';
    return '';
  }
  function noteItem(contact, text) {
    return { type: 'note.add', account: contact.account, contactId: contact.id, taskId: '', payload: { text: String(text).trim() } };
  }
  function noteRows(contact, text) {
    return [{ field: 'Contact', from: '', to: contact.name || contact.id }, { field: 'Note', from: '', to: clip(String(text).trim(), 400) }];
  }
  function validateNote(contact, text) {
    if (!contact || !contact.id || !contact.account) return 'Choose a GoHighLevel contact.';
    if (!String(text || '').trim()) return 'The note cannot be empty.';
    if (String(text).length > 4000) return 'The note is too long (4,000 characters at most).';
    return '';
  }

  var ACCOUNT_LABEL = { OSAGE: 'Osage', COMPLYDQ: 'ComplyDQ', MAGIS: 'Magis Courts' };
  function accountLabel(a) { return ACCOUNT_LABEL[a] || a || ''; }

  // The line under a task or a note that shows where a queued change stands. q is { status, error }.
  function stateLine(q) {
    if (!q) return { key: 'none', text: '' };
    if (q.status === 'Pending') return { key: 'pending', text: 'Waiting to send to GoHighLevel' };
    if (q.status === 'Sending') return { key: 'sending', text: 'Sending to GoHighLevel' };
    if (q.status === 'Saved') return { key: 'saved', text: 'Saved to GoHighLevel' };
    if (q.status === 'Failed') return { key: 'failed', text: 'Not sent to GoHighLevel. ' + clip(q.error || 'Try again.', 240) };
    return { key: 'none', text: '' };
  }


  // ---- Contacts, deals, and appointments (v01.00.34) ----
  var DEAL_STATUS = { open: 'Open', won: 'Won', lost: 'Lost', abandoned: 'Abandoned' };
  var ZONE_LABEL = { 'America/Chicago': 'Central Time', 'America/New_York': 'Eastern Time', 'America/Los_Angeles': 'Pacific Time', 'Asia/Manila': 'Philippine Time' };
  function zoneLabel(z) { return ZONE_LABEL[z] || z || ''; }
  function tagList(text) {
    var seen = {}, out = [];
    String(text == null ? '' : text).split(',').forEach(function (t) { t = t.trim(); if (t && !seen[t.toLowerCase()]) { seen[t.toLowerCase()] = true; out.push(t); } });
    return out;
  }
  function plain(v) { return v == null || v === '' ? 'Not set' : String(v); }

  // Offset of a zone from UTC in minutes at a given UTC instant.
  function zoneOffset(ms, zone) {
    var p = {}; new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
      .formatToParts(new Date(ms)).forEach(function (x) { p[x.type] = x.value; });
    return (Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - Math.floor(ms / 1000) * 1000) / 60000;
  }
  // 'YYYY-MM-DDTHH:mm' on the wall clock of the zone becomes a UTC ISO string. '' when the text is not a date and time.
  function zonedToIso(local, zone) {
    var m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(String(local || ''));
    if (!m) return '';
    var asUtc = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
    var off = zoneOffset(asUtc, zone), ms = asUtc - off * 60000;
    var off2 = zoneOffset(ms, zone); if (off2 !== off) ms = asUtc - off2 * 60000;
    return new Date(ms).toISOString();
  }
  // A UTC ISO string becomes 'YYYY-MM-DDTHH:mm' on the wall clock of the zone.
  function isoToLocal(iso, zone) {
    var ms = new Date(iso || '').getTime(); if (!ms) return '';
    var p = {}; new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
      .formatToParts(new Date(ms)).forEach(function (x) { p[x.type] = x.value; });
    return p.year + '-' + p.month + '-' + p.day + 'T' + p.hour + ':' + p.minute;
  }
  function whenText(iso, zone) {
    var l = isoToLocal(iso, zone); if (!l) return 'No time set';
    var d = l.slice(0, 10), h = +l.slice(11, 13), mi = l.slice(14, 16), ap = h >= 12 ? 'PM' : 'AM', h12 = h % 12 || 12;
    return dueText(d) + ', ' + h12 + ':' + mi + ' ' + ap + ' (' + zoneLabel(zone) + ')';
  }

  // Contact. base and draft hold firstName, lastName, email, phone, company, assignedTo, and tagsText.
  function contactChanges(base, draft) {
    var out = { fields: {}, add: [], remove: [] };
    ['firstName', 'lastName', 'email', 'phone', 'company', 'assignedTo'].forEach(function (k) {
      if (draft && Object.prototype.hasOwnProperty.call(draft, k) && String(draft[k] == null ? '' : draft[k]).trim() !== String(base[k] == null ? '' : base[k]).trim()) out.fields[k] = String(draft[k] == null ? '' : draft[k]).trim();
    });
    if (draft && Object.prototype.hasOwnProperty.call(draft, 'tagsText')) {
      var oldT = (base.tags || []).map(String), newT = tagList(draft.tagsText), low = function (a) { return a.map(function (x) { return x.toLowerCase(); }); };
      out.add = newT.filter(function (t) { return low(oldT).indexOf(t.toLowerCase()) < 0; });
      out.remove = oldT.filter(function (t) { return low(newT).indexOf(t.toLowerCase()) < 0; });
    }
    return out;
  }
  function contactHasChanges(ch) { return !!(Object.keys(ch.fields).length || ch.add.length || ch.remove.length); }
  function validateContact(base, ch) {
    var f = ch.fields;
    var first = Object.prototype.hasOwnProperty.call(f, 'firstName') ? f.firstName : base.firstName, last = Object.prototype.hasOwnProperty.call(f, 'lastName') ? f.lastName : base.lastName;
    if ((Object.prototype.hasOwnProperty.call(f, 'firstName') || Object.prototype.hasOwnProperty.call(f, 'lastName')) && !String(first || '').trim() && !String(last || '').trim()) return 'The contact needs a first or last name.';
    if (f.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email)) return 'Enter a full email address, such as name@company.com.';
    if (f.phone && !/^[+()\-.\s\d]{7,25}$/.test(f.phone)) return 'Enter the phone number with digits and + ( ) - only.';
    if (ch.add.some(function (t) { return t.length > 60; })) return 'A tag can have 60 characters at most.';
    return '';
  }
  var CONTACT_LABEL = { firstName: 'First Name', lastName: 'Last Name', email: 'Email', phone: 'Phone', company: 'Company', assignedTo: 'Contact Owner' };
  function contactRows(base, ch, ownerName) {
    var rows = Object.keys(CONTACT_LABEL).filter(function (k) { return Object.prototype.hasOwnProperty.call(ch.fields, k); }).map(function (k) {
      var from = base[k], to = ch.fields[k];
      if (k === 'assignedTo' && ownerName) { from = from ? ownerName(from) : ''; to = to ? ownerName(to) : ''; }
      return { field: CONTACT_LABEL[k], from: plain(from), to: plain(to) };
    });
    if (ch.add.length) rows.push({ field: 'Tags Added', from: '', to: ch.add.join(', ') });
    if (ch.remove.length) rows.push({ field: 'Tags Removed', from: '', to: ch.remove.join(', ') });
    return rows;
  }
  function contactItems(contact, ch) {
    var items = [], base = { account: contact.account, contactId: contact.id, taskId: '' };
    if (Object.keys(ch.fields).length) items.push(Object.assign({ type: 'contact.update', payload: ch.fields }, base));
    if (ch.add.length || ch.remove.length) items.push(Object.assign({ type: 'contact.tags', payload: { add: ch.add, remove: ch.remove } }, base));
    return items;
  }

  // Deal. base is the stored deal. draft holds stage ('pipelineId::stageId'), status, and value (text).
  function dealChanges(base, draft, refs) {
    var out = {};
    var cur = (base.pipelineId || '') + '::' + (base.stageId || '');
    if (draft && draft.stage && draft.stage !== cur) {
      var ps = draft.stage.split('::'), names = stageNames(refs, ps[0], ps[1]);
      out.stage = { pipelineId: ps[0], stageId: ps[1], stageName: names.stage, pipelineName: names.pipeline };
    }
    if (draft && draft.status && draft.status !== (base.status || 'open')) out.status = draft.status;
    if (draft && draft.value !== undefined && String(draft.value).trim() !== String(base.value == null ? '' : base.value).trim() && String(draft.value).trim() !== '') out.value = String(draft.value).trim();
    return out;
  }
  function stageNames(refs, pid, sid) {
    var res = { pipeline: '', stage: '' };
    ((refs && refs.pipelines) || []).forEach(function (p) { if (p.id === pid) { res.pipeline = p.name; (p.stages || []).forEach(function (s) { if (s.id === sid) res.stage = s.name; }); } });
    return res;
  }
  function validateDeal(base, ch) {
    if (!base.contactId) return 'This deal has no contact in GoHighLevel, so the dashboard cannot change it.';
    if (Object.prototype.hasOwnProperty.call(ch, 'value')) {
      var n = Number(ch.value);
      if (!isFinite(n) || n < 0 || !/^\d+(\.\d{1,2})?$/.test(ch.value)) return 'Enter the deal value as a number of zero or more, such as 2500 or 2500.50.';
    }
    if (ch.status && !DEAL_STATUS[ch.status]) return 'Choose Open, Won, Lost, or Abandoned.';
    return '';
  }
  function money(v) { var n = Number(v); return isFinite(n) ? '$' + n.toLocaleString('en-US', { maximumFractionDigits: 2 }) : plain(v); }
  function dealRows(base, ch) {
    var rows = [];
    if (ch.stage) rows.push({ field: 'Pipeline Stage', from: plain(base.stage), to: ch.stage.stageName || 'Selected stage' });
    if (ch.status) rows.push({ field: 'Status', from: DEAL_STATUS[base.status || 'open'] || plain(base.status), to: DEAL_STATUS[ch.status] });
    if (Object.prototype.hasOwnProperty.call(ch, 'value')) rows.push({ field: 'Deal Value', from: money(base.value || 0), to: money(ch.value) });
    return rows;
  }
  function dealItems(deal, ch) {
    var items = [], base = { account: deal.account, contactId: deal.contactId, taskId: deal.id };
    if (ch.stage || Object.prototype.hasOwnProperty.call(ch, 'value')) {
      var p = { dealId: deal.id };
      if (ch.stage) { p.pipelineId = ch.stage.pipelineId; p.stageId = ch.stage.stageId; p.stageName = ch.stage.stageName; p.pipelineName = ch.stage.pipelineName; }
      if (Object.prototype.hasOwnProperty.call(ch, 'value')) p.value = Number(ch.value);
      items.push(Object.assign({ type: 'deal.update', payload: p }, base));
    }
    if (ch.status) items.push(Object.assign({ type: 'deal.status', payload: { dealId: deal.id, status: ch.status } }, base));
    return items;
  }

  // Appointment. Times arrive as 'YYYY-MM-DDTHH:mm' on the page clock and leave as UTC ISO strings.
  function validateAppt(f, zone, creating) {
    if (!String(f.title || '').trim()) return 'The appointment needs a title.';
    if (creating && !f.calendarId) return 'Choose a calendar.';
    var s = zonedToIso(f.start, zone), e = zonedToIso(f.end, zone);
    if (!s || !e) return 'Enter a start and an end date and time.';
    if (new Date(e).getTime() <= new Date(s).getTime()) return 'The end must come after the start.';
    return '';
  }
  function apptChanges(base, f, zone) {
    var out = {};
    if (String(f.title || '').trim() !== String(base.title || '').trim()) out.title = String(f.title).trim();
    var s = zonedToIso(f.start, zone), e = zonedToIso(f.end, zone);
    if (s && new Date(s).getTime() !== new Date(base.start || '').getTime()) out.start = s;
    if (e && new Date(e).getTime() !== new Date(base.end || '').getTime()) out.end = e;
    return out;
  }
  function apptRows(base, ch, zone) {
    var rows = [];
    if (Object.prototype.hasOwnProperty.call(ch, 'title')) rows.push({ field: 'Title', from: plain(base.title), to: ch.title });
    if (ch.start) rows.push({ field: 'Start', from: base.start ? whenText(base.start, zone) : 'Not set', to: whenText(ch.start, zone) });
    if (ch.end) rows.push({ field: 'End', from: base.end ? whenText(base.end, zone) : 'Not set', to: whenText(ch.end, zone) });
    return rows;
  }
  function apptUpdateItem(appt, ch) { return { type: 'appointment.update', account: appt.account, contactId: appt.contactId, taskId: appt.id, payload: Object.assign({ appointmentId: appt.id }, ch) }; }
  function apptCancelItem(appt) { return { type: 'appointment.cancel', account: appt.account, contactId: appt.contactId, taskId: appt.id, payload: { appointmentId: appt.id } }; }
  function apptCreateItem(contact, f, zone, calendarName) {
    return { type: 'appointment.create', account: contact.account, contactId: contact.id, taskId: '',
      payload: { calendarId: f.calendarId, calendarName: calendarName || '', title: String(f.title).trim(), start: zonedToIso(f.start, zone), end: zonedToIso(f.end, zone) } };
  }
  function apptCreateRows(contact, f, zone, calendarName) {
    return [{ field: 'Contact', from: '', to: contact.name || contact.id }, { field: 'Calendar', from: '', to: calendarName || 'Selected calendar' }, { field: 'Title', from: '', to: String(f.title).trim() },
      { field: 'Start', from: '', to: whenText(zonedToIso(f.start, zone), zone) }, { field: 'End', from: '', to: whenText(zonedToIso(f.end, zone), zone) }];
  }
  function apptCancelRows(appt, zone) {
    return [{ field: 'Appointment', from: '', to: plain(appt.title) }, { field: 'When', from: '', to: whenText(appt.start, zone) }, { field: 'Status', from: plain(appt.status || 'confirmed'), to: 'Cancelled' }];
  }
  // Short text for a user id from a refs object.
  function userName(refs, id) { var u = ((refs && refs.users) || []).filter(function (x) { return x.id === id; })[0]; return u ? u.name : (id || ''); }

  var api = { zoneLabel: zoneLabel, tagList: tagList, zonedToIso: zonedToIso, isoToLocal: isoToLocal, whenText: whenText, contactChanges: contactChanges, contactHasChanges: contactHasChanges, validateContact: validateContact, contactRows: contactRows, contactItems: contactItems, dealChanges: dealChanges, validateDeal: validateDeal, dealRows: dealRows, dealItems: dealItems, stageNames: stageNames, validateAppt: validateAppt, apptChanges: apptChanges, apptRows: apptRows, apptUpdateItem: apptUpdateItem, apptCancelItem: apptCancelItem, apptCreateItem: apptCreateItem, apptCreateRows: apptCreateRows, apptCancelRows: apptCancelRows, userName: userName, DEAL_STATUS: DEAL_STATUS, dueText: dueText, taskChanges: taskChanges, validateTask: validateTask, taskRows: taskRows, taskItems: taskItems, createItem: createItem, createRows: createRows, validateCreate: validateCreate, noteItem: noteItem, noteRows: noteRows, validateNote: validateNote, accountLabel: accountLabel, stateLine: stateLine };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.OpsWrite = api;
})(typeof window !== 'undefined' ? window : globalThis);
