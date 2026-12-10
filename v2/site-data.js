// Live task data for the page. Reads and writes Firestore. Starts only after an approved sign in.
import { collection, doc, onSnapshot, getDoc, setDoc, updateDoc, serverTimestamp, query, orderBy, limit, where }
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

const clean = (o) => JSON.parse(JSON.stringify(o)); // Firestore refuses undefined values.

function toTask(d) {
  const x = d.data();
  return Object.assign(
    { desc: '', cid: '', sync: 'Saved', notes: [], subs: [] },
    clean(Object.assign({}, x, { createdAt: null, updatedAt: null })),
    { id: d.id }
  );
}

// Runs one listener per query and merges their documents by id. Firestore refuses a read that could return
// records the rules do not permit, so people with limited access listen with filters (one per owner or business).
function listenMerged(queries, build, onAll, onErr) {
  const parts = queries.map(() => []);
  const stops = queries.map((q, i) => onSnapshot(q, (snap) => {
    parts[i] = snap.docs;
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
  const taskQueries = full ? [collection(db, 'tasks')] : [query(collection(db, 'tasks'), where('owner', '==', a.ownerName || '-'))]
    .concat(a.taskScope === 'business' ? a.businesses.map((b) => query(collection(db, 'tasks'), where('biz', '==', b))) : []);
  const pushTasks = () => push({ tasks: applyOverlays(baseTasks, overlays).sort((x, y) => String(y.id).localeCompare(String(x.id))), error: '' });
  stop = listenMerged(taskQueries, toTask,
    (list) => { baseTasks = list; pushTasks(); },
    () => { baseTasks = []; push({ tasks: [], error: 'Tasks could not load. Check your connection and reload.' }); });
  // Saved dashboard edits to GHL tasks. People with limited access listen with the same filters as the tasks.
  const ovQueries = full ? [collection(db, 'taskOverlays')] : [query(collection(db, 'taskOverlays'), where('owner', '==', a.ownerName || '-'))]
    .concat(a.taskScope === 'business' ? a.businesses.map((b) => query(collection(db, 'taskOverlays'), where('biz', '==', b))) : []);
  stopOverlays = listenMerged(ovQueries, (d) => Object.assign({}, clean(d.data()), { id: d.id, updatedAt: null }),
    (list) => { overlays = {}; list.forEach((o) => { overlays[o.id] = o; }); pushTasks(); },
    () => { overlays = {}; pushTasks(); push({ error: 'Saved dashboard edits could not load. Reload and try again.' }); });
  const acctQueries = (name) => full ? [collection(db, name)] : a.contactAccounts.map((c) => query(collection(db, name), where('account', '==', c)));
  if (has('contacts') || has('deals')) {
    const pushPeople = () => push({ people: applyNotes(basePeople, notesBy) });
    stopContacts = listenMerged(acctQueries('contacts'), (d) => Object.assign({ id: d.id, name: '', company: '', email: '', phone: '', account: '', tags: [] }, clean(d.data()), { id: d.id }),
      (people) => { basePeople = people; pushPeople(); }, () => { basePeople = []; push({ people: [], error: 'Contacts could not load. Check your connection and reload.' }); });
    // Notes added in the dashboard. GHL never receives these notes.
    if (has('contacts')) {
      stopNotes = listenMerged(acctQueries('contactNotes'), (d) => { const v = clean(Object.assign({}, d.data(), { at: null })); const at = d.data().at && d.data().at.toMillis ? d.data().at.toMillis() : Date.now(); return { id: d.id, contactId: v.contactId, body: v.text, by: v.by, createdAt: at, local: true }; },
        (list) => { notesBy = {}; list.forEach((n) => { (notesBy[n.contactId] = notesBy[n.contactId] || []).push(n); }); pushPeople(); },
        () => { notesBy = {}; pushPeople(); push({ error: 'Saved contact notes could not load. Reload and try again.' }); });
    }
  }
  if (has('deals')) {
    stopDeals = listenMerged(acctQueries('deals'), (d) => Object.assign({ id: d.id, name: '', account: '', stage: '', status: 'open', value: 0 }, clean(d.data()), { id: d.id }),
      (deals) => push({ deals }), () => push({ deals: [], error: 'Deals could not load. Check your connection and reload.' }));
  }
  // Settings for the signed in person. Read once at sign in.
  getDoc(doc(db, 'userPrefs', who.toLowerCase())).then((snap) => push({ prefs: snap.exists() ? clean(snap.data()) : null, prefsLoaded: true }),
    () => push({ prefs: null, prefsLoaded: true, prefsError: true }));
  stopSettings = onSnapshot(doc(db, 'settings', 'main'), (snap) => {
    push({ settings: snap.exists() ? clean(snap.data()) : null });
  }, () => push({ settings: null }));
  if (has('changeLog')) {
    stopLog = onSnapshot(query(collection(db, 'activity'), orderBy('at', 'desc'), limit(500)), (snap) => {
      push({ log: snap.docs.map((x) => { const v = x.data(); return { text: v.text, id: v.taskId || '', aid: x.id, mine: v.by === who, at: v.at && v.at.toMillis ? v.at.toMillis() : Date.now() }; }) });
    }, () => push({ log: [] }));
  }
  if (a.role === 'admin' && window.OpsAccessAdmin) {
    stopAccess = onSnapshot(collection(db, 'userAccess'), (snap) => {
      window.OpsAccessAdmin.emit(snap.docs.map((d) => Object.assign({ email: d.id }, clean(d.data()))).sort((x, y) => x.email.localeCompare(y.email)));
    }, () => window.OpsAccessAdmin.emit([]));
  }
}

export function stopData(keepState) {
  [stop, stopSettings, stopLog, stopContacts, stopDeals, stopAccess, stopOverlays, stopNotes].forEach((s) => { if (s) s(); });
  stop = stopSettings = stopLog = stopContacts = stopDeals = stopAccess = stopOverlays = stopNotes = null;
  baseTasks = []; overlays = {}; basePeople = []; notesBy = {};
  if (!keepState) push({ tasks: [], settings: null, log: [], people: [], deals: [], prefs: null, prefsLoaded: false, error: '' });
}

const fail = () => push({ error: 'That change did not save. Reload and try again.' });

if (window.OpsAccessAdmin) {
  window.OpsAccessAdmin.setImpl({
    save: (email, data) => setDoc(doc(db, 'userAccess', String(email).trim().toLowerCase()), Object.assign(clean(data), { updatedBy: who, updatedAt: serverTimestamp() })),
  });
}

window.OpsData.setImpl({
  logActivity: (text, taskId) => {
    setDoc(doc(collection(db, 'activity')), { text: String(text), taskId: taskId || '', by: who, at: serverTimestamp() }).catch(() => {});
  },
  newId: () => doc(collection(db, 'tasks')).id,
  createTask: (id, t) => {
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
  saveNote: (con, text, noteId) => setDoc(doc(db, 'contactNotes', noteId), {
    contactId: con.id, account: con.account || '', text: String(text), by: window.OpsAuth.first(), byEmail: who, at: serverTimestamp()
  }),
  savePrefs: (p) => setDoc(doc(db, 'userPrefs', who.toLowerCase()), Object.assign(clean(p), { updatedAt: serverTimestamp() })),
  updateTask: (id, changes) => {
    updateDoc(doc(db, 'tasks', id), Object.assign(clean(changes), { updatedAt: serverTimestamp() })).catch(fail);
  }
});
