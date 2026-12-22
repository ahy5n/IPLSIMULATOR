// Career mode: league rules, the shared player world, coaches, loyalty and trades.
import { test, assert } from './harness.js';
import { LEAGUES, activateLeague } from '../js/engine/league.js';
import { generateFixtures, createSeason, playFixture, nextFixture, standings } from '../js/engine/season.js';
import { simulateInnings, FORMAT } from '../js/engine/match.js';
import { createRng } from '../js/engine/rng.js';
import { SQUAD_MAX, OVERSEAS_MAX } from '../js/engine/rules.js';
import { XI_OVERSEAS_MAX, bestXI } from '../js/engine/squad.js';
import { moneyIn } from '../js/format.js';
import {
  createCareer, nextEvent, runEvent, eligible, leaguePlayers, teamSquad, willingness, tradeState, coachOf,
  isUserEvent, answer, takeJob, suggestTrades, USER, eventDate,
} from '../js/engine/career.js';
import { tradeProblem } from '../js/engine/trades.js';

const data = await (await fetch('../data/career/world.json', { cache: 'reload' })).json();
const fresh = (opts = {}) => createCareer(data, { league: 'ipl', team: 'SRH', seed: 5, ...opts });
const LGS = ['ipl', 'psl', 'sa20', 'hundred'];

test('leagues: each league switches squad limits, XI overseas, format and currency', () => {
  activateLeague('hundred');
  assert.equal(SQUAD_MAX, 18); assert.equal(OVERSEAS_MAX, 4); assert.equal(XI_OVERSEAS_MAX, 3);
  assert.equal(FORMAT.balls, 100); assert.equal(FORMAT.setBalls, 5);
  activateLeague('psl');
  assert.equal(SQUAD_MAX, 20); assert.equal(FORMAT.balls, 120);
  activateLeague('ipl');
  assert.equal(SQUAD_MAX, 25); assert.equal(XI_OVERSEAS_MAX, 4);
  // ₹125 Cr cap = PKR 50.5 Cr = R41m = £2.05m
  assert.equal(moneyIn(LEAGUES.psl.currency, 12500), 'PKR 50.5 Cr');
  assert.equal(moneyIn(LEAGUES.sa20.currency, 12500), 'R41m');
  assert.equal(moneyIn(LEAGUES.hundred.currency, 12500), '£2.05m');
});

test('fixtures: PSL 40 games (10 each), SA20 30 (10 each), Hundred 32 (8 each)', () => {
  const c = fresh();
  for (const [lg, total, each] of [['psl', 40, 10], ['sa20', 30, 10], ['hundred', 32, 8]]) {
    const f = generateFixtures(c.teams[lg], 3, { format: LEAGUES[lg].fixtures });
    assert.equal(f.length, total, `${lg} has ${f.length} games`);
    for (const t of c.teams[lg]) assert.equal(f.filter((x) => x.home === t.id || x.away === t.id).length, each, `${lg} ${t.id}`);
  }
  activateLeague('ipl');
});

test('The Hundred: 100-ball innings in sets of five, at most 20 balls a bowler', () => {
  const c = fresh();
  activateLeague('hundred');
  const P = leaguePlayers(c, 'hundred');
  const a = bestXI(teamSquad(c, 'hundred', 'MIL'), P), b = bestXI(teamSquad(c, 'hundred', 'TR'), P);
  for (let s = 1; s <= 20; s++) {
    const inn = simulateInnings(createRng(s), { battingOrder: a, bowlers: b.slice(-6), fielders: b, players: P });
    assert.ok(inn.balls <= 100, `${inn.balls} balls`);
    for (const bw of inn.bowling) assert.ok(bw.balls <= 20, `${bw.balls} balls for one bowler`);
  }
  activateLeague('ipl');
});

test('The Hundred season: top three, eliminator then a final against the league leaders', () => {
  const c = fresh();
  activateLeague('hundred');
  const P = leaguePlayers(c, 'hundred');
  const teams = c.teams.hundred.map((t) => ({ ...t, retained: teamSquad(c, 'hundred', t.id) }));
  const scn = { teams, players: P, teamById: Object.fromEntries(teams.map((t) => [t.id, t])), league: LEAGUES.hundred, pool: [] };
  const squads = Object.fromEntries(teams.map((t) => [t.id, t.retained]));
  const s = createSeason(scn, squads, { userTeam: null, seed: 9 });
  let g = 0;
  while (s.stage !== 'done' && g++ < 60) playFixture(s, scn, nextFixture(s));
  assert.equal(s.playoffs.length, 2);
  assert.equal(s.playoffs[1].stage, 'Final');
  assert.equal(s.playoffs[1].home, standings(s)[0].id);
  assert.ok(s.champion);
  activateLeague('ipl');
});

test('career start: real squads, no Indian players abroad, nobody in both the IPL and PSL', () => {
  const c = fresh();
  for (const lg of ['psl', 'sa20', 'hundred']) {
    assert.ok(!Object.keys(c.contracts[lg]).some((id) => c.players[id].country === 'India'), `Indian player in ${lg}`);
  }
  assert.ok(!Object.keys(c.contracts.psl).some((id) => c.contracts.ipl[id]), 'IPL and PSL contract at once');
  assert.equal(c.teams.psl.length, 8); assert.equal(c.teams.sa20.length, 6); assert.equal(c.teams.hundred.length, 8);
  assert.equal(coachOf(c, 'ipl', 'SRH').id, USER);
  assert.ok(!eligible(c, 'ipl', 'babar-azam'), 'Pakistani players are not picked in the IPL');
  assert.ok(!eligible(c, 'hundred', 'virat-kohli'));
});

test('calendar: events in date order; the IPL auction for 2027 falls in December 2026', () => {
  const c = fresh();
  assert.deepEqual(eventDate('ipl', 'auction', 2027), [2026, 12, 16]);
  assert.deepEqual(eventDate('hundred', 'season', 2027), [2027, 7, 21]);
  const keys = c.events.map((e) => e.date[0] * 10000 + e.date[1] * 100 + e.date[2]);
  assert.ok(keys.every((k, i) => i === 0 || k >= keys[i - 1]), 'events sorted');
  assert.ok(isUserEvent(c, c.events.find((e) => e.kind === 'retain' && e.lg === 'ipl')));
  assert.ok(!isUserEvent(c, c.events.find((e) => e.kind === 'retain' && e.lg === 'psl')));
});

test('loyalty: long service with a coach makes a player reluctant; history with the new coach pulls him', () => {
  const c = fresh();
  const id = teamSquad(c, 'psl', 'IU')[0];
  const p = c.players[id];
  p.loyal = 0.9; p.tenure.psl = { team: 'IU', seasons: 6 }; p.bonds[coachOf(c, 'psl', 'IU').id] = 6;
  const stay = willingness(c, 'psl', id, 'KRK');
  assert.ok(stay < -0.3, `settled player willingness ${stay}`);
  p.bonds[coachOf(c, 'psl', 'KRK').id] = 6;
  assert.ok(willingness(c, 'psl', id, 'KRK') > stay + 0.5, 'a coach he knows makes a move easier');
});

test('trades: a player who will not move blocks the deal', () => {
  const c = fresh({ league: 'psl', team: 'LQ' });
  const id = teamSquad(c, 'psl', 'IU').find((x) => c.players[x].ovr >= 60);
  const p = c.players[id];
  p.loyal = 1; p.tenure.psl = { team: 'IU', seasons: 8 }; p.bonds[coachOf(c, 'psl', 'IU').id] = 8;
  const { state, players } = tradeState(c, 'psl');
  const mine = teamSquad(c, 'psl', 'LQ').find((x) => !c.players[x].loyal || c.players[x].loyal < 0.5) || teamSquad(c, 'psl', 'LQ')[5];
  const why = tradeProblem(state, { players }, { partner: 'IU', give: [mine], get: [id], cash: 0 });
  assert.ok(/doesn't want to leave/.test(why || ''), `got: ${why}`);
  activateLeague('ipl');
});

test('coaches: a sacked coach is replaced; free-choice mode lets you take any job', () => {
  const c = fresh({ mode: 'free' });
  takeJob(c, 'hundred', 'WF');
  assert.equal(c.coaches[USER].jobs.hundred, 'WF');
  assert.equal(c.coaches[USER].jobs.ipl, 'SRH');
  assert.ok(!Object.values(c.coaches).some((x) => !x.user && x.jobs.hundred === 'WF'), 'old coach left');
  // One job per league: taking another Hundred job leaves Welsh Fire.
  takeJob(c, 'hundred', 'LS');
  assert.equal(c.coaches[USER].jobs.hundred, 'LS');
  assert.ok(coachOf(c, 'hundred', 'WF'), 'Welsh Fire found a new coach');
});

test('career: a year of all four leagues runs, squads stay within limits, offers can be answered', () => {
  const c = fresh({ league: 'sa20', team: 'PR', seed: 77 });
  c.coaches[USER].rep = 82;   // a big name: offers should come
  let guard = 0;
  while (c.date[0] < 2027 || c.date[1] < 9) { const ev = nextEvent(c); runEvent(c, ev); if (guard++ > 40) break; }
  for (const lg of LGS) {
    assert.ok(c.leagues[lg].history.length >= 2, `${lg} played a season`);
    activateLeague(lg);
    for (const t of c.teams[lg]) assert.ok(teamSquad(c, lg, t.id).length <= LEAGUES[lg].squad.max + 5, `${lg} ${t.id} squad size`);
  }
  activateLeague('ipl');
  const offer = c.inbox.find((m) => m.kind === 'offer');
  assert.ok(offer, 'a well-known coach gets job offers');
  if (!offer.answered) {
    answer(c, offer.id, true);
    assert.equal(c.coaches[USER].jobs[offer.lg], offer.team);
  }
});

test('trade ideas: suggestions are deals the other side accepts and that help you', () => {
  const c = fresh({ league: 'ipl', team: 'SRH' });
  const ideas = suggestTrades(c, 'ipl', { limit: 3 });
  for (const x of ideas) {
    assert.ok(x.ev.accept, 'other side accepts');
    assert.ok(x.ev.myStrengthGain > 0, 'your team gets stronger');
  }
  activateLeague('ipl');
});

test('ratings: each league reads on its own scale, and Babar Azam is the PSL\'s top-rated Pakistani', () => {
  const c = fresh();
  activateLeague('psl');
  const P = leaguePlayers(c, 'psl');
  const top = Object.keys(c.contracts.psl).filter((id) => P[id].country === 'Pakistan').sort((a, b) => P[b].ovr - P[a].ovr)[0];
  assert.equal(top, 'babar-azam', `top Pakistani in the PSL is ${P[top].name}`);
  assert.equal(P['babar-azam'].bat, Math.round(c.players['babar-azam'].bat + LEAGUES.psl.ratingOffset));
  activateLeague('ipl');
  const I = leaguePlayers(c, 'ipl');
  assert.equal(I['virat-kohli'].bat, c.players['virat-kohli'].bat, 'IPL ratings are the underlying scale');
});

test('calendar: the IPL\'s retentions, auction and season come before the PSL\'s; the SA20 off-season follows The Hundred', () => {
  const key = (d) => d[0] * 10000 + d[1] * 100 + d[2];
  for (const kind of ['retain', 'auction', 'season']) assert.ok(key(eventDate('ipl', kind, 2028)) < key(eventDate('psl', kind, 2028)), `IPL ${kind} first`);
  assert.ok(key(eventDate('ipl', 'auction', 2028)) < key(eventDate('psl', 'retain', 2028)), 'PSL retentions come after the IPL auction');
  const hundredEnd = [2027, ...LEAGUES.hundred.calendar.seasonEnd];
  for (const kind of ['trade', 'retain', 'auction']) assert.ok(key(eventDate('sa20', kind, 2028)) > key(hundredEnd), `SA20 ${kind} after The Hundred`);
});

test('overseas: as each league registers players (Scots and UK passport holders are local in The Hundred)', () => {
  const c = fresh();
  activateLeague('hundred');
  const P = leaguePlayers(c, 'hundred');
  for (const id of ['scott-currie', 'sean-dickson', 'daniel-worrall', 'asa-tribe']) assert.ok(P[id] && !P[id].overseas, `${id} should be local`);
  for (const id of ['rashid-khan', 'heinrich-klaasen']) assert.ok(P[id].overseas, `${id} should be overseas`);
  for (const t of c.teams.hundred) {
    const os = teamSquad(c, 'hundred', t.id).filter((id) => P[id].overseas).length;
    assert.ok(os <= 4, `${t.id} has ${os} overseas`);
  }
  activateLeague('sa20');
  const S = leaguePlayers(c, 'sa20');
  assert.ok(S['jos-buttler'].overseas && !S['aiden-markram'].overseas);
  activateLeague('ipl');
});

test('data: nobody is listed twice in a league, and one player is one person across leagues', () => {
  const c = fresh();
  for (const lg of LGS) {
    const ids = Object.keys(c.contracts[lg]);
    assert.equal(new Set(ids).size, ids.length);
  }
  const names = {};
  for (const p of Object.values(c.players)) (names[p.name.toLowerCase()] ||= []).push(p.id);
  const dupes = Object.entries(names).filter(([, v]) => v.length > 1).map(([k]) => k);
  assert.deepEqual(dupes, ['abdul samad'], `same-name players: ${dupes.join(', ')}`);   // two real people
});

test('The Hundred auction: reserves £30k–£75k, bids in £5k steps', async () => {
  const { reserveFor } = await import('../js/engine/league.js');
  const { increment } = await import('../js/engine/rules.js');
  activateLeague('hundred');
  const rate = LEAGUES.hundred.currency.rate;
  const local = (x) => Math.round(x * rate);
  assert.equal(local(reserveFor('hundred', 5000, true)), 75);
  assert.equal(local(reserveFor('hundred', 10, false)), 30);
  assert.equal(local(increment(50 / rate)), 5);
  assert.equal(local(increment(300 / rate)), 25);
  activateLeague('ipl');
  assert.equal(increment(150), 10, 'IPL steps unchanged');
});

test('archetypes: every league has anchors, hitters, finishers and new-ball and death bowlers', () => {
  const c = fresh();
  for (const lg of LGS) {
    const ps = Object.keys(c.contracts[lg]).map((id) => c.players[id]);
    for (const style of ['anchor', 'aggressor', 'slogger', 'finisher', 'spin']) assert.ok(ps.some((p) => p.bs === style), `${lg} has no ${style}`);
    for (const role of ['newball', 'death']) assert.ok(ps.some((p) => (p.br || []).includes(role)), `${lg} has no ${role} bowler`);
  }
  assert.equal(c.players['babar-azam'].bs, 'anchor');
  assert.ok(c.players['shaheen-shah-afridi'].br.includes('newball'));
});

test('trade finder: offers for players on the block are deals the other club accepts, and land in the inbox', async () => {
  const { tradeFinder, askForOffers } = await import('../js/engine/career.js');
  const c = fresh({ league: 'ipl', team: 'SRH' });
  // A squad player some club wants (whoever is in the squad this season).
  const squad = teamSquad(c, 'ipl', 'SRH').sort((x, y) => c.players[y].ovr - c.players[x].ovr).slice(2);
  let give = null, deals = [];
  for (const id of squad) { deals = tradeFinder(c, 'ipl', [id]); if (deals.length) { give = [id]; break; } }
  assert.ok(deals.length > 0, 'somebody makes an offer');
  for (const d of deals) { assert.ok(d.ev.accept); assert.deepEqual(d.offer.give, give); }
  const n = askForOffers(c, 'ipl', give);
  assert.equal(c.inbox.filter((m) => m.finder && !m.answered).length, n);
  const m = c.inbox.find((x) => x.finder);
  answer(c, m.id, true);
  assert.equal(c.contracts.ipl[give[0]].team, m.partner, 'player moved');
  activateLeague('ipl');
});

test('saved careers pick up corrected player facts (positions, archetypes) without losing progress', async () => {
  const { refreshPlayerFacts } = await import('../js/engine/career.js');
  const c = fresh();
  c.players['saim-ayub'].pos = ['middle', 'lower'];
  c.players['saim-ayub'].bat = 90;   // in-career development is kept
  refreshPlayerFacts(c, data);
  assert.deepEqual(c.players['saim-ayub'].pos, ['top']);
  assert.equal(c.players['saim-ayub'].bat, 90);
});

test('retentions: PSL, SA20 and Hundred reset in turn (keep 4), keep up to 8 otherwise', async () => {
  const { isFullAuction } = await import('../js/engine/league.js');
  const { retentionProblemFor, nextKind } = await import('../js/engine/dynasty.js');
  const { leagueWorld } = await import('../js/engine/career.js');
  for (let y = 2027; y <= 2036; y++) {
    const full = ['psl', 'sa20', 'hundred'].filter((lg) => isFullAuction(lg, y));
    assert.equal(full.length, 1, `${y}: ${full.join(', ') || 'none'} reset`);
  }
  assert.ok(isFullAuction('psl', 2028) && isFullAuction('hundred', 2029) && isFullAuction('sa20', 2030));
  // The PSL resets in the IPL's mega-auction years.
  for (const y of [2028, 2031, 2034]) assert.ok(isFullAuction('ipl', y) && isFullAuction('psl', y), `${y}`);
  const c = fresh();
  activateLeague('hundred');
  const w27 = leagueWorld(c, 'hundred', 2027), w29 = leagueWorld(c, 'hundred', 2029);
  assert.equal(nextKind(w27), 'mini'); assert.equal(nextKind(w29), 'mega');
  const nine = teamSquad(c, 'hundred', 'TR').slice(0, 9), five = nine.slice(0, 5);
  assert.ok(/at most 8/.test(retentionProblemFor(w27, nine) || ''), 'normal year: 8 at most');
  assert.ok(/at most 4/.test(retentionProblemFor(w29, five) || ''), 'reset year: 4 at most');
  activateLeague('ipl');
});

test('sackings: finish bottom and you are out, unless you banked goodwill by doing well', async () => {
  const { boardReview } = await import('../js/engine/career.js');
  const season = (order) => ({ year: 2027, playoffFormat: 'page', expected: Object.fromEntries(order.map((t, i) => [t, i + 1])) });
  // Bottom with no goodwill: sacked, even with a happy board beforehand.
  let c = fresh({ league: 'ipl', team: 'SRH' });
  c.coaches.you.security.ipl = 90;
  let order = c.teams.ipl.map((t) => t.id).filter((t) => t !== 'SRH').concat('SRH');
  boardReview(c, 'ipl', season(order), order);
  assert.ok(!c.coaches.you.jobs.ipl, 'sacked after finishing bottom');
  assert.ok(c.inbox.some((m) => m.kind === 'fired' && !m.warning));
  // Bottom after a title (3 goodwill): kept, goodwill spent down to 1.
  c = fresh({ league: 'ipl', team: 'SRH' });
  c.coaches.you.goodwill = { ipl: 3 };
  boardReview(c, 'ipl', season(order), order);
  assert.equal(c.coaches.you.jobs.ipl, 'SRH', 'goodwill saves the job');
  assert.equal(c.coaches.you.goodwill.ipl, 1);
  // Winning banks goodwill.
  order = ['SRH'].concat(c.teams.ipl.map((t) => t.id).filter((t) => t !== 'SRH'));
  boardReview(c, 'ipl', season(order), order);
  assert.equal(c.coaches.you.goodwill.ipl, 4);
});

test('PSL 12: keep up to 7, and a club keeping 7 must release a top-tier player; one direct signing each', async () => {
  const { leagueWorld, directCandidates } = await import('../js/engine/career.js');
  const { retentionProblemFor, suggestFor } = await import('../js/engine/dynasty.js');
  const c = fresh();
  activateLeague('psl');
  const w = leagueWorld(c, 'psl', 2027);
  for (const t of c.teams.psl) {
    const keep = suggestFor(w, t.id);
    assert.ok(keep.length <= 7, `${t.id} keeps ${keep.length}`);
    assert.equal(retentionProblemFor(w, keep), null, `${t.id}: ${retentionProblemFor(w, keep)}`);
  }
  const sq = teamSquad(c, 'psl', 'LQ'), top = sq.filter((id) => w.players[id].price >= w.topTier);
  if (top.length) {
    const seven = top.concat(sq.filter((id) => !top.includes(id))).slice(0, 7);
    if (seven.length === 7 && top.every((id) => seven.includes(id))) assert.ok(/top-tier/.test(retentionProblemFor(w, seven) || ''));
  }
  // The real 2027 direct signings are in, and future candidates are internationals not in the PSL.
  assert.ok(Object.values(c.contracts.psl).filter((x) => x.direct).length >= 6);
  for (const x of directCandidates(c, 'psl', 2028).slice(0, 10)) {
    const p = c.players[x.id];
    assert.ok((p.intl || p.ovr >= 72) && !c.contracts.psl[x.id], p.name);
  }
  activateLeague('ipl');
});

test('PSL direct signings still have stars to approach years into a career (2029 window)', async () => {
  const { directCandidates } = await import('../js/engine/career.js');
  const c = fresh({ league: 'sa20', team: 'PR', seed: 5 });
  let guard = 0;
  while ((c.date[0] < 2028 || c.date[1] < 10) && guard++ < 120) runEvent(c, nextEvent(c));
  const list = directCandidates(c, 'psl', 2029);
  assert.ok(list.length >= 5, `only ${list.length} candidates`);
  for (const x of list) {
    const p = c.players[x.id];
    assert.ok(!(p.played || []).some((q) => q.lg === 'psl' && q.date[0] >= 2027), `${p.name} played a recent PSL`);
    assert.ok(!c.contracts.psl[x.id], `${p.name} is under PSL contract`);
    assert.equal(!!x.poach, !!c.contracts.ipl[x.id], `${p.name}: IPL contract flagged`);
  }
  activateLeague('ipl');
});

test('IPL 2027: real retained squads, official purses, and an auction from the register only', async () => {
  const { beginAuction, nextEvent } = await import('../js/engine/career.js');
  const c = fresh();
  assert.equal(teamSquad(c, 'ipl', 'GT').length, 22);
  assert.ok(!c.players['ms-dhoni'] || c.players['ms-dhoni'].retired, 'Dhoni has retired');
  assert.ok(!('ms-dhoni' in c.registers.ipl['2027']));
  // The BCCI's list (3 Dec 2026: 282), with the auction-day additions (Nahid Rana, Taskin Ahmed, ...)
  // and without the players who took PSL direct deals instead (Hasaranga, Mitchell, Nissanka, ...).
  const reg = c.registers.ipl['2027'];
  assert.equal(Object.keys(reg).length, 279);
  assert.ok('nahid-rana' in reg && !('wanindu-hasaranga' in reg));
  assert.ok(!('david-warner' in reg), 'not shortlisted');
  // Late changes: Jansen pulled out of the IPL; PBKS and GT swapped Brar and Shedge.
  assert.ok(!teamSquad(c, 'ipl', 'PBKS').includes('marco-jansen'));
  assert.ok(teamSquad(c, 'ipl', 'PBKS').includes('gurnoor-brar'));
  assert.ok(teamSquad(c, 'ipl', 'GT').includes('suryansh-shedge'));
  const ev = nextEvent(c);
  assert.equal(ev.kind, 'auction'); assert.equal(ev.lg, 'ipl');
  const { scn, state } = beginAuction(c, ev);
  assert.equal(state.teams.GT.purse, 875);
  assert.ok(scn.pool.every((id) => id in c.registers.ipl['2027']), 'only registered players');
  assert.ok(!scn.pool.includes('mustafizur-rahman'));
  c.pending = null;
  activateLeague('ipl');
});

test('IPL walkouts: Jansen, Marsh and Livingstone are banned from the IPL for good; PSL direct deals keep players out of the IPL', () => {
  const c = fresh();
  for (const id of ['marco-jansen', 'mitchell-marsh', 'liam-livingstone']) {
    assert.ok(c.players[id].bans?.ipl, `${id} banned`);
    assert.ok(!c.contracts.ipl[id] && !(id in c.registers.ipl['2027']), `${id} not in the IPL`);
    assert.ok(!eligible(c, 'ipl', id), `${id} can't sign`);
  }
  c.date = [2030, 11, 1];
  assert.ok(!eligible(c, 'ipl', 'mitchell-marsh'), 'still banned years later');
  // The real PSL 12 direct deals: Marsh at Hyderabad to 2029; Hasaranga and the others out of the IPL auction.
  assert.equal(c.contracts.psl['mitchell-marsh'].team, 'HK');
  assert.equal(c.contracts.psl['mitchell-marsh'].until, 2029);
  for (const id of ['wanindu-hasaranga', 'daryl-mitchell', 'jake-fraser-mcgurk', 'pathum-nissanka', 'kusal-mendis', 'michael-bracewell']) {
    assert.ok(c.contracts.psl[id]?.direct, `${id} on a PSL direct deal`);
    assert.ok(!(id in c.registers.ipl['2027']) && !eligible(c, 'ipl', id), `${id} not in the IPL auction`);
  }
});

test('PSL 2027: Brook, Jansen and Head are not available (they are for later editions)', () => {
  const c = fresh();
  for (const id of ['harry-brook', 'marco-jansen', 'travis-head']) {
    assert.ok(!eligible(c, 'psl', id, { ignoreClash: true }), `${id} out of PSL 2027`);
    assert.ok(!leaguePlayers(c, 'psl')[id], `${id} not in the PSL pool`);
  }
  c.date = [2027, 10, 1];   // building PSL 2028
  assert.ok(eligible(c, 'psl', 'harry-brook'), 'Brook can be signed for 2028');
  activateLeague('ipl');
});

test('PSL direct signings: up to three a club, stars under IPL contract can be poached (and are banned)', async () => {
  const { directCandidates, signDirect, finishDirect, directSignedBy } = await import('../js/engine/career.js');
  assert.equal(LEAGUES.psl.directSignings.perTeam, 3);
  const c = fresh();
  const list = directCandidates(c, 'psl', 2028);
  const poach = list.find((x) => x.poach);
  assert.ok(poach, 'an IPL-contracted star is on the list');
  assert.ok(list.slice(0, 5).some((x) => c.players[x.id].ovr >= 78), 'big names at the top');
  signDirect(c, 'psl', 'MS', poach, 2028);
  assert.ok(!c.contracts.ipl[poach.id] && c.players[poach.id].bans.ipl, 'walked out and banned');
  assert.ok(c.contracts.psl[poach.id].direct);
  finishDirect(c, { lg: 'psl', year: 2028, done: false });
  for (const t of c.teams.psl) assert.ok(directSignedBy(c, 'psl', t.id, 2028).length <= 3, t.id);
  activateLeague('ipl');
});

test('PSL direct deals sit outside retentions and the cap, survive the auction, and end on time', async () => {
  const { beginRetain, leagueWorld } = await import('../js/engine/career.js');
  const c = fresh();
  let guard = 0;
  while (guard++ < 40) {
    const ev = nextEvent(c);
    runEvent(c, ev);
    if (ev.kind === 'auction' && ev.lg === 'psl') break;
  }
  const k = c.contracts.psl['mitchell-marsh'];
  assert.ok(k && k.direct && k.team === 'HK' && k.until === 2029, 'Marsh still on his direct deal after retentions and the auction');
  activateLeague('psl');
  assert.equal(leagueWorld(c, 'psl', 2027).players['mitchell-marsh'].price, 0, 'his fee is outside the cap');
  // One-season deals end at the next retentions.
  const r = beginRetain(c, { lg: 'psl', year: 2028 });
  assert.ok(!c.contracts.psl['wanindu-hasaranga']?.direct, 'Hasaranga\'s one-season deal is over');
  assert.ok(c.contracts.psl['mitchell-marsh']?.direct && !r.world.players['mitchell-marsh'], 'Marsh is not part of the retention decision');
  activateLeague('ipl');
});
