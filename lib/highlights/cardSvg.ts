import { PIECE_SVG, type PieceCode } from './pieceSvg';

// Builds the share card as one SVG string: Chessverse brand, the headline, the board position with the move highlighted, the
// players and a "play" footer. One string is drawn everywhere - the on-screen preview and the picture that gets shared - so
// what the player sees is what gets posted.

export type CardFormat = 'post' | 'story';
export const CARD_SIZES: Record<CardFormat, { w: number; h: number }> = {
  /** 4:5 - Instagram / X / WhatsApp chats. */
  post: { w: 1080, h: 1350 },
  /** 9:16 - WhatsApp status, Instagram / TikTok stories. */
  story: { w: 1080, h: 1920 },
};

export type CardInput = {
  fen: string;
  from?: string;
  to?: string;
  alertSquare?: string;
  alert?: 'mate' | 'check';
  headline: string;
  detail: string;
  whiteName: string;
  blackName: string;
  whiteRating?: number | null;
  blackRating?: number | null;
  result: 'white' | 'black' | 'draw' | null;
  /** The side drawn at the bottom. */
  orientation: 'w' | 'b';
  format: CardFormat;
  /** Short text shown in the footer, e.g. "play.chessverse.app". */
  linkText?: string;
};

const GOLD = '#D9A441';
const CREAM = '#F0EAD6';
const INK = '#14122B';
const LIGHT_SQ = '#F0EAD6';
const DARK_SQ = '#3A3552';
const RED = '#DC2626';
const FONT = "'Segoe UI', Roboto, 'Helvetica Neue', Helvetica, Arial, sans-serif";

/** Characters that are not allowed in XML 1.0, plus invisible direction controls. */
const BAD_CHARS = new RegExp(
  '[\\u0000-\\u0008\\u000B\\u000C\\u000E-\\u001F\\u007F\\u200B-\\u200F\\u202A-\\u202E\\u2066-\\u2069\\uFEFF\\uFFFE\\uFFFF]',
  'g'
);

export function esc(text: string): string {
  return text
    .replace(BAD_CHARS, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/** Cuts a name to `max` characters (whole characters, never half an emoji) and adds an ellipsis. */
export function shortName(name: string, max = 18): string {
  const chars = Array.from((name ?? '').replace(BAD_CHARS, '').trim());
  if (chars.length === 0) return 'Player';
  return chars.length <= max ? chars.join('') : chars.slice(0, max - 1).join('') + '…';
}

type Layout = {
  brandY: number;
  mark: number;
  headY: number;
  headMax: number;
  detailY: number;
  topY: number;
  boardX: number;
  boardY: number;
  board: number;
  botY: number;
  footerY: number;
  story: boolean;
};

function layoutFor(format: CardFormat): Layout {
  if (format === 'story') {
    return { brandY: 130, mark: 84, headY: 380, headMax: 104, detailY: 450, topY: 566, boardX: 60, boardY: 596, board: 960, botY: 1636, footerY: 1790, story: true };
  }
  return { brandY: 44, mark: 60, headY: 202, headMax: 92, detailY: 254, topY: 332, boardX: 100, boardY: 352, board: 880, botY: 1268, footerY: 1318, story: false };
}

function knightMark(x: number, y: number, size: number): string {
  const s = size / 45;
  return (
    `<g transform="translate(${x} ${y}) scale(${s.toFixed(4)})" fill="none" stroke="${INK}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">` +
    `<rect x="-3" y="-3" width="51" height="51" rx="12" fill="#201C3D" stroke="${GOLD}" stroke-opacity="0.45" stroke-width="1.2"/>` +
    `<path d="M 22,10 C 32.5,11 38.5,18 38,39 L 15,39 C 15,30 25,32.5 23,18" fill="${GOLD}"/>` +
    `<path d="M 24,18 C 24.38,20.91 18.45,25.37 16,27 C 13,29 13.18,31.34 11,31 C 9.958,30.06 12.41,27.96 11,28 C 10,28 11.19,29.23 10,30 C 9,30 5.997,31 6,26 C 6,24 12,14 12,14 C 12,14 13.89,12.1 14,10.5 C 13.27,9.506 13.5,8.5 13.5,7.5 C 14.5,6.5 16.5,10 16.5,10 L 18.5,10 C 18.5,10 19.28,8.008 21,7 C 22,7 22,10 22,10" fill="${GOLD}"/>` +
    `<path d="M 9.5 25.5 A 0.5 0.5 0 1 1 8.5,25.5 A 0.5 0.5 0 1 1 9.5 25.5 z" fill="${INK}"/>` +
    `<path d="M 15 15.5 A 0.5 1.5 0 1 1  14,15.5 A 0.5 1.5 0 1 1  15 15.5 z" fill="${INK}"/>` +
    `</g>`
  );
}

const FILES = 'abcdefgh';

function squareXY(name: string, orientation: 'w' | 'b'): { col: number; row: number } | null {
  if (!/^[a-h][1-8]$/.test(name)) return null;
  const file = FILES.indexOf(name[0]);
  const rank = Number(name[1]) - 1;
  return orientation === 'w' ? { col: file, row: 7 - rank } : { col: 7 - file, row: rank };
}

/** [{code, file, rank}] for every piece in the FEN's placement field. Ignores anything malformed. */
function piecesOf(fen: string): Array<{ code: PieceCode; file: number; rank: number }> {
  const out: Array<{ code: PieceCode; file: number; rank: number }> = [];
  const rows = (fen ?? '').split(' ')[0].split('/');
  if (rows.length !== 8) return out;
  rows.forEach((row, i) => {
    const rank = 7 - i;
    let file = 0;
    for (const ch of row) {
      if (/[1-8]/.test(ch)) {
        file += Number(ch);
      } else {
        const color = ch === ch.toUpperCase() ? 'w' : 'b';
        const code = `${color}${ch.toUpperCase()}` as PieceCode;
        if (file < 8 && PIECE_SVG[code]) out.push({ code, file, rank });
        file += 1;
      }
    }
  });
  return out;
}

function playerRow(
  l: Layout,
  y: number,
  color: 'w' | 'b',
  name: string,
  rating: number | null | undefined,
  points: string | null
): string {
  const x0 = l.boardX;
  const x1 = l.boardX + l.board;
  const fs = l.story ? 36 : 32;
  const dotFill = color === 'w' ? '#FFFFFF' : '#0D0B1A';
  const ratingText = typeof rating === 'number' && Number.isFinite(rating) ? `  ${Math.round(rating)}` : '';
  let out =
    `<circle cx="${x0 + 14}" cy="${y - fs * 0.34}" r="${fs * 0.34}" fill="${dotFill}" stroke="${CREAM}" stroke-opacity="0.8" stroke-width="2.5"/>` +
    `<text x="${x0 + 14 + fs * 0.34 + 14}" y="${y}" font-family="${FONT}" font-size="${fs}" font-weight="700" fill="${CREAM}">` +
    `${esc(shortName(name))}<tspan font-weight="400" fill-opacity="0.6">${esc(ratingText)}</tspan></text>`;
  if (points) {
    out += `<text x="${x1}" y="${y}" text-anchor="end" font-family="${FONT}" font-size="${fs + 4}" font-weight="800" fill="${GOLD}">${esc(points)}</text>`;
  }
  return out;
}

function pointsFor(result: CardInput['result'], color: 'w' | 'b'): string | null {
  if (result === null) return null;
  if (result === 'draw') return '½';
  return (result === 'white') === (color === 'w') ? '1' : '0';
}

export function buildCardSvg(input: CardInput): string {
  const { w, h } = CARD_SIZES[input.format];
  const l = layoutFor(input.format);
  const sq = l.board / 8;
  const o = input.orientation === 'b' ? 'b' : 'w';

  // Headline: shrink long titles so they always fit in one line.
  const headline = input.headline.replace(BAD_CHARS, '');
  const headSize = Math.max(44, Math.min(l.headMax, Math.floor(940 / (Math.max(1, Array.from(headline).length) * 0.7))));
  const detail = Array.from(input.detail.replace(BAD_CHARS, '')).slice(0, 70).join('');

  const parts: string[] = [];
  parts.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">`);
  parts.push(
    `<defs>` +
      `<linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1D1A45"/><stop offset="1" stop-color="#0D0B1F"/></linearGradient>` +
      `<radialGradient id="glow" cx="0.5" cy="0.12" r="0.65"><stop offset="0" stop-color="${GOLD}" stop-opacity="0.28"/><stop offset="1" stop-color="${GOLD}" stop-opacity="0"/></radialGradient>` +
      `</defs>`
  );
  parts.push(`<rect x="0" y="0" width="${w}" height="${h}" fill="url(#bg)"/>`);
  parts.push(`<rect x="0" y="0" width="${w}" height="${h}" fill="url(#glow)"/>`);
  parts.push(`<rect x="18" y="18" width="${w - 36}" height="${h - 36}" rx="38" fill="none" stroke="${GOLD}" stroke-opacity="0.35" stroke-width="3"/>`);

  // Brand.
  parts.push(knightMark(l.boardX, l.brandY, l.mark));
  parts.push(
    `<text x="${l.boardX + l.mark + 22}" y="${l.brandY + l.mark * 0.7}" font-family="${FONT}" font-size="${Math.round(l.mark * 0.58)}" font-weight="800" letter-spacing="6" fill="${CREAM}">CHESSVERSE</text>`
  );

  // Headline + detail.
  parts.push(
    `<text x="${w / 2}" y="${l.headY}" text-anchor="middle" font-family="${FONT}" font-size="${headSize}" font-weight="900" letter-spacing="2" fill="${GOLD}">${esc(headline)}</text>`
  );
  parts.push(
    `<text x="${w / 2}" y="${l.detailY}" text-anchor="middle" font-family="${FONT}" font-size="${l.story ? 36 : 30}" font-weight="500" fill="${CREAM}" fill-opacity="0.8">${esc(detail)}</text>`
  );

  // Players (the side at the bottom is the viewer's).
  const topColor = o === 'w' ? 'b' : 'w';
  const rowFor = (y: number, c: 'w' | 'b') =>
    playerRow(
      l,
      y,
      c,
      c === 'w' ? input.whiteName : input.blackName,
      c === 'w' ? input.whiteRating : input.blackRating,
      pointsFor(input.result, c)
    );
  parts.push(rowFor(l.topY, topColor));

  // Board.
  parts.push(`<g>`);
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const file = o === 'w' ? c : 7 - c;
      const rank = o === 'w' ? 7 - r : r;
      const light = (file + rank) % 2 === 1;
      parts.push(
        `<rect x="${l.boardX + c * sq}" y="${l.boardY + r * sq}" width="${sq}" height="${sq}" fill="${light ? LIGHT_SQ : DARK_SQ}"/>`
      );
    }
  }
  const tint = (name: string | undefined, color: string, opacity: number) => {
    const p = name ? squareXY(name, o) : null;
    return p
      ? `<rect x="${l.boardX + p.col * sq}" y="${l.boardY + p.row * sq}" width="${sq}" height="${sq}" fill="${color}" fill-opacity="${opacity}"/>`
      : '';
  };
  parts.push(tint(input.from, GOLD, 0.55));
  parts.push(tint(input.to, GOLD, 0.7));
  if (input.alertSquare) {
    const p = squareXY(input.alertSquare, o);
    if (p) {
      parts.push(tint(input.alertSquare, RED, input.alert === 'mate' ? 0.78 : 0.5));
      parts.push(
        `<rect x="${l.boardX + p.col * sq + 3}" y="${l.boardY + p.row * sq + 3}" width="${sq - 6}" height="${sq - 6}" fill="none" stroke="${RED}" stroke-width="5"/>`
      );
    }
  }
  // Coordinates (small, in the opposite shade).
  for (let c = 0; c < 8; c++) {
    const file = o === 'w' ? c : 7 - c;
    const light = (file + (o === 'w' ? 0 : 7)) % 2 === 1;
    parts.push(
      `<text x="${l.boardX + c * sq + sq - 7}" y="${l.boardY + l.board - 8}" text-anchor="end" font-family="${FONT}" font-size="${Math.round(sq * 0.17)}" font-weight="700" fill="${light ? DARK_SQ : LIGHT_SQ}" fill-opacity="0.75">${FILES[file]}</text>`
    );
  }
  for (let r = 0; r < 8; r++) {
    const rank = o === 'w' ? 7 - r : r;
    const fileAtLeft = o === 'w' ? 0 : 7;
    const isLight = (fileAtLeft + rank) % 2 === 1;
    parts.push(
      `<text x="${l.boardX + 7}" y="${l.boardY + r * sq + Math.round(sq * 0.2)}" font-family="${FONT}" font-size="${Math.round(sq * 0.17)}" font-weight="700" fill="${isLight ? DARK_SQ : LIGHT_SQ}" fill-opacity="0.75">${rank + 1}</text>`
    );
  }
  // Pieces.
  const scale = (sq / 45) * 0.94;
  const inset = (sq - 45 * scale) / 2;
  for (const p of piecesOf(input.fen)) {
    const col = o === 'w' ? p.file : 7 - p.file;
    const row = o === 'w' ? 7 - p.rank : p.rank;
    const x = l.boardX + col * sq + inset;
    const y = l.boardY + row * sq + inset;
    parts.push(`<g transform="translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${scale.toFixed(4)})">${PIECE_SVG[p.code]}</g>`);
  }
  parts.push(`</g>`);
  parts.push(`<rect x="${l.boardX}" y="${l.boardY}" width="${l.board}" height="${l.board}" fill="none" stroke="${GOLD}" stroke-opacity="0.5" stroke-width="3"/>`);

  parts.push(rowFor(l.botY, o));

  // Footer.
  const link = (input.linkText ?? '').replace(BAD_CHARS, '').trim();
  if (l.story) {
    const cx = w / 2;
    parts.push(
      `<text x="${cx}" y="${l.footerY - 28}" text-anchor="middle" font-family="${FONT}" font-size="46" font-weight="800" fill="${CREAM}">Think you can beat me?</text>`,
      `<text x="${cx}" y="${l.footerY + 30}" text-anchor="middle" font-family="${FONT}" font-size="40" font-weight="800" fill="${GOLD}">Play free on Chessverse</text>`
    );
    if (link) {
      parts.push(`<text x="${cx}" y="${l.footerY + 84}" text-anchor="middle" font-family="${FONT}" font-size="32" font-weight="500" fill="${CREAM}" fill-opacity="0.7">${esc(link)}</text>`);
    }
  } else {
    parts.push(
      `<text x="${l.boardX}" y="${l.footerY}" font-family="${FONT}" font-size="28" font-weight="800" fill="${GOLD}">Play free on Chessverse</text>`
    );
    if (link) {
      parts.push(
        `<text x="${l.boardX + l.board}" y="${l.footerY}" text-anchor="end" font-family="${FONT}" font-size="26" font-weight="500" fill="${CREAM}" fill-opacity="0.7">${esc(link)}</text>`
      );
    }
  }
  parts.push(`</svg>`);
  return parts.join('');
}
