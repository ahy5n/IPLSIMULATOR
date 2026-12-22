// Masthead and footer shared by every screen.
export function masthead(right = '') {
  return `<header class="masthead">
    <a class="brand" href="#" data-nav="home" aria-label="IPL Auction Simulator home">
      <span class="brand-name">T20 <b>Franchise</b> Sim</span><span class="brand-sub">IPL · PSL · SA20 · The Hundred</span>
    </a>${right}</header>`;
}

export function footer() {
  return `<footer class="footer">
    <span>Fan-made simulator. Not affiliated with the IPL, PSL, SA20, The Hundred, their boards or any franchise.</span>
    <span>IPL 2027 auction list and reserve prices: BCCI shortlist (3 Dec 2026). Retentions, purses and real prices: IPL announcements via Wikipedia. PSL, SA20 and Hundred squads, fees and coaches: Wikipedia (Dec 2026). Ratings are the simulator's own estimates.</span>
  </footer>`;
}
