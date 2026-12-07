// A compact, fully offline chess engine.
//
// Board: 0x88 mailbox with incremental Zobrist-style hashing. Search: iterative-deepening
// negamax with alpha-beta, null-move pruning, check extensions, killer + history move
// ordering, MVV-LVA captures and a capture-only quiescence search. Evaluation: material +
// piece-square tables + a few endgame terms. It needs no network and no native module, and
// is several times faster than searching through chess.js, which keeps "Play vs Computer"
// responsive on a phone. chess.js remains the source of truth for the game itself (legality
// shown to the player, check/mate/draw detection) - this file only decides the computer's move.

export type EngineLevel = 'beginner' | 'easy' | 'medium' | 'hard';

type LevelConfig = {
  label: string;
  blurb: string;
  maxDepth: number;
  timeMs: number;
  /** Chance of playing a random legal move - keeps the weak levels human-like and beatable. */
  randomMoveChance: number;
  /** Centipawn noise added to every root move before choosing. */
  noise: number;
  /** Score every root move exactly (needed for noise); the top level uses plain alpha-beta. */
  fullRoot: boolean;
};

export const LEVELS: Record<EngineLevel, LevelConfig> = {
  beginner: { label: 'Beginner', blurb: 'Plays fast and makes plenty of mistakes', maxDepth: 1, timeMs: 400, randomMoveChance: 0.25, noise: 140, fullRoot: true },
  easy: { label: 'Easy', blurb: 'Sees a move or two ahead', maxDepth: 2, timeMs: 700, randomMoveChance: 0.06, noise: 70, fullRoot: true },
  medium: { label: 'Medium', blurb: 'Solid tactics, still beatable', maxDepth: 4, timeMs: 1500, randomMoveChance: 0, noise: 15, fullRoot: true },
  hard: { label: 'Hard', blurb: 'Thinks many moves ahead', maxDepth: 12, timeMs: 2500, randomMoveChance: 0, noise: 0, fullRoot: false },
};

export const LEVEL_ORDER: EngineLevel[] = ['beginner', 'easy', 'medium', 'hard'];

export type EngineMove = { from: string; to: string; promotion?: 'q' | 'r' | 'b' | 'n' };

export type EngineInput = {
  fen: string;
  /** FENs of the positions that occurred earlier in the game (for repetition awareness). */
  previousFens?: string[];
};

// ---------------------------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------------------------

const P = 1, N = 2, B = 3, R = 4, Q = 5, K = 6;
const F_CAP = 1, F_EP = 2, F_CASTLE = 4, F_DOUBLE = 8;
const MATE = 100000;
const INF = 1_000_000;
const MAX_PLY = 96;

const VALUE = [0, 100, 320, 330, 500, 900, 20000];
const N_OFF = [33, 31, 18, 14, -14, -18, -31, -33];
const K_OFF = [1, -1, 16, -16, 15, 17, -15, -17];
const B_DIR = [15, 17, -15, -17];
const R_DIR = [1, -1, 16, -16];

// Castling-right masks cleared when a piece moves from / to a square.
const CASTLE_MASK = new Int8Array(128).fill(15);
CASTLE_MASK[4] = 15 & ~3; // e1: white king
CASTLE_MASK[0] = 15 & ~2; // a1
CASTLE_MASK[7] = 15 & ~1; // h1
CASTLE_MASK[116] = 15 & ~12; // e8: black king
CASTLE_MASK[112] = 15 & ~8; // a8
CASTLE_MASK[119] = 15 & ~4; // h8

// Piece-square tables from White's point of view, index 0 = a8 (rank 8, file a).
// prettier-ignore
const PST: number[][] = [
  [],
  [0,0,0,0,0,0,0,0, 50,50,50,50,50,50,50,50, 10,10,20,30,30,20,10,10, 5,5,10,25,25,10,5,5, 0,0,0,20,20,0,0,0, 5,-5,-10,0,0,-10,-5,5, 5,10,10,-20,-20,10,10,5, 0,0,0,0,0,0,0,0],
  [-50,-40,-30,-30,-30,-30,-40,-50, -40,-20,0,0,0,0,-20,-40, -30,0,10,15,15,10,0,-30, -30,5,15,20,20,15,5,-30, -30,0,15,20,20,15,0,-30, -30,5,10,15,15,10,5,-30, -40,-20,0,5,5,0,-20,-40, -50,-40,-30,-30,-30,-30,-40,-50],
  [-20,-10,-10,-10,-10,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,10,10,5,0,-10, -10,5,5,10,10,5,5,-10, -10,0,10,10,10,10,0,-10, -10,10,10,10,10,10,10,-10, -10,5,0,0,0,0,5,-10, -20,-10,-10,-10,-10,-10,-10,-20],
  [0,0,0,0,0,0,0,0, 5,10,10,10,10,10,10,5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, 0,0,0,5,5,0,0,0],
  [-20,-10,-10,-5,-5,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,5,5,5,0,-10, -5,0,5,5,5,5,0,-5, 0,0,5,5,5,5,0,-5, -10,5,5,5,5,5,0,-10, -10,0,5,0,0,0,0,-10, -20,-10,-10,-5,-5,-10,-10,-20],
  [-30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -20,-30,-30,-40,-40,-30,-30,-20, -10,-20,-20,-20,-20,-20,-20,-10, 20,20,0,0,0,0,20,20, 20,30,10,0,0,10,30,20],
];
// prettier-ignore
const KING_END = [-50,-40,-30,-20,-20,-30,-40,-50, -30,-20,-10,0,0,-10,-20,-30, -30,-10,20,30,30,20,-10,-30, -30,-10,30,40,40,30,-10,-30, -30,-10,30,40,40,30,-10,-30, -30,-10,20,30,30,20,-10,-30, -30,-30,0,0,0,0,-30,-30, -50,-30,-30,-30,-30,-30,-30,-50];

// ---------------------------------------------------------------------------------------------
// Hash keys (deterministic PRNG so behaviour is reproducible)
// ---------------------------------------------------------------------------------------------

let seed = 0x9e3779b9;
function rand32(): number {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return (t ^ (t >>> 14)) | 0;
}
const PIECE_KEY = new Int32Array(16 * 128).map(() => rand32());
const CASTLE_KEY = new Int32Array(16).map(() => rand32());
const EP_KEY = new Int32Array(128).map(() => rand32());
const SIDE_KEY = rand32();

// ---------------------------------------------------------------------------------------------
// Position
// ---------------------------------------------------------------------------------------------

class Position {
  b = new Int8Array(128);
  side = 0; // 0 = white, 1 = black
  castling = 0; // 1 = WK, 2 = WQ, 4 = BK, 8 = BQ
  ep = -1;
  half = 0;
  kingSq = [4, 116];
  hash = 0;
  /** Hashes of every position since the start of the game / search, for repetition detection. */
  rep: number[] = [];

  // Undo stacks
  private sp = 0;
  private uMove = new Int32Array(1024);
  private uCaptured = new Int8Array(1024);
  private uCastling = new Int8Array(1024);
  private uEp = new Int16Array(1024);
  private uHalf = new Int16Array(1024);
  private uHash = new Int32Array(1024);

  static fromFen(fen: string): Position {
    const pos = new Position();
    const [placement, active, castle, ep, half] = fen.trim().split(/\s+/);
    const ranks = placement.split('/');
    for (let r = 0; r < 8; r++) {
      let file = 0;
      for (const ch of ranks[7 - r]) {
        if (ch >= '1' && ch <= '8') {
          file += Number(ch);
        } else {
          const lower = ch.toLowerCase();
          const type = 'pnbrqk'.indexOf(lower) + 1;
          const color = ch === lower ? 1 : 0;
          const sq = r * 16 + file;
          pos.b[sq] = type | (color << 3);
          if (type === K) pos.kingSq[color] = sq;
          file++;
        }
      }
    }
    pos.side = active === 'b' ? 1 : 0;
    pos.castling = 0;
    if (castle && castle !== '-') {
      if (castle.includes('K')) pos.castling |= 1;
      if (castle.includes('Q')) pos.castling |= 2;
      if (castle.includes('k')) pos.castling |= 4;
      if (castle.includes('q')) pos.castling |= 8;
    }
    pos.ep = ep && ep !== '-' ? (Number(ep[1]) - 1) * 16 + (ep.charCodeAt(0) - 97) : -1;
    pos.half = Number(half) || 0;
    pos.hash = pos.computeHash();
    pos.rep = [pos.hash];
    return pos;
  }

  computeHash(): number {
    let h = 0;
    for (let sq = 0; sq < 128; sq++) {
      if (sq & 0x88) {
        sq += 7;
        continue;
      }
      const p = this.b[sq];
      if (p) h ^= PIECE_KEY[p * 128 + sq];
    }
    if (this.side === 1) h ^= SIDE_KEY;
    h ^= CASTLE_KEY[this.castling];
    if (this.ep >= 0) h ^= EP_KEY[this.ep];
    return h | 0;
  }

  make(m: number): void {
    const i = this.sp++;
    this.uMove[i] = m;
    this.uCastling[i] = this.castling;
    this.uEp[i] = this.ep;
    this.uHalf[i] = this.half;
    this.uHash[i] = this.hash;

    const from = m & 127;
    const to = (m >> 7) & 127;
    const promo = (m >> 14) & 7;
    const flags = m >> 17;
    const side = this.side;
    const b = this.b;
    const piece = b[from];
    let h = this.hash;

    h ^= PIECE_KEY[piece * 128 + from];
    let captured = b[to];
    if (captured) h ^= PIECE_KEY[captured * 128 + to];

    const placed = promo ? promo | (side << 3) : piece;
    b[to] = placed;
    b[from] = 0;
    h ^= PIECE_KEY[placed * 128 + to];

    if (flags & F_EP) {
      const capSq = to + (side === 0 ? -16 : 16);
      captured = b[capSq];
      b[capSq] = 0;
      h ^= PIECE_KEY[captured * 128 + capSq];
    }
    if (flags & F_CASTLE) {
      const rook = R | (side << 3);
      const rFrom = to > from ? to + 1 : to - 2;
      const rTo = to > from ? to - 1 : to + 1;
      b[rFrom] = 0;
      b[rTo] = rook;
      h ^= PIECE_KEY[rook * 128 + rFrom] ^ PIECE_KEY[rook * 128 + rTo];
    }
    this.uCaptured[i] = captured;

    if ((piece & 7) === K) this.kingSq[side] = to;

    const newCastling = this.castling & CASTLE_MASK[from] & CASTLE_MASK[to];
    h ^= CASTLE_KEY[this.castling] ^ CASTLE_KEY[newCastling];
    this.castling = newCastling;

    if (this.ep >= 0) h ^= EP_KEY[this.ep];
    this.ep = flags & F_DOUBLE ? (from + to) >> 1 : -1;
    if (this.ep >= 0) h ^= EP_KEY[this.ep];

    this.half = (piece & 7) === P || captured ? 0 : this.half + 1;
    this.side = side ^ 1;
    h ^= SIDE_KEY;
    this.hash = h | 0;
    this.rep.push(this.hash);
  }

  unmake(): void {
    const i = --this.sp;
    const m = this.uMove[i];
    const from = m & 127;
    const to = (m >> 7) & 127;
    const promo = (m >> 14) & 7;
    const flags = m >> 17;
    const side = this.side ^ 1; // the side that made the move
    const b = this.b;
    const captured = this.uCaptured[i];

    const moved = promo ? P | (side << 3) : b[to];
    b[from] = moved;
    if (flags & F_EP) {
      b[to] = 0;
      b[to + (side === 0 ? -16 : 16)] = captured;
    } else {
      b[to] = captured;
    }
    if (flags & F_CASTLE) {
      const rook = R | (side << 3);
      const rFrom = to > from ? to + 1 : to - 2;
      const rTo = to > from ? to - 1 : to + 1;
      b[rTo] = 0;
      b[rFrom] = rook;
    }
    if ((moved & 7) === K) this.kingSq[side] = from;

    this.side = side;
    this.castling = this.uCastling[i];
    this.ep = this.uEp[i];
    this.half = this.uHalf[i];
    this.hash = this.uHash[i];
    this.rep.pop();
  }

  makeNull(): void {
    const i = this.sp++;
    this.uEp[i] = this.ep;
    this.uHalf[i] = this.half;
    this.uHash[i] = this.hash;
    let h = this.hash;
    if (this.ep >= 0) h ^= EP_KEY[this.ep];
    this.ep = -1;
    this.side ^= 1;
    h ^= SIDE_KEY;
    this.half++;
    this.hash = h | 0;
    this.rep.push(this.hash);
  }

  unmakeNull(): void {
    const i = --this.sp;
    this.side ^= 1;
    this.ep = this.uEp[i];
    this.half = this.uHalf[i];
    this.hash = this.uHash[i];
    this.rep.pop();
  }

  isAttacked(sq: number, by: number): boolean {
    const b = this.b;
    const bw = by << 3;
    // pawns
    if (by === 0) {
      let s = sq - 15;
      if (!(s & 0x88) && b[s] === (P | bw)) return true;
      s = sq - 17;
      if (!(s & 0x88) && b[s] === (P | bw)) return true;
    } else {
      let s = sq + 15;
      if (!(s & 0x88) && b[s] === (P | bw)) return true;
      s = sq + 17;
      if (!(s & 0x88) && b[s] === (P | bw)) return true;
    }
    for (let k = 0; k < 8; k++) {
      let s = sq + N_OFF[k];
      if (!(s & 0x88) && b[s] === (N | bw)) return true;
      s = sq + K_OFF[k];
      if (!(s & 0x88) && b[s] === (K | bw)) return true;
    }
    for (let k = 0; k < 4; k++) {
      let s = sq + B_DIR[k];
      while (!(s & 0x88)) {
        const p = b[s];
        if (p) {
          if (p === (B | bw) || p === (Q | bw)) return true;
          break;
        }
        s += B_DIR[k];
      }
      s = sq + R_DIR[k];
      while (!(s & 0x88)) {
        const p = b[s];
        if (p) {
          if (p === (R | bw) || p === (Q | bw)) return true;
          break;
        }
        s += R_DIR[k];
      }
    }
    return false;
  }

  inCheck(): boolean {
    return this.isAttacked(this.kingSq[this.side], this.side ^ 1);
  }

  hasNonPawnMaterial(side: number): boolean {
    for (let sq = 0; sq < 128; sq++) {
      if (sq & 0x88) {
        sq += 7;
        continue;
      }
      const p = this.b[sq];
      if (p && p >> 3 === side) {
        const t = p & 7;
        if (t !== P && t !== K) return true;
      }
    }
    return false;
  }

  isRepetition(): boolean {
    const n = this.rep.length;
    const limit = Math.min(this.half, n - 1);
    for (let back = 2; back <= limit; back += 2) {
      if (this.rep[n - 1 - back] === this.hash) return true;
    }
    return false;
  }
}

const mv = (from: number, to: number, promo: number, flags: number) => from | (to << 7) | (promo << 14) | (flags << 17);

/** Pseudo-legal move generation (legality is checked after making the move). Returns the move count. */
function generate(pos: Position, out: Int32Array, capsOnly: boolean): number {
  let n = 0;
  const side = pos.side;
  const them = side ^ 1;
  const b = pos.b;

  for (let sq = 0; sq < 128; sq++) {
    if (sq & 0x88) {
      sq += 7;
      continue;
    }
    const p = b[sq];
    if (!p || p >> 3 !== side) continue;
    const t = p & 7;

    if (t === P) {
      const dir = side === 0 ? 16 : -16;
      const startRank = side === 0 ? 1 : 6;
      const promoRank = side === 0 ? 7 : 0;
      const one = sq + dir;
      if (!(one & 0x88) && b[one] === 0) {
        if (one >> 4 === promoRank) {
          out[n++] = mv(sq, one, Q, 0);
          if (!capsOnly) {
            out[n++] = mv(sq, one, R, 0);
            out[n++] = mv(sq, one, B, 0);
            out[n++] = mv(sq, one, N, 0);
          }
        } else if (!capsOnly) {
          out[n++] = mv(sq, one, 0, 0);
          if (sq >> 4 === startRank) {
            const two = one + dir;
            if (b[two] === 0) out[n++] = mv(sq, two, 0, F_DOUBLE);
          }
        }
      }
      for (let k = 0; k < 2; k++) {
        const to = sq + dir + (k === 0 ? -1 : 1);
        if (to & 0x88) continue;
        const tp = b[to];
        if (tp && tp >> 3 === them) {
          if (to >> 4 === promoRank) {
            out[n++] = mv(sq, to, Q, F_CAP);
            if (!capsOnly) {
              out[n++] = mv(sq, to, R, F_CAP);
              out[n++] = mv(sq, to, B, F_CAP);
              out[n++] = mv(sq, to, N, F_CAP);
            }
          } else {
            out[n++] = mv(sq, to, 0, F_CAP);
          }
        } else if (to === pos.ep) {
          out[n++] = mv(sq, to, 0, F_CAP | F_EP);
        }
      }
    } else if (t === N || t === K) {
      const offs = t === N ? N_OFF : K_OFF;
      for (let k = 0; k < 8; k++) {
        const to = sq + offs[k];
        if (to & 0x88) continue;
        const tp = b[to];
        if (tp === 0) {
          if (!capsOnly) out[n++] = mv(sq, to, 0, 0);
        } else if (tp >> 3 === them) {
          out[n++] = mv(sq, to, 0, F_CAP);
        }
      }
      if (t === K && !capsOnly) {
        if (side === 0 && sq === 4) {
          if (pos.castling & 1 && b[5] === 0 && b[6] === 0 && b[7] === (R | 0) &&
              !pos.isAttacked(4, 1) && !pos.isAttacked(5, 1) && !pos.isAttacked(6, 1)) {
            out[n++] = mv(4, 6, 0, F_CASTLE);
          }
          if (pos.castling & 2 && b[3] === 0 && b[2] === 0 && b[1] === 0 && b[0] === (R | 0) &&
              !pos.isAttacked(4, 1) && !pos.isAttacked(3, 1) && !pos.isAttacked(2, 1)) {
            out[n++] = mv(4, 2, 0, F_CASTLE);
          }
        } else if (side === 1 && sq === 116) {
          if (pos.castling & 4 && b[117] === 0 && b[118] === 0 && b[119] === (R | 8) &&
              !pos.isAttacked(116, 0) && !pos.isAttacked(117, 0) && !pos.isAttacked(118, 0)) {
            out[n++] = mv(116, 118, 0, F_CASTLE);
          }
          if (pos.castling & 8 && b[115] === 0 && b[114] === 0 && b[113] === 0 && b[112] === (R | 8) &&
              !pos.isAttacked(116, 0) && !pos.isAttacked(115, 0) && !pos.isAttacked(114, 0)) {
            out[n++] = mv(116, 114, 0, F_CASTLE);
          }
        }
      }
    } else {
      const diag = t === B || t === Q;
      const straight = t === R || t === Q;
      for (let pass = 0; pass < 2; pass++) {
        if (pass === 0 && !diag) continue;
        if (pass === 1 && !straight) continue;
        const dirs = pass === 0 ? B_DIR : R_DIR;
        for (let k = 0; k < 4; k++) {
          const d = dirs[k];
          let to = sq + d;
          while (!(to & 0x88)) {
            const tp = b[to];
            if (tp === 0) {
              if (!capsOnly) out[n++] = mv(sq, to, 0, 0);
            } else {
              if (tp >> 3 === them) out[n++] = mv(sq, to, 0, F_CAP);
              break;
            }
            to += d;
          }
        }
      }
    }
  }
  return n;
}

// ---------------------------------------------------------------------------------------------
// Evaluation
// ---------------------------------------------------------------------------------------------

/** Static evaluation in centipawns from the side to move's point of view. */
function evaluate(pos: Position): number {
  const b = pos.b;
  let nonPawn = 0;
  let wMat = 0, bMat = 0;
  let wBishops = 0, bBishops = 0;
  let pawns = 0, majors = 0, minors = 0;
  for (let sq = 0; sq < 128; sq++) {
    if (sq & 0x88) {
      sq += 7;
      continue;
    }
    const p = b[sq];
    if (!p) continue;
    const t = p & 7;
    if (t === P) pawns++;
    else if (t === R || t === Q) majors++;
    else if (t === N || t === B) minors++;
    if (t !== P && t !== K) nonPawn += VALUE[t];
  }
  if (pawns === 0 && majors === 0 && minors <= 1) return 0; // dead draw (K vs K, K+minor vs K)
  const endgame = nonPawn <= 2600;

  let score = 0; // White's point of view
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const sq = r * 16 + f;
      const p = b[sq];
      if (!p) continue;
      const t = p & 7;
      const table = t === K && endgame ? KING_END : PST[t];
      if (p >> 3 === 0) {
        score += VALUE[t] * (t === K ? 0 : 1) + table[(7 - r) * 8 + f];
        if (t !== K) wMat += VALUE[t];
        if (t === B) wBishops++;
      } else {
        score -= VALUE[t] * (t === K ? 0 : 1) + table[r * 8 + f];
        if (t !== K) bMat += VALUE[t];
        if (t === B) bBishops++;
      }
    }
  }
  if (wBishops >= 2) score += 30;
  if (bBishops >= 2) score -= 30;

  if (endgame) {
    const lead = wMat - bMat;
    if (Math.abs(lead) >= 300) {
      const wk = pos.kingSq[0];
      const bk = pos.kingSq[1];
      const loser = lead > 0 ? bk : wk;
      const lr = loser >> 4;
      const lf = loser & 7;
      const edgeDistance = Math.abs(lr - 3.5) + Math.abs(lf - 3.5);
      const kingDistance = Math.abs((wk >> 4) - (bk >> 4)) + Math.abs((wk & 7) - (bk & 7));
      const bonus = edgeDistance * 12 + (14 - kingDistance) * 6;
      score += lead > 0 ? bonus : -bonus;
    }
  }

  return pos.side === 0 ? score : -score;
}

// ---------------------------------------------------------------------------------------------
// Search
// ---------------------------------------------------------------------------------------------

type Ctx = {
  deadline: number;
  nodes: number;
  aborted: boolean;
  moveBufs: Int32Array[];
  scoreBufs: Int32Array[];
  killers: Int32Array; // 2 per ply
  history: Int32Array; // [side][from][to]
};

function newCtx(timeMs: number): Ctx {
  return {
    deadline: Date.now() + timeMs,
    nodes: 0,
    aborted: false,
    moveBufs: Array.from({ length: MAX_PLY + 1 }, () => new Int32Array(256)),
    scoreBufs: Array.from({ length: MAX_PLY + 1 }, () => new Int32Array(256)),
    killers: new Int32Array((MAX_PLY + 1) * 2),
    history: new Int32Array(2 * 128 * 128),
  };
}

function scoreMoves(pos: Position, ctx: Ctx, moves: Int32Array, scores: Int32Array, n: number, ply: number): void {
  const b = pos.b;
  const k0 = ctx.killers[ply * 2];
  const k1 = ctx.killers[ply * 2 + 1];
  for (let i = 0; i < n; i++) {
    const m = moves[i];
    const from = m & 127;
    const to = (m >> 7) & 127;
    const promo = (m >> 14) & 7;
    const flags = m >> 17;
    let s = 0;
    if (flags & F_CAP) {
      const victim = flags & F_EP ? P : b[to] & 7;
      s = 1_000_000 + VALUE[victim] * 10 - VALUE[b[from] & 7] / 10;
    } else if (m === k0) {
      s = 900_000;
    } else if (m === k1) {
      s = 899_000;
    } else {
      s = ctx.history[(pos.side * 128 + from) * 128 + to];
    }
    if (promo) s += 2_000_000 + VALUE[promo];
    scores[i] = s;
  }
}

function pickBest(moves: Int32Array, scores: Int32Array, start: number, n: number): number {
  let best = start;
  for (let i = start + 1; i < n; i++) if (scores[i] > scores[best]) best = i;
  if (best !== start) {
    const tm = moves[start];
    moves[start] = moves[best];
    moves[best] = tm;
    const ts = scores[start];
    scores[start] = scores[best];
    scores[best] = ts;
  }
  return moves[start];
}

function quiesce(pos: Position, alpha: number, beta: number, ply: number, ctx: Ctx, qdepth: number): number {
  if ((++ctx.nodes & 1023) === 0 && Date.now() > ctx.deadline) ctx.aborted = true;
  if (ctx.aborted) return 0;

  const stand = evaluate(pos);
  if (stand >= beta) return stand;
  if (stand > alpha) alpha = stand;
  if (qdepth >= 8 || ply >= MAX_PLY) return alpha;

  const moves = ctx.moveBufs[ply];
  const scores = ctx.scoreBufs[ply];
  const n = generate(pos, moves, true);
  scoreMoves(pos, ctx, moves, scores, n, ply);
  const me = pos.side;

  for (let i = 0; i < n; i++) {
    const m = pickBest(moves, scores, i, n);
    pos.make(m);
    if (pos.isAttacked(pos.kingSq[me], me ^ 1)) {
      pos.unmake();
      continue;
    }
    const score = -quiesce(pos, -beta, -alpha, ply + 1, ctx, qdepth + 1);
    pos.unmake();
    if (ctx.aborted) return 0;
    if (score >= beta) return score;
    if (score > alpha) alpha = score;
  }
  return alpha;
}

function search(pos: Position, depth: number, alpha: number, beta: number, ply: number, ctx: Ctx, allowNull: boolean): number {
  if ((++ctx.nodes & 1023) === 0 && Date.now() > ctx.deadline) ctx.aborted = true;
  if (ctx.aborted) return 0;

  if (ply > 0 && (pos.half >= 100 || pos.isRepetition())) return 0;
  if (ply >= MAX_PLY) return evaluate(pos);

  const me = pos.side;
  const inCheck = pos.inCheck();
  if (inCheck) depth++;
  if (depth <= 0) return quiesce(pos, alpha, beta, ply, ctx, 0);

  // Null-move pruning: if even passing leaves us above beta, this node will fail high.
  if (allowNull && !inCheck && depth >= 3 && beta < MATE - 1000 && pos.hasNonPawnMaterial(me)) {
    pos.makeNull();
    const score = -search(pos, depth - 3, -beta, -beta + 1, ply + 1, ctx, false);
    pos.unmakeNull();
    if (ctx.aborted) return 0;
    if (score >= beta) return beta;
  }

  const moves = ctx.moveBufs[ply];
  const scores = ctx.scoreBufs[ply];
  const n = generate(pos, moves, false);
  scoreMoves(pos, ctx, moves, scores, n, ply);

  let legal = 0;
  let best = -INF;
  for (let i = 0; i < n; i++) {
    const m = pickBest(moves, scores, i, n);
    pos.make(m);
    if (pos.isAttacked(pos.kingSq[me], me ^ 1)) {
      pos.unmake();
      continue;
    }
    legal++;
    const score = -search(pos, depth - 1, -beta, -alpha, ply + 1, ctx, true);
    pos.unmake();
    if (ctx.aborted) return 0;
    if (score > best) best = score;
    if (score > alpha) {
      alpha = score;
      if (alpha >= beta) {
        if (!(m >> 17 & F_CAP)) {
          if (ctx.killers[ply * 2] !== m) {
            ctx.killers[ply * 2 + 1] = ctx.killers[ply * 2];
            ctx.killers[ply * 2] = m;
          }
          ctx.history[(me * 128 + (m & 127)) * 128 + ((m >> 7) & 127)] += depth * depth;
        }
        break;
      }
    }
  }
  if (legal === 0) return inCheck ? -MATE + ply : 0;
  return best;
}

// ---------------------------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------------------------

function squareName(sq: number): string {
  return 'abcdefgh'[sq & 7] + String((sq >> 4) + 1);
}

function toEngineMove(m: number): EngineMove {
  const promo = (m >> 14) & 7;
  const result: EngineMove = { from: squareName(m & 127), to: squareName((m >> 7) & 127) };
  if (promo) result.promotion = 'nbrq'[(promo === N ? 0 : promo === B ? 1 : promo === R ? 2 : 3)] as EngineMove['promotion'];
  return result;
}

function legalRootMoves(pos: Position): number[] {
  const buf = new Int32Array(256);
  const n = generate(pos, buf, false);
  const me = pos.side;
  const legal: number[] = [];
  for (let i = 0; i < n; i++) {
    pos.make(buf[i]);
    if (!pos.isAttacked(pos.kingSq[me], me ^ 1)) legal.push(buf[i]);
    pos.unmake();
  }
  return legal;
}

function buildPosition(input: EngineInput): Position {
  const pos = Position.fromFen(input.fen);
  if (input.previousFens && input.previousFens.length > 0) {
    // Seed repetition history with the earlier positions of the game (oldest first).
    const earlier = input.previousFens.map((f) => Position.fromFen(f).hash);
    pos.rep = [...earlier, pos.hash];
  }
  return pos;
}

type SearchOptions = {
  rng?: () => number;
  /** Multiplies the level's time budget (battery saver uses < 1). */
  timeScale?: number;
};

/**
 * The search, written as a generator that yields between root moves. Driven synchronously by
 * `chooseMove` (tests) or cooperatively by `chooseMoveAsync` (the app), which lets the UI draw
 * frames while the computer thinks instead of freezing the screen for the whole search.
 */
function* searchGen(input: EngineInput, level: EngineLevel, opts: SearchOptions): Generator<void, EngineMove | null, void> {
  const rng = opts.rng ?? Math.random;
  const cfg = LEVELS[level];
  const pos = buildPosition(input);
  const root = legalRootMoves(pos);
  if (root.length === 0) return null;
  if (root.length === 1) return toEngineMove(root[0]);

  if (cfg.randomMoveChance > 0 && rng() < cfg.randomMoveChance) {
    return toEngineMove(root[Math.floor(rng() * root.length)]);
  }

  const ctx = newCtx(Math.max(80, cfg.timeMs * (opts.timeScale ?? 1)));
  const me = pos.side;

  // Initial root ordering: captures/promotions first.
  const scoresBuf = new Int32Array(256);
  const orderedRoot = Int32Array.from(root);
  scoreMoves(pos, ctx, orderedRoot, scoresBuf, orderedRoot.length, 0);
  let candidates = Array.from({ length: orderedRoot.length }, (_, i) => ({ m: orderedRoot[i], s: scoresBuf[i] }))
    .sort((a, b) => b.s - a.s)
    .map((x) => x.m);

  let completed: Array<{ m: number; s: number }> | null = null;

  for (let depth = 1; depth <= cfg.maxDepth; depth++) {
    const results: Array<{ m: number; s: number }> = [];
    let alpha = -INF;
    for (const m of candidates) {
      pos.make(m);
      let score: number;
      if (pos.isAttacked(pos.kingSq[me], me ^ 1)) {
        pos.unmake();
        continue;
      }
      // Immediate draw (repetition / fifty-move) is worth 0 so a winning engine avoids it.
      if (pos.half >= 100 || pos.isRepetition()) {
        score = 0;
      } else if (cfg.fullRoot) {
        score = -search(pos, depth - 1, -INF, INF, 1, ctx, true);
      } else {
        score = -search(pos, depth - 1, -INF, -alpha, 1, ctx, true);
      }
      pos.unmake();
      if (ctx.aborted) break;
      results.push({ m, s: score });
      if (score > alpha) alpha = score;
      yield; // let the UI breathe between root moves
    }
    if (ctx.aborted || results.length < candidates.length) break; // keep the last fully searched depth
    results.sort((a, b) => b.s - a.s);
    completed = results;
    candidates = results.map((r) => r.m);
    if (!cfg.fullRoot && results[0].s >= MATE - 100) break; // forced mate found
  }

  if (!completed) return toEngineMove(candidates[0]);

  if (cfg.noise > 0) {
    let bestM = completed[0].m;
    let bestS = -INF;
    for (const r of completed) {
      const noisy = r.s + (rng() * 2 - 1) * cfg.noise;
      if (noisy > bestS) {
        bestS = noisy;
        bestM = r.m;
      }
    }
    return toEngineMove(bestM);
  }
  return toEngineMove(completed[0].m);
}

/** Picks the computer's reply (synchronous, time-capped). Null when there are no legal moves. */
export function chooseMove(input: EngineInput, level: EngineLevel, rng: () => number = Math.random): EngineMove | null {
  const gen = searchGen(input, level, { rng });
  let step = gen.next();
  while (!step.done) step = gen.next();
  return step.value;
}

/**
 * Same search, but cooperative: it hands control back to the event loop whenever it has been running
 * for more than ~12 ms, so animations, touches and the "thinking" indicator stay smooth.
 */
export async function chooseMoveAsync(
  input: EngineInput,
  level: EngineLevel,
  opts: SearchOptions & { shouldAbort?: () => boolean } = {}
): Promise<EngineMove | null> {
  const gen = searchGen(input, level, opts);
  let sliceStart = Date.now();
  let step = gen.next();
  while (!step.done) {
    if (opts.shouldAbort?.()) return null;
    if (Date.now() - sliceStart > 12) {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      sliceStart = Date.now();
    }
    step = gen.next();
  }
  return step.value;
}

// ---------------------------------------------------------------------------------------------
// Analysis (used by the coach and the puzzles): the score of EVERY legal move, not just the best one
// ---------------------------------------------------------------------------------------------

export type MoveScore = { move: EngineMove; score: number };
export type AnalysisOptions = { maxDepth?: number; timeMs?: number; shouldAbort?: () => boolean };

/** Scores at or beyond this magnitude mean "forced mate". */
export const MATE_SCORE = MATE;
/** Number of full moves until mate for a mating score (1 = mate on the very next move), else null. */
export function mateIn(score: number): number | null {
  if (score >= MATE - 200) return Math.floor((MATE - score + 1) / 2);
  if (score <= -MATE + 200) return -Math.floor((MATE + score + 1) / 2);
  return null;
}

function* analyseGen(input: EngineInput, opts: AnalysisOptions): Generator<void, MoveScore[], void> {
  const pos = buildPosition(input);
  const root = legalRootMoves(pos);
  if (root.length === 0) return [];
  const ctx = newCtx(opts.timeMs ?? 600);
  const me = pos.side;
  const maxDepth = opts.maxDepth ?? 4;

  const scoresBuf = new Int32Array(256);
  const ordered = Int32Array.from(root);
  scoreMoves(pos, ctx, ordered, scoresBuf, ordered.length, 0);
  let candidates = Array.from({ length: ordered.length }, (_, i) => ({ m: ordered[i], s: scoresBuf[i] }))
    .sort((a, b) => b.s - a.s)
    .map((x) => x.m);

  let completed: Array<{ m: number; s: number }> | null = null;
  for (let depth = 1; depth <= maxDepth; depth++) {
    const results: Array<{ m: number; s: number }> = [];
    for (const m of candidates) {
      pos.make(m);
      let score: number;
      if (pos.isAttacked(pos.kingSq[me], me ^ 1)) {
        pos.unmake();
        continue;
      }
      if (pos.half >= 100 || pos.isRepetition()) score = 0;
      else score = -search(pos, depth - 1, -INF, INF, 1, ctx, true);
      pos.unmake();
      if (ctx.aborted) break;
      results.push({ m, s: score });
      yield;
    }
    if (ctx.aborted || results.length < candidates.length) break;
    results.sort((a, b) => b.s - a.s);
    completed = results;
    candidates = results.map((r) => r.m);
    if (results[0].s >= MATE - 100 && depth >= 2) break; // a forced mate is already proven
  }
  const final = completed ?? candidates.map((m) => ({ m, s: 0 }));
  return final.map((r) => ({ move: toEngineMove(r.m), score: r.s }));
}

/** Synchronous analysis (tests / offline tools). Best move first. */
export function analyseMoves(input: EngineInput, opts: AnalysisOptions = {}): MoveScore[] {
  const gen = analyseGen(input, opts);
  let step = gen.next();
  while (!step.done) step = gen.next();
  return step.value;
}

/** Cooperative analysis for the app (keeps the UI smooth). Resolves to [] when aborted. */
export async function analyseMovesAsync(input: EngineInput, opts: AnalysisOptions = {}): Promise<MoveScore[]> {
  const gen = analyseGen(input, opts);
  let sliceStart = Date.now();
  let step = gen.next();
  while (!step.done) {
    if (opts.shouldAbort?.()) return [];
    if (Date.now() - sliceStart > 10) {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      sliceStart = Date.now();
    }
    step = gen.next();
  }
  return step.value;
}

// ---- test hooks (used by the offline verification script; not used by the app) ----

export function perft(fen: string, depth: number): number {
  const pos = Position.fromFen(fen);
  const bufs = Array.from({ length: depth + 1 }, () => new Int32Array(256));
  const go = (d: number): number => {
    if (d === 0) return 1;
    const n = generate(pos, bufs[d], false);
    const me = pos.side;
    let total = 0;
    for (let i = 0; i < n; i++) {
      pos.make(bufs[d][i]);
      if (!pos.isAttacked(pos.kingSq[me], me ^ 1)) total += go(d - 1);
      pos.unmake();
    }
    return total;
  };
  return go(depth);
}

export function hashConsistency(fen: string, plies: number, rng: () => number): boolean {
  const pos = Position.fromFen(fen);
  for (let i = 0; i < plies; i++) {
    const root = legalRootMoves(pos);
    if (root.length === 0) return true;
    pos.make(root[Math.floor(rng() * root.length)]);
    if (pos.hash !== pos.computeHash()) return false;
  }
  return true;
}
