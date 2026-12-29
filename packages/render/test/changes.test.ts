import { Script } from "node:vm";
import { describe, expect, it } from "vitest";
import { changesPage, type ChangeShown } from "../src/index.js";

const base = (id: string) => ({
  id,
  title: `Title of ${id}`,
  date: "2026-12-22T23:59:51-03:00",
  commits: 1,
  why: `Why ${id} is here`,
});
const film = (id: string, over: Partial<ChangeShown & { verdict: "film" }> = {}): ChangeShown => ({
  ...base(id),
  verdict: "film",
  message: `What ${id} says`,
  quotes: [`words of ${id}`],
  ...over,
});
const line = (id: string): ChangeShown => ({ ...base(id), verdict: "line" });
const out = (id: string): ChangeShown => ({ ...base(id), verdict: "out" });
const page = (changes: ChangeShown[], name = "example") =>
  changesPage({ name, changes, faces: false });
/** What one group has in it. */
const group = (html: string, name: string) =>
  new RegExp(`data-group="${name}">([\\s\\S]*?)</(?:section|details)>`).exec(html)?.[1] ?? "";
const scriptOf = (html: string) => /<script>([\s\S]*)<\/script>/.exec(html)?.[1] ?? "";

describe("the changes page", () => {
  it("shows every change in its group, with its reason, to pick one and send it", () => {
    const html = page([out("c"), film("a", { pr: 8, commits: 3 }), line("b"), out("d")]);
    expect(html).toContain("Which change gets a film?");
    expect(html).toContain("4 changes");
    expect(html.match(/type="radio" name="change"/g)).toHaveLength(4);

    const films = group(html, "film");
    expect(films).toContain("What a says");
    expect(films).toContain("“words of a”");
    expect(films).toContain("Title of a");
    expect(films).toContain("Why a is here");
    // The day is the commit's own, not the one of where this runs.
    expect(films).toContain("PR 8 · Dec 22, 2026 · 3 commits");
    expect(films).not.toContain("Title of b");

    expect(group(html, "line")).toContain("Why b is here");
    expect(group(html, "line")).toContain('<p class="when">Dec 22, 2026 · 1 commit</p>');

    // Left out is folded, and all there.
    expect(html).toContain('<details class="group" data-group="out"><summary>Left out');
    for (const id of ["c", "d"]) {
      expect(group(html, "out")).toContain(`value="${id}"`);
      expect(group(html, "out")).toContain(`Why ${id} is here`);
    }
    expect(html).toContain('fetch("choice"');
    expect(html).toContain("body: () => ({ change: picked()?.value })");
  });

  it("says which ones an approved film already tells", () => {
    const html = page([
      film("a", { told: "safe-areas" }),
      film("b"),
      { ...out("c"), told: "cuts" },
    ]);
    expect(html.match(/class="told"/g)).toHaveLength(2);
    expect(group(html, "film")).toContain("Already told in safe-areas");
    expect(group(html, "out")).toContain("Already told in cuts");
  });

  it("picks nothing beforehand", () => {
    const html = page([film("a"), line("b"), out("c")]);
    expect(html).not.toMatch(/<input[^>]*\schecked/);
    expect(html).toContain('<button class="key main send" disabled>Send</button>');
    // Not even when there is only one.
    expect(page([film("a")])).not.toMatch(/<input[^>]*\schecked/);
  });

  it("keeps what a commit says as text, wherever it goes", () => {
    const bad = `</script><script>alert(1)</script>"><img src=x onerror="alert(2)">`;
    const all = { id: bad, title: bad, date: bad, why: bad, told: bad };
    const html = page(
      [
        film("a", { ...all, message: bad, quotes: [bad] }),
        { ...line("b"), ...all },
        { ...out("c"), ...all },
      ],
      bad,
    );
    expect(html.match(/<\/script>/g)).toHaveLength(1);
    expect(html.match(/<script>/g)).toHaveLength(1);
    expect(html).not.toContain("<img");
    expect(html).not.toContain('onerror="');
    expect(html).toContain('value="&lt;/script&gt;&lt;script&gt;alert(1)&lt;/script&gt;&quot;&gt;');
    // The page's script is the same whatever the commits say.
    expect(scriptOf(html)).toBe(scriptOf(page([film("a")])));
  });

  it("has a script that a browser can read", () => {
    const script = scriptOf(page([film("a"), line("b")]));
    expect(script).toContain("start(page)");
    expect(() => new Script(script)).not.toThrow();
  });

  it("says when none is worth a film, and still lets one be picked", () => {
    const html = page([line("a"), out("b")]);
    expect(html).toContain("found none worth a film");
    expect(html).not.toContain('data-group="film"');
    expect(html.match(/type="radio" name="change"/g)).toHaveLength(2);
  });

  it("has nothing to send when there are no changes", () => {
    const html = page([]);
    expect(html).toContain("There are no changes to show");
    expect(html).not.toContain('fetch("choice"');
    expect(() => new Script(scriptOf(html))).not.toThrow();
  });
});
