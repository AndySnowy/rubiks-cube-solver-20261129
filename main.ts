import * as fs from 'node:fs';
import * as path from 'node:path';
// Two-phase Rubik's cube solver: three axes, 1,500,000-node budget, solver eval-packaged below.
const { mkdirSync, readdirSync, readFileSync, writeFileSync } = fs;
const { join } = path;
const S = `
// Scratch two-phase Rubik's cube solver, written from scratch.
// Cube model: cubie arrays cp/co (8 corners), ep/eo (12 edges).
// Faces U=0 R=1 F=2 D=3 L=4 B=5; move m = face*3+pow (pow 0 quarter, 1 half, 2 counter).
var FACES = 'URFDLB';
var FACT = [1, 1, 2, 6, 24, 120, 720, 5040, 40320];
// Quarter-turn effects, one per face, in cubie form.
// cp[to] is the corner that moves into position to; co[to] its twist added.
var QCP = [
  [3, 0, 1, 2, 4, 5, 6, 7],
  [4, 1, 2, 0, 7, 5, 6, 3],
  [1, 5, 2, 3, 0, 4, 6, 7],
  [0, 1, 2, 3, 5, 6, 7, 4],
  [0, 2, 6, 3, 4, 1, 5, 7],
  [0, 1, 3, 7, 4, 5, 2, 6]
];
var QCO = [
  [0, 0, 0, 0, 0, 0, 0, 0],
  [2, 0, 0, 1, 1, 0, 0, 2],
  [1, 2, 0, 0, 2, 1, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0],
  [0, 1, 2, 0, 0, 2, 1, 0],
  [0, 0, 1, 2, 0, 0, 2, 1]
];
var QEP = [
  [3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11],
  [8, 1, 2, 3, 11, 5, 6, 7, 4, 9, 10, 0],
  [0, 9, 2, 3, 4, 8, 6, 7, 1, 5, 10, 11],
  [0, 1, 2, 3, 5, 6, 7, 4, 8, 9, 10, 11],
  [0, 1, 10, 3, 4, 5, 9, 7, 8, 2, 6, 11],
  [0, 1, 2, 11, 4, 5, 6, 10, 8, 9, 3, 7]
];
var QEO = [
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1]
];
// Full 18-move tables, composed from quarter turns: for move m, position to
// takes the piece from MCP[m][to] and adds orientation MCO/MEO.
var MCP = [], MCO = [], MEP = [], MEO = [], INVM = [];
(function buildMoves() {
  var idc = [0, 1, 2, 3, 4, 5, 6, 7], ide = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  var zc = [0, 0, 0, 0, 0, 0, 0, 0], ze = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  function comp(a, b) {
    // returns a after b (apply b, then a): out[to] = a[b[to]] style for perms
    var cp = [], co = [], ep = [], eo = [], i;
    for (i = 0; i < 8; i++) { cp[i] = a.cp[b.cp[i]]; co[i] = (a.co[b.cp[i]] + b.co[i]) % 3; }
    for (i = 0; i < 12; i++) { ep[i] = a.ep[b.ep[i]]; eo[i] = (a.eo[b.ep[i]] + b.eo[i]) % 2; }
    return { cp: cp, co: co, ep: ep, eo: eo };
  }
  for (var f = 0; f < 6; f++) {
    var q = { cp: QCP[f], co: QCO[f], ep: QEP[f], eo: QEO[f] };
    var cur = { cp: idc.slice(), co: zc.slice(), ep: ide.slice(), eo: ze.slice() };
    for (var p = 0; p < 3; p++) {
      cur = comp(q, cur);
      var m = f * 3 + p;
      MCP[m] = cur.cp.slice(); MCO[m] = cur.co.slice();
      MEP[m] = cur.ep.slice(); MEO[m] = cur.eo.slice();
      INVM[m] = f * 3 + (2 - p);
    }
  }
})();
// Phase-2 moves: U U2 U' D D2 D' R2 F2 L2 B2.
var P2MOVES = [0, 1, 2, 9, 10, 11, 4, 7, 13, 16];
// Facelet layout: corner/edge facelet positions in the 54-char string.
var CF = [[8, 9, 20], [6, 18, 38], [0, 36, 47], [2, 45, 11], [29, 26, 15], [27, 44, 24], [33, 53, 42], [35, 17, 51]];
var EF = [[5, 10], [7, 19], [3, 37], [1, 46], [32, 16], [28, 25], [30, 43], [34, 52], [23, 12], [21, 41], [50, 39], [48, 14]];
var CC = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
var EC = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];
var UD_SLOTS = [0, 1, 2, 3, 4, 5, 6, 7];
var SL_SLOTS = [8, 9, 10, 11];
function moveName(m) { return FACES[(m / 3) | 0] + ['', '2', "'"][m % 3]; }
function cnk(n, k) {
  if (k < 0 || k > n) return 0;
  if (k > n - k) k = n - k;
  var s = 1, i;
  for (i = 0; i < k; i++) s = s * (n - i) / (i + 1);
  return Math.round(s);
}
// ---- coordinates ----
function twistOf(co) {
  var t = 0, i;
  for (i = 0; i < 7; i++) t = t * 3 + co[i];
  return t;
}
function coFromTwist(t) {
  var co = [0, 0, 0, 0, 0, 0, 0, 0], s = 0, i;
  for (i = 6; i >= 0; i--) { co[i] = t % 3; t = (t / 3) | 0; s += co[i]; }
  co[7] = (3 - (s % 3)) % 3;
  return co;
}
function flipOf(eo) {
  var t = 0, i;
  for (i = 0; i < 11; i++) t = t * 2 + eo[i];
  return t;
}
function eoFromFlip(t) {
  var eo = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], s = 0, i;
  for (i = 10; i >= 0; i--) { eo[i] = t % 2; t = (t / 2) | 0; s += eo[i]; }
  eo[11] = s % 2;
  return eo;
}
function sliceOf(ep) {
  var pos = [], i;
  for (i = 0; i < 12; i++) if (ep[i] >= 8) pos.push(i);
  // Mirror positions so the solved cube (slice edges at 8,9,10,11) has index 0.
  var r0 = 11 - pos[3], r1 = 11 - pos[2], r2 = 11 - pos[1], r3 = 11 - pos[0];
  return cnk(r0, 1) + cnk(r1, 2) + cnk(r2, 3) + cnk(r3, 4);
}
function epFromSlice(s) {
  var ep = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], pos = [], rem = s, k, p;
  for (k = 4; k >= 1; k--) {
    p = k - 1;
    while (cnk(p + 1, k) <= rem) p++;
    pos.push(p); rem -= cnk(p, k);
  }
  pos.sort(function (a, b) { return a - b; });
  // pos holds mirrored positions; un-mirror to real slice-edge positions.
  var real = [11 - pos[3], 11 - pos[2], 11 - pos[1], 11 - pos[0]];
  real.sort(function (a, b) { return a - b; });
  var rest = [0, 1, 2, 3, 4, 5, 6, 7], si = 0, i, j = 0;
  for (i = 0; i < 12; i++) {
    if (si < 4 && real[si] === i) { ep[i] = 8 + si; si++; }
    else { ep[i] = rest[j]; j++; }
  }
  return ep;
}
function permIndex(arr) {
  var n = arr.length, idx = 0, i, j;
  for (i = 0; i < n; i++) {
    var c = 0;
    for (j = i + 1; j < n; j++) if (arr[j] < arr[i]) c++;
    idx += c * FACT[n - 1 - i];
  }
  return idx;
}
function permFromIndex(idx, n) {
  var avail = [], i, d, f;
  for (i = 0; i < n; i++) avail.push(i);
  var out = [];
  for (i = 0; i < n; i++) {
    f = FACT[n - 1 - i]; d = (idx / f) | 0; idx = idx % f;
    out.push(avail[d]); avail.splice(d, 1);
  }
  return out;
}
function cornerPermOf(cp) { return permIndex(cp); }
function udPermOf(ep) {
  var seq = [], i;
  for (i = 0; i < 8; i++) seq.push(ep[UD_SLOTS[i]]);
  return permIndex(seq);
}
function slicePermOf(ep) {
  var seq = [], i;
  for (i = 0; i < 4; i++) seq.push(ep[SL_SLOTS[i]] - 8);
  return permIndex(seq);
}
// ---- facelet string <-> cubie ----
function cubeFromFacelets(s) {
  if (typeof s !== 'string' || !/^[URFDLB]{54}$/.test(s)) return null;
  var i, j;
  for (i = 0; i < 6; i++) if (s[9 * i + 4] !== FACES[i]) return null;
  var cp = [0, 0, 0, 0, 0, 0, 0, 0], co = [0, 0, 0, 0, 0, 0, 0, 0];
  var ep = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], eo = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  var seenC = {}, seenE = {};
  for (i = 0; i < 8; i++) {
    var ori = 0;
    while (ori < 3 && s[CF[i][ori]] !== 'U' && s[CF[i][ori]] !== 'D') ori++;
    if (ori === 3) return null;
    var c1 = s[CF[i][(ori + 1) % 3]], c2 = s[CF[i][(ori + 2) % 3]];
    j = -1;
    for (var k = 0; k < 8; k++) {
      if (CC[k][0] === s[CF[i][ori]] && CC[k][1] === c1 && CC[k][2] === c2) { j = k; break; }
    }
    if (j < 0 || seenC[j]) return null;
    seenC[j] = 1; cp[i] = j; co[i] = ori;
  }
  for (i = 0; i < 12; i++) {
    var a = s[EF[i][0]], b = s[EF[i][1]];
    j = -1; var o = 0;
    for (var k2 = 0; k2 < 12; k2++) if (EC[k2][0] === a && EC[k2][1] === b) { j = k2; break; }
    if (j < 0) {
      for (var k3 = 0; k3 < 12; k3++) if (EC[k3][0] === b && EC[k3][1] === a) { j = k3; o = 1; break; }
    }
    if (j < 0 || seenE[j]) return null;
    seenE[j] = 1; ep[i] = j; eo[i] = o;
  }
  return { cp: cp, co: co, ep: ep, eo: eo };
}
function faceletsOf(c) {
  var out = new Array(54), i, n;
  for (i = 0; i < 6; i++) out[9 * i + 4] = FACES[i];
  for (i = 0; i < 8; i++) for (n = 0; n < 3; n++) out[CF[i][(n + c.co[i]) % 3]] = CC[c.cp[i]][n];
  for (i = 0; i < 12; i++) for (n = 0; n < 2; n++) out[EF[i][(n + c.eo[i]) % 2]] = EC[c.ep[i]][n];
  return out.join('');
}
function applyMoveArr(c, m) {
  var ocp = c.cp.slice(), oco = c.co.slice(), oep = c.ep.slice(), oeo = c.eo.slice(), i;
  for (i = 0; i < 8; i++) { c.cp[i] = ocp[MCP[m][i]]; c.co[i] = (oco[MCP[m][i]] + MCO[m][i]) % 3; }
  for (i = 0; i < 12; i++) { c.ep[i] = oep[MEP[m][i]]; c.eo[i] = (oeo[MEP[m][i]] + MEO[m][i]) % 2; }
  return c;
}
// Parse a facelet string whose centres may be any permutation (a rotated cube):
// piece identities come from the centre colours, orientation from the U/D axis.
function genTriples(c) {
  var CU = c[0], CR = c[1], CFc = c[2], CD = c[3], CL = c[4], CB = c[5];
  return {
    cc: [CU + CR + CFc, CU + CFc + CL, CU + CL + CB, CU + CB + CR, CD + CFc + CR, CD + CL + CFc, CD + CB + CL, CD + CR + CB],
    ec: [CU + CR, CU + CFc, CU + CL, CU + CB, CD + CR, CD + CFc, CD + CL, CD + CB, CFc + CR, CFc + CL, CB + CL, CB + CR]
  };
}
function parseGen(s) {
  if (typeof s !== 'string' || !/^[URFDLB]{54}$/.test(s)) return null;
  var c = [], i;
  for (i = 0; i < 6; i++) c.push(s[9 * i + 4]);
  var seen = {};
  for (i = 0; i < 6; i++) { if (seen[c[i]]) return null; seen[c[i]] = 1; }
  var T = genTriples(c), CU = c[0], CD = c[3];
  var cp = [0, 0, 0, 0, 0, 0, 0, 0], co = [0, 0, 0, 0, 0, 0, 0, 0];
  var ep = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], eo = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  var seenC = {}, seenE = {}, j;
  for (i = 0; i < 8; i++) {
    var ori = 0;
    while (ori < 3 && s[CF[i][ori]] !== CU && s[CF[i][ori]] !== CD) ori++;
    if (ori === 3) return null;
    var c1 = s[CF[i][(ori + 1) % 3]], c2 = s[CF[i][(ori + 2) % 3]];
    j = -1;
    for (var k = 0; k < 8; k++) if (T.cc[k][0] === s[CF[i][ori]] && T.cc[k][1] === c1 && T.cc[k][2] === c2) { j = k; break; }
    if (j < 0 || seenC[j]) return null;
    seenC[j] = 1; cp[i] = j; co[i] = ori;
  }
  for (i = 0; i < 12; i++) {
    var a = s[EF[i][0]], b = s[EF[i][1]];
    j = -1; var o = 0;
    for (var k2 = 0; k2 < 12; k2++) if (T.ec[k2][0] === a && T.ec[k2][1] === b) { j = k2; break; }
    if (j < 0) for (var k3 = 0; k3 < 12; k3++) if (T.ec[k3][0] === b && T.ec[k3][1] === a) { j = k3; o = 1; break; }
    if (j < 0 || seenE[j]) return null;
    seenE[j] = 1; ep[i] = j; eo[i] = o;
  }
  return { cp: cp, co: co, ep: ep, eo: eo, centres: c };
}

// ---- move tables (coordinate transitions) ----
var NTW = 2187, NFL = 2048, NSL = 495, NCP = 40320, NS2 = 24;
var TW_M, FL_M, SL_M, CP_M, UD_M, S2_M;
var P_TS, P_FS, P_CS, P_ES;
function buildTables() {
  var t, m, c;
  TW_M = new Int32Array(NTW * 18); FL_M = new Int32Array(NFL * 18); SL_M = new Int32Array(NSL * 18);
  CP_M = new Int32Array(NCP * 10); UD_M = new Int32Array(NCP * 10); S2_M = new Int32Array(NS2 * 10);
  var idc = [0, 1, 2, 3, 4, 5, 6, 7], ide = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  var zc = [0, 0, 0, 0, 0, 0, 0, 0], ze = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (t = 0; t < NTW; t++) {
    c = { cp: idc.slice(), co: coFromTwist(t), ep: ide.slice(), eo: ze.slice() };
    for (m = 0; m < 18; m++) { var d = { cp: c.cp.slice(), co: c.co.slice(), ep: c.ep.slice(), eo: c.eo.slice() }; applyMoveArr(d, m); TW_M[t * 18 + m] = twistOf(d.co); }
  }
  for (t = 0; t < NFL; t++) {
    c = { cp: idc.slice(), co: zc.slice(), ep: ide.slice(), eo: eoFromFlip(t) };
    for (m = 0; m < 18; m++) { var d2 = { cp: c.cp.slice(), co: c.co.slice(), ep: c.ep.slice(), eo: c.eo.slice() }; applyMoveArr(d2, m); FL_M[t * 18 + m] = flipOf(d2.eo); }
  }
  for (t = 0; t < NSL; t++) {
    c = { cp: idc.slice(), co: zc.slice(), ep: epFromSlice(t), eo: ze.slice() };
    for (m = 0; m < 18; m++) { var d3 = { cp: c.cp.slice(), co: c.co.slice(), ep: c.ep.slice(), eo: c.eo.slice() }; applyMoveArr(d3, m); SL_M[t * 18 + m] = sliceOf(d3.ep); }
  }
  for (t = 0; t < NCP; t++) {
    c = { cp: permFromIndex(t, 8), co: zc.slice(), ep: ide.slice(), eo: ze.slice() };
    for (m = 0; m < 10; m++) { var d4 = { cp: c.cp.slice(), co: c.co.slice(), ep: c.ep.slice(), eo: c.eo.slice() }; applyMoveArr(d4, P2MOVES[m]); CP_M[t * 10 + m] = cornerPermOf(d4.cp); }
  }
  for (t = 0; t < NCP; t++) {
    var seq = permFromIndex(t, 8);
    var ep0 = [0, 0, 0, 0, 0, 0, 0, 0, 8, 9, 10, 11];
    for (var i = 0; i < 8; i++) ep0[UD_SLOTS[i]] = seq[i];
    c = { cp: idc.slice(), co: zc.slice(), ep: ep0, eo: ze.slice() };
    for (m = 0; m < 10; m++) { var d5 = { cp: c.cp.slice(), co: c.co.slice(), ep: c.ep.slice(), eo: c.eo.slice() }; applyMoveArr(d5, P2MOVES[m]); UD_M[t * 10 + m] = udPermOf(d5.ep); }
  }
  for (t = 0; t < NS2; t++) {
    var sq = permFromIndex(t, 4);
    var ep1 = [0, 1, 2, 3, 4, 5, 6, 7, 0, 0, 0, 0];
    for (var j = 0; j < 4; j++) ep1[SL_SLOTS[j]] = 8 + sq[j];
    c = { cp: idc.slice(), co: zc.slice(), ep: ep1, eo: ze.slice() };
    for (m = 0; m < 10; m++) { var d6 = { cp: c.cp.slice(), co: c.co.slice(), ep: c.ep.slice(), eo: c.eo.slice() }; applyMoveArr(d6, P2MOVES[m]); S2_M[t * 10 + m] = slicePermOf(d6.ep); }
  }
  // ---- pruning tables, BFS from solved, deterministic move order ----
  P_TS = bfsPrune(NTW, NSL, 18, TW_M, SL_M, NSL);
  P_FS = bfsPrune(NFL, NSL, 18, FL_M, SL_M, NSL);
  P_CS = bfsPrune(NCP, NS2, 10, CP_M, S2_M, NS2);
  P_ES = bfsPrune(NCP, NS2, 10, UD_M, S2_M, NS2);
}
function bfsPrune(nA, nB, nMoves, moveA, moveB, strideB) {
  var size = nA * nB;
  var tab = new Int8Array(size);
  tab.fill(-1);
  var q = new Int32Array(size);
  var head = 0, tail = 0;
  tab[0] = 0; q[tail++] = 0;
  while (head < tail) {
    var cur = q[head++];
    var d = tab[cur];
    var a = (cur / nB) | 0, b = cur % nB;
    for (var m = 0; m < nMoves; m++) {
      var na = moveA[a * nMoves + m], nb = moveB[b * nMoves + m];
      var idx = na * nB + nb;
      if (tab[idx] < 0) { tab[idx] = d + 1; q[tail++] = idx; }
    }
  }
  return tab;
}

// ---- search ----
var OPP = [3, 4, 5, 0, 1, 2];
function faceOK(face, last) {
  if (last < 0) return true;
  if (face === last) return false;
  if (OPP[face] === last && face < last) return false;
  return true;
}
var NODES = 0, BUDGET = 0, ABORT = false, BEST = 99, BESTMOVES = null;
var G1LEAVES = 0, P2CALLS = 0, P2NODES0 = 0, N1 = 0, N2 = 0;
var ORIG = null;
var RC = { cp: [0, 0, 0, 0, 0, 0, 0, 0], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] };
// Allowed next moves per last face (index last+1; -1 means no previous move).
var NEXT1 = [], NEXT2 = [], IS_P2 = [], P2IDX = [];
(function buildNext() {
  var f, m;
  for (f = 0; f < 18; f++) { IS_P2[f] = false; P2IDX[f] = -1; }
  for (var k = 0; k < 10; k++) { IS_P2[P2MOVES[k]] = true; P2IDX[P2MOVES[k]] = k; }
  for (var last = -1; last < 6; last++) {
    var l1 = [], l2 = [];
    for (m = 0; m < 18; m++) if (faceOK((m / 3) | 0, last)) l1.push(m);
    for (var k2 = 0; k2 < 10; k2++) if (faceOK((P2MOVES[k2] / 3) | 0, last)) l2.push(P2MOVES[k2]);
    NEXT1[last + 1] = l1; NEXT2[last + 1] = l2;
  }
})();
var P1 = new Array(13), P2 = new Array(22);
var CUR = null;
var TA = [0, 0, 0, 0, 0, 0, 0, 0], TB = [0, 0, 0, 0, 0, 0, 0, 0];
var TC = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], TD = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
function applyFast(c, m) {
  var i;
  for (i = 0; i < 8; i++) { TA[i] = c.cp[MCP[m][i]]; TB[i] = (c.co[MCP[m][i]] + MCO[m][i]) % 3; }
  for (i = 0; i < 12; i++) { TC[i] = c.ep[MEP[m][i]]; TD[i] = (c.eo[MEP[m][i]] + MEO[m][i]) % 2; }
  for (i = 0; i < 8; i++) { c.cp[i] = TA[i]; c.co[i] = TB[i]; }
  for (i = 0; i < 12; i++) { c.ep[i] = TC[i]; c.eo[i] = TD[i]; }
}
function p2Bound(cpP, udP, s2) {
  var a = P_CS[cpP * 24 + s2], b = P_ES[udP * 24 + s2];
  return a > b ? a : b;
}
function dfs2(depth, target, cpP, udP, s2, last) {
  if (ABORT) return false;
  NODES++; N2++;
  if (NODES >= BUDGET) { ABORT = true; return false; }
  if (depth + p2Bound(cpP, udP, s2) > target) return false;
  if (depth === target) return cpP === 0 && udP === 0 && s2 === 0;
  var next = NEXT2[last + 1];
  for (var k = 0; k < next.length; k++) {
    var mv = next[k], mi = P2IDX[mv];
    var ncp = CP_M[cpP * 10 + mi], nud = UD_M[udP * 10 + mi], ns2 = S2_M[s2 * 10 + mi];
    if (depth + 1 + p2Bound(ncp, nud, ns2) > target) continue;
    P2[depth] = mv;
    if (dfs2(depth + 1, target, ncp, nud, ns2, (mv / 3) | 0)) return true;
    if (ABORT) return false;
  }
  return false;
}
function tryPhase2(d1, cpP, udP, s2) {
  P2CALLS++;
  var lb = p2Bound(cpP, udP, s2);
  var limit = BEST - 1 - d1;
  if (lb > limit) return false;
  for (var d2 = lb; d2 <= limit; d2++) {
    if (dfs2(0, d2, cpP, udP, s2, -1)) {
      BEST = d1 + d2;
      BESTMOVES = P1.slice(0, d1).concat(P2.slice(0, d2));
      return true;
    }
    if (ABORT) return false;
  }
  return false;
}
function tryPhase2FromPath(d1) {
  var i;
  for (i = 0; i < 8; i++) { RC.cp[i] = ORIG.cp[i]; RC.co[i] = ORIG.co[i]; }
  for (i = 0; i < 12; i++) { RC.ep[i] = ORIG.ep[i]; RC.eo[i] = ORIG.eo[i]; }
  for (i = 0; i < d1; i++) applyFast(RC, P1[i]);
  return tryPhase2(d1, cornerPermOf(RC.cp), udPermOf(RC.ep), slicePermOf(RC.ep));
}
function dfs1(depth, target, tw, fl, sl, last) {
  if (ABORT) return;
  NODES++; N1++;
  if (NODES >= BUDGET) { ABORT = true; return; }
  var a = P_TS[tw * 495 + sl], b = P_FS[fl * 495 + sl];
  var need = a > b ? a : b;
  if (depth + need > target) return;
  if (depth === target) {
    G1LEAVES++;
    if (depth === 0 || !IS_P2[P1[depth - 1]]) tryPhase2FromPath(depth);
    return;
  }
  var next = NEXT1[last + 1];
  var cands = [];
  for (var k = 0; k < next.length; k++) {
    var m = next[k];
    var ntw = TW_M[tw * 18 + m], nfl = FL_M[fl * 18 + m], nsl = SL_M[sl * 18 + m];
    var a2 = P_TS[ntw * 495 + nsl], b2 = P_FS[nfl * 495 + nsl];
    var need2 = a2 > b2 ? a2 : b2;
    if (depth + 1 + need2 > target) continue;
    cands.push([need2, m, ntw, nfl, nsl]);
  }
  cands.sort(function (x, y) { return x[0] - y[0] || x[1] - y[1]; });
  for (var ci = 0; ci < cands.length; ci++) {
    var cd = cands[ci];
    P1[depth] = cd[1];
    dfs1(depth + 1, target, cd[2], cd[3], cd[4], (cd[1] / 3) | 0);
    if (ABORT) return;
  }
}
function solveCube(cube, budget) {
  NODES = 0; BUDGET = budget; ABORT = false; BEST = 99; BESTMOVES = null;
  G1LEAVES = 0; P2CALLS = 0; N1 = 0; N2 = 0;
  ORIG = cube;
  if (cube.cp.every(function (v, i) { return v === i; }) && cube.co.every(function (v) { return v === 0; }) &&
      cube.ep.every(function (v, i) { return v === i; }) && cube.eo.every(function (v) { return v === 0; })) {
    BEST = 0; BESTMOVES = []; return { moves: [], nodes: 0 };
  }
  var tw = twistOf(cube.co), fl = flipOf(cube.eo), sl = sliceOf(cube.ep);
  var lb1 = P_TS[tw * 495 + sl], lb1b = P_FS[fl * 495 + sl];
  if (lb1b > lb1) lb1 = lb1b;
  for (var d1 = lb1; d1 <= 12 && d1 < BEST; d1++) {
    dfs1(0, d1, tw, fl, sl, -1);
    if (ABORT) break;
  }
  return { moves: BESTMOVES, nodes: NODES };
}

// ---- whole-cube rotations: the two-phase optimum depends on the axis, so
// solve each cube on all three axes (UD, RL, FB) and keep the shortest. ----
var FNORM = [[0, 1, 0], [1, 0, 0], [0, 0, 1], [0, -1, 0], [-1, 0, 0], [0, 0, -1]];
var FROW = [[0, 0, 1], [0, -1, 0], [0, -1, 0], [0, 0, -1], [0, -1, 0], [0, -1, 0]];
var FCOL = [[1, 0, 0], [0, 0, -1], [1, 0, 0], [1, 0, 0], [0, 0, 1], [-1, 0, 0]];
var POS = [], POSN = [], POSKEY = {};
(function buildPos() {
  for (var fi = 0; fi < 6; fi++) for (var n = 0; n < 9; n++) {
    var r = (n / 3) | 0, c = n % 3;
    var p = [FNORM[fi][0] + (r - 1) * FROW[fi][0] + (c - 1) * FCOL[fi][0],
             FNORM[fi][1] + (r - 1) * FROW[fi][1] + (c - 1) * FCOL[fi][1],
             FNORM[fi][2] + (r - 1) * FROW[fi][2] + (c - 1) * FCOL[fi][2]];
    POS[fi * 9 + n] = p; POSN[fi * 9 + n] = FNORM[fi];
    POSKEY[p.join(',') + '|' + FNORM[fi].join(',')] = fi * 9 + n;
  }
})();
function rotFacelets(s, minv) {
  var out = new Array(54);
  for (var i = 0; i < 54; i++) {
    var p = POS[i], q = minv(p[0], p[1], p[2]);
    var nn = POSN[i], qn = minv(nn[0], nn[1], nn[2]);
    out[i] = s[POSKEY[q.join(',') + '|' + qn.join(',')]];
  }
  return out.join('');
}
function rotSigma(minv) {
  var sig = [], f, g;
  for (f = 0; f < 6; f++) {
    var q = minv(FNORM[f][0], FNORM[f][1], FNORM[f][2]);
    var key = q.join(',');
    for (g = 0; g < 6; g++) if (FNORM[g].join(',') === key) { sig[f] = g; break; }
  }
  return sig;
}
var ORIENTS = [
  { minv: function (x, y, z) { return [x, y, z]; } },
  { minv: function (x, y, z) { return [-y, x, z]; } },
  { minv: function (x, y, z) { return [x, z, -y]; } }
];
ORIENTS.forEach(function (o) { o.sig = rotSigma(o.minv); });

// ---- driver ----
var INPUT_DIR = process.env.MAKEFUN_INPUT_DIR || '/input';
var OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR || '/output';
var PER_CUBE = 1500000;
buildTables();
var ids = readdirSync(INPUT_DIR).sort();
var totalNodes = 0;
for (var k = 0; k < ids.length; k++) {
  var id = ids[k];
  var facelets = readFileSync(join(INPUT_DIR, id, 'cube.txt'), 'utf8').trim();
  var bestMoves = null, bestLen = 99, detail = [];
  for (var o = 0; o < ORIENTS.length; o++) {
    var cube = parseGen(rotFacelets(facelets, ORIENTS[o].minv));
    if (cube === null) throw new Error(id + '/cube.txt names no cube');
    var res = solveCube(cube, PER_CUBE);
    if (res.moves === null) res = solveCube(cube, PER_CUBE * 4);
    if (res.moves === null) throw new Error(id + ': no solution found');
    totalNodes += res.nodes;
    var mapped = res.moves.map(function (m) { return ORIENTS[o].sig[(m / 3) | 0] * 3 + (m % 3); });
    detail.push('ax' + o + '=' + mapped.length + '/' + res.nodes);
    if (mapped.length < bestLen) { bestLen = mapped.length; bestMoves = mapped; }
  }
  mkdirSync(join(OUTPUT_DIR, id), { recursive: true });
  writeFileSync(join(OUTPUT_DIR, id, 'solution.txt'), bestMoves.map(moveName).join(' ') + '\\n');
  console.error(id + ' len=' + bestLen + ' ' + detail.join(' '));
}
console.error('totalNodes=' + totalNodes);
`;
eval(S);
