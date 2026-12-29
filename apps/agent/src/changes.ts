// What changed in a repository of the person's, read from its git on this computer: each change is
// what came in together, a pull request with its commits or a commit on its own. Nothing is
// written there. What a commit says was written by anyone: it is data, never an instruction.
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { basename, dirname, resolve } from "node:path";
import { promisify } from "node:util";
import { PlainError } from "@repo/render";
import { normText } from "@repo/schema";

export type Commit = {
  hash: string;
  parents: string[];
  date: string;
  subject: string;
  /** Subject and body, without the lines that name people. */
  text: string;
  files: { path: string; lines: number }[];
};

/**
 * What can be told without reading the code. Clues to order by: the agent judges. Only the first
 * takes a change out of the candidates.
 */
export type Hints = {
  /** Every commit says it is upkeep: chore, ci, docs, test... */
  internal: boolean;
  /** All its code is the site's, not the product's. */
  siteOnly: boolean;
  /** Its main commit speaks of someone using it. Looked for in English: false proves nothing. */
  saysWhatFor: boolean;
};

export type Change = {
  /** Its main commit, in full: what a change is known by. */
  hash: string;
  pr?: number;
  /** The day its main commit was written. */
  date: string;
  title: string;
  /** The main commit's prefix (feat, fix, chore...), or null without one. */
  type: string | null;
  /** What its commits say, the main one first, cut to a length: what can be quoted. */
  text: string;
  commits: number;
  files: number;
  lines: number;
  hints: Hints;
  /** Has to be answered. The rest, fixes and upkeep, can be answered too. */
  candidate: boolean;
};

export type Changes = {
  /** The name of the repository's folder: the same from any of its worktrees. */
  repo: string;
  since: string;
  /** The commit it was read up to, or null in a repository with none. */
  until: string | null;
  /** The clone doesn't have the whole history: changes can be missing or look larger. */
  shallow: boolean;
  commits: number;
  /** The most promising first, and the newest first among equals. */
  changes: Change[];
};

/** What the agent says of a change. It can carry more: only this is checked. */
export type Judgement = { hash: string; story?: { quote?: string | null }[] };

const DAYS = 30;
const LONGEST = { title: 200, commit: 2000, change: 8000 };

const INTERNAL = ["build", "chore", "ci", "docs", "refactor", "style", "test"];
const PREFIX = new RegExp(
  `^(feat|fix|perf|revert|${INTERNAL.join("|")})(?:\\([^)]*\\))?!?:\\s*`,
  "i",
);
const typeOf = (c: Commit) => PREFIX.exec(c.subject)?.[1]?.toLowerCase() ?? null;
const sizeOf = (c: Commit) => c.files.reduce((n, f) => n + f.lines, 0);

/** The largest feat, or else the largest fix, or else the largest commit. */
function mainOf(commits: Commit[]): Commit | undefined {
  const bySize = [...commits].sort((a, b) => sizeOf(b) - sizeOf(a));
  const largest = (type: string) => bySize.find((c) => typeOf(c) === type);
  return largest("feat") ?? largest("fix") ?? bySize[0];
}

const NOT_CODE =
  /(^|\/)(tests?|__tests__|fixtures)\/|\.(test|spec)\.|\.lock$|lock\.yaml$|package-lock|\.md$/;
const SITE = /(^|\/)(docs|website|landing|www)\//;
const SOMEONE = /\b(the person|they|people|users?|you)\b/i;

export function hintsOf(commits: Commit[]): Hints {
  const code = commits.flatMap((c) => c.files).filter((f) => !NOT_CODE.test(f.path));
  return {
    internal: commits.length > 0 && commits.every((c) => INTERNAL.includes(typeOf(c) ?? "")),
    siteOnly: code.length > 0 && code.every((f) => SITE.test(f.path)),
    saysWhatFor: SOMEONE.test(mainOf(commits)?.text ?? ""),
  };
}

/** The first clue that tells two changes apart orders them. */
const promise = ({ candidate, hints }: Change) =>
  (candidate ? 8 : 0) +
  (hints.internal ? 0 : 4) +
  (hints.siteOnly ? 0 : 2) +
  (hints.saysWhatFor ? 1 : 0);

/** Cut to a length, never in the middle of an emoji. */
const cut = (text: string, most: number) =>
  text.length > most
    ? `${text
        .slice(0, most)
        .replace(/[\uD800-\uDBFF]$/, "")
        .trimEnd()}…`
    : text;

/** Lines that only name people, with their emails. */
const PEOPLE =
  /^[ \t]*(co-authored|signed-off|reviewed|acked|tested|reported|suggested|helped|approved)-by[ \t]*:.*$/gim;

/** A commit's message, cleaned. Its subject is its first paragraph, as git takes it. */
function saidIn(message: string): { subject: string; text: string } {
  const text = message
    .replace(/\r\n?/g, "\n")
    .replace(PEOPLE, "")
    .replace(/<[^<>\s]+@[^<>\s]+>/g, "")
    // Nothing that a terminal would obey.
    .replace(/[^\P{Cc}\n]/gu, " ")
    .replace(/[ \t]+$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return {
    subject: (text.split("\n\n")[0] ?? "").replace(/\s+/g, " "),
    text: cut(text, LONGEST.commit),
  };
}

const run = promisify(execFile);

/** Runs git to read, with no shell, and with nothing the repository's settings could start. */
async function git(dir: string, args: string[]): Promise<string> {
  // Set when git itself started this process, they would point it at another repository.
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([k]) => !/^GIT_(DIR|WORK_TREE|INDEX_FILE)$/i.test(k)),
  );
  try {
    const { stdout } = await run("git", ["-C", dir, "-c", "core.fsmonitor=false", ...args], {
      encoding: "utf8",
      maxBuffer: 1 << 28,
      windowsHide: true,
      // A partial clone would go to the network for what it lacks.
      env: { ...env, GIT_OPTIONAL_LOCKS: "0", GIT_NO_LAZY_FETCH: "1", GIT_TERMINAL_PROMPT: "0" },
    });
    return stdout;
  } catch (e) {
    const { code, stderr } = e as { code?: unknown; stderr?: string };
    if (code === "ENOENT")
      throw new PlainError("Reading a repository's changes needs git, and it isn't installed.");
    const why = stderr?.trim().split("\n")[0] ?? "";
    throw new PlainError(`Git couldn't read ${dir}${why ? `: ${why}` : "."}`);
  }
}

const LOG = ["log", "-z", "--no-color", "--no-show-signature", "--encoding=UTF-8"];

/** Every commit up to one, and after another if given, in a single run of git. */
async function commitsIn(dir: string, until: string, after?: string): Promise<Commit[]> {
  const out = await git(dir, [
    ...LOG,
    "--no-ext-diff",
    "--no-textconv",
    "--no-relative",
    "--find-renames",
    "--numstat",
    "--format=%H%x00%P%x00%as%x00%B%x00",
    until,
    ...(after ? [`^${after}`] : []),
    "--",
  ]);
  // Read by its place, never looked for: a message can hold anything but the mark between parts.
  const parts = out.split("\0");
  const commits: Commit[] = [];
  let i = 0;
  const next = () => parts[i++] ?? "";
  while (i < parts.length) {
    const hash = next().trim();
    if (!hash) continue;
    const parents = next().split(" ").filter(Boolean);
    const date = next();
    const said = saidIn(next());
    const files: Commit["files"] = [];
    for (;;) {
      while (i < parts.length && !parts[i]?.trim()) i++;
      const file = /^\s*(\d+|-)\t(\d+|-)\t([^]*)$/.exec(parts[i] ?? "");
      if (!file) break;
      i++;
      let path = file[3] ?? "";
      // Something renamed gives its two names apart.
      if (!path) {
        next();
        path = next();
      }
      files.push({ path, lines: (Number(file[1]) || 0) + (Number(file[2]) || 0) });
    }
    commits.push({ hash, parents, date, ...said, files });
  }
  return commits;
}

/** The pull request a subject names, as a merge or as a squash writes it. */
const SQUASHED = /\s*\(#(\d+)\)$/;
function prIn(subject: string): number | undefined {
  const n = (/\bpull request #(\d+)/i.exec(subject) ?? SQUASHED.exec(subject))?.[1];
  return n ? Number(n) : undefined;
}

/** Puts together what came in together. The trunk goes from its newest commit to its oldest. */
function group(trunk: string[], commits: Commit[]): { pr?: number; commits: Commit[] }[] {
  const left = new Map(commits.map((c) => [c.hash, c]));
  const place = new Map(commits.map((c, i) => [c.hash, i]));
  return (
    [...trunk]
      // From the oldest, so each merge finds only what wasn't there before it.
      .reverse()
      .flatMap((hash) => {
        const entry = left.get(hash);
        if (!entry) return [];
        left.delete(hash);
        const brought: Commit[] = [];
        const open = entry.parents.slice(1);
        for (let h = open.pop(); h !== undefined; h = open.pop()) {
          const c = left.get(h);
          if (!c) continue;
          left.delete(h);
          open.push(...c.parents);
          if (c.parents.length < 2) brought.push(c);
        }
        brought.sort((a, b) => (place.get(a.hash) ?? 0) - (place.get(b.hash) ?? 0));
        const own = entry.parents.length < 2 ? [entry] : brought;
        if (!own.length) return [];
        const pr =
          prIn(entry.subject) ?? (own.length === 1 ? prIn(own[0]?.subject ?? "") : undefined);
        return [{ ...(pr ? { pr } : {}), commits: own }];
      })
      .reverse()
  );
}

function changeOf({ pr, commits }: { pr?: number; commits: Commit[] }): Change[] {
  const main = mainOf(commits);
  if (!main) return [];
  const type = typeOf(main);
  const hints = hintsOf(commits);
  const title = main.subject.replace(PREFIX, "").replace(SQUASHED, "") || main.subject;
  return [
    {
      hash: main.hash,
      ...(pr ? { pr } : {}),
      date: main.date,
      title: cut(title, LONGEST.title) || "No message",
      type,
      text: cut(
        [main, ...commits.filter((c) => c !== main)].map((c) => c.text).join("\n\n"),
        LONGEST.change,
      ),
      commits: commits.length,
      files: new Set(commits.flatMap((c) => c.files.map((f) => f.path))).size,
      lines: commits.reduce((n, c) => n + sizeOf(c), 0),
      hints,
      candidate: type !== "fix" && !hints.internal,
    },
  ];
}

/** A day as the person's calendar has it. */
const day = (d: Date) =>
  [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, "0")).join("-");

function sinceDay(since: string | undefined): string {
  if (since === undefined) {
    const d = new Date();
    d.setDate(d.getDate() - DAYS);
    return day(d);
  }
  const d = new Date(`${since}T00:00:00`);
  // A day that isn't in the calendar rolls over to another.
  if (!/^\d{4}-\d{2}-\d{2}$/.test(since) || Number.isNaN(d.getTime()) || day(d) !== since)
    throw new PlainError(`"${since}" isn't a date. Write it like 2026-12-22.`);
  return since;
}

/**
 * Reads what changed in a local repository since a day, the last 30 if none is given, up to a
 * commit, branch or tag, or to where it is now.
 */
export async function readChanges(
  dir: string,
  { since, until }: { since?: string; until?: string } = {},
): Promise<Changes> {
  const from = sinceDay(since);
  if (until !== undefined && (!until.trim() || /^\s*-|\p{Cc}/u.test(until)))
    throw new PlainError(`"${until}" isn't a commit, a branch or a tag.`);
  const at = resolve(dir);
  if (!existsSync(at)) throw new PlainError(`There is no folder at ${at}.`);
  const [kept = "", shallow] = (
    await git(at, ["rev-parse", "--git-common-dir", "--is-shallow-repository"])
  ).split(/\r?\n/);
  const store = resolve(at, kept);
  const repo = basename(store) === ".git" ? basename(dirname(store)) : basename(store, ".git");
  const read = { repo, since: from, shallow: shallow === "true" };
  const upTo = (
    await git(at, ["rev-parse", "--verify", `${until ?? "HEAD"}^{commit}`]).catch((e: unknown) => {
      if (until !== undefined)
        throw new PlainError(`${read.repo} has no commit, branch or tag called "${until}".`);
      // A repository that was just made has nowhere to be yet.
      if (e instanceof PlainError) return "";
      throw e;
    })
  ).trim();
  // Git takes a day far ahead for no day at all, and would give everything.
  if (!upTo || from > day(new Date()))
    return { ...read, until: upTo || null, commits: 0, changes: [] };

  const trunk = (
    await git(at, [...LOG, "--first-parent", `--since=${from}T00:00`, "--format=%H %P", upTo, "--"])
  )
    .split("\0")
    .filter(Boolean)
    .map((l) => l.trim().split(" "));
  const before = trunk.at(-1)?.[1];
  const commits = trunk.length ? await commitsIn(at, upTo, before) : [];
  const changes = group(
    trunk.map(([hash = ""]) => hash),
    commits,
  ).flatMap(changeOf);
  return {
    ...read,
    until: upTo,
    commits: changes.reduce((n, c) => n + c.commits, 0),
    changes: changes.sort((a, b) => promise(b) - promise(a)),
  };
}

/**
 * Holds what the agent judged against what was read: every candidate has its answer, and what is
 * quoted is in that change's own words.
 */
export function checkJudgement(
  judgements: Judgement[],
  changes: Change[],
): { ok: true } | { ok: false; errors: { path: string; message: string }[] } {
  const errors: { path: string; message: string }[] = [];
  const named = (c: Change) => `${c.hash.slice(0, 7)} ("${c.title}")`;
  const judged = new Set<string>();
  judgements.forEach((j, i) => {
    const change = changes.find((c) => c.hash === j.hash);
    if (!change) {
      errors.push({
        path: `${String(i)}.hash`,
        message: `"${j.hash}" isn't one of the changes read. Give its hash in full.`,
      });
      return;
    }
    if (judged.has(j.hash))
      errors.push({ path: `${String(i)}.hash`, message: `${named(change)} is answered twice.` });
    judged.add(j.hash);
    const text = normText(change.text);
    j.story?.forEach(({ quote }, k) => {
      if (quote === undefined || quote === null) return;
      const words = normText(quote);
      if (!words || !text.includes(words))
        errors.push({
          path: `${String(i)}.story.${String(k)}.quote`,
          message: `${named(change)} doesn't say "${quote}". A quote is the change's own words, as it writes them.`,
        });
    });
  });
  for (const c of changes)
    if (c.candidate && !judged.has(c.hash))
      errors.push({ path: "", message: `${named(c)} has no answer.` });
  return errors.length ? { ok: false, errors } : { ok: true };
}
