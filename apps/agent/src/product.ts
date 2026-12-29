// What a product's films taught: what the person answered in the ones they approved, so that the
// next film of the same product doesn't ask it again. One file per product, that can be read and
// changed by hand. It fills in answers and approves nothing: the person sees it all before a film
// starts, and can change it there.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { isIP } from "node:net";
import { join } from "node:path";
import { z } from "zod";
import {
  AVOID_MOST,
  Basics,
  chosenBasics,
  loadBasics,
  type Remembered,
  rejections,
} from "./basics.ts";
import { referenceDir } from "./film.ts";
import { writeWhole } from "./files.ts";
import { namesPage, plainName, startOf } from "./start.ts";

/** What holds from one film of a product to the next. The rest belongs to each film. */
const FIELDS = [
  "sound",
  "voice",
  "music",
  "language",
  "audience",
  "tone",
  "colors",
  "ask",
] as const;
type Field = (typeof FIELDS)[number];

/** An answer, the film it was given for, and when. */
const Answered = z.looseObject({ value: z.unknown(), from: z.string(), at: z.string() });
const Avoided = z.looseObject({ what: z.string().trim().min(1), from: z.string(), at: z.string() });
/** A change of a repository that a film already told. */
const Told = z.looseObject({
  repo: z.string(),
  hash: z.string(),
  pr: z.number().optional(),
  film: z.string(),
  at: z.string(),
});
export type Told = z.infer<typeof Told>;

/** The ones that can be read: a file changed by hand loses only what is wrong in it. */
const readable = <T extends z.ZodType>(one: T) =>
  z
    .array(z.unknown())
    .catch([])
    .transform((all) =>
      all.flatMap((v) => {
        const r = one.safeParse(v);
        return r.success ? [r.data] : [];
      }),
    );

const Product = z.looseObject({
  v: z.literal(1),
  id: z.string(),
  name: z.string().trim().min(1),
  hosts: readable(z.string()),
  answers: z
    .record(z.string(), z.unknown())
    .catch({})
    .transform((all) =>
      Object.fromEntries(
        Object.entries(all).flatMap(([k, v]) => {
          const r = Answered.safeParse(v);
          return r.success ? [[k, r.data] as const] : [];
        }),
      ),
    ),
  avoid: readable(Avoided),
  told: readable(Told),
  /** By film reference, the answers already learned: approving them again teaches nothing new. */
  learned: z.record(z.string(), z.string()).catch({}),
});
export type Product = z.infer<typeof Product>;

const productsDir = (workDir: string) => join(workDir, ".products");
const file = (workDir: string, id: string) => join(productsDir(workDir), `${id}.json`);

function load(workDir: string, id: string): Product | null {
  try {
    const r = Product.safeParse(JSON.parse(readFileSync(file(workDir, id), "utf8")));
    // The file's name is the product's, whatever is written in it.
    return r.success ? { ...r.data, id } : null;
  } catch {
    return null;
  }
}

/** Every product with something remembered. A damaged file is passed over, and left as it is. */
export function products(workDir: string): Product[] {
  let files: string[];
  try {
    files = readdirSync(productsDir(workDir));
  } catch {
    return [];
  }
  return files
    .filter((f) => f.endsWith(".json"))
    .sort()
    .flatMap((f) => load(workDir, f.slice(0, -".json".length)) ?? []);
}

export function saveProduct(workDir: string, product: Product): void {
  mkdirSync(productsDir(workDir), { recursive: true });
  writeWhole(file(workDir, product.id), JSON.stringify(product, null, 2) + "\n");
}

/** Sites where each address is somebody else's: being on one doesn't make two pages one product. */
const SHARED = new Set(
  "github.com gitlab.com bitbucket.org npmjs.com pypi.org huggingface.co apps.apple.com play.google.com docs.google.com sites.google.com figma.com medium.com producthunt.com youtube.com instagram.com linkedin.com x.com".split(
    " ",
  ),
);

/** The site a film's page is on, when it says whose it is; null on this computer or a shared site. */
function hostOf(workDir: string, reference: string): string | null {
  try {
    const { url } = JSON.parse(
      readFileSync(join(referenceDir(workDir, reference), "dna.json"), "utf8"),
    ) as { url?: string };
    if (!url) return null;
    const host = new URL(url).hostname.toLowerCase().replace(/^www\./, "");
    const here = !host.includes(".") || /\.(localhost|local|internal|test)$/.test(host);
    return here || isIP(host) || host.startsWith("[") || SHARED.has(host) ? null : host;
  } catch {
    return null;
  }
}

const sameName = (a: string, b: string) => plainName(a) === plainName(b);
/** Known only by its site: nobody has said its name yet. */
const unnamed = (p: Product) => p.hosts.some((h) => sameName(h, p.name));
const names = (name: string, host: string) => namesPage(name, `https://${host}`);
/** The only one there is: with two that could be it, neither is. */
const only = (all: Product[]) => (all.length === 1 ? (all[0] ?? null) : null);

const idFor = (workDir: string, name: string) => {
  const id =
    plainName(name)
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "product";
  let free = id;
  for (let n = 2; existsSync(file(workDir, free)); n++) free = `${id}-${String(n)}`;
  return free;
};

const newest = <T extends { at: string }>(all: T[]) =>
  [...all].sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));

/** Two records that turned out to be one product: the newest answer of each. */
function joined(a: Product, b: Product): Product {
  const answers = { ...a.answers };
  for (const [k, v] of Object.entries(b.answers))
    if (!answers[k] || answers[k].at < v.at) answers[k] = v;
  return {
    ...a,
    hosts: [...new Set([...a.hosts, ...b.hosts])],
    answers,
    avoid: newest([...a.avoid, ...b.avoid]).filter(
      (v, i, all) => all.findIndex((o) => sameName(o.what, v.what)) === i,
    ),
    told: [...a.told, ...b.told],
    learned: { ...b.learned, ...a.learned },
  };
}

/**
 * The product a film is of: the one the person named, or the one its page belongs to. Null when
 * they said neither. `absorbs` is the record of its site alone, now that it has a name.
 */
function find(
  workDir: string,
  reference: string,
): { product: Product; absorbs: string | null } | null {
  const name = startOf(referenceDir(workDir, reference))?.product;
  const host = hostOf(workDir, reference);
  if (!name && !host) return null;
  const all = products(workDir);
  const onHost = host ? (all.find((p) => p.hosts.includes(host)) ?? null) : null;
  const fresh = (called: string): Product => ({
    v: 1,
    id: idFor(workDir, called),
    name: called,
    hosts: [],
    answers: {},
    avoid: [],
    told: [],
    learned: {},
  });
  // A site that is already a named product's stays with it.
  const withHost = (p: Product): Product =>
    host && !onHost && !p.hosts.includes(host) ? { ...p, hosts: [...p.hosts, host] } : p;

  if (!name) {
    if (!host) return null;
    const known =
      onHost ?? only(all.filter((p) => p.hosts.length === 0 && names(p.name, host))) ?? fresh(host);
    return { product: withHost(known), absorbs: null };
  }
  const byName = all.find((p) => sameName(p.name, name)) ?? null;
  const bySite = onHost
    ? unnamed(onHost)
      ? onHost
      : null
    : byName
      ? null
      : only(all.filter((p) => unnamed(p) && p.hosts.some((h) => names(name, h))));
  if (byName && bySite && byName.id !== bySite.id)
    return { product: joined(byName, bySite), absorbs: bySite.id };
  if (byName) return { product: withHost(byName), absorbs: null };
  return { product: withHost(bySite ? { ...bySite, name } : fresh(name)), absorbs: null };
}

/** The product a film is of, with what is remembered of it; null when nobody said which. */
export const productOf = (workDir: string, reference: string): Product | null =>
  find(workDir, reference)?.product ?? null;

function keep(workDir: string, { product, absorbs }: NonNullable<ReturnType<typeof find>>) {
  saveProduct(workDir, product);
  if (absorbs) rmSync(file(workDir, absorbs), { force: true });
}

/** An answer worth keeping: one that says something, and that a new film can have. */
function worth(field: Field, value: unknown): boolean {
  const r = Basics.shape[field].safeParse(value);
  if (!r.success || r.data === undefined) return false;
  const v = r.data;
  if (field === "sound") return v !== "own";
  // With a track, it is that film's: the next one is asked.
  if (field === "music") return v === false;
  return typeof v === "string" || Array.isArray(v) ? v.length > 0 : Object.keys(v).length > 0;
}

/** What a film asked that holds for the product: an edit asks less, and its sound is its video's. */
function asksOf(basics: Basics, edit: boolean): Field[] {
  if (!edit) return FIELDS.filter((f) => f !== "voice" || basics.sound === "voice");
  const does = (...kinds: string[]) => (basics.edits ?? []).some((e) => kinds.includes(e));
  const large = does("behind", "graphics");
  const words = large || does("captions") || basics.sound === "voice";
  return [
    "tone",
    "ask",
    ...(words ? (["language"] as const) : []),
    ...(large ? (["colors"] as const) : []),
  ];
}

/**
 * Learns what the person answered for a film they have just approved. The last film approved wins,
 * answer by answer; what they don't want to see adds up, and goes only if they took it out.
 */
export function learn(workDir: string, reference: string, film: string): void {
  const chosen = chosenBasics(workDir, reference);
  const found = chosen && find(workDir, reference);
  if (!found || found.product.learned[reference] === chosen.at) return;
  const { product } = found;
  const { basics, facts } = chosen;
  const saved = loadBasics(workDir, reference);
  const shown = saved?.remembered?.fields ?? [];
  const now = { from: film, at: new Date().toISOString() };

  const answers = new Map(Object.entries(product.answers));
  for (const f of asksOf(basics, facts.edit)) {
    if (worth(f, basics[f])) answers.set(f, { value: basics[f], ...now });
    // Left empty, it is asked again. An edit empties only what it showed as remembered.
    else if (!facts.edit || shown.includes(f)) answers.delete(f);
  }

  const said = rejections(basics.avoid);
  const has = (all: string[], what: string) => all.some((w) => sameName(w, what));
  // What this request took out was shown too: it stays only if they put it back.
  const offered = [
    ...(shown.includes("avoid") ? rejections(saved?.start.avoid) : []),
    ...(saved?.remembered?.dropped ?? []),
  ];
  const kept = product.avoid.filter((a) => has(said, a.what) || !has(offered, a.what));
  const added = said.filter(
    (w) =>
      !has(
        kept.map((a) => a.what),
        w,
      ),
  );
  keep(workDir, {
    ...found,
    product: {
      ...product,
      answers: Object.fromEntries(answers),
      avoid: [...added.map((what) => ({ what, ...now })), ...kept],
      learned: { ...product.learned, [reference]: chosen.at },
    },
  });
}

/**
 * What is remembered that counts for a film; null when there is nothing. An answer that is no
 * longer valid is left out by itself.
 */
export function rememberedFor(
  workDir: string,
  reference: string,
  edit: boolean,
): Remembered | null {
  const product = productOf(workDir, reference);
  if (!product) return null;
  // An edit has the sound of its video, and never shows who it is for.
  const fields = FIELDS.filter((f) => !edit || (f !== "sound" && f !== "audience"));
  const answers = Object.fromEntries(
    fields.flatMap((f) => {
      const value = product.answers[f]?.value;
      return worth(f, value) ? [[f, Basics.shape[f].parse(value)]] : [];
    }),
  ) as Remembered["answers"];
  const avoid = newest(product.avoid)
    .map((a) => a.what)
    .filter((w) => w.length <= AVOID_MOST);
  return Object.keys(answers).length || avoid.length
    ? { product: product.name, answers, avoid }
    : null;
}

/** Notes that a film told a change of a repository, so it isn't proposed as new. */
export function markTold(
  workDir: string,
  reference: string,
  told: { repo: string; hash: string; pr?: number; film: string },
): void {
  const found = find(workDir, reference);
  if (!found) return;
  const { product } = found;
  if (product.told.some((t) => t.repo === told.repo && t.hash === told.hash)) return;
  keep(workDir, {
    ...found,
    product: { ...product, told: [...product.told, { ...told, at: new Date().toISOString() }] },
  });
}

const SOUNDS = { muted: "it works with no sound", voice: "a voice narrates it", own: "" };
const VOICES = { any: "", woman: "a woman's voice", man: "a man's voice", mine: "your own voice" };

/**
 * What is remembered, in one line for the person. Said before anyone has looked at what this
 * request changes of it, so it tells how it was, never how this film will be.
 */
export function rememberedInWords({ product, answers: a, avoid }: Remembered): string {
  const parts = [
    a.language ? `in ${a.language}` : "",
    a.audience ? `for ${a.audience}` : "",
    a.tone ? `it feels ${a.tone.join(" and ")}` : "",
    a.sound ? SOUNDS[a.sound] : "",
    a.voice ? VOICES[a.voice] : "",
    a.music === false ? "no music" : "",
    a.colors ? `words in ${Object.values(a.colors).join(" and ")}` : "",
    a.ask ? `at the end: ${a.ask}` : "",
    avoid.length ? `not to be seen: ${avoid.join(", ")}` : "",
  ].filter(Boolean);
  return `This is how the films of ${product} you approved before were: ${parts.join("; ")}. Where you ask for something else now, what you ask for now counts. You see it all before this one starts, and can change it.`;
}
