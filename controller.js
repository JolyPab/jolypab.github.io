// Cue Beacons: collect points by visiting colored squares on the game board.
// The only commands this controller emits are movement commands.
const TILE = 65536;
const FULL_TURN = 4096;
const steps = [[-1, 0], [1, 0], [0, -1], [0, 1]];
let board, openTiles, goals, fields;
let assignments;

function cell(x, y) {
  if (x < 0 || y < 0 || x >= board.width || y >= board.height) return -1;
  return y * board.width + x;
}

function distances(goal) {
  const result = new Int32Array(openTiles.length).fill(-1);
  const queue = new Int32Array(openTiles.length);
  let head = 0, tail = 0;
  // Every accessible tile inside the scoring circle is an acceptable finish.
  for (let i = 0; i < result.length; i++) {
    const dx = (i % board.width + 0.5) * TILE - goal.x;
    const dy = (Math.floor(i / board.width) + 0.5) * TILE - goal.y;
    if (openTiles[i] && Math.hypot(dx, dy) <= goal.radius * 0.67) {
      result[i] = 0;
      queue[tail++] = i;
    }
  }
  while (head < tail) {
    const i = queue[head++];
    const x = i % board.width, y = Math.floor(i / board.width);
    for (const [dx, dy] of steps) {
      const next = cell(x + dx, y + dy);
      if (next >= 0 && openTiles[next] && result[next] < 0) {
        result[next] = result[i] + 1;
        queue[tail++] = next;
      }
    }
  }
  return result;
}

function assign(units) {
  const load = goals.map(() => 0);
  assignments = Object.create(null);
  for (const unit of units.filter(u => u.alive)) {
    const i = cell(Math.floor(unit.x / TILE), Math.floor(unit.y / TILE));
    let best = -1, bestScore = -1;
    fields.forEach((field, j) => {
      if (!(field[i] >= 0)) return;
      const score = (goals[j].weight || 1) / ((1 + 3 * load[j]) * (20 + field[i]));
      if (score > bestScore) { best = j; bestScore = score; }
    });
    if (best >= 0) { assignments[unit.id] = best; load[best]++; }
  }
}

function move(unit) {
  const j = assignments[unit.id];
  if (j === undefined) return { id: unit.id };
  const field = fields[j];
  const x = Math.floor(unit.x / TILE), y = Math.floor(unit.y / TILE);
  let i = cell(x, y);
  if (!(field[i] > 0)) return { id: unit.id };
  // Follow several cells of a straight corridor, then aim at its corner.
  let first = null;
  for (let n = 0; n < 4 && field[i] > 0; n++) {
    const cx = i % board.width, cy = Math.floor(i / board.width);
    let next = -1;
    for (const step of steps) {
      if (first && step !== first) continue;
      const candidate = cell(cx + step[0], cy + step[1]);
      if (candidate >= 0 && field[candidate] === field[i] - 1) {
        next = candidate;
        first = step;
        break;
      }
    }
    if (next < 0) break;
    i = next;
  }
  const dx = (i % board.width + 0.5) * TILE - unit.x;
  const dy = (Math.floor(i / board.width) + 0.5) * TILE - unit.y;
  const target = Math.atan2(dy, dx) * FULL_TURN / (2 * Math.PI);
  const turn = ((target - unit.heading + 6144) % FULL_TURN) - 2048;
  return {
    id: unit.id,
    throttle: Math.abs(turn) < 280 ? TILE : Math.abs(turn) < 700 ? TILE / 3 | 0 : 0,
    steer: Math.round(Math.max(-1, Math.min(1, turn / 70)) * TILE)
  };
}

globalThis.controller = {
  draft() { return ["scout", "scout", "scout", "apc", "apc"]; },
  hello(state) {
    board = state.map;
    openTiles = board.terrain.map(t => state.rules.terrainSpeed[t] > 0);
    goals = state.objectives;
    fields = goals.map(distances);
    assign(state.units);
  },
  tick(state) {
    if (state.canMove === false) return { units: [] };
    if (state.tick % 160 === 0) assign(state.units);
    return { units: state.units.filter(u => u.alive).map(move) };
  }
};
