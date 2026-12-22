// PSL direct signings: approach one marquee overseas star before the retentions and auction.
import { esc, money } from '../format.js';
import { LEAGUES } from '../engine/league.js';
import { directCandidates, approachDirect, interestLabel, leaguePlayers, directSignedBy, DIRECT_TRIES, USER } from '../engine/career.js';
import { badge, roleTag } from './components.js';
import { masthead, footer } from './shell.js';


export function unmount() {}

export function render(root, ctx) {
  const g = ctx.game, c = g.career;
  const ev = ctx.pendingEvent();
  const lg = ev.lg, L = LEAGUES[lg];
  const ipl = LEAGUES[L.clashesWith];
  const me = c.coaches[USER].jobs[lg];
  const team = c.teams[lg].find((t) => t.id === me);
  const ui = { msg: null };


  function draw() {
    const P = leaguePlayers(c, lg, { ignoreClash: true });
    const list = directCandidates(c, lg, ev.year).slice(0, 24);
    const signed = directSignedBy(c, lg, me, ev.year);
    const per = L.directSignings.perTeam;
    const full = signed.length >= per;
    const tries = c.pending?.directTries ?? 0;
    const left = DIRECT_TRIES - tries;
    root.innerHTML = `${masthead(`<span class="tag">${L.short} ${ev.year} · Direct signings</span>`)}
    <main class="stack-lg">
      <section class="page-head">
        <div class="row">${badge(team)}<span class="eyebrow">${esc(team.name)}</span></div>
        <h1>Direct signing</h1>
        <p class="lede">Before the retentions and the auction, each ${L.short} club may sign up to ${per} marquee overseas players outright, as long as they haven't played either of the last two editions. Direct fees sit outside your auction cap, and stars sign for up to three seasons. Big names who expect ${ipl.short} money take some persuading, and anyone under ${ipl.short} contract who says yes walks out on it: the ${ipl.short} bans him for life.</p>
      </section>
      ${signed.length ? `<div class="notice good">Signed: ${signed.map((id) => `${esc(c.players[id].name)} (${money(c.contracts[lg][id].price)})`).join(', ')}. ${full ? 'That is all your direct signings.' : `${per - signed.length} more allowed.`}</div>` : ''}
      ${ui.msg ? `<div class="notice ${ui.msg.ok ? 'good' : 'warn'}">${esc(ui.msg.text)}</div>` : ''}
      ${full ? '' : `<p class="muted small">${left > 0 ? `${left} approach${left === 1 ? '' : 'es'} left before the window closes.` : 'No approaches left.'}</p>`}
      <section class="card" style="overflow-x:auto">
        <table class="data">
          <thead><tr><th>Player</th><th class="r">Age</th><th class="r">Rating</th><th class="r">Fee a season</th><th class="r">Seasons</th><th>Interest</th><th></th></tr></thead>
          <tbody>${list.map((x) => { const p = P[x.id]; return `<tr>
            <td><strong>${esc(p.name)}</strong> <span class="muted small">${esc(p.country)}</span><div>${roleTag(p)}${x.poach ? ` <span class="pill pill-warn">${ipl.short} contract · ${esc(x.poach)}</span>` : ''}</div></td>
            <td class="r">${p.age}</td><td class="r num">${p.ovr}</td><td class="r num">${money(x.fee)}</td><td class="r">${x.years}</td>
            <td><span class="pill ${x.interest >= 0.75 ? 'pill-good' : x.interest >= 0.5 ? '' : 'pill-warn'}">${interestLabel(x.interest)}</span></td>
            <td class="r">${full || left <= 0 ? '' : `<button class="btn btn-sm" data-approach="${x.id}">Approach</button>`}</td></tr>`; }).join('') || '<tr><td colspan="7" class="muted">Nobody eligible is available.</td></tr>'}</tbody>
        </table>
      </section>
      <button class="btn btn-primary btn-block bid-btn" data-act="done">${signed.length ? 'Done · back to your career' : 'Close the window · back to your career'}</button>
    </main>${footer()}`;
  }

  root.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    if (b.dataset.approach) {
      try {
        const r = approachDirect(c, ev, b.dataset.approach);
        ui.msg = r.signed
          ? { ok: true, text: `${r.name} says yes. He joins ${team.name} for ${money(r.fee)} a season.${r.poach ? ` He walks out on ${r.poach} and is banned from the ${ipl.short} for life.` : ''}` }
          : { ok: false, text: `${r.name} turns you down.` };
      } catch (err) { ui.msg = { ok: false, text: err.message }; }
      ctx.save(); draw(); return;
    }
    if (b.dataset.act === 'done') ctx.careerDirectDone();
  };
  draw();
}
