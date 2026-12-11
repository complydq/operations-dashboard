// Google sign in plus the approved email check. Spark (free) plan only.
// Usage: import { startAuthGate } from './auth-gate.js'; startAuthGate({ onApproved, onSignedOut, onDenied });
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-app.js';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged }
  from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, memoryLocalCache, terminate, clearIndexedDbPersistence, doc, getDoc }
  from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js';
import { firebaseConfig } from './firebase-config.js';

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
// v01.00.36: the database keeps a copy of what it read in the browser. A reload then reads only what changed, which keeps the daily
// read count low. Without browser storage the page falls back to memory and behaves as before.
function makeDb() {
  try { return initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) }); }
  catch (err) { return initializeFirestore(app, { localCache: memoryLocalCache() }); }
}
export const db = makeDb();

// Removes the saved copy from the browser. Runs at sign out and when a different person signs in on the same browser.
async function wipeLocalData() {
  try { await terminate(db); await clearIndexedDbPersistence(db); } catch (err) { /* nothing saved, or the browser refused */ }
}
const UID_KEY = 'ops.uid';
const store = {
  get: () => { try { return localStorage.getItem(UID_KEY) || ''; } catch (e) { return ''; } },
  set: (v) => { try { if (v) localStorage.setItem(UID_KEY, v); else localStorage.removeItem(UID_KEY); } catch (e) { /* private mode */ } }
};

export async function isApproved(user) {
  if (!user || !user.email || !user.emailVerified) return false;
  try {
    const snap = await getDoc(doc(db, 'approvedEmails', user.email.toLowerCase()));
    return snap.exists();
  } catch (err) {
    return false; // The rules refuse the read for anyone not approved.
  }
}

// The person's access document. Returns null when it is missing or disabled.
export async function loadAccess(user) {
  try {
    const snap = await getDoc(doc(db, 'userAccess', user.email.toLowerCase()));
    if (!snap.exists()) return null;
    const a = snap.data();
    if (a.enabled !== true) return null;
    return {
      name: a.name || '', role: a.role === 'admin' ? 'admin' : 'user', pages: Array.isArray(a.pages) ? a.pages : [],
      businesses: Array.isArray(a.businesses) ? a.businesses : [], taskScope: a.taskScope === 'business' ? 'business' : 'assigned',
      contactAccounts: Array.isArray(a.contactAccounts) ? a.contactAccounts : [], ownerName: a.ownerName || ''
    };
  } catch (err) {
    return null;
  }
}

export const signIn = () => signInWithPopup(auth, new GoogleAuthProvider());
export const signOutUser = async () => {
  await signOut(auth);
  await wipeLocalData();
  store.set('');
  if (typeof location !== 'undefined') location.reload();
};

export function startAuthGate({ onApproved, onSignedOut, onDenied }) {
  return onAuthStateChanged(auth, async (user) => {
    if (!user) return onSignedOut();
    // A different person on the same browser never sees the earlier person's saved copy.
    const last = store.get();
    if (last && last !== user.uid) {
      await wipeLocalData();
      store.set(user.uid);
      if (typeof location !== 'undefined') { location.reload(); return; }
    }
    store.set(user.uid);
    if (await isApproved(user)) {
      const access = await loadAccess(user);
      if (access) return onApproved(user, access);
      await signOut(auth);
      return onDenied(user.email || 'this account', 'noaccess');
    }
    await signOut(auth);
    onDenied(user.email || 'this account', 'unapproved');
  });
}
