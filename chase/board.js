/* Chirp Chase: the shared table for today's orbit.
   It needs two things: the Supabase address and public key that Chirp Command already keeps in ../config.js (HS_URL, HS_KEY),
   and the table from supabase-chase.sql. Without either it stays off, shows nothing, and the game keeps scores on the device only.
   Every call is allowed to fail: nothing in the game waits for the network. */
(function () {
  'use strict';
  const CC = window.CC = window.CC || {};
  const BASE = String(window.HS_URL || '').replace(/\/+$/, ''), KEY = String(window.HS_KEY || ''), on = !!(BASE && KEY);
  const NAME = /^[A-Z0-9]{3}$/;
  /* legacy anon keys are JWTs (eyJ...) and also go in Authorization; publishable keys (sb_publishable_...) go in apikey only */
  const head = more => Object.assign({ apikey: KEY }, KEY.indexOf('eyJ') === 0 ? { Authorization: 'Bearer ' + KEY } : {}, more || {});
  function req(path, opt) {
    const ctl = typeof AbortController === 'function' ? new AbortController() : null, t = setTimeout(() => { if (ctl) ctl.abort(); }, 6000);
    return fetch(BASE + '/rest/v1/' + path, Object.assign(ctl ? { signal: ctl.signal } : {}, opt)).then(r => { clearTimeout(t); if (!r.ok) throw new Error('table ' + r.status); return r; }, e => { clearTimeout(t); throw e; });
  }
  let cache = null;   // the last list read: { day, at, rows }
  CC.board = {
    on, NAME, MAX: 60,
    clean: s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3),
    /* the initials already chosen in Chirp Command, which lives on the same site */
    hint() { try { const p = JSON.parse(localStorage.getItem('chirp_p') || '{}'), s = this.clean(p && p.ini); return NAME.test(s) ? s : ''; } catch (e) { return ''; } },
    /* today's list, best first, one line per set of initials */
    load(day, fresh) {
      if (!on) return Promise.reject(new Error('off'));
      if (!fresh && cache && cache.day === day && Date.now() - cache.at < 45000) return Promise.resolve(cache.rows);
      return req('chase_scores?select=name,score,orbit&day=eq.' + encodeURIComponent(day) + '&order=score.desc,created_at.asc&limit=' + this.MAX, { headers: head() }).then(r => r.json()).then(a => {
        if (!Array.isArray(a)) throw new Error('table');
        const seen = {}, rows = []; let n = 0;
        for (const x of a) { n++; if (!x || !NAME.test(x.name) || seen[x.name]) continue; seen[x.name] = 1; rows.push({ name: x.name, score: Math.round(+x.score) || 0, orbit: Math.round(+x.orbit) || 1 }); }
        rows.more = n >= this.MAX; cache = { day, at: Date.now(), rows }; return rows;
      });
    },
    send(day, name, score, orbit, easy) {
      if (!on || !NAME.test(name) || !(score >= 1)) return Promise.reject(new Error('off'));
      return req('chase_scores', { method: 'POST', headers: head({ 'Content-Type': 'application/json', Prefer: 'return=minimal' }),
        body: JSON.stringify({ day, name, score: Math.min(3000000, Math.round(score)), orbit: Math.max(1, Math.min(99, Math.round(orbit) || 1)), easy: !!easy }) }).then(() => { cache = null; });
    }
  };
})();
