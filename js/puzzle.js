// Leak: the node puzzle used to hack a terminal. Pure rules, no Three.js and no page, so node can test it.
// Pick squares to link 3 working squares in a row, column or diagonal. Every square shows its chance of working.

export const PUZZLES = [
  { size: 3, risky: 1, chance: 0.8 },   // terminal 1
  { size: 4, risky: 3, chance: 0.7 },   // terminal 2
  { size: 4, risky: 5, chance: 0.6 },   // terminal 3
];
export const PUZZLE_RULES = {
  riskyChance: 0.5,
  failAlert: 0.15, riskyFailAlert: 0.45,  // detection added by a failed square
  resetAlert: 0.1, resetTime: 1,          // Reset costs detection and takes 1 s
  minSafeLines: 2,                        // lines with no risky square, so every puzzle can be won
  lineLength: 3,
};

// Every run of 3 squares in a row, column or diagonal of a size x size grid.
export function linesFor(size, len = PUZZLE_RULES.lineLength) {
  const lines = [];
  const dirs = [[1, 0], [0, 1], [1, 1], [1, -1]];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    for (const [dx, dy] of dirs) {
      const ex = x + dx * (len - 1), ey = y + dy * (len - 1);
      if (ex < 0 || ey < 0 || ex >= size || ey >= size) continue;
      lines.push(Array.from({ length: len }, (_, k) => (y + dy * k) * size + (x + dx * k)));
    }
  }
  return lines;
}

export function createPuzzle(level, rng = Math.random) {
  const R = PUZZLE_RULES, def = PUZZLES[Math.min(level, PUZZLES.length - 1)];
  const n = def.size, lines = linesFor(n);
  // Place the risky squares again and again until enough lines stay free of them.
  let risky;
  for (let tries = 0; ; tries++) {
    const order = Array.from({ length: n * n }, (_, i) => i);
    for (let i = order.length - 1; i > 0; i--) {                // shuffle, then take the first few
      const j = Math.min(i, Math.floor(rng() * (i + 1)));
      [order[i], order[j]] = [order[j], order[i]];
    }
    risky = new Set(order.slice(0, def.risky));
    const safe = lines.filter((l) => l.every((i) => !risky.has(i))).length;
    if (safe >= R.minSafeLines || tries > 500) break;
  }
  const cells = Array.from({ length: n * n }, (_, i) => ({
    risky: risky.has(i), chance: risky.has(i) ? R.riskyChance : def.chance, state: 'open',   // open | ok | dead
  }));
  const p = {
    level, size: n, cells, lines, won: false, winLine: null,
    // Try one square. Returns what happened, or null if it cannot be picked.
    tryCell(i) {
      const c = cells[i];
      if (p.won || !c || c.state !== 'open') return null;
      const ok = rng() < c.chance;
      c.state = ok ? 'ok' : 'dead';
      if (ok) {
        p.winLine = lines.find((l) => l.every((j) => cells[j].state === 'ok')) || null;
        p.won = !!p.winLine;
      }
      return { ok, risky: c.risky, won: p.won, alert: ok ? 0 : c.risky ? R.riskyFailAlert : R.failAlert };
    },
    // Ghost holds a square, once per puzzle: it will work when you press it.
    held: false,
    hold(i) {
      const c = cells[i];
      if (p.won || p.held || !c || c.state !== 'open') return false;
      c.chance = 1; c.risky = false; p.held = true;
      return true;
    },
    // Clears every square back to open. The risky squares stay where they are.
    reset() { for (const c of cells) c.state = 'open'; p.won = false; p.winLine = null; },
    // Can some line still be finished without a reset?
    canStillWin() { return lines.some((l) => l.every((j) => cells[j].state !== 'dead')); },
    // Q: the AI links a line for you at once (a line with no risky square when there is one).
    autoWin() {
      if (p.won) return;
      const usable = (l) => l.every((j) => cells[j].state !== 'dead');
      let line = lines.find((l) => usable(l) && l.every((j) => !cells[j].risky)) || lines.find(usable);
      if (!line) { p.reset(); line = lines.find((l) => l.every((j) => !cells[j].risky)) || lines[0]; }
      for (const j of line) cells[j].state = 'ok';
      p.winLine = line;
      p.won = true;
    },
    safeLines() { return lines.filter((l) => l.every((j) => !cells[j].risky)).length; },
  };
  return p;
}
