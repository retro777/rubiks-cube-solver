# Rubik's Cube solver — make.fun entry

A single-file, dependency-free Rubik's Cube solver for the make.fun
"Rubik's Cube solver" competition (`rubiks-cube-solver-01-run-20261129`).

## What it does

`main.ts` runs as `node /bot/main.ts` (Node 22). For every instance directory
under `MAKEFUN_INPUT_DIR` (default `/input`) it reads `cube.txt` — a 54-letter
facelet string in Kociemba's order (U, R, F, D, L, B) — and writes a solution
to `MAKEFUN_OUTPUT_DIR/<id>/solution.txt` (default `/output`): moves in the
half-turn metric separated by spaces (`U`, `U2`, `U'`, ...).

## How it works

The solver is an original implementation of Kociemba's two-phase algorithm:

- Cubie model (corner/edge permutation and orientation) with the 18 face moves.
- Phase 1 reduces the cube to the G1 subgroup using IDA* over the twist (2187),
  flip (2048) and UD-slice position (495) coordinates with pruning tables.
- Phase 2 solves within G1 using the corner permutation (40320), non-slice edge
  permutation (40320) and slice permutation (24) coordinates.
- It keeps searching for shorter solutions — across the three cube orientations
  and their inverses — until each instance's share of the set's single
  60-second wall budget is nearly used, always keeping the best solution found.
  A first solution (comparable to a plain two-phase solve) is secured within
  milliseconds per cube before optimisation starts.

On the kit's practice set it solves all 10 cubes in 179 moves total
(estimated score 750,595 / 1,000,000, against the house two-phase baseline's
~558,198).

## License

MIT — see `LICENSE`.
