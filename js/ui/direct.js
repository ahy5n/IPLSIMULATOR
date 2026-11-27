// PSL direct signings: approach one marquee overseas star before the retentions and auction.
import { esc, money } from '../format.js';
import { LEAGUES } from '../engine/league.js';
import { directCandidates, approachDirect, interestLabel, leaguePlayers, USER } from '../engine/career.js';
import { badge, roleTag } from './components.js';
import { masthead, footer } from './shell.js';

const MAX_TRIES = 3;

export function unmount() {}

export function render(root, ctx) {
  const g = ctx.game, c = g.career;
  const ev = ctx.pendingEvent();
  const lg = ev.lg, L = LEAGUES[lg];
  const me = c.coaches[USER].jobs[lg];
  const team = c.teams[lg].find((t) => t.id === me);
  const ui = { msg: null };

  const signedHere = () => Object.entries(c.contracts[lg]).find(([, k]) => k.team === me && k.direct && k.since === ev.year);

  function draw() {
    const P = leaguePlayers(c, lg);
    const list = directCandidates(c, lg, ev.year).slice(0, 18);
    const done = signedHere();
    const tries = c.pending?.directTries ?? 0;
    const left = MAX_TRIES - tries;
    root.innerHTML = `${masthead(`<span class="tag">${L.short} ${ev.year} · Direct signings</span>`)}
    <main class="stack-lg">
      <section class="page-head">
        <div class="row">${badge(team)}<span class="eyebrow">${esc(team.name)}</span></div>
        <h1>Direct signing</h1>
        <p class="lede">Before the retentions and the auction, each ${L.short} club may sign one marquee overseas player outright, someone who hasn't played either of the last two editions. His fee sits on top of your auction cap. Big names who expect an IPL deal take some persuading.</p>
      </section>
      ${done ? `<div class="notice good">${esc(P[done[0]]?.name || c.players[done[0]].name)} has signed for ${money(done[1].price)}.</div>` : ''}
      ${ui.msg ? `<div class="notice ${ui.msg.ok ? 'good' : 'warn'}">${esc(ui.msg.text)}</div>` : ''}
      ${done ? '' : `<p class="muted small">${left > 0 ? `${left} approach${left === 1 ? '' : 'es'} left before the window closes.` : 'No approaches left.'}</p>`}
      <section class="card">
        <table class="data">
          <thead><tr><th>Player</th><th class="r">Age</th><th class="r">Rating</th><th class="r">Fee</th><th>Interest</th><th></th></tr></thead>
          <tbody>${list.map((x) => { const p = P[x.id]; return `<tr>
            <td><strong>${esc(p.name)}</strong> <span class="muted small">${esc(p.country)}</span><div>${roleTag(p)}</div></td>
            <td class="r">${p.age}</td><td class="r num">${p.ovr}</td><td class="r num">${money(x.fee)}</td>
            <td><span class="pill ${x.interest >= 0.75 ? 'pill-good' : x.interest >= 0.5 ? '' : 'pill-warn'}">${interestLabel(x.interest)}</span></td>
            <td class="r">${done || left <= 0 ? '' : `<button class="btn btn-sm" data-approach="${x.id}">Approach</button>`}</td></tr>`; }).join('') || '<tr><td colspan="6" class="muted">Nobody eligible is available.</td></tr>'}</tbody>
        </table>
      </section>
      <button class="btn btn-primary btn-block bid-btn" data-act="done">${done ? 'Done · back to your career' : 'Close the window · back to your career'}</button>
    </main>${footer()}`;
  }

  root.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    if (b.dataset.approach) {
      try {
        const r = approachDirect(c, ev, b.dataset.approach);
        ui.msg = r.signed ? { ok: true, text: `${r.name} says yes. He joins ${team.name} for ${money(r.fee)}.` } : { ok: false, text: `${r.name} turns you down.` };
      } catch (err) { ui.msg = { ok: false, text: err.message }; }
      ctx.save(); draw(); return;
    }
    if (b.dataset.act === 'done') ctx.careerDirectDone();
  };
  draw();
}
