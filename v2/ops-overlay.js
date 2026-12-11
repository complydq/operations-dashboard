// Pure helpers for the dashboard-only overlay on GHL records. No Firebase calls live here, so the helpers run in the page and in Node tests.
// Rule: the saved dashboard value wins over the GHL value for the same field. GHL receives nothing.

export const TASK_FIELDS = ['title', 'desc', 'owner', 'due', 'status'];

// Puts the saved overlay on top of each GHL task. Dashboard tasks pass through unchanged.
export function applyOverlays(tasks, overlays) {
  return tasks.map((t) => {
    const o = overlays[t.id];
    if (!o || t.src !== 'GHL') return t;
    const merged = Object.assign({}, t, o.changes || {}, {
      ov: true,
      ovBy: o.updatedBy || '',
      notes: (t.notes || []).concat((o.notes || []).map((n) => Object.assign({}, n, { local: true })))
    });
    if (o.resolved) merged.sync = 'Saved';
    return merged;
  });
}

// Builds the document to write for one edit. base is the task as GHL delivered it (no overlay).
// existing is the overlay already saved for the task, or undefined. changes holds only the fields that changed.
export function buildOverlayWrite(base, existing, changes, who) {
  const ex = existing || {};
  const out = { taskId: base.id, owner: base.owner || '', biz: base.biz || '', updatedBy: who };
  const set = {};
  const seen = Object.assign({}, ex.seen || {});
  TASK_FIELDS.forEach((f) => {
    if (changes[f] === undefined) return;
    set[f] = changes[f];
    if (seen[f] === undefined) seen[f] = base[f] === undefined ? '' : base[f];
  });
  if (Object.keys(set).length) { out.changes = set; out.seen = seen; }
  if (Array.isArray(changes.notes)) {
    out.notes = changes.notes.filter((n) => n && n.local).map((n) => ({ by: String(n.by || ''), at: Number(n.at) || 0, text: String(n.text || '') }));
  }
  if (changes.resolved) out.resolved = changes.resolved;
  return out;
}

// Adds saved contact notes to each contact. A saved note carries its author and time and the flag local.
export function applyNotes(people, notesByContact) {
  return people.map((c) => {
    const list = notesByContact[c.id];
    if (!list || !list.length) return c;
    // A dashboard note whose text now exists as a GoHighLevel note on the contact shows once (the note reached GoHighLevel).
    const ghl = (c.notes || []), seen = {};
    ghl.forEach((n) => { seen[String(n.body || n.text || '').trim()] = true; });
    const local = list.filter((n) => !seen[String(n.body || n.text || '').trim()]);
    return Object.assign({}, c, { notes: ghl.concat(local) });
  });
}
