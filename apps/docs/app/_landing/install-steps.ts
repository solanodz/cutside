import { requestFor, type Start } from "./ask";

const setup = "npx -y cutside setup";

/** One thing to copy: where it goes and what it says. */
export type Step = {
  kind: "command" | "config" | "request";
  where: string;
  copy: string;
  text: string;
  /** What is typed by the reader, marked in the text, and what is around it. */
  typed?: [before: string, typed: string, after: string];
};

const config = {
  Codex: {
    where: "In ~/.codex/config.toml",
    text: `[mcp_servers.cutside]
command = "npx"
args = ["-y", "cutside"]
tool_timeout_sec = 900`,
  },
  Cursor: {
    where: "In .cursor/mcp.json",
    text: `{
  "mcpServers": {
    "cutside": {
      "command": "npx",
      "args": ["-y", "cutside"]
    }
  }
}`,
  },
};

/** What it takes with each agent, the same as in the docs (app/docs/setup). */
export function stepsFor(agent: string, start: Start, typed: string): Step[] {
  const [before, after] = start.around;
  if (agent === "Claude Code") {
    const install = `${setup} &&\nclaude mcp add cutside -- npx -y cutside &&\nclaude '`;
    // It goes between single quotes, where only another one ends them.
    const safe = typed.replaceAll("'", String.raw`'\''`);
    return [
      {
        kind: "command",
        where: "In a terminal, once",
        copy: "Copy for Claude Code",
        text: `${install}${requestFor(start, safe)}'`,
        ...(safe ? { typed: [`${install}${before}`, safe, `${after}'`] } : {}),
      },
    ];
  }
  return [
    { kind: "command", where: "In a terminal, once", copy: "Copy the command", text: setup },
    {
      kind: "config",
      copy: "Copy the config",
      ...(agent === "Codex" ? config.Codex : config.Cursor),
    },
    {
      kind: "request",
      where: `To ${agent}`,
      copy: "Copy the request",
      text: requestFor(start, typed),
      ...(typed ? { typed: [before, typed, after] } : {}),
    },
  ];
}
