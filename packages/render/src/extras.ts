// What a film gives besides its video: one of its frames as an image, and a stretch of it as a GIF.
// Both are the film as it is, nothing is written again for them. That is why the approval they need
// is the film's own, and it isn't checked here: whoever calls this checks that the film is approved
// and hasn't changed since.
import { randomBytes } from "node:crypto";
import { mkdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { renderMedia, renderStill, selectComposition } from "@remotion/renderer";
import { cancelOf, goOn, stoppable } from "./cancel.js";
import type { Stretch } from "./cuts.js";
import { PlainError } from "./plain-error.js";
import { onPort } from "./port.js";
import { chromiumOptions } from "./sheet.js";
import type { VideoOptions } from "./video.js";

/** The film, given as to `renderVideo`, and the file to write. */
type FromFilm = Omit<VideoOptions, "draft" | "onProgress">;

export type ImageOptions = FromFilm & {
  /** Which frame, counted from 0. */
  frame: number;
};
export type GifOptions = FromFilm & {
  /** The frames it plays, [from, to), counted from 0. */
  stretch: Stretch;
  onProgress?: (progress: number) => void;
};

/** What was written. */
export type ImageMade = { width: number; height: number };
export type GifMade = ImageMade & { frames: number; fps: number; seconds: number; bytes: number };

/** A GIF weighs by its seconds, its frames and its pixels, so each has a limit. */
export const GIF_SECONDS = 8;
/** Frames a second, at most: a film's 30 come down to 15, one of every two. */
export const GIF_FPS = 15;
/** Its area: 800x450 when it is wide, 450x800 when it is tall, 600x600 when it is square. */
export const GIF_PIXELS = 800 * 450;

type Film = { width: number; height: number; fps: number; durationInFrames: number };

/** Refuses a frame the film doesn't have. */
export function checkFrame(frame: number, film: Film): void {
  if (!Number.isInteger(frame) || frame < 0 || frame >= film.durationInFrames)
    throw new PlainError(
      `Frame ${String(frame)} isn't in the film: its frames go from 0 to ${String(film.durationInFrames - 1)}.`,
    );
}

/** How a stretch is made a GIF, inside the limits and in the film's own shape, or why it can't be. */
export function gifPlan(
  [from, to]: Stretch,
  film: Film,
): { scale: number; everyNthFrame: number; made: Omit<GifMade, "bytes"> } {
  const said = `from ${String(from)} to ${String(to)}`;
  if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to > film.durationInFrames)
    throw new PlainError(
      `The stretch ${said} isn't in the film: it starts at frame 0 and ends at ${String(film.durationInFrames)}.`,
    );
  if (to <= from)
    throw new PlainError(`The stretch ${said} is empty: it has to end after it starts.`);
  const long = (to - from) / film.fps;
  if (long > GIF_SECONDS)
    throw new PlainError(
      `A GIF lasts ${String(GIF_SECONDS)} seconds at most, and the stretch ${said} lasts ${long.toFixed(2)}. Choose a shorter one.`,
    );
  // One scale for both sides, so it is never stretched; and never larger than the film.
  const scale = Math.min(1, Math.sqrt(GIF_PIXELS / (film.width * film.height)));
  const everyNthFrame = Math.ceil(film.fps / GIF_FPS);
  const frames = Math.ceil((to - from) / everyNthFrame);
  const fps = film.fps / everyNthFrame;
  return {
    scale,
    everyNthFrame,
    made: {
      width: Math.round(film.width * scale),
      height: Math.round(film.height * scale),
      frames,
      fps,
      seconds: frames / fps,
    },
  };
}

/** Writes a file at once: cut short, the one there before stays, never half of the new one. */
export function writeMade(out: string, made: Buffer | null, signal?: AbortSignal): void {
  goOn(signal);
  if (!made?.length) throw new Error(`Nothing was rendered for ${out}.`);
  mkdirSync(dirname(out), { recursive: true });
  const part = `${out}.${randomBytes(4).toString("hex")}.part`;
  try {
    writeFileSync(part, made);
    renameSync(part, out);
  } finally {
    rmSync(part, { force: true });
  }
}

/** What both renders take, and the film's size and length. */
async function open({ serveUrl, input, extra = {}, composition: id_, onLog, signal }: FromFilm) {
  const inputProps = { ...input, ...extra };
  const id = id_ ?? (input.kind === "film" ? "Film" : "Scene");
  const composition = await onPort((port) =>
    selectComposition({ port, serveUrl, id, inputProps, chromiumOptions }),
  );
  goOn(signal);
  return {
    composition,
    serveUrl,
    inputProps,
    chromiumOptions,
    ...cancelOf(signal),
    ...(onLog && {
      onBrowserLog: (log: { text: string }) => {
        onLog(log.text);
      },
    }),
  };
}

/** Renders one frame of the film to a PNG, at the film's full size. */
export function renderImage(o: ImageOptions): Promise<ImageMade> {
  return stoppable(o.signal, async () => {
    const film = await open(o);
    checkFrame(o.frame, film.composition);
    const { buffer } = await onPort((port) =>
      renderStill({ ...film, port, frame: o.frame, imageFormat: "png" }),
    );
    writeMade(o.out, buffer, o.signal);
    return { width: film.composition.width, height: film.composition.height };
  });
}

/** Renders a stretch of the film to a GIF that plays again and again, at the film's speed. */
export function renderGif(o: GifOptions): Promise<GifMade> {
  return stoppable(o.signal, async () => {
    const film = await open(o);
    const { scale, everyNthFrame, made } = gifPlan(o.stretch, film.composition);
    const [from, to] = o.stretch;
    const { onProgress } = o;
    const { buffer } = await onPort((port) =>
      renderMedia({
        ...film,
        port,
        codec: "gif",
        // The renderer draws a video's frames as JPEG: their noise makes a GIF over twice as heavy.
        imageFormat: "png",
        // The renderer's own range counts its last frame in.
        frameRange: [from, to - 1],
        everyNthFrame,
        scale,
        ...(onProgress && {
          onProgress: (p: { progress: number }) => {
            onProgress(p.progress);
          },
        }),
      }),
    );
    writeMade(o.out, buffer, o.signal);
    return { ...made, bytes: buffer?.length ?? 0 };
  });
}
