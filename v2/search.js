// Typo tolerant search (option B). Every word of the query must match a word of the text.
// A word matches when it appears inside a text word (exact, as before), or when it is within a small
// number of typos of a text word or of the start of one. Allowed typos: 0 for 1 to 3 letters,
// 1 for 4 to 6 letters, 2 for 7 or more. A swapped pair of letters counts as one typo.
(function (root) {
  function norm(s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  }
  function words(s) {
    return norm(s).split(/[^a-z0-9]+/).filter(Boolean);
  }
  function dist(a, b) {
    var i, j, d = [];
    for (i = 0; i <= a.length; i++) { d[i] = [i]; }
    for (j = 1; j <= b.length; j++) { d[0][j] = j; }
    for (i = 1; i <= a.length; i++) {
      for (j = 1; j <= b.length; j++) {
        var c = a[i - 1] === b[j - 1] ? 0 : 1;
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
          d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
        }
      }
    }
    return d[a.length][b.length];
  }
  function allowed(n) { return n <= 3 ? 0 : n <= 6 ? 1 : 2; }
  function wordMatch(q, t) {
    if (t.indexOf(q) >= 0) return true;
    var k = allowed(q.length);
    if (!k) return false;
    if (dist(q, t) <= k) return true;
    return t.length > q.length && dist(q, t.slice(0, q.length)) <= k;
  }
  function match(text, query) {
    var qs = words(query);
    if (!qs.length) return true;
    var ts = words(text);
    return qs.every(function (q) { return ts.some(function (t) { return wordMatch(q, t); }); });
  }
  root.OpsSearch = { match: match, dist: dist };
  if (typeof module !== 'undefined') module.exports = root.OpsSearch;
})(typeof window !== 'undefined' ? window : globalThis);
