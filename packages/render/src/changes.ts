// The changes page: before there is a film, every change of a repository, in three groups. The ones
// worth a film, each with the words of the change it stands on, the ones a line is enough for, and
// the ones left out, folded. The agent says which is which and why; the person picks any of them.
import { choicePage, pickHtml } from "./choice.js";
import { esc } from "./page.js";

export type ChangeShown = {
  /** The commit's full hash: it is what the page sends. */
  id: string;
  /** Its pull request, when it came in one. */
  pr?: number;
  /** The change's own title, as its commit says it. */
  title: string;
  /** An ISO date, with its hour or without it. */
  date: string;
  /** How many commits it has. */
  commits: number;
  /** Why it is in its group. */
  why: string;
  /** The approved film that already tells it, by its name. */
  told?: string;
} & (
  | {
      verdict: "film";
      /** What its film would say. */
      message: string;
      /** The words of the change it stands on. */
      quotes: string[];
    }
  | { verdict: "line" | "out" }
);

export type ChangesPageInput = {
  /** The repository, by its name. */
  name: string;
  changes: ChangeShown[];
  /** Whether our faces sit next to the page, in fonts/. */
  faces: boolean;
};

const css = `
  .group { margin: 0 0 28px; } .group > :is(h3, summary) { padding: 0 4px 10px; font: 500 14px/1.4 var(--sans); letter-spacing: 0; text-transform: none; color: var(--text); } .group > :is(h3, summary) span { margin-left: 2px; font-weight: 400; color: var(--muted); font-variant-numeric: tabular-nums; }
  .films { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(260px, 100%), 1fr)); gap: 12px; } .rows { display: grid; gap: 8px; }
  .change { overflow-wrap: anywhere; } .change .why { font-size: 14px; line-height: 1.45; text-wrap: pretty; } .change .when { color: var(--muted); font-size: 13px; line-height: 1.45; font-variant-numeric: tabular-nums; }
  .change .told { font-size: 13px; line-height: 1.45; } .change .told::before { content: ""; display: inline-block; width: 7px; height: 7px; margin-right: 8px; border-radius: 2px; background: var(--done); vertical-align: 1px; }
  .tool .films .change { display: flex; flex-direction: column; gap: 14px; padding: 18px; } .films .message { font: 700 23px/1.15 var(--display); letter-spacing: -0.025em; text-wrap: balance; } .films .title { font-size: 14px; line-height: 1.45; }
  .films .quotes { margin: 0; padding: 10px 12px; list-style: none; display: grid; gap: 6px; font-size: 13px; line-height: 1.45; color: #bdbcb4; } .tool .films .pick { margin-top: auto; align-self: flex-start; }
  .tool .rows .change { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 12px; padding: 12px 12px 12px 14px; } .rows .title { font-size: 15px; font-weight: 500; line-height: 1.4; } .rows .why { color: #bdbcb4; } .rows .when { margin-top: 4px; }
  @media (max-width: 819px) { .group > summary { display: list-item; padding: 12px 4px; } }`;

const count = (n: number, one: string) => `${String(n)} ${one}${n === 1 ? "" : "s"}`;

/** The day as its commit has it, wherever this runs. What isn't a date is shown as it came. */
const day = (date: string) => {
  const at = new Date(`${date.slice(0, 10)}T00:00:00Z`);
  return Number.isNaN(at.getTime())
    ? date
    : at.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        timeZone: "UTC",
      });
};

const when = (c: ChangeShown) =>
  `<p class="when">${esc([...(c.pr === undefined ? [] : [`PR ${String(c.pr)}`]), day(c.date), count(c.commits, "commit")].join(" · "))}</p>`;

const told = (c: ChangeShown) =>
  c.told === undefined ? "" : `<p class="told">Already told in ${esc(c.told)}</p>`;

/** The key that picks a change, with what the side says of it. */
const pick = (c: ChangeShown, title: string, about = "") =>
  pickHtml(
    `<input type="radio" name="change" value="${esc(c.id)}" data-title="${esc(title)}" data-about="${esc(about)}" aria-label="${esc(title)}">`,
  );

const film = (c: ChangeShown & { verdict: "film" }) => `<article class="card option whole change">
      ${told(c)}<p class="message">${esc(c.message)}</p>
      <p class="why">${esc(c.why)}</p>
      <ul class="well quotes" aria-label="The change's own words">${c.quotes.map((q) => `<li>“${esc(q)}”</li>`).join("")}</ul>
      <div><p class="title">${esc(c.title)}</p>${when(c)}</div>
      ${pick(c, c.message, c.title)}
    </article>`;

const row = (c: ChangeShown) => `<article class="card option whole change">
      <div>${told(c)}<p class="title">${esc(c.title)}</p><p class="why">${esc(c.why)}</p>${when(c)}</div>
      ${pick(c, c.title)}
    </article>`;

export function changesPage(i: ChangesPageInput): string {
  const films = i.changes.filter((c) => c.verdict === "film");
  const lines = i.changes.filter((c) => c.verdict === "line");
  const out = i.changes.filter((c) => c.verdict === "out");
  const some = i.changes.length > 0;
  const table = [
    films.length
      ? `<section class="group" data-group="film"><h3>Worth a film <span>${String(films.length)}</span></h3><div class="films">${films.map(film).join("")}</div></section>`
      : "",
    lines.length
      ? `<section class="group" data-group="line"><h3>A line is enough <span>${String(lines.length)}</span></h3><div class="rows">${lines.map(row).join("")}</div></section>`
      : "",
    out.length
      ? `<details class="group" data-group="out"><summary>Left out <span>${String(out.length)}</span></summary><div class="rows">${out.map(row).join("")}</div></details>`
      : "",
  ].join("");
  const help = !some
    ? "There are no changes to show. Ask your agent to look further back."
    : films.length
      ? "Your agent read every change and says why each one is where it is. Pick the one to make a film of, from any group."
      : "Your agent read every change and found none worth a film. Each one says why, and you can still pick any of them.";
  return choicePage({
    name: i.name,
    title: "what to make a film of",
    step: "Start",
    meta: count(i.changes.length, "change"),
    question: some ? "Which change gets a film?" : "Nothing changed",
    help: `<p>${help}</p>`,
    table,
    css,
    blank: {
      title: "Pick a change",
      text: "Its film goes through every step, and you approve it at the end.",
    },
    script: some ? script : null,
    faces: i.faces,
  });
}

// What is pasted in the chat goes as the person's words, so it carries the change's hash and none
// of its text, which anyone may have written.
const script = `
    const picked = () => $('input[name="change"]:checked');
    const page = {
      given: (b) => {
        const p = [...form.querySelectorAll('input[name="change"]')].find((x) => x.value === b.change);
        if (!p) return;
        p.checked = true; page.picked(p);
      },
      // One of those left out, picked before a reload, is seen where it is.
      picked: (p) => { const fold = p.closest("details"); if (fold) fold.open = true; },
      picks: () => { const p = picked(); return p ? [{ title: p.dataset.title, about: p.dataset.about }] : []; },
      state: () => ({ ready: !!picked(), sum: picked() ? "1 picked" : "Pick one to send it" }),
      body: () => ({ change: picked()?.value }),
      words: (b) => "Make a film of the change " + b.change + ".",
    };`;
