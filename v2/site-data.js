// Live task data for the page. Reads and writes Firestore. Starts only after an approved sign in.
import { collection, doc, onSnapshot, setDoc, updateDoc, serverTimestamp, query, orderBy, limit }
  from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js';
import { db } from './auth-gate.js';

let stop = null;
let stopSettings = null;
let stopLog = null;
let stopContacts = null;
let stopDeals = null;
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

export function startData(email) {
  who = email;
  if (stop) stop();
  if (stopSettings) stopSettings();
  if (stopLog) stopLog();
  if (stopContacts) stopContacts();
  if (stopDeals) stopDeals();
  const col = collection(db, 'tasks');
  stop = onSnapshot(col, (snap) => {
    const tasks = snap.docs.map(toTask).sort((a, b) => String(b.id).localeCompare(String(a.id)));
    push({ tasks, error: '' });
  }, () => push({ tasks: [], error: 'Tasks could not load. Check your connection and reload.' }));
  stopContacts = onSnapshot(collection(db, 'contacts'), (snap) => {
    const people = snap.docs.map((d) => Object.assign({ id: d.id, name: '', company: '', email: '', phone: '', account: '', tags: [] }, clean(d.data()), { id: d.id }));
    push({ people });
  }, () => push({ people: [], error: 'Contacts could not load. Check your connection and reload.' }));
  stopDeals = onSnapshot(collection(db, 'deals'), (snap) => {
    const deals = snap.docs.map((d) => Object.assign({ id: d.id, name: '', account: '', stage: '', status: 'open', value: 0 }, clean(d.data()), { id: d.id }));
    push({ deals });
  }, () => push({ deals: [], error: 'Deals could not load. Check your connection and reload.' }));
  stopSettings = onSnapshot(doc(db, 'settings', 'main'), (snap) => {
    push({ settings: snap.exists() ? clean(snap.data()) : null });
  }, () => push({ settings: null }));
  stopLog = onSnapshot(query(collection(db, 'activity'), orderBy('at', 'desc'), limit(500)), (snap) => {
    push({ log: snap.docs.map((x) => { const v = x.data(); return { text: v.text, id: v.taskId || '', aid: x.id, mine: v.by === who, at: v.at && v.at.toMillis ? v.at.toMillis() : Date.now() }; }) });
  }, () => push({ log: [] }));
}

export function stopData() {
  if (stop) stop();
  if (stopSettings) stopSettings();
  if (stopLog) stopLog();
  if (stopContacts) stopContacts();
  if (stopDeals) stopDeals();
  stop = null;
  stopSettings = null;
  stopLog = null;
  stopContacts = null;
  stopDeals = null;
  push({ tasks: [], settings: null, log: [], people: [], deals: [], error: '' });
}

const fail = () => push({ error: 'That change did not save. Reload and try again.' });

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
  updateTask: (id, changes) => {
    updateDoc(doc(db, 'tasks', id), Object.assign(clean(changes), { updatedAt: serverTimestamp() })).catch(fail);
  }
});
