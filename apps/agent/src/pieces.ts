// The other pieces of a campaign, all from one video the person approved. A short and a clip are
// films of their own: some of its moments, in its order, with their own draft and approval. An
// image and a GIF are an exact frame or stretch of it, with nothing new to approve. The same film
// in another shape isn't one of them: that is shapes.ts.
import { existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { writeWhole } from "./files.ts";
import { seal, sealed } from "./seal.ts";
import { SHAPES, type Shape } from "./shapes.ts";

/** A piece that is a film of its own. The ending is one more moment: it's there if it is listed. */
export type FilmPiece = { kind: "short" | "clip"; beats: string[]; shape: Shape };
/** A piece taken as it is from the video. `to` is the frame after the last one, as in a beat. */
export type TakenPiece =
  { kind: "image"; frame: number } | { kind: "gif"; from: number; to: number };
export type AskedPiece = FilmPiece | TakenPiece;
export type Piece = AskedPiece & { name: string };

/** What is known of the video they come from: its length and its moments, in order. */
export type Whole = { frames: number; beats: readonly { id: string }[] };

type FilmRecord = FilmPiece & { of: string; at: string };
type Campaign = { pieces: Piece[]; at: string };

export const isFilmPiece = <P extends AskedPiece>(p: P): p is P & FilmPiece =>
  p.kind === "short" || p.kind === "clip";

/** The name of a piece, that says whose it is; the second of its kind and on carry a number. */
export function pieceName(name: string, kind: AskedPiece["kind"], n = 1): string {
  const called = n > 1 ? `${kind}-${String(n)}` : kind;
  return `${name.slice(0, 41 - called.length - 1).replace(/-+$/, "")}-${called}`;
}

// ── The sealed records ────────────────────────────────────────────────────────

const campaignFile = (workDir: string, name: string) => join(workDir, name, "campaign.json");
const pieceFile = (workDir: string, film: string) => join(workDir, film, "piece.json");

/** The seal covers all that the record says and the folder it is in. */
const statement = (what: "campaign" | "piece", folder: string, said: object) =>
  `${what}:${folder}:${JSON.stringify(said)}`;

function keep(file: string, what: "campaign" | "piece", folder: string, said: object) {
  const mark = seal(statement(what, folder, said));
  writeWhole(file, JSON.stringify({ ...said, seal: mark }, null, 2) + "\n");
}

/** What a record says, or null if it is missing, damaged or not sealed for that folder. */
function kept(file: string, what: "campaign" | "piece", folder: string): object | null {
  try {
    const { seal: mark, ...said } = JSON.parse(readFileSync(file, "utf8")) as { seal: unknown };
    return sealed(statement(what, folder, said), mark) ? said : null;
  } catch {
    return null;
  }
}

const listed = (workDir: string, name: string): Piece[] =>
  (kept(campaignFile(workDir, name), "campaign", name) as Campaign | null)?.pieces ?? [];

/** The piece this film is and the video it comes from, when the person asked for it. */
export function pieceOf(workDir: string, film: string): (FilmPiece & { of: string }) | null {
  const r = kept(pieceFile(workDir, film), "piece", film) as FilmRecord | null;
  return r && { of: r.of, kind: r.kind, beats: r.beats, shape: r.shape };
}

/** The pieces asked for of a video, in the order they were asked for. */
export const piecesOf = (workDir: string, name: string): Piece[] =>
  listed(workDir, name).filter((p) => !isFilmPiece(p) || pieceOf(workDir, p.name)?.of === name);

// ── Asking for them ───────────────────────────────────────────────────────────

/** Only what a piece is, always in the same order, whatever else came with it. */
function only(p: AskedPiece): AskedPiece {
  if (isFilmPiece(p)) return { kind: p.kind, beats: [...p.beats], shape: p.shape };
  return p.kind === "image"
    ? { kind: p.kind, frame: p.frame }
    : { kind: p.kind, from: p.from, to: p.to };
}
const same = (a: AskedPiece, b: AskedPiece) => JSON.stringify(only(a)) === JSON.stringify(only(b));

/** Why a piece can't come from that video, or null if it can. */
function wrongWith(p: AskedPiece, { frames, beats }: Whole): string | null {
  const isFrame = (n: number) => Number.isInteger(n) && n >= 0 && n < frames;
  if (p.kind === "image")
    return isFrame(p.frame) ? null : `The video has no frame ${String(p.frame)}.`;
  if (p.kind === "gif")
    return isFrame(p.from) && isFrame(p.to - 1) && p.from < p.to
      ? null
      : `The video has no stretch from frame ${String(p.from)} to ${String(p.to)}.`;
  if (!Object.hasOwn(SHAPES, p.shape)) return `There is no shape "${p.shape}".`;
  if (!p.beats.length) return `A ${p.kind} needs at least one moment of the video.`;
  const ids = beats.map((b) => b.id);
  const strange = p.beats.filter((id) => !ids.includes(id));
  if (strange.length) return `The video has no moment ${strange.join(", ")}.`;
  if (ids.filter((id) => p.beats.includes(id)).join() !== p.beats.join())
    return `The moments of a ${p.kind} go in the video's order, each one once.`;
  return null;
}

/**
 * Records the pieces the person asked for of `name`, next to the ones they asked for before. All
 * of them or none. One that was already asked for is the same piece, not another.
 */
export function askPieces(
  workDir: string,
  name: string,
  whole: Whole,
  asked: readonly AskedPiece[],
): { ok: true; pieces: Piece[] } | { ok: false; errors: { path: string; message: string }[] } {
  const errors = asked.flatMap((p, i) => {
    const message = wrongWith(p, whole);
    return message ? [{ path: `pieces.${String(i)}`, message }] : [];
  });
  if (errors.length) return { ok: false, errors };

  mkdirSync(join(workDir, name), { recursive: true });
  const at = new Date().toISOString();
  const all = piecesOf(workDir, name);
  // An image and a GIF have no folder that holds their name: the campaigns do, also the others'.
  const taken = new Set(readdirSync(workDir).flatMap((d) => listed(workDir, d).map((p) => p.name)));
  const pieces = asked.map((ask): Piece => {
    const before = all.find((p) => same(p, ask));
    if (before) return before;
    for (let n = 1; ; n++) {
      const film = pieceName(name, ask.kind, n);
      // Its own record, left by a request that was cut short, is this same piece.
      const own = pieceOf(workDir, film);
      const mine = own?.of === name && same(own, ask);
      if (!mine && (taken.has(film) || existsSync(join(workDir, film)))) continue;
      const piece = { name: film, ...only(ask) };
      if (isFilmPiece(ask) && !mine) {
        mkdirSync(join(workDir, film));
        keep(pieceFile(workDir, film), "piece", film, { of: name, ...only(ask), at });
      }
      taken.add(film);
      all.push(piece);
      return piece;
    }
  });
  keep(campaignFile(workDir, name), "campaign", name, { pieces: all, at });
  return { ok: true, pieces };
}
