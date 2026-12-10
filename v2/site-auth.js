// Connects Firebase sign in and live data to the prototype page through window.OpsAuth and window.OpsData.
import { startAuthGate, signIn, signOutUser } from './auth-gate.js';
import { startData, stopData } from './site-data.js';

const first = (user) => {
  const raw = (user.displayName || user.email.split('@')[0] || '').split(/[ ._]/)[0];
  return raw ? raw[0].toUpperCase() + raw.slice(1) : 'Someone';
};

window.OpsAuth.setImpl({ signIn: () => signIn().catch(() => {}), signOut: () => signOutUser() });
startAuthGate({
  onApproved: (user, access) => {
    window.OpsAuth.emit({ state: 'in', email: user.email, first: first(user), photo: user.photoURL || '', access });
    startData(user.email, access);
  },
  onSignedOut: () => { stopData(); window.OpsAuth.emit({ state: 'out' }); },
  onDenied: (email, why) => { stopData(); window.OpsAuth.emit({ state: 'denied', email, why: why || 'unapproved' }); }
});
