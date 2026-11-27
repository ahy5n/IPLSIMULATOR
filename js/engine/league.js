// The four leagues in career mode and their rules. activateLeague() switches every engine module
// (auction rules, squad limits, match format, injuries, currency) to one league before it runs.
//
// Money: every engine works in "lakh of the IPL scale". Each league converts with `rate` (local units
// per lakh), chosen so its real salary cap equals the IPL's ₹125 Cr: PSL 50.5 crore PKR (with the
// direct-signing extension), SA20 R41m, The Hundred £2.05m (men's 2026).
import { configureRules } from './rules.js';
import { configureSquad } from './squad.js';
import { configureFormat, FORMATS } from './match.js';
import { configureStatus } from './status.js';
import { configureValuation } from './valuation.js';
import { setCurrency } from '../format.js';

const IPL_CAP = 12500;

export const LEAGUES = {
  ipl: {
    id: 'ipl', short: 'IPL', name: 'Indian Premier League', home: 'India', homes: ['India'], nationality: 'Indian',
    currency: { sym: '₹', rate: 1, unit: 'crore' },
    squad: { min: 18, max: 25, overseas: 8 }, xiOverseas: 4, format: 't20', impact: true,
    minPrice: 30, overseasFeeCap: 1800, fixtures: 'ipl', playoffs: 'page', ruledOut: 6, games: 14,
    // Retention cycle: a mega auction every three years (last 2025), minis in between.
    cycle: { every: 3, last: 2025, megaMax: 6 },
    // Calendar (month, day). Retentions and the auction belong to next year's season.
    // 2027: retentions by 17 Nov, auction 16 Dec (Goa), season 10 Mar - 15 May.
    calendar: { retain: [11, 15], auction: [12, 16], season: [3, 10], seasonEnd: [5, 15], trade: [11, 1] },
    clashesWith: 'psl',
    prestige: 100, valueScale: 1, ratingOffset: 0,
  },
  psl: {
    id: 'psl', short: 'PSL', name: 'Pakistan Super League', home: 'Pakistan', homes: ['Pakistan'], nationality: 'Pakistani',
    currency: { sym: 'PKR', rate: 5050 / IPL_CAP, unit: 'crore' },
    squad: { min: 16, max: 20, overseas: 7 }, xiOverseas: 4, format: 't20', impact: false,
    minPrice: 60 / (5050 / IPL_CAP), overseasFeeCap: null, fixtures: 'psl', playoffs: 'page', ruledOut: 5, games: 10,
    // Local money (PKR lakh): the four real 2026 reserve tiers, and bid steps.
    reserves: [[700, 420], [350, 220], [150, 110], [0, 60]], steps: [[200, 10], [500, 20], [Infinity, 25]],
    // Full reset every third year (keep at most 4), keep up to 8 otherwise. The PSL resets in the IPL's
    // mega-auction years (2028, 2031, ...); the SA20 and Hundred take the other years, so only one of
    // the three resets in any year: PSL 2028, Hundred 2029, SA20 2030, ...
    // PSL 12 rules: keep up to 7; a club keeping all 7 must release one top-tier player (fee PKR 4.2 Cr+).
    cycle: { every: 3, anchor: 2028, megaMax: 4, miniMax: 7, topTierRelease: Math.round(420 / (5050 / IPL_CAP)) },
    // After the IPL's: retentions and auction follow the IPL auction, and the season follows the IPL's start.
    // PSL 12: direct signings 23 Oct - 23 Nov, retentions by 13 Jan, auction 23 Jan, season 18 Mar - 2 May,
    // inside the IPL's window, so a coach can work in one of the two, not both.
    calendar: { direct: [10, 23], retain: [1, 13], auction: [1, 23], season: [3, 18], seasonEnd: [5, 2], trade: [1, 6] },
    // The secondary league: lower standing with boards and players, but each club may sign one marquee
    // overseas star directly (one who hasn't played either of the last two PSLs), outside the auction.
    secondary: true, clashesWith: 'ipl', directSignings: { perTeam: 1, minRating: 81 },
    prestige: 55, valueScale: 1.75, ratingOffset: 6.5,
  },
  sa20: {
    id: 'sa20', short: 'SA20', name: 'SA20', home: 'South Africa', homes: ['South Africa'], nationality: 'South African',
    currency: { sym: 'R', rate: 41000 / IPL_CAP, unit: 'thousand' },
    squad: { min: 17, max: 19, overseas: 7 }, xiOverseas: 4, format: 't20', impact: false,
    minPrice: 200 / (41000 / IPL_CAP), overseasFeeCap: null, fixtures: 'double', playoffs: 'page', ruledOut: 5, games: 10,
    // Local money (rand thousands).
    reserves: [[6000, 1500], [3000, 750], [1200, 400], [0, 200]], steps: [[1000, 50], [3000, 100], [Infinity, 250]],
    cycle: { every: 3, anchor: 2030, megaMax: 4, miniMax: 8 },
    // The season starts in January: its trade window, retentions and auction fall in the previous calendar
    // year, all after The Hundred has finished (mid-August).
    calendar: { retain: [9, 1], auction: [10, 7], season: [1, 17], seasonEnd: [2, 21], trade: [8, 25] },
    prestige: 72, valueScale: 1.5, ratingOffset: 4,
  },
  hundred: {
    // British and Irish players are not overseas in England's domestic competitions.
    id: 'hundred', short: 'Hundred', name: 'The Hundred', home: 'England', homes: ['England', 'Wales', 'Scotland', 'Ireland', 'Jersey', 'Guernsey'], nationality: 'English',
    currency: { sym: '£', rate: 2050 / IPL_CAP, unit: 'thousand' },
    squad: { min: 16, max: 18, overseas: 4 }, xiOverseas: 3, format: 'hundred', impact: false,
    minPrice: 30 / (2050 / IPL_CAP), overseasFeeCap: null, fixtures: 'hundred', playoffs: 'top3', ruledOut: 4, games: 8,
    // Local money (£ thousands): reserves from £30k to £75k, bids in £5k steps to £100k, then £10k, then £25k.
    reserves: [[300, 75], [160, 50], [90, 40], [0, 30]], steps: [[100, 5], [250, 10], [Infinity, 25]],
    cycle: { every: 3, anchor: 2029, megaMax: 4, miniMax: 8 },
    calendar: { retain: [1, 31], auction: [3, 11], season: [7, 21], seasonEnd: [8, 16], trade: [11, 20] },
    prestige: 68, valueScale: 1.25, ratingOffset: 4.5,
  },
};
export const LEAGUE_IDS = Object.keys(LEAGUES);

// Ratings are on each league's own scale. Players carry one underlying rating (the IPL's scale); in a
// league whose average XI player is rated lower, everyone reads higher by the gap, so a league's stars
// look like stars. Measured Oct 2026 as the average best-XI player per league: IPL 79.6, SA20 75.5,
// The Hundred 75.0, PSL 73.1. Because every player in a league moves by the same amount, match
// results don't change; only the numbers you see (and the value curve, rescaled below) do.
// valueScale: real fees in each league against the value curve on that league's scale.

// Groups and regional rivals the fixture lists use.
export const GROUPS = {
  ipl: { A: ['CSK', 'KKR', 'RR', 'RCB', 'PBKS'], B: ['MI', 'SRH', 'GT', 'DC', 'LSG'] },
  psl: { A: ['IU', 'LQ', 'MS', 'QG'], B: ['HK', 'KRK', 'PZ', 'RWP'] },
};
export const RIVALS = { hundred: { LS: 'MIL', MIL: 'LS', MSG: 'SRL', SRL: 'MSG', BPH: 'TR', TR: 'BPH', SB: 'WF', WF: 'SB' } };

let active = 'ipl';
export function activeLeague() { return LEAGUES[active]; }

export function activateLeague(id) {
  const L = LEAGUES[id];
  active = id;
  configureRules({ squadMin: L.squad.min, squadMax: L.squad.max, overseasMax: L.squad.overseas, minPrice: L.minPrice, overseasFeeCap: L.overseasFeeCap, steps: L.steps || null, rate: L.currency.rate });
  configureSquad({ xiOverseas: L.xiOverseas, impact: L.impact });
  configureFormat(FORMATS[L.format]);
  configureStatus({ ruledOut: L.ruledOut });
  configureValuation({ valueScale: L.valueScale });
  setCurrency(id === 'ipl' ? null : L.currency);
  return L;
}

// Salary cap (IPL-scale lakh) for a season: every league's cap grows about 4% a year (the IPL's went from
// ₹120 Cr to ₹125 Cr between 2025 and 2026).
export function leagueCap(id, year) { return Math.round(IPL_CAP * Math.pow(1.04, Math.max(0, year - 2026)) / 5) * 5; }

// Is this a full-reset year (the IPL's mega auction; the others' four-retention years)? The IPL follows
// its own record (last mega 2025); the others run on fixed, staggered years.
export function isFullAuction(id, year) {
  const c = LEAGUES[id].cycle;
  return ((year - (c.anchor ?? c.last)) % c.every + c.every) % c.every === 0;
}

// The last full-reset season before `year` for the staggered leagues (so year - result is 3 in a reset
// year, 1 or 2 otherwise).
export function lastFullBefore(id, year) {
  const c = LEAGUES[id].cycle;
  const since = ((year - c.anchor) % c.every + c.every) % c.every;
  return year - (since || c.every);
}

// Reserve price tiers by market value, in each league's own tiers converted to IPL-scale lakh.
export function reserveFor(id, value, capped) {
  const L = LEAGUES[id];
  if (id === 'ipl') {
    if (capped) return value >= 900 ? 200 : value >= 500 ? 150 : value >= 300 ? 125 : value >= 180 ? 100 : 75;
    return value >= 200 ? 50 : value >= 120 ? 40 : 30;
  }
  // The league's own tiers in local money: the first whose value threshold the player clears.
  const local = value * L.currency.rate;
  const tier = L.reserves.find(([atLeast]) => local >= atLeast) || L.reserves[L.reserves.length - 1];
  return tier[1] / L.currency.rate;
}

export const leagueOf = (id) => LEAGUES[id];
