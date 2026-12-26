// The renderer hands each frame of a video with transparency over as a PNG that says its colors
// have a gamma of 2.2. They don't: they are the video's own. The browser believes it and draws the
// dark ones darker, so a subject cut out of a video changed color against the same video behind it.

const SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];
/** What a PNG says of its colors: without them the browser draws them as they are. */
const SAYS = new Set(["gAMA", "cHRM", "sRGB", "iCCP", "cICP"]);

/** A PNG without what it says of its colors; anything else, as it was. */
export function untagged(file: Uint8Array): Uint8Array {
  if (SIGNATURE.some((b, i) => file[i] !== b)) return file;
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
  const kept: Uint8Array[] = [file.subarray(0, 8)];
  let at = 8;
  while (at + 12 <= file.length) {
    const end = at + 12 + view.getUint32(at);
    if (end > file.length) break;
    const name = String.fromCharCode(...file.subarray(at + 4, at + 8));
    if (!SAYS.has(name)) kept.push(file.subarray(at, end));
    at = end;
  }
  // Cut short: it isn't ours to mend.
  if (at !== file.length) return file;
  const out = new Uint8Array(kept.reduce((n, k) => n + k.length, 0));
  let to = 0;
  for (const k of kept) {
    out.set(k, to);
    to += k.length;
  }
  return out;
}

/** Whether a request is for a frame of a video with transparency, from the renderer's own server. */
export function asksForCutout(url: string): boolean {
  const { pathname, searchParams } = new URL(url, "http://localhost");
  return pathname.endsWith("/proxy") && searchParams.get("transparent") === "true";
}

/** From here on, the page gets the frames of videos with transparency in their own colors. */
export function keepCutoutColors(page: { fetch: typeof fetch }): void {
  const ask = page.fetch.bind(page);
  page.fetch = async (input, init) => {
    const answer = await ask(input, init);
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (!answer.ok || !asksForCutout(url)) return answer;
    const bytes = untagged(new Uint8Array(await answer.arrayBuffer()));
    return new Response(bytes as Uint8Array<ArrayBuffer>, {
      status: answer.status,
      headers: { "Content-Type": answer.headers.get("Content-Type") ?? "image/png" },
    });
  };
}
