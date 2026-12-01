import { performance } from 'node:perf_hooks';

const start = performance.now();
const finish = start + 55_000;

import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const faces = 'URFDLB';
const cornerColors = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
const edgeColors = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];
const cornerStickers = [
  [8, 9, 20], [6, 18, 38], [0, 36, 47], [2, 45, 11],
  [29, 26, 15], [27, 44, 24], [33, 53, 42], [35, 17, 51],
];
const edgeStickers = [
  [5, 10], [7, 19], [3, 37], [1, 46], [32, 16], [28, 25],
  [30, 43], [34, 52], [23, 12], [21, 41], [50, 39], [48, 14],
];

const identity = (n) => Array.from({ length: n }, (_, i) => i);
const zeros = (n) => Array(n).fill(0);
const solvedCube = () => ({ cp: identity(8), co: zeros(8), ep: identity(12), eo: zeros(12) });

// Quarter turns in the kit's destination-to-source convention.
const quarterTurns = [
  { cp: [3, 0, 1, 2, 4, 5, 6, 7], co: zeros(8),
    ep: [3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11], eo: zeros(12) },
  { cp: [4, 1, 2, 0, 7, 5, 6, 3], co: [2, 0, 0, 1, 1, 0, 0, 2],
    ep: [8, 1, 2, 3, 11, 5, 6, 7, 4, 9, 10, 0], eo: zeros(12) },
  { cp: [1, 5, 2, 3, 0, 4, 6, 7], co: [1, 2, 0, 0, 2, 1, 0, 0],
    ep: [0, 9, 2, 3, 4, 8, 6, 7, 1, 5, 10, 11], eo: [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0] },
  { cp: [0, 1, 2, 3, 5, 6, 7, 4], co: zeros(8),
    ep: [0, 1, 2, 3, 5, 6, 7, 4, 8, 9, 10, 11], eo: zeros(12) },
  { cp: [0, 2, 6, 3, 4, 1, 5, 7], co: [0, 1, 2, 0, 0, 2, 1, 0],
    ep: [0, 1, 10, 3, 4, 5, 9, 7, 8, 2, 6, 11], eo: zeros(12) },
  { cp: [0, 1, 3, 7, 4, 5, 2, 6], co: [0, 0, 1, 2, 0, 0, 2, 1],
    ep: [0, 1, 2, 11, 4, 5, 6, 10, 8, 9, 3, 7], eo: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1] },
];

function multiply(a, b) {
  return {
    cp: b.cp.map((from) => a.cp[from]),
    co: b.cp.map((from, to) => (a.co[from] + b.co[to]) % 3),
    ep: b.ep.map((from) => a.ep[from]),
    eo: b.ep.map((from, to) => a.eo[from] ^ b.eo[to]),
  };
}

function inverse(cube) {
  const result = solvedCube();
  cube.cp.forEach((piece, slot) => {
    result.cp[piece] = slot;
    result.co[piece] = (3 - cube.co[slot]) % 3;
  });
  cube.ep.forEach((piece, slot) => {
    result.ep[piece] = slot;
    result.eo[piece] = cube.eo[slot];
  });
  return result;
}

const moves = quarterTurns.flatMap((turn) => {
  const half = multiply(turn, turn);
  return [turn, half, multiply(half, turn)];
});
const allMoves = identity(18);
const g1Moves = [0, 1, 2, 4, 7, 9, 10, 11, 13, 16];
const phase2Index = allMoves.map((move) => g1Moves.indexOf(move));
const moveFace = (move) => (move / 3) | 0;
const moveName = (move) => faces[moveFace(move)] + ['', '2', "'"][move % 3];
const inverseMove = (move) => moveFace(move) * 3 + 2 - move % 3;

function readPieces(facelets, stickers, colors) {
  const perm = [];
  const orient = [];
  const width = stickers[0].length;
  for (const slots of stickers) {
    const color = slots.map((slot) => facelets[slot]).join('');
    let shift = 0;
    while (shift < width && !colors.includes(color.slice(shift) + color.slice(0, shift))) shift++;
    const piece = colors.indexOf(color.slice(shift) + color.slice(0, shift));
    if (shift === width || perm.includes(piece)) throw new Error('Invalid cubies');
    perm.push(piece);
    orient.push(shift);
  }
  if (orient.reduce((sum, value) => sum + value, 0) % width) throw new Error('Invalid orientation');
  return [perm, orient];
}

function parity(perm) {
  let value = 0;
  for (let i = 0; i < perm.length; i++) {
    for (let j = 0; j < i; j++) value ^= Number(perm[j] > perm[i]);
  }
  return value;
}

function fromFacelets(facelets) {
  if (!/^[URFDLB]{54}$/.test(facelets) || ![...faces].every((color, i) => facelets[9 * i + 4] === color)) {
    throw new Error('Invalid facelets');
  }
  const [cp, co] = readPieces(facelets, cornerStickers, cornerColors);
  const [ep, eo] = readPieces(facelets, edgeStickers, edgeColors);
  if (parity(cp) !== parity(ep)) throw new Error('Invalid permutation parity');
  return { cp, co, ep, eo };
}

// A cyclic rotation of the three axes. The ordered sticker tuples specify both
// where each sticker lands and how a cubie's orientation changes.
function rotation(faceMap) {
  const colorMap = Object.fromEntries([...faces].map((face, index) => [face, faces[faceMap[index]]]));
  const stickerMap = new Uint8Array(54);
  for (const [colors, stickers] of [[cornerColors, cornerStickers], [edgeColors, edgeStickers]]) {
    for (let from = 0; from < colors.length; from++) {
      const rotated = [...colors[from]].map((color) => colorMap[color]).join('');
      const to = colors.findIndex((color) => [...rotated].every((letter) => color.includes(letter)));
      for (let i = 0; i < rotated.length; i++) {
        stickerMap[stickers[from][i]] = stickers[to][colors[to].indexOf(rotated[i])];
      }
    }
  }
  for (let i = 0; i < 6; i++) stickerMap[9 * i + 4] = 9 * faceMap[i] + 4;
  return {
    facelets(facelets) {
      const rotated = Array(54);
      for (let i = 0; i < 54; i++) rotated[stickerMap[i]] = colorMap[facelets[i]];
      return rotated.join('');
    },
    unrotate(move) {
      return faceMap.indexOf(moveFace(move)) * 3 + move % 3;
    },
  };
}

const rotations = [
  rotation([0, 1, 2, 3, 4, 5]),
  rotation([1, 2, 0, 4, 5, 3]),
  rotation([2, 0, 1, 5, 3, 4]),
];

function orientationRank(values, base) {
  let rank = 0;
  for (let i = 0; i < values.length - 1; i++) rank = rank * base + values[i];
  return rank;
}

function orientationAt(rank, length, base) {
  const values = zeros(length);
  let sum = 0;
  for (let i = length - 2; i >= 0; i--) {
    values[i] = rank % base;
    sum += values[i];
    rank = (rank / base) | 0;
  }
  values[length - 1] = (base - sum % base) % base;
  return values;
}

const factorial = [1, 1, 2, 6, 24, 120, 720, 5040, 40320];
const bitCount = new Uint8Array(4096);
for (let i = 1; i < bitCount.length; i++) bitCount[i] = bitCount[i >> 1] + (i & 1);

function permutationRank(values, startSlot, length, firstPiece) {
  let rank = 0;
  let seen = 0;
  for (let i = 0; i < length; i++) {
    const value = values[startSlot + i] - firstPiece;
    const bit = 1 << value;
    rank = rank * (length - i) + value - bitCount[seen & (bit - 1)];
    seen |= bit;
  }
  return rank;
}

function permutationAt(rank, length) {
  const remaining = identity(length);
  const values = [];
  for (let i = length - 1; i >= 0; i--) {
    const place = factorial[i];
    values.push(remaining.splice((rank / place) | 0, 1)[0]);
    rank %= place;
  }
  return values;
}

const sliceMasks = [0xf00];
for (let mask = 0; mask < 0xf00; mask++) {
  if (bitCount[mask] === 4) sliceMasks.push(mask);
}
const sliceRanks = new Uint16Array(4096);
sliceMasks.forEach((mask, rank) => { sliceRanks[mask] = rank; });

function sliceRank(edges) {
  let mask = 0;
  for (let i = 0; i < 12; i++) mask |= Number(edges[i] >= 8) << i;
  return sliceRanks[mask];
}

function transitionTable(size, allowed, decode, transform, encode) {
  const table = new Uint16Array(size * allowed.length);
  for (let rank = 0; rank < size; rank++) {
    const values = decode(rank);
    for (let i = 0; i < allowed.length; i++) {
      const move = allowed[i];
      table[rank * allowed.length + i] = encode(transform(values, moves[move], move));
    }
  }
  return table;
}

// Breadth-first distances on the product of two coordinates.
function pruningTable(a, b, width, deadline = Infinity) {
  const stride = b.length / width;
  const size = a.length / width * stride;
  const distances = new Uint8Array(size).fill(255);
  const queue = new Uint32Array(size);
  let tail = 1;
  distances[0] = 0;
  for (let head = 0; head < tail; head++) {
    const rank = queue[head];
    const aOffset = ((rank / stride) | 0) * width;
    const bOffset = (rank % stride) * width;
    const depth = distances[rank] + 1;
    if ((head & 16383) === 0 && performance.now() >= deadline) {
      // Every unseen state is at least this far from solved, even if the
      // optional table's final BFS layer is incomplete.
      for (let i = 0; i < size; i++) {
        if (distances[i] === 255) distances[i] = depth;
      }
      return distances;
    }
    for (let move = 0; move < width; move++) {
      const next = a[aOffset + move] * stride + b[bOffset + move];
      if (distances[next] !== 255) continue;
      distances[next] = depth;
      queue[tail++] = next;
    }
  }
  return distances;
}

function buildTables() {
  const twist = transitionTable(2187, allMoves, (rank) => orientationAt(rank, 8, 3),
    (values, move) => move.cp.map((from, to) => (values[from] + move.co[to]) % 3),
    (values) => orientationRank(values, 3));
  const flip = transitionTable(2048, allMoves, (rank) => orientationAt(rank, 12, 2),
    (values, move) => move.ep.map((from, to) => values[from] ^ move.eo[to]),
    (values) => orientationRank(values, 2));
  const slice = transitionTable(495, allMoves, (rank) => sliceMasks[rank],
    (mask, move) => move.ep.reduce((next, from, to) => next | ((mask >> from & 1) << to), 0),
    (mask) => sliceRanks[mask]);
  const permutationTable = (length, startSlot, field) => {
    const sources = moves.map((move) => move[field].slice(startSlot, startSlot + length)
      .map((from) => from - startSlot));
    return transitionTable(factorial[length], g1Moves,
      (rank) => permutationAt(rank, length),
      (values, _move, index) => sources[index].map((from) => values[from]),
      (values) => permutationRank(values, 0, length, 0));
  };
  const corners = permutationTable(8, 0, 'cp');
  const edges = permutationTable(8, 0, 'ep');
  const sliceOrder = permutationTable(4, 8, 'ep');
  return {
    twist, flip, slice, corners, edges, sliceOrder,
    twistSlice: pruningTable(twist, slice, 18),
    flipSlice: pruningTable(flip, slice, 18),
    cornerSlice: pruningTable(corners, sliceOrder, 10),
    edgeSlice: pruningTable(edges, sliceOrder, 10),
    twistFlip: pruningTable(twist, flip, 18, start + 1600),
  };
}

const phase1Choices = Array.from({ length: 7 }, (_, previous) =>
  allMoves.filter((move) => {
    const face = moveFace(move);
    return face !== previous && (previous >= 6 || face + 3 !== previous);
  }));
const phase2Choices = phase1Choices.map((choices) =>
  choices.filter((move) => phase2Index[move] >= 0).map((move) => phase2Index[move]));

function solve(facelets, tables, deadline, save) {
  const {
    twist, flip, slice, corners, edges, sliceOrder,
    twistSlice, flipSlice, twistFlip, cornerSlice, edgeSlice,
  } = tables;
  const phase1Path = new Uint8Array(32);
  const phase2Path = new Uint8Array(32);
  const cornerPath = Array.from({ length: 33 }, () => new Uint8Array(8));
  const edgePath = Array.from({ length: 33 }, () => new Uint8Array(12));
  let bestLength = 32;
  let seed = true;
  let seedLimit = 22;
  let searchDeadline = Math.min(deadline, performance.now() + 150);
  let nodes = 0;
  let stopped = false;
  let candidate;

  function expired() {
    if ((++nodes & 1023) === 0 && performance.now() >= searchDeadline) stopped = true;
    return stopped;
  }

  function phase1Bound(t, f, s) {
    return Math.max(twistSlice[t * 495 + s], flipSlice[f * 495 + s], twistFlip[t * 2048 + f]);
  }

  function phase2Bound(c, e, s) {
    return Math.max(cornerSlice[c * 24 + s], edgeSlice[e * 24 + s]);
  }

  const candidates = rotations.flatMap((axis) => {
    const cube = fromFacelets(axis.facelets(facelets));
    return [cube, inverse(cube)].map((state, reversed) => {
      const t = orientationRank(state.co, 3);
      const f = orientationRank(state.eo, 2);
      const s = sliceRank(state.ep);
      return { state, axis, reversed, t, f, s, lower: phase1Bound(t, f, s) };
    });
  });

  function record(length1, length2) {
    let solution = Array.from(phase1Path.subarray(0, length1));
    for (let i = 0; i < length2; i++) solution.push(g1Moves[phase2Path[i]]);
    if (candidate.reversed) solution = solution.reverse().map(inverseMove);
    bestLength = solution.length;
    save(solution.map(candidate.axis.unrotate));
  }

  function searchPhase2(c, e, s, left, previous, depth) {
    if (expired() || phase2Bound(c, e, s) > left) return false;
    if (left === 0) return (c | e | s) === 0;
    const choices = phase2Choices[previous];
    for (let i = 0; i < choices.length; i++) {
      const move = choices[i];
      const nextC = corners[c * 10 + move];
      const nextE = edges[e * 10 + move];
      const nextS = sliceOrder[s * 10 + move];
      phase2Path[depth] = move;
      if (searchPhase2(nextC, nextE, nextS, left - 1, moveFace(g1Moves[move]), depth + 1)) return true;
      if (stopped) return false;
    }
    return false;
  }

  function enterPhase2(length1, previous) {
    // Recover the full permutations only at a phase boundary, where the
    // phase-two coordinates are defined.
    for (let depth = 0; depth < length1; depth++) {
      const move = moves[phase1Path[depth]];
      const fromC = cornerPath[depth], toC = cornerPath[depth + 1];
      const fromE = edgePath[depth], toE = edgePath[depth + 1];
      for (let i = 0; i < 8; i++) toC[i] = fromC[move.cp[i]];
      for (let i = 0; i < 12; i++) toE[i] = fromE[move.ep[i]];
    }
    const c = permutationRank(cornerPath[length1], 0, 8, 0);
    const e = permutationRank(edgePath[length1], 0, 8, 0);
    const s = permutationRank(edgePath[length1], 8, 4, 8);
    const limit = Math.min(18, bestLength - length1 - 1, seed ? seedLimit - length1 : Infinity);
    for (let length2 = phase2Bound(c, e, s); length2 <= limit; length2++) {
      if (length2 === 0) {
        record(length1, 0);
        return;
      }
      // Canonicalize commuting opposite turns inside each phase. Across the
      // boundary, forbid only turns of the same face.
      for (let move = 0; move < g1Moves.length; move++) {
        const face = moveFace(g1Moves[move]);
        if (face === previous) continue;
        phase2Path[0] = move;
        if (searchPhase2(corners[c * 10 + move], edges[e * 10 + move],
          sliceOrder[s * 10 + move], length2 - 1, face, 1)) {
          record(length1, length2);
          return;
        }
        if (stopped) return;
      }
    }
  }

  function searchPhase1(t, f, s, left, previous, depth) {
    if (expired() || depth + left >= bestLength || phase1Bound(t, f, s) > left) return;
    if (left === 0) {
      enterPhase2(depth, previous);
      return;
    }
    const choices = phase1Choices[previous];
    for (let i = 0; i < choices.length; i++) {
      const move = choices[i];
      // A final G1 turn can be included in phase two.
      if (left === 1 && phase2Index[move] !== -1) continue;
      phase1Path[depth] = move;
      searchPhase1(twist[t * 18 + move], flip[f * 18 + move], slice[s * 18 + move],
        left - 1, moveFace(move), depth + 1);
      if (stopped || (seed && bestLength < 32)) return;
    }
  }

  function searchCandidate(entry, depth) {
    candidate = entry;
    cornerPath[0].set(entry.state.cp);
    edgePath[0].set(entry.state.ep);
    searchPhase1(entry.t, entry.f, entry.s, depth, 6, 0);
  }

  // An ordinary two-phase pass secures an answer before the wider search.
  const original = candidates[0];
  for (let depth = original.lower; depth <= 12 && bestLength === 32 && !stopped; depth++) {
    searchCandidate(original, depth);
  }
  if (bestLength === 32 && performance.now() < deadline) {
    // Relax the length target if the quick pass did not find an answer.
    stopped = false;
    seedLimit = 31;
    searchDeadline = Math.min(deadline, performance.now() + 250);
    for (let depth = original.lower; depth <= 12 && bestLength === 32 && !stopped; depth++) {
      searchCandidate(original, depth);
    }
  }

  seed = false;
  stopped = performance.now() >= deadline;
  searchDeadline = deadline;
  const firstDepth = Math.min(...candidates.map(({ lower }) => lower));
  for (let depth = firstDepth; depth < bestLength && !stopped; depth++) {
    for (const entry of candidates) {
      if (performance.now() >= deadline) {
        stopped = true;
        break;
      }
      if (entry.lower <= depth) searchCandidate(entry, depth);
    }
  }
}

const input = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const output = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const ids = readdirSync(input, { withFileTypes: true }).filter((entry) => entry.isDirectory())
  .map((entry) => entry.name).sort();
const tables = buildTables();

for (let i = 0; i < ids.length; i++) {
  const id = ids[i];
  const now = performance.now();
  const deadline = now + Math.max(0, finish - now) / (ids.length - i);
  let best = [];
  try {
    const facelets = readFileSync(join(input, id, 'cube.txt'), 'utf8').trim();
    solve(facelets, tables, deadline, (solution) => { best = solution; });
  } catch (error) {
    console.error(id, error.message);
  }
  try {
    const directory = join(output, id);
    mkdirSync(directory, { recursive: true });
    writeFileSync(join(directory, 'solution.txt'), best.map(moveName).join(' ') + '\n');
  } catch (error) {
    console.error(id, error.message);
  }
}
