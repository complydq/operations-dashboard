// Live task data for the page. Reads and writes Firestore. Starts only after an approved sign in.
// v01.00.31: counts usage per person per Pacific day (usageUser), loads contacts only when the page asks, and reads usage for the Usage tab.
// v01.00.32: the Usage tab reads a just saved last seen time as an estimate.
// v01.00.33: write back. A person with the ghlWrite page key queues changes for GoHighLevel (changeQueue) and watches each item.
import { collection, doc, onSnapshot, getDoc, getDocs, getCountFromServer, setDoc, updateDoc, serverTimestamp, increment, documentId, query, orderBy, limit, where }
  from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js';
import { db } from './auth-gate.js';
import { applyOverlays, buildOverlayWrite, applyNotes } from './ops-overlay.js';

let stop = null;
let stopSettings = null;
let stopLog = null;
let stopContacts = null;
let stopDeals = null;
let stopAccess = null;
let stopOverlays = null;
let stopNotes = null;
let baseTasks = [];
let overlays = {};
let basePeople = [];
let notesBy = {};
let current = { tasks: [], settings: null, log: [], people: [], deals: [], error: '' };
const push = (patch) => { current = Object.assign({}, current, patch); window.OpsData.emit(current); };
let who = '';
let queueStops = {};
let session = null; // The signed in person's access and helpers, kept for the lazy contact listeners.
let stopAppts = null, apptsBase = [], stopTaskLists = null;
let mergeTasksNow = () => {};
let chunkTasks = [], docTasks = [], detailTasks = {}, stopTaskDetail = null, stopContactDetail = null, detailBy = {}, detailId = '';
let contactsState = 'idle'; // idle, loading, ready

// ---- Usage counting (v01.00.31). Counts only opens, records loaded, actions, and last seen. Never page names or content. ----
const FIRST_FLUSH_MS = 8000;
const FLUSH_EVERY_MS = 300000;
const usage = { docs: 0, actions: 0, sentOpen: false, busy: null, first: null, every: null, onHide: null };
export function pacificDay(d) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d || new Date());
}
const countDocs = (n) => { if (n > 0) usage.docs += n; };
const countAction = () => { usage.actions += 1; };
// Adds the counts gathered since the last flush to the person's document for the current Pacific day.
// A write grows opens by 0 or 1, records by up to 20,000, and actions by up to 50 (the rules limits). Any remainder waits for the next flush.
export function flushUsage() {
  if (!who) return Promise.resolve(false);
  if (usage.busy) return usage.busy;
  const o = usage.sentOpen ? 0 : 1, docs = Math.min(usage.docs, 20000), acts = Math.min(usage.actions, 50);
  usage.sentOpen = true; usage.docs -= docs; usage.actions -= acts;
  const day = pacificDay();
  const name = (window.OpsAuth && window.OpsAuth.first && window.OpsAuth.first()) || who.split('@')[0];
  usage.busy = setDoc(doc(db, 'usageUser', day + '__' + who.toLowerCase()), {
    day, email: who.toLowerCase(), name, opens: increment(o), docsLoaded: increment(docs), actions: increment(acts), lastSeen: serverTimestamp(), updatedAt: serverTimestamp()
  }, { merge: true }).then(() => true, () => { usage.sentOpen = usage.sentOpen && o === 0; usage.docs += docs; usage.actions += acts; return false; })
    .then((v) => { usage.busy = null; return v; });
  return usage.busy;
}
function startUsage() {
  stopUsage();
  usage.first = setTimeout(() => { flushUsage(); }, FIRST_FLUSH_MS);
  usage.every = setInterval(() => { if (typeof document === 'undefined' || document.visibilityState !== 'hidden') flushUsage(); }, FLUSH_EVERY_MS);
  if (typeof document !== 'undefined' && document.addEventListener) {
    usage.onHide = () => { if (document.visibilityState === 'hidden') flushUsage(); };
    document.addEventListener('visibilitychange', usage.onHide);
  }
}
function stopUsage() {
  if (usage.first) clearTimeout(usage.first);
  if (usage.every) clearInterval(usage.every);
  if (usage.onHide && typeof document !== 'undefined') document.removeEventListener('visibilitychange', usage.onHide);
  usage.first = usage.every = usage.onHide = null;
}
export function usageSnapshot() { return { docs: usage.docs, actions: usage.actions, sentOpen: usage.sentOpen }; }

// Reads the usage documents for the Usage tab (days are Pacific dates, YYYY-MM-DD, inclusive), the sync status,
// and the record counts. A count that the person cannot read stays null.
async function loadUsage(from, to) {
  const count = (name) => getCountFromServer(collection(db, name)).then((s) => s.data().count, () => null);
  const [u, d, s, tasks, contacts, deals, log, rosterSnap] = await Promise.all([
    getDocs(query(collection(db, 'usageUser'), where('day', '>=', from), where('day', '<=', to))),
    getDocs(query(collection(db, 'usageDaily'), where(documentId(), '>=', from), where(documentId(), '<=', to))),
    getDoc(doc(db, 'dashboardState', 'syncStatus')),
    count('tasks'), count('contacts'), count('deals'), count('activity'),
    getDoc(doc(db, 'dashboardState', 'roster')).then((x) => x, () => null)
  ]);
  countDocs(u.size + d.size + 1);
  const ms = (v) => (v && v.toMillis ? v.toMillis() : 0);
  const st = s.exists() ? s.data() : null;
  // A write that the server has not confirmed yet reads its server time as an estimate (not as empty), and the last seen time falls back to updatedAt.
  const est = { serverTimestamps: 'estimate' };
  return {
    users: u.docs.map((x) => { const v = x.data(est); return { day: v.day, email: v.email, name: v.name || '', opens: v.opens || 0, docsLoaded: v.docsLoaded || 0, actions: v.actions || 0, lastSeen: ms(v.lastSeen) || ms(v.updatedAt) }; }),
    daily: d.docs.map((x) => { const v = x.data(); return { day: x.id, bridgeReads: typeof v.bridgeReads === 'number' ? v.bridgeReads : null, bridgeWrites: typeof v.bridgeWrites === 'number' ? v.bridgeWrites : null }; }),
    status: st ? { lastRunAt: ms(st.lastRunAt), lastOkAt: ms(st.lastOkAt), error: typeof st.error === 'string' ? st.error : '', fsReads: typeof st.fsReads === 'number' ? st.fsReads : null, fsWrites: typeof st.fsWrites === 'number' ? st.fsWrites : null } : null,
    counts: { tasks, contacts, deals, log },
    roster: rosterSnap && rosterSnap.exists() && Array.isArray(rosterSnap.data().users) ? rosterSnap.data().users.map((x) => ({ email: String(x.email || ''), name: String(x.name || ''), enabled: x.enabled === true })) : null
  };
}

const clean = (o) => JSON.parse(JSON.stringify(o)); // Firestore refuses undefined values.

function toTask(d) {
  const x = d.data();
  return Object.assign(
    { desc: '', cid: '', sync: 'Saved', notes: [], subs: [] },
    clean(Object.assign({}, x, { createdAt: null, updatedAt: null })),
    { id: d.id }
  );
}

// v01.00.37: the page reads the list documents (a few documents that hold many records) instead of every record. One listener per query.
// build maps nothing: each document holds items { id: record }, and the rows are the items of all documents, once for each id.
function listenChunks(queries, onAll, onErr) {
  const parts = queries.map(() => []);
  const stops = queries.map((q, i) => onSnapshot(q, (snap) => {
    parts[i] = snap.docs;
    countDocs(snap.metadata.fromCache ? 0 : snap.docChanges().length);
    const seen = {}, rows = [];
    [].concat(...parts).forEach((d) => {
      const it = d.data().items || {};
      Object.keys(it).forEach((id) => { if (!seen[id]) { seen[id] = 1; rows.push(Object.assign({}, clean(it[id]), { id })); } });
    });
    onAll(rows);
  }, onErr));
  return () => stops.forEach((s) => s());
}

// Runs one listener per query and merges their documents by id. Firestore refuses a read that could return
// records the rules do not permit, so people with limited access listen with filters (one per owner or business).
function listenMerged(queries, build, onAll, onErr) {
  const parts = queries.map(() => []);
  const stops = queries.map((q, i) => onSnapshot(q, (snap) => {
    parts[i] = snap.docs;
    countDocs(snap.metadata.fromCache ? 0 : snap.docChanges().length);
    const seen = {};
    const docs = [].concat(...parts).filter((d) => (seen[d.id] ? false : (seen[d.id] = true)));
    onAll(docs.map(build));
  }, onErr));
  return () => stops.forEach((s) => s());
}

export function startData(email, access) {
  who = email;
  stopData(true);
  const a = access || { role: 'user', pages: [], businesses: [], taskScope: 'assigned', contactAccounts: [], ownerName: '' };
  const full = a.role === 'admin' || a.pages.indexOf('allTasks') >= 0;
  const has = (k) => a.pages.indexOf(k) >= 0;
  // v01.00.37: a person with full access or the business scope reads the task list documents (about 3 for each account) plus the
  // Dashboard tasks. A person limited to their own tasks reads those tasks directly, as before.
  const useLists = full || a.taskScope === 'business';
  const ownerQ = query(collection(db, 'tasks'), where('owner', '==', a.ownerName || '-'));
  const pushTasks = () => push({ tasks: applyOverlays(baseTasks, overlays).sort((x, y) => String(y.id).localeCompare(String(x.id))), error: '' });
  const mergeTasks = () => {
    const by = {};
    chunkTasks.forEach((t) => { by[t.id] = t; });
    docTasks.forEach((t) => { by[t.id] = t; });
    Object.keys(detailTasks).forEach((id) => { if (by[id]) by[id] = Object.assign({}, by[id], detailTasks[id]); });
    baseTasks = Object.keys(by).map((id) => by[id]);
    pushTasks();
  };
  mergeTasksNow = mergeTasks;
  const docQueries = useLists
    ? (full ? [query(collection(db, 'tasks'), where('src', '==', 'Dashboard'))]
      : [ownerQ].concat(a.businesses.map((b) => query(collection(db, 'tasks'), where('src', '==', 'Dashboard'), where('biz', '==', b)))))
    : [ownerQ];
  stop = listenMerged(docQueries, toTask, (list) => { docTasks = list; mergeTasks(); },
    () => { docTasks = []; chunkTasks = []; baseTasks = []; push({ tasks: [], error: 'Tasks could not load. Check your connection and reload.' }); });
  if (useLists) {
    const listQueries = full ? [collection(db, 'taskList')] : a.businesses.map((b) => query(collection(db, 'taskList'), where('biz', '==', b)));
    stopTaskLists = listenChunks(listQueries, (rows) => { chunkTasks = rows.map((r) => Object.assign({ desc: '', cid: '', sync: 'Saved', notes: [], subs: [] }, r)); mergeTasks(); },
      () => { chunkTasks = []; mergeTasks(); push({ error: 'Tasks could not load. Check your connection and reload.' }); });
  }
  // Saved dashboard edits to GHL tasks. People with limited access listen with the same filters as the tasks.
  const ovQueries = full ? [collection(db, 'taskOverlays')] : [query(collection(db, 'taskOverlays'), where('owner', '==', a.ownerName || '-'))]
    .concat(a.taskScope === 'business' ? a.businesses.map((b) => query(collection(db, 'taskOverlays'), where('biz', '==', b))) : []);
  stopOverlays = listenMerged(ovQueries, (d) => Object.assign({}, clean(d.data()), { id: d.id, updatedAt: null }),
    (list) => { overlays = {}; list.forEach((o) => { overlays[o.id] = o; }); pushTasks(); },
    () => { overlays = {}; pushTasks(); push({ error: 'Saved dashboard edits could not load. Reload and try again.' }); });
  const acctQueries = (name) => full ? [collection(db, name)] : a.contactAccounts.map((c) => query(collection(db, name), where('account', '==', c)));
  session = { a, full, has, acctQueries };
  contactsState = 'idle';
  push({ contactsState });
  startUsage();
  loadWriteState();
  // Settings for the signed in person. Read once at sign in.
  getDoc(doc(db, 'userPrefs', who.toLowerCase())).then((snap) => countDocs(snap.exists() ? 1 : 0) || push({ prefs: snap.exists() ? clean(snap.data()) : null, prefsLoaded: true }),
    () => push({ prefs: null, prefsLoaded: true, prefsError: true }));
  stopSettings = onSnapshot(doc(db, 'settings', 'main'), (snap) => {
    countDocs(snap.exists() ? 1 : 0);
    push({ settings: snap.exists() ? clean(snap.data()) : null });
  }, () => push({ settings: null }));
  if (has('changeLog')) {
    stopLog = onSnapshot(query(collection(db, 'activity'), orderBy('at', 'desc'), limit(500)), (snap) => {
      countDocs(snap.metadata.fromCache ? 0 : snap.docChanges().length);
      push({ log: snap.docs.map((x) => { const v = x.data(); return { text: v.text, id: v.taskId || '', aid: x.id, mine: v.by === who, at: v.at && v.at.toMillis ? v.at.toMillis() : Date.now() }; }) });
    }, () => push({ log: [] }));
  }
  if (a.role === 'admin' && window.OpsAccessAdmin) {
    stopAccess = onSnapshot(collection(db, 'userAccess'), (snap) => {
      countDocs(snap.metadata.fromCache ? 0 : snap.docChanges().length);
      window.OpsAccessAdmin.emit(snap.docs.map((d) => Object.assign({ email: d.id }, clean(d.data()))).sort((x, y) => x.email.localeCompare(y.email)));
    }, () => window.OpsAccessAdmin.emit([]));
  }
}

const full_ = (a) => a.role === 'admin' || a.pages.indexOf('allTasks') >= 0;
// Starts the contact, note and deal listeners the first time the page asks (v01.00.31). Later calls do nothing.
function loadContacts() {
  if (!session || contactsState !== 'idle') return;
  const { a, has, acctQueries } = session;
  if (!(has('contacts') || has('deals'))) return;
  contactsState = 'loading';
  push({ contactsState });
  const pushPeople = () => push({ people: applyNotes(basePeople.map((c) => (detailBy[c.id] ? Object.assign({}, c, detailBy[c.id], { hasDetail: true }) : c)), notesBy), contactsState });
  stopContacts = listenChunks(acctQueries('contactList'),
    (rows) => { basePeople = rows.map((r) => Object.assign({ name: '', company: '', email: '', phone: '', account: '', tags: [] }, r)); contactsState = 'ready'; pushPeople(); },
    () => { basePeople = []; contactsState = 'ready'; push({ people: [], contactsState, error: 'Contacts could not load. Check your connection and reload.' }); });
  // Notes added in the dashboard. GHL never receives these notes.
  if (has('contacts')) {
    stopNotes = listenMerged(acctQueries('contactNotes'), (d) => { const v = clean(Object.assign({}, d.data(), { at: null })); const at = d.data().at && d.data().at.toMillis ? d.data().at.toMillis() : Date.now(); return { id: d.id, contactId: v.contactId, body: v.text, by: v.by, createdAt: at, local: true }; },
      (list) => { notesBy = {}; list.forEach((n) => { (notesBy[n.contactId] = notesBy[n.contactId] || []).push(n); }); pushPeople(); },
      () => { notesBy = {}; pushPeople(); push({ error: 'Saved contact notes could not load. Reload and try again.' }); });
  }
  // Appointments load for the open contact only (loadContactDetail).
  if (has('contacts') || has('deals')) {
    const names = full_(a) ? ['OSAGE', 'COMPLYDQ', 'MAGIS'] : a.contactAccounts;
    Promise.all(names.map((n) => getDoc(doc(db, 'dashboardState', 'ghlRefs_' + n)).then((x) => [n, x.exists() ? clean(x.data()) : null], () => [n, null]))).then((rows) => {
      countDocs(rows.length);
      const refs = {}; rows.forEach((r) => { if (r[1]) refs[r[0]] = { users: r[1].users || [], pipelines: r[1].pipelines || [], customFields: r[1].customFields || [] }; });
      push({ refs });
    });
  }
  if (has('deals')) {
    stopDeals = listenChunks(acctQueries('dealList'),
      (rows) => push({ deals: rows.map((r) => Object.assign({ name: '', account: '', stage: '', status: 'open', value: 0 }, r)) }), () => push({ deals: [], error: 'Opportunities could not load. Check your connection and reload.' }));
  }
}

// One full contact record (notes, custom fields, address) and its appointments, read when the record opens. Stops when it closes.
function loadContactDetail(id) {
  if (stopContactDetail) { stopContactDetail(); stopContactDetail = null; }
  if (stopAppts) { stopAppts(); stopAppts = null; }
  const had = detailId; detailId = id || '';
  if (had && had !== detailId) { delete detailBy[had]; }
  if (!id || !session) { apptsBase = []; push({ appts: [] }); if (had) push({ people: applyNotes(basePeople, notesBy) }); return; }
  const base = basePeople.find((c) => c.id === id), account = base ? base.account : '';
  const refresh = () => push({ people: applyNotes(basePeople.map((c) => (detailBy[c.id] ? Object.assign({}, c, detailBy[c.id], { hasDetail: true }) : c)), notesBy), contactsState });
  stopContactDetail = onSnapshot(doc(db, 'contacts', id), (snap) => {
    countDocs(snap.metadata.fromCache ? 0 : 1);
    if (snap.exists()) { detailBy[id] = clean(snap.data()); detailBy[id].id = id; }
    refresh();
  }, () => { refresh(); });
  if (session.has('contacts')) {
    const qs = [where('contactId', '==', id)].concat(account ? [where('account', '==', account)] : []);
    stopAppts = onSnapshot(query(collection(db, 'appointments'), ...qs), (snap) => {
      countDocs(snap.metadata.fromCache ? 0 : snap.docChanges().length);
      apptsBase = snap.docs.map((d) => Object.assign({ id: d.id, title: '', start: '', end: '', contactId: '', status: '', calendar: '', account: '' }, clean(d.data()), { id: d.id }));
      push({ appts: apptsBase });
    }, () => push({ appts: [] }));
  }
}
// The full task (the whole description and the sync state) for the open task. Only people who read the task lists need it.
function loadTaskDetail(id) {
  if (stopTaskDetail) { stopTaskDetail(); stopTaskDetail = null; }
  const had = Object.keys(detailTasks);
  detailTasks = {};
  if (!id || !session || !stopTaskLists || !chunkTasks.some((t) => t.id === id)) { if (had.length) mergeTasksNow(); return; }
  stopTaskDetail = onSnapshot(doc(db, 'tasks', id), (snap) => {
    countDocs(snap.metadata.fromCache ? 0 : 1);
    if (snap.exists()) detailTasks = { [id]: Object.assign({ desc: '', cid: '', sync: 'Saved', notes: [], subs: [] }, clean(Object.assign({}, snap.data(), { createdAt: null, updatedAt: null })), { id }) };
    mergeTasksNow();
  }, () => {});
}

// ---- Write back (v01.00.33) ----
const canWriteKey = () => !!(session && session.a && session.a.pages.indexOf('ghlWrite') >= 0);
let queueSeq = 0;
const queueSnap = (id, d) => {
  const v = d || {};
  const prev = (current.queue || {})[id];
  const q = Object.assign({}, current.queue || {}, { [id]: { id, seq: prev ? prev.seq : ++queueSeq, at: prev ? prev.at : Date.now(), status: v.status || 'Pending', error: v.error || '', type: v.type || '', account: v.account || '', contactId: v.contactId || '', taskId: v.taskId || '', payload: v.payload ? clean(v.payload) : (prev ? prev.payload : null), result: v.result ? clean(v.result) : null } });
  push({ queue: q });
};
function watchQueueItem(id) {
  if (queueStops[id]) return;
  queueStops[id] = onSnapshot(doc(db, 'changeQueue', id), (snap) => { if (snap.exists()) queueSnap(id, snap.data()); }, () => {});
}
// Reads the write switch (and for an admin the queue speed) and the person's own unfinished queue items.
async function loadWriteState() {
  if (!canWriteKey()) { push({ writeCfg: { ready: true, key: false, on: false, queueMinutes: 1 } }); return; }
  let on = false, qm = 1;
  try { const c = await getDoc(doc(db, 'dashboardState', 'config')); on = !!(c.exists() && c.data().ghlWritesEnabled === true); } catch (e) { on = false; }
  try { const w = await getDoc(doc(db, 'dashboardState', 'writeConfig')); if (w.exists() && [1, 2, 5].indexOf(w.data().queueMinutes) >= 0) qm = w.data().queueMinutes; } catch (e) { qm = 1; }
  countDocs(2);
  push({ writeCfg: { ready: true, key: true, on, queueMinutes: qm } });
  try {
    const snap = await getDocs(query(collection(db, 'changeQueue'), where('requestedBy', '==', who.toLowerCase()), where('status', 'in', ['Pending', 'Sending'])));
    countDocs(snap.size);
    snap.docs.forEach((d) => { queueSnap(d.id, d.data()); watchQueueItem(d.id); });
  } catch (e) { /* the person sees no earlier items */ }
}
// Adds one change to the queue. Resolves with the new item id after the database confirms the write.
function queueChange(item) {
  if (!canWriteKey()) return Promise.reject({ code: 'permission-denied' });
  const ref = doc(collection(db, 'changeQueue'));
  const body = { type: item.type, account: item.account, contactId: item.contactId || '', taskId: item.taskId || '', payload: clean(item.payload || {}), requestedBy: who.toLowerCase(), requestedAt: serverTimestamp(), status: 'Pending' };
  countAction();
  return setDoc(ref, body).then(() => { queueSnap(ref.id, { status: 'Pending', type: body.type, account: body.account, contactId: body.contactId, taskId: body.taskId, payload: body.payload }); watchQueueItem(ref.id); return ref.id; });
}
function saveQueueSpeed(m) {
  return setDoc(doc(db, 'dashboardState', 'writeConfig'), { queueMinutes: Number(m), updatedBy: who, updatedAt: serverTimestamp() }).then(() => { push({ writeCfg: Object.assign({}, current.writeCfg || {}, { queueMinutes: Number(m) }) }); });
}

export function stopData(keepState) {
  [stop, stopSettings, stopLog, stopContacts, stopDeals, stopAccess, stopOverlays, stopNotes, stopAppts, stopTaskLists, stopTaskDetail, stopContactDetail].forEach((s) => { if (s) s(); });
  Object.keys(queueStops).forEach((k) => { try { queueStops[k](); } catch (e) { /* closed */ } });
  queueStops = {};
  stop = stopSettings = stopLog = stopContacts = stopDeals = stopAccess = stopOverlays = stopNotes = stopAppts = stopTaskLists = stopTaskDetail = stopContactDetail = null; apptsBase = [];
  chunkTasks = []; docTasks = []; detailTasks = {}; detailBy = {}; detailId = ''; mergeTasksNow = () => {};
  baseTasks = []; overlays = {}; basePeople = []; notesBy = {};
  if (!keepState) { stopUsage(); session = null; contactsState = 'idle'; push({ tasks: [], settings: null, log: [], people: [], deals: [], appts: [], refs: {}, prefs: null, prefsLoaded: false, contactsState: 'idle', queue: {}, writeCfg: null, error: '' }); }
}

const fail = () => push({ error: 'That change did not save. Reload and try again.' });

if (window.OpsAccessAdmin) {
  window.OpsAccessAdmin.setImpl({
    save: (email, data) => setDoc(doc(db, 'userAccess', String(email).trim().toLowerCase()), Object.assign(clean(data), { updatedBy: who, updatedAt: serverTimestamp() })),
  });
}

window.OpsData.setImpl({
  logActivity: (text, taskId) => {
    countAction();
    setDoc(doc(collection(db, 'activity')), { text: String(text), taskId: taskId || '', by: who, at: serverTimestamp() }).catch(() => {});
  },
  newId: () => doc(collection(db, 'tasks')).id,
  createTask: (id, t) => {
    countAction();
    const body = clean(Object.assign({}, t, { src: 'Dashboard', sync: 'Saved', createdBy: who }));
    delete body.id;
    body.cid = ''; // Sample contact ids stay out of saved tasks until real GHL contacts are read (step 3).
    setDoc(doc(db, 'tasks', id), Object.assign(body, { createdAt: serverTimestamp(), updatedAt: serverTimestamp() })).catch(fail);
  },
  // Saves an edit to a GHL task as a dashboard overlay. Resolves only after the database confirms the write.
  saveOverlay: (id, changes) => {
    const base = baseTasks.find((t) => t.id === id);
    if (!base || base.src !== 'GHL') return Promise.reject(new Error('no-base'));
    const data = buildOverlayWrite(base, overlays[id], changes, who);
    return setDoc(doc(db, 'taskOverlays', id), Object.assign(data, { updatedAt: serverTimestamp() }), { merge: true });
  },
  // Saves a note on a contact. The same noteId on a retry writes the same document, so a retry never doubles the note.
  saveNote: (con, text, noteId) => { countAction(); return setDoc(doc(db, 'contactNotes', noteId), {
    contactId: con.id, account: con.account || '', text: String(text), by: window.OpsAuth.first(), byEmail: who, at: serverTimestamp()
  }); },
  loadContacts: () => loadContacts(),
  loadContactDetail: (id) => loadContactDetail(id),
  loadTaskDetail: (id) => loadTaskDetail(id),
  queueChange: (item) => queueChange(item),
  saveQueueSpeed: (m) => saveQueueSpeed(m),
  reloadWriteState: () => loadWriteState(),
  loadUsage: (from, to) => loadUsage(from, to),
  flushUsage: () => flushUsage(),
  savePrefs: (p) => setDoc(doc(db, 'userPrefs', who.toLowerCase()), Object.assign(clean(p), { updatedAt: serverTimestamp() })),
  updateTask: (id, changes) => {
    updateDoc(doc(db, 'tasks', id), Object.assign(clean(changes), { updatedAt: serverTimestamp() })).catch(fail);
  }
});
