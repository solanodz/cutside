import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { type Basics, chosenBasics, loadBasics, type SavedBasics } from "../src/basics.ts";
import { learn, markTold, productOf, products, rememberedFor } from "../src/product.ts";
import { namesProduct, startOf } from "../src/start.ts";
import { askBasics, chooseBasics, readPage, startFilm, type ToolContext } from "../src/tools.ts";

process.env.CUTSIDE_SEAL_KEY = join(mkdtempSync(join(tmpdir(), "cutside-key-")), "seal.key");

let ctx: ToolContext;
let video: string;
beforeEach(() => {
  const home = mkdtempSync(join(tmpdir(), "cutside-product-"));
  mkdirSync(join(home, "bundle", "public", "fonts"), { recursive: true });
  video = join(home, "talk.mov");
  writeFileSync(video, "a video");
  ctx = {
    workDir: join(home, "work"),
    publicDir: () => Promise.resolve(join(home, "bundle", "public")),
    takeVideo: (_: string, to: string, poster: string) => {
      writeFileSync(to, "");
      writeFileSync(poster, "");
      return Promise.resolve({ width: 1920, height: 1080, seconds: 19, sound: true, hdr: false });
    },
    extract: (url: string, dir: string) => {
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, "text.txt"), "Boats by the hour.");
      writeFileSync(
        join(dir, "dna.json"),
        JSON.stringify({
          url,
          colors: { backgrounds: [], text: [] },
          type: [],
          radii: [],
          fonts: [],
          components: [],
          content: null,
          motion: { easings: [], durations: [], reveals: [] },
          media: { images: [], svgs: [], videos: [] },
          measured: null,
          screens: [],
        }),
      );
      return Promise.resolve();
    },
  } as unknown as ToolContext;
});

type From = { product?: string; url?: string; edit?: boolean };
/** What the person asks for: with the product's name and its page, when there are. */
const start = (name: string, { product, url, edit }: From = {}) =>
  startFilm(ctx, {
    name,
    goal: edit ? "edit" : "film",
    asked: `A film about boats${product ? ` for ${product}` : ""}${url ? `, from ${url}` : ""}`,
    ...(product ? { product } : {}),
    ...(url ? { url } : {}),
    ...(edit ? { videos: [{ path: video }] } : {}),
  });
const ask = async (name: string, understood: object = {}): Promise<SavedBasics> => {
  const r = await askBasics(ctx, name, {
    statement: "A film about boats.",
    language: "English",
    ...understood,
  });
  expect(r).toMatchObject({ proposed: true });
  const saved = loadBasics(ctx.workDir, name);
  if (!saved) throw new Error("Nothing was saved.");
  return saved;
};
/** A whole film: asked for, answered, and approved. */
const made = async (name: string, from: From, choice: Partial<Basics>, understood: object = {}) => {
  expect(await start(name, from)).toMatchObject({ started: true });
  await ask(name, understood);
  expect(chooseBasics(ctx, name, choice)).toMatchObject({ chosen: true });
  learn(ctx.workDir, name, name);
};
const FIRST: Partial<Basics> = {
  places: ["site"],
  length: 20,
  sound: "voice",
  voice: "woman",
  music: false,
  language: "Spanish",
  audience: "People who sail",
  tone: ["calm", "warm"],
  colors: { words: "#f2f1ec" },
  must: "The price",
  ask: "Book a boat",
  avoid: "Bounces; Hype words",
};
const ACME = { product: "Acme" };
const file = (id: string) => join(ctx.workDir, ".products", `${id}.json`);

describe("the name of a product", () => {
  it("is one the person said, whole", () => {
    expect(namesProduct("Un video para CAFÉ  Luna.", "Cafe Luna")).toBe(true);
    expect(namesProduct("a film of Acme's boats", "Acme")).toBe(true);
    expect(namesProduct("a film of acmeology", "Acme")).toBe(false);
    expect(namesProduct("为小米手机做视频", "小米")).toBe(true);
    expect(namesProduct("a film", "?")).toBe(false);
  });

  it("is refused before anything is made when they didn't", async () => {
    const asked = "A film about boats";
    expect(
      await startFilm(ctx, { name: "one", goal: "film", asked, product: "Acme" }),
    ).toMatchObject({ started: false, error: expect.stringContaining("Acme") as string });
    expect(existsSync(join(ctx.workDir, ".references", "one"))).toBe(false);
  });

  it("stays with the film when more is given for it", async () => {
    await start("one", ACME);
    await startFilm(ctx, { name: "one", goal: "film", asked: "Make it green" });
    await readPage(ctx, "one", "https://boats.com", "use boats.com");
    expect(startOf(join(ctx.workDir, ".references", "one"))?.product).toBe("Acme");
  });
});

describe("the next film of a product", () => {
  it("starts from what was answered in the one approved", async () => {
    await made("first", ACME, FIRST);
    const r = (await start("second", ACME)) as { toThePerson: string[] };
    expect(r.toThePerson.join()).toMatch(/films of Acme.*Spanish.*Bounces/);
    const saved = await ask("second", { places: ["site"], said: ["places"] });
    expect(saved.said).toEqual(["places"]);
    expect(saved.remembered?.product).toBe("Acme");
    // What is left to ask is the length, what can't be left out, and what it is made from.
    expect([...(saved.remembered?.fields ?? [])].sort()).toEqual(
      ["ask", "audience", "avoid", "colors", "language", "music", "sound", "tone", "voice"].sort(),
    );
    expect(saved.start).toMatchObject({
      language: "Spanish",
      sound: "voice",
      voice: "woman",
      length: "auto",
      avoid: "Bounces; Hype words",
    });
    expect(saved.start).not.toHaveProperty("must");
    // The person still has to answer.
    expect(chosenBasics(ctx.workDir, "second")).toBeNull();
  });

  it("is told by the request first, then by what is remembered, then by a guess", async () => {
    await made("first", ACME, FIRST);
    await start("second", ACME);
    const saved = await ask("second", {
      language: "Portuguese",
      tone: ["bold"],
      avoid: "Blue",
      said: ["language", "avoid"],
    });
    expect(saved.start).toMatchObject({
      language: "Portuguese",
      tone: ["calm", "warm"],
      avoid: "Blue; Bounces; Hype words",
    });
    expect(saved.remembered?.fields).not.toContain("language");
  });

  it("is as before with nothing remembered, or no product", async () => {
    await made("first", {}, FIRST);
    expect(products(ctx.workDir)).toEqual([]);
    const r = (await start("second")) as { toThePerson: string[] };
    expect(r.toThePerson).toHaveLength(1);
    expect(await ask("second")).not.toHaveProperty("remembered");
  });

  it("learns nothing from a film that wasn't approved", async () => {
    await start("first", ACME);
    await ask("first");
    chooseBasics(ctx, "first", FIRST);
    await start("second", ACME);
    expect(await ask("second")).not.toHaveProperty("remembered");
    // Nor from one approved with nothing answered.
    learn(ctx.workDir, "second", "second");
    expect(products(ctx.workDir)).toEqual([]);
  });
});

describe("what this request asks for and they didn't want to see before", () => {
  const BEFORE = { ...FIRST, avoid: "Bounces; Blue; Hype words" };
  const remembers = () => rememberedFor(ctx.workDir, "second", false)?.avoid;
  const second = async (understood: object) => {
    await made("first", ACME, BEFORE);
    await start("second", ACME);
    return ask("second", understood);
  };

  it("goes by itself, and the rest stays", async () => {
    const saved = await second({ wantsNow: ["blue "] });
    expect(saved.start.avoid).toBe("Bounces; Hype words");
    expect(saved.remembered).toMatchObject({ product: "Acme", dropped: ["Blue"] });
    expect(saved.remembered?.fields).toContain("avoid");
  });

  it("can be several, or all of it, next to what they don't want now", async () => {
    const some = await second({ wantsNow: ["Blue", "Bounces"], avoid: "Red", said: ["avoid"] });
    expect(some.start.avoid).toBe("Red; Hype words");
    expect(some.remembered?.dropped).toEqual(["Bounces", "Blue"]);
    const all = await ask("second", { wantsNow: ["Blue", "Bounces", "Hype words"] });
    expect(all.start).not.toHaveProperty("avoid");
    expect(all.remembered?.fields).not.toContain("avoid");
    expect(all.remembered?.dropped).toHaveLength(3);
  });

  it("is told to the agent when the film starts, and to the person when it is taken out", async () => {
    await made("first", ACME, BEFORE);
    expect(await start("second", ACME)).toMatchObject({
      remembered: { product: "Acme", avoid: ["Bounces", "Blue", "Hype words"] },
      toThePerson: [
        expect.any(String),
        expect.stringContaining("what you ask for now counts") as string,
      ],
    });
    const r = await askBasics(ctx, "second", {
      statement: "A blue film about boats.",
      language: "Spanish",
      wantsNow: ["Blue"],
    });
    // First of all, and next insists on it: what is said before a tool is called may be shortened.
    const { toThePerson, next } = r as { toThePerson: string[]; next: string };
    expect(toThePerson[0]).toMatch(/^"Blue".*you don't want to see.*put it back/);
    expect(next).toMatch(/first line.*put it back/);
    const page = readFileSync(join(ctx.workDir, ".basics", "second", "index.html"), "utf8");
    expect(page).toContain('"dropped":["Blue"]');
  });

  it("leaves what is said first as it was when nothing was taken out", async () => {
    await made("first", ACME, BEFORE);
    await start("second", ACME);
    const r = await askBasics(ctx, "second", { statement: "Boats at night.", language: "Spanish" });
    const { toThePerson, next } = r as { toThePerson: string[]; next: string };
    expect(toThePerson[0]).toContain("a few questions");
    expect(next).not.toContain("first line");
  });

  it("is refused when it isn't remembered, or they don't want it now either", async () => {
    await second({});
    const wrong = (understood: object) =>
      askBasics(ctx, "second", {
        statement: "A film of boats.",
        language: "Spanish",
        ...understood,
      });
    expect(await wrong({ wantsNow: ["Blue", "Green"] })).toMatchObject({
      proposed: false,
      errors: [
        {
          path: "wantsNow.1",
          message: expect.stringMatching(/"Green" isn't among.*"Bounces", "Blue"/) as string,
        },
      ],
    });
    expect(await wrong({ wantsNow: ["Blue"], avoid: "blue" })).toMatchObject({
      proposed: false,
      errors: [{ path: "wantsNow.0" }],
    });
    // What was asked before stands.
    expect(loadBasics(ctx.workDir, "second")?.start.avoid).toBe("Bounces; Blue; Hype words");
    // Nor is it let by when nothing is remembered at all.
    await start("other");
    expect(
      await askBasics(ctx, "other", {
        statement: "A film of boats.",
        language: "Spanish",
        wantsNow: ["Blue"],
      }),
    ).toMatchObject({ proposed: false, errors: [{ path: "wantsNow.0" }] });
  });

  it("is forgotten only once the film is approved", async () => {
    await second({ wantsNow: ["Blue"] });
    expect(chooseBasics(ctx, "second", {})).toMatchObject({ chosen: true });
    expect(remembers()).toContain("Blue");
    learn(ctx.workDir, "second", "second");
    expect(remembers()).toEqual(["Bounces", "Hype words"]);
  });

  it("is still remembered when they put it back", async () => {
    await second({ wantsNow: ["Blue", "Bounces"] });
    chooseBasics(ctx, "second", { avoid: "Hype words; Blue" });
    learn(ctx.workDir, "second", "second");
    expect(remembers()?.sort()).toEqual(["Blue", "Hype words"]);
  });
});

describe("what is remembered", () => {
  it("is what the last film approved said, and an answer left empty is asked again", async () => {
    await made("first", ACME, FIRST);
    await made("second", ACME, { tone: [], music: true, language: "English", colors: {} });
    const now = rememberedFor(ctx.workDir, "second", false);
    expect(now?.answers).toEqual({
      sound: "voice",
      voice: "woman",
      language: "English",
      audience: "People who sail",
      ask: "Book a boat",
    });
    // The first one approved again, in another shape, says nothing new.
    learn(ctx.workDir, "first", "first-square");
    expect(rememberedFor(ctx.workDir, "second", false)).toEqual(now);
  });

  it("adds up what they don't want to see, and drops what they took out", async () => {
    await made("first", ACME, FIRST);
    await made("second", ACME, { avoid: "Hype words; Sign up buttons" });
    expect(rememberedFor(ctx.workDir, "second", false)?.avoid).toEqual([
      "Sign up buttons",
      "Hype words",
    ]);
  });

  it("never cuts one in half to make it fit", async () => {
    await made("first", ACME, { avoid: `${"a".repeat(200)}; short` });
    await start("second", ACME);
    const saved = await ask("second", { avoid: "b".repeat(150) });
    expect(saved.start.avoid).toBe(`${"b".repeat(150)}; short`);
    // One there was no room for wasn't taken out.
    chooseBasics(ctx, "second", {});
    learn(ctx.workDir, "second", "second");
    expect(rememberedFor(ctx.workDir, "second", false)?.avoid).toContain("a".repeat(200));
  });

  it("isn't changed by an edit in what only an edit has", async () => {
    await made("first", ACME, FIRST);
    await start("cut", { ...ACME, edit: true });
    const saved = await ask("cut", { edits: ["silences"], language: "French" });
    expect(saved.start).toMatchObject({ sound: "own", length: "own", language: "Spanish" });
    expect(saved.start).not.toHaveProperty("audience");
    chooseBasics(ctx, "cut", { language: "French", audience: "Editors", music: true });
    learn(ctx.workDir, "cut", "cut");
    expect(rememberedFor(ctx.workDir, "first", false)?.answers).toMatchObject({
      sound: "voice",
      music: false,
      language: "Spanish",
      audience: "People who sail",
    });
  });

  it("isn't stopped by a damaged file, nor by an answer that is no longer valid", async () => {
    await made("first", ACME, FIRST);
    const whole = readFileSync(file("acme"), "utf8");
    writeFileSync(file("acme"), whole.replace('"calm"', '"gloomy"').replace('"Bounces"', "7"));
    const left = rememberedFor(ctx.workDir, "first", false);
    expect(left?.answers).not.toHaveProperty("tone");
    expect(left).toMatchObject({ answers: { language: "Spanish" }, avoid: ["Hype words"] });
    for (const broken of ["", "{", "[]", "null", '{"v":1}']) {
      writeFileSync(file("acme"), broken);
      expect(await start("second", ACME)).toMatchObject({ started: true });
      expect(await ask("second")).not.toHaveProperty("remembered");
    }
    // It is left as it was, for the person to mend.
    await made("third", ACME, FIRST);
    expect(readFileSync(file("acme"), "utf8")).toBe('{"v":1}');
    expect(rememberedFor(ctx.workDir, "third", false)).not.toBeNull();
  });

  it("opens answers from before there was any", async () => {
    await start("first", ACME);
    await ask("first");
    const old = join(ctx.workDir, ".basics", "first", "basics.json");
    expect(readFileSync(old, "utf8")).not.toContain("remembered");
    expect(chooseBasics(ctx, "first", FIRST)).toMatchObject({ chosen: true });
  });
});

describe("which product a film is of", () => {
  const PAGE = { url: "https://www.boats.com/prices" };

  it("is its page's site, or the name they said, and both are one once said together", async () => {
    await made("site", PAGE, { language: "Spanish", audience: "Sailors" });
    await made("named", { product: "Lakeside" }, { language: "English" });
    expect(products(ctx.workDir)).toHaveLength(2);
    await made("both", { ...PAGE, product: "Lakeside" }, {});
    expect(products(ctx.workDir)).toMatchObject([
      { name: "Lakeside", hosts: ["boats.com"], answers: { language: { value: "English" } } },
    ]);
    await start("again", { url: "https://boats.com" });
    expect(rememberedFor(ctx.workDir, "again", false)).toMatchObject({
      product: "Lakeside",
      answers: { audience: "Sailors" },
    });
  });

  it("finds by its name the one known only by its site", async () => {
    await made("site", { url: "https://acme.com" }, FIRST);
    await start("named", ACME);
    expect(rememberedFor(ctx.workDir, "named", false)?.answers.language).toBe("Spanish");
  });

  it("never mixes two, on one site or with names alike", async () => {
    await made("one", { ...PAGE, product: "Sails" }, { language: "Spanish" });
    await made("two", { ...PAGE, product: "Oars" }, { language: "English" });
    await made("three", { product: "Oars!" }, { language: "French" });
    expect(readdirSync(join(ctx.workDir, ".products"))).toHaveLength(3);
    expect(productOf(ctx.workDir, "one")?.answers.language?.value).toBe("Spanish");
    expect(productOf(ctx.workDir, "two")?.answers.language?.value).toBe("English");
  });

  it("takes a name on this computer, and on sites many share", async () => {
    for (const url of ["http://localhost:3000", "http://192.168.0.4", "https://github.com/a/b"]) {
      await start("local", { url });
      expect(productOf(ctx.workDir, "local")).toBeNull();
    }
    await made("mine", { url: "http://localhost:3000", product: "Acme" }, FIRST);
    expect(products(ctx.workDir)).toMatchObject([{ name: "Acme", hosts: [] }]);
  });
});

it("notes once each change a film told", async () => {
  await start("first", ACME);
  const told = { repo: "acme", hash: "abc123", pr: 8, film: "first" };
  markTold(ctx.workDir, "first", told);
  markTold(ctx.workDir, "first", told);
  expect(productOf(ctx.workDir, "first")?.told).toMatchObject([told]);
});
