import { Chess, type Square } from "chess.js";

import { ATLAS_B64, ATLAS_META } from "./atlas.server";
import { BOT_AVATAR_CALM_B64, BOT_AVATAR_FIERCE_B64, BOT_AVATAR_SIZE } from "./botAvatar.server";
import { RATING_META } from "./chess/rating";
import { BOT_TAGLINE, botColor, botTier, type Color, type GameData } from "./chess/types";

type RGB = readonly [number, number, number];
type FontName = keyof typeof ATLAS_META.fonts;

const W = 720;
const H = 916;
const SQ = ATLAS_META.P;
const BX = 40;
const BY = 134;

const hex = (h: string): RGB => {
  const n = parseInt(h.replace("#", ""), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

const C = {
  bgTop: hex("#0a0f24"),
  bgBottom: hex("#161d45"),
  panel: hex("#1b2452"),
  frame: hex("#232e66"),
  light: hex("#e1eaf7"),
  dark: hex("#6c8fc7"),
  last: hex("#f5df63"),
  check: hex("#f0483a"),
  white: hex("#ffffff"),
  text: hex("#eef2ff"),
  dim: hex("#93a3d6"),
  cyan: hex("#5ee7ff"),
  ink: hex("#0a0f24"),
  gold: hex("#f7c948"),
};

let atlas: Uint8Array | null = null;

async function pump(data: Uint8Array, stream: CompressionStream | DecompressionStream) {
  const body = new Blob([data as BlobPart]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(body).arrayBuffer());
}

async function getAtlas(): Promise<Uint8Array> {
  if (atlas) return atlas;
  const bin = atob(ATLAS_B64);
  const packed = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) packed[i] = bin.charCodeAt(i);
  atlas = await pump(packed, new DecompressionStream("deflate"));
  return atlas;
}

class Canvas {
  buf = new Uint8Array(W * H * 3);
  constructor(private a: Uint8Array) {}

  private px(x: number, y: number, c: RGB, alpha: number) {
    if (x < 0 || y < 0 || x >= W || y >= H || alpha <= 0) return;
    const i = (y * W + x) * 3;
    const b = this.buf;
    if (alpha >= 1) {
      b[i] = c[0];
      b[i + 1] = c[1];
      b[i + 2] = c[2];
      return;
    }
    b[i] = (b[i] ?? 0) + (c[0] - (b[i] ?? 0)) * alpha;
    b[i + 1] = (b[i + 1] ?? 0) + (c[1] - (b[i + 1] ?? 0)) * alpha;
    b[i + 2] = (b[i + 2] ?? 0) + (c[2] - (b[i + 2] ?? 0)) * alpha;
  }

  background(top: RGB, bottom: RGB) {
    for (let y = 0; y < H; y++) {
      const t = y / (H - 1);
      const c: RGB = [
        top[0] + (bottom[0] - top[0]) * t,
        top[1] + (bottom[1] - top[1]) * t,
        top[2] + (bottom[2] - top[2]) * t,
      ];
      for (let x = 0; x < W; x++) this.px(x, y, c, 1);
    }
  }

  rect(x: number, y: number, w: number, h: number, c: RGB, alpha = 1) {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.px(i, j, c, alpha);
  }

  /** Anti-aliased rounded rectangle; radius w/2 gives a circle. */
  round(x: number, y: number, w: number, h: number, r: number, c: RGB, alpha = 1) {
    const cx = x + w / 2;
    const cy = y + h / 2;
    const hx = w / 2 - r;
    const hy = h / 2 - r;
    for (let j = Math.floor(y); j < Math.ceil(y + h); j++) {
      for (let i = Math.floor(x); i < Math.ceil(x + w); i++) {
        const dx = Math.max(Math.abs(i + 0.5 - cx) - hx, 0);
        const dy = Math.max(Math.abs(j + 0.5 - cy) - hy, 0);
        const cov = Math.max(0, Math.min(1, 0.5 - (Math.sqrt(dx * dx + dy * dy) - r)));
        if (cov > 0) this.px(i, j, c, cov * alpha);
      }
    }
  }

  /** Draws a square RGB picture clipped to a circle. */
  avatar(pixels: Uint8Array, size: number, x: number, y: number) {
    const r = size / 2;
    for (let j = 0; j < size; j++) {
      for (let i = 0; i < size; i++) {
        const d = Math.hypot(i + 0.5 - r, j + 0.5 - r);
        const cov = Math.max(0, Math.min(1, r - d + 0.5));
        const o = (j * size + i) * 3;
        if (cov > 0) this.px(x + i, y + j, [pixels[o] ?? 0, pixels[o + 1] ?? 0, pixels[o + 2] ?? 0], cov);
      }
    }
  }

  piece(index: number, x: number, y: number) {
    const a = this.a;
    const stride = SQ * 12 * 4;
    for (let j = 0; j < SQ; j++) {
      for (let i = 0; i < SQ; i++) {
        const o = j * stride + (index * SQ + i) * 4;
        const al = (a[o + 3] ?? 0) / 255;
        if (al > 0) this.px(x + i, y + j, [a[o] ?? 0, a[o + 1] ?? 0, a[o + 2] ?? 0], al);
      }
    }
  }

  private glyph(font: FontName, ch: string) {
    const f = ATLAS_META.fonts[font];
    const code = ch.charCodeAt(0);
    const idx = code >= 32 && code < 127 ? code - 32 : 31; // '?' for anything else
    return f.glyphs[idx] ?? f.glyphs[0];
  }

  measure(font: FontName, s: string) {
    let w = 0;
    for (const ch of s) w += this.glyph(font, ch)[2];
    return w;
  }

  text(font: FontName, s: string, x: number, y: number, c: RGB, alpha = 1) {
    const f = ATLAS_META.fonts[font];
    const a = this.a;
    let pen = x;
    for (const ch of s) {
      const g = this.glyph(font, ch);
      const gx = g[0];
      const gw = g[1];
      const ox = Math.round(pen) - 2;
      for (let j = 0; j < f.h; j++) {
        for (let i = 0; i < gw; i++) {
          const al = (a[f.offset + j * f.w + gx + i] ?? 0) / 255;
          if (al > 0) this.px(ox + i, y + j, c, al * alpha);
        }
      }
      pen += g[2];
    }
    return pen - x;
  }

  textCentered(font: FontName, s: string, cx: number, y: number, c: RGB) {
    this.text(font, s, Math.round(cx - this.measure(font, s) / 2), y, c);
  }

  fit(font: FontName, s: string, max: number) {
    let out = s;
    while (out.length > 1 && this.measure(font, out) > max) out = out.slice(0, -1);
    return out === s ? s : out.slice(0, -2) + "..";
  }
}

let crcTable: Uint32Array | null = null;
function crc32(parts: Uint8Array[]) {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
  }
  let c = 0xffffffff;
  for (const p of parts) for (let i = 0; i < p.length; i++) c = (crcTable[(c ^ (p[i] ?? 0)) & 255] ?? 0) ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array) {
  const out = new Uint8Array(12 + data.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  const t = new Uint8Array([type.charCodeAt(0), type.charCodeAt(1), type.charCodeAt(2), type.charCodeAt(3)]);
  out.set(t, 4);
  out.set(data, 8);
  dv.setUint32(8 + data.length, crc32([t, data]));
  return out;
}

async function encodePng(rgb: Uint8Array): Promise<Uint8Array> {
  const raw = new Uint8Array((W * 3 + 1) * H);
  for (let y = 0; y < H; y++) raw.set(rgb.subarray(y * W * 3, (y + 1) * W * 3), y * (W * 3 + 1) + 1);
  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, W);
  dv.setUint32(4, H);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const parts = [
    new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", await pump(raw, new CompressionStream("deflate"))),
    chunk("IEND", new Uint8Array(0)),
  ];
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

const PIECE_INDEX: Record<string, number> = Object.fromEntries(
  ATLAS_META.order.map((k, i) => [k, i]),
);

function decode(b64: string) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function playerBar(
  cv: Canvas,
  y: number,
  color: Color,
  name: string,
  sub: string,
  toMove: boolean,
  avatar: Uint8Array | null,
) {
  cv.round(BX, y, 640, 44, 12, C.panel);
  if (avatar) {
    cv.round(BX + 6, y + 4, 36, 36, 18, C.cyan);
    cv.avatar(avatar, BOT_AVATAR_SIZE, BX + 8, y + 6);
  } else {
    cv.round(BX + 10, y + 8, 28, 28, 14, color === "w" ? C.white : C.ink);
    cv.round(BX + 14, y + 12, 20, 20, 10, color === "w" ? C.light : hex("#2b355f"));
  }
  const label = cv.fit("md", name, 330);
  const w = cv.text("md", label, BX + 50, y + 8, C.text);
  cv.text("sm", sub, BX + 62 + w, y + 13, C.dim);
  if (toMove) {
    const tw = cv.measure("sm", "GILIRAN");
    cv.round(BX + 640 - tw - 34, y + 9, tw + 24, 26, 13, C.cyan);
    cv.text("sm", "GILIRAN", BX + 640 - tw - 22, y + 12, C.ink);
  }
}

/** Draws the current position, players, last move and its rating as a PNG. */
export async function renderGameImage(game: GameData, flip = false): Promise<Uint8Array> {
  const cv = new Canvas(await getAtlas());
  const chess = new Chess(game.fen);
  const last = game.moves.at(-1) ?? null;
  const turn = chess.turn();
  const active = game.status === "active";

  cv.background(C.bgTop, C.bgBottom);

  // Header
  const tw = cv.text("lg", "SKYECHESS", BX, 16, C.text);
  cv.text("lg", "MX", BX + tw + 10, 16, C.cyan);
  const room = `ROOM ${game.code}`;
  const rw = cv.measure("md", room);
  cv.round(W - BX - rw - 28, 20, rw + 28, 38, 19, C.panel);
  cv.text("md", room, W - BX - rw - 14, 25, C.cyan);

  const botSide = botColor(game);
  const portrait = botSide
    ? decode(botTier(game.difficulty) === "fierce" ? BOT_AVATAR_FIERCE_B64 : BOT_AVATAR_CALM_B64)
    : null;
  const sub = (c: Color) =>
    `${c === "w" ? "Putih" : "Hitam"}${c === botSide ? ` - ${BOT_TAGLINE}` : ""}`;
  const top: Color = flip ? "w" : "b";
  const bottom: Color = flip ? "b" : "w";
  const nameOf = (c: Color) => (c === "w" ? game.white.name : (game.black?.name ?? "Menunggu lawan.."));
  playerBar(cv, 78, top, nameOf(top), sub(top), active && turn === top, top === botSide ? portrait : null);
  playerBar(cv, 786, bottom, nameOf(bottom), sub(bottom), active && turn === bottom, bottom === botSide ? portrait : null);

  // Board
  cv.round(BX - 8, BY - 8, 656, 656, 14, C.frame);
  const xy = (sq: string): [number, number] => {
    const f = sq.charCodeAt(0) - 97;
    const r = Number(sq[1]) - 1;
    return [BX + (flip ? 7 - f : f) * SQ, BY + (flip ? r : 7 - r) * SQ];
  };
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const sq = String.fromCharCode(97 + f) + (r + 1);
      const [x, y] = xy(sq);
      cv.rect(x, y, SQ, SQ, (f + r) % 2 === 1 ? C.light : C.dark);
    }
  }
  if (last) {
    for (const sq of [last.from, last.to]) {
      const [x, y] = xy(sq);
      cv.rect(x, y, SQ, SQ, C.last, 0.5);
    }
  }
  if (chess.inCheck()) {
    for (const row of chess.board()) {
      for (const p of row) {
        if (p && p.type === "k" && p.color === turn) {
          const [x, y] = xy(p.square);
          cv.round(x + 4, y + 4, SQ - 8, SQ - 8, (SQ - 8) / 2, C.check, 0.75);
        }
      }
    }
  }
  for (let i = 0; i < 8; i++) {
    const file = String.fromCharCode(97 + (flip ? 7 - i : i));
    const rank = String(flip ? i + 1 : 8 - i);
    cv.text("sm", rank, BX + 3, BY + i * SQ + 1, i % 2 === 0 ? C.dark : C.light);
    const fw = cv.measure("sm", file);
    cv.text("sm", file, BX + (i + 1) * SQ - fw - 4, BY + 8 * SQ - 21, i % 2 === 1 ? C.dark : C.light);
  }
  for (const row of chess.board()) {
    for (const p of row) {
      if (!p) continue;
      const [x, y] = xy(p.square as Square);
      cv.piece(PIECE_INDEX[p.color + p.type.toUpperCase()] ?? 0, x, y);
    }
  }
  if (last) {
    const meta = RATING_META[last.rating];
    const [x, y] = xy(last.to);
    const bx = Math.min(x + SQ - 20, BX + 640 - 30);
    const by = Math.max(y - 12, BY - 6);
    cv.round(bx - 2, by - 2, 34, 34, 17, C.white);
    cv.round(bx, by, 30, 30, 15, hex(meta.color));
    cv.textCentered("sm", meta.symbol, bx + 15, by + 4, C.white);
  }

  // Footer
  const fy = 844;
  if (game.result) {
    cv.round(BX, fy, 640, 54, 16, C.gold);
    const msg = cv.fit("md", game.result.message, 610);
    cv.textCentered("md", msg, W / 2, fy + 13, C.ink);
  } else if (last) {
    const meta = RATING_META[last.rating];
    cv.round(BX, fy, 640, 54, 16, C.panel);
    const no = `${Math.ceil(last.ply / 2)}${last.color === "w" ? "." : "..."} ${last.san}`;
    const nw = cv.text("md", no, BX + 18, fy + 13, C.text);
    cv.text("sm", cv.fit("sm", `oleh ${last.by}`, 200), BX + 30 + nw, fy + 18, C.dim);
    const lbl = `${meta.symbol}  ${meta.label}`;
    const lw = cv.measure("md", lbl);
    cv.round(BX + 640 - lw - 40, fy + 9, lw + 30, 36, 18, hex(meta.color));
    cv.text("md", lbl, BX + 640 - lw - 25, fy + 13, C.white);
  } else {
    cv.round(BX, fy, 640, 54, 16, C.panel);
    const msg = game.status === "waiting" ? "Menunggu lawan bergabung" : "Permainan dimulai - Putih melangkah";
    cv.textCentered("md", msg, W / 2, fy + 13, C.dim);
  }

  return encodePng(cv.buf);
}
