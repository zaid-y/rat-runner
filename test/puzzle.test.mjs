// Node checks for the hacking puzzle. Run: node test/puzzle.test.mjs
import { createPuzzle, linesFor, PUZZLES, PUZZLE_RULES } from '../js/puzzle.js';

let fails = 0;
const check = (ok, msg) => { if (!ok) { fails++; console.log('FAIL', msg); } };
function seeded(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

check(linesFor(3).length === 8, '3x3 has 8 lines');
check(linesFor(4).length === 24, '4x4 has 24 lines of 3');

// Every puzzle has the right size, risky count, chances, and at least 2 lines with no risky square.
PUZZLES.forEach((def, level) => {
  for (let s = 1; s <= 2000; s++) {
    const p = createPuzzle(level, seeded(s * 7 + level));
    const risky = p.cells.filter((c) => c.risky).length;
    if (p.cells.length !== def.size ** 2 || risky !== def.risky || p.safeLines() < PUZZLE_RULES.minSafeLines) {
      check(false, `level ${level} seed ${s}: cells ${p.cells.length}, risky ${risky}, safe lines ${p.safeLines()}`);
      break;
    }
    check(p.cells.every((c) => c.chance === (c.risky ? PUZZLE_RULES.riskyChance : def.chance)), `level ${level} chances`);
  }
});

// Always winnable: playing only safe lines and resetting when stuck wins every time.
for (let level = 0; level < 3; level++) {
  for (let s = 1; s <= 300; s++) {
    const rng = seeded(s * 31 + level);
    const p = createPuzzle(level, rng);
    let steps = 0;
    while (!p.won && steps++ < 2000) {
      if (!p.canStillWin()) { p.reset(); continue; }
      const line = p.lines.find((l) => l.every((j) => !p.cells[j].risky && p.cells[j].state !== 'dead'))
        || p.lines.find((l) => l.every((j) => p.cells[j].state !== 'dead'));
      if (!line) { p.reset(); continue; }
      p.tryCell(line.find((j) => p.cells[j].state === 'open'));
    }
    check(p.won, `level ${level} seed ${s} could not be won`);
  }
}

// Rules for one square, a win, and Reset.
{
  const p = createPuzzle(0, () => 0);                 // rng 0: every square works
  const r = p.tryCell(0);
  check(r.ok && r.alert === 0 && p.cells[0].state === 'ok', 'a working square turns ok');
  check(p.tryCell(0) === null, 'a picked square cannot be picked again');
  const line = p.lines.find((l) => l.includes(0));
  for (const j of line) p.tryCell(j);
  check(p.won && p.winLine, '3 ok squares in a line wins');
  const riskyBefore = p.cells.map((c) => c.risky).join();
  p.reset();
  check(!p.won && p.cells.every((c) => c.state === 'open') && p.cells.map((c) => c.risky).join() === riskyBefore, 'reset clears squares and keeps risky ones');

  const q = createPuzzle(2, () => 0.99);              // rng 0.99: every square fails
  const ri = q.cells.findIndex((c) => c.risky), ni = q.cells.findIndex((c) => !c.risky);
  check(q.tryCell(ni).alert === PUZZLE_RULES.failAlert, 'normal fail adds 15%');
  check(q.tryCell(ri).alert === PUZZLE_RULES.riskyFailAlert, 'risky fail adds 45%');
  check(q.cells[ni].state === 'dead', 'a failed square goes dead');
  for (let i = 0; i < q.cells.length; i++) q.tryCell(i);
  check(!q.canStillWin(), 'all dead: no line can be made, so Reset should glow');
  q.autoWin();
  check(q.won && q.winLine && q.winLine.every((j) => q.cells[j].state === 'ok'), 'AI help wins even when every square is dead');
  const a = createPuzzle(1, seeded(5));
  a.autoWin();
  check(a.won && a.winLine.every((j) => !a.cells[j].risky), 'AI help picks a line with no risky square');
}

console.log(fails ? `${fails} puzzle check(s) failed` : 'All puzzle checks passed');
process.exit(fails ? 1 : 0);
