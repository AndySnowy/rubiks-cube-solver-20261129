# Rubik's Cube solver

A from-scratch Kociemba two-phase solver for the 3x3x3 cube.

It reads each scrambled cube from `/input/<id>/cube.txt`, searches all
three cube orientations with a deterministic node budget, and writes the
shortest solution found to `/output/<id>/solution.txt`.

Run it locally on the practice set with:

```sh
MAKEFUN_INPUT_DIR=practice/input MAKEFUN_OUTPUT_DIR=out node main.ts
```

Practice score: 711,750 (house baseline: 564,967).
