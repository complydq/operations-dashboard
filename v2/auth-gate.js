// Google sign in plus the approved email check. Spark (free) plan only.
// Usage: import { startAuthGate } from './auth-gate.js'; startAuthGate({ onApproved, onSignedOut, onDenied });
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-app.js';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged }
  from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js';
import { getFirestore, doc, getDoc }
  from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js';
import { firebaseConfig } from './firebase-config.js';

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

export async function isApproved(user) {
  if (!user || !user.email || !user.emailVerified) return false;
  try {
    const snap = await getDoc(doc(db, 'approvedEmails', user.email.toLowerCase()));
    return snap.exists();
  } catch (err) {
    return false; // The rules refuse the read for anyone not approved.
  }
}

export const signIn = () => signInWithPopup(auth, new GoogleAuthProvider());
export const signOutUser = () => signOut(auth);

export function startAuthGate({ onApproved, onSignedOut, onDenied }) {
  return onAuthStateChanged(auth, async (user) => {
    if (!user) return onSignedOut();
    if (await isApproved(user)) return onApproved(user);
    await signOut(auth);
    onDenied(user.email || 'this account');
  });
}
