# Cutside

[![CI](https://github.com/solanodz/cutside/actions/workflows/ci.yml/badge.svg)](https://github.com/solanodz/cutside/actions/workflows/ci.yml) [![Cutside MCP server on Glama](https://glama.ai/mcp/servers/solanodz/mgv/badges/score.svg)](https://glama.ai/mcp/servers/solanodz/mgv)

**Motion graphics films made through your agent, from what you have.** Give it a web page, a video to edit, your own footage and pictures, or just the idea. It works out what you want, you pick how it moves, and the final render waits for your approval.

[Site](https://cutside-films.vercel.app) · [Docs](https://cutside-films.vercel.app/docs)

Cutside is an MCP server that keeps you between every frame. A film from a page is made from what the page already has: its words, colors, fonts, pictures, videos and components, redrawn to move. An edit keeps your video whole and puts on it what you asked for. It works with Claude Code, Cursor, Codex, VS Code and Claude Desktop.

## Use it with your agent

With Node 22.6 or later, install the browser it renders with (about 140 MB, once) and add it to Claude Code:

```bash
npx -y cutside setup
claude mcp add cutside -- npx -y cutside
```

For Cursor, VS Code, Codex and Claude Desktop, see [the package's README](apps/agent/package/README.md).

Then ask your agent for what you want:

```text
Use Cutside to make a motion graphics film from https://your-site.com
Use Cutside to edit ~/Downloads/talk.mov: captions, and the key words behind me
Use Cutside to make a film for my shop from these six photos
```

When you like the draft, press Make the final video on its page. If you can't approve there or in your agent, do it in a terminal after looking at the draft:

```bash
npx cutside approve <name>
```

### From this repository

With Node 22.18 or later and pnpm 10:

```bash
pnpm install
pnpm build
node apps/agent/scripts/setup.ts   # the browser it renders with, about 140 MB, once
```

[`.mcp.json`](.mcp.json) already sets it up for agents that open this folder. For others, use the full path:

```json
{
  "mcpServers": {
    "cutside": { "command": "node", "args": ["/path/to/this/repo/apps/agent/scripts/mcp.ts"] }
  }
}
```

Here the approval is `pnpm --filter @repo/agent approve <name>`.

## How a film is made

```mermaid
flowchart LR
  A[Web page] --> B[Extract]
  B --> Q{You say what it goes by}
  Q --> C{You pick the message}
  C --> D{You pick the material}
  D --> E{You pick the story}
  E --> F{You pick how each beat moves}
  F --> G[The agent writes the film]
  G --> H[Checks and draft]
  H -- findings --> G
  H --> I{You approve}
  I --> J[MP4]
```

1. **Extract.** The page is read into its colors, type, pictures, videos and components.
2. **What it goes by.** A page asks you, one question at a time, where you will publish it, how long it is, how it sounds and who it is for. What you already said isn't asked again. Once you approve a film, what holds for its product (its language, audience, tone, sound, colors and what you don't want to see) is kept on your computer, and the next film of that product starts from it.
3. **Message.** The agent proposes a few readings of what the film says. You pick one.
4. **Material.** You pick which of the page's pieces the film is made of.
5. **Story.** The agent proposes storyboards, beat by beat. You pick one and change it.
6. **Sketches.** Every beat comes in two or three moving sketches. You pick one of each.
7. **Film.** The agent writes one film in code (React and Remotion) from what you picked.
8. **Draft.** The film is played and measured: text that is cut, unreadable or overlapping, buttons, and pictures, components or fonts that aren't the page's. You compare each draft with the one before, and bring back a scene you liked better.
9. **Render.** Once you approve it, it renders in full quality. Then you can ask for it vertical, square or wide.

You can go back to any of these and change your mind: the page says what stays and what is made again.

## Known limits

- Figures and lines that aren't on the page are pointed out before you approve, but not refused: you may have asked for them. A line that is on screen only for a moment, or a wrong claim made with the page's own words, isn't noticed. Read the draft before you approve it.
- A film is code your agent wrote, and it runs in a browser on your machine with network access. Use it with an agent and pages you trust.
- Taking a video apart (a person from their background) uses the models built into macOS 14 or later. On Windows, Linux and older Macs it uses [MODNet](https://github.com/ZHKKKe/MODNet) and [EdgeTAM](https://github.com/facebookresearch/EdgeTAM) (both Apache 2.0), downloaded once (67 MB): slower, with rougher edges, and objects have to be pointed at. People come out cleaner than things everywhere, and what was behind them is a soft guess.
- Approval stops an agent that works through Cutside's tools. It can't stop a program with full access to your files.

## Repository

```
apps/
  agent/     The MCP server and the npm package
  studio/    The Remotion project everything renders from, and the sound effects
  docs/      The site: landing and docs
packages/
  render/    Reading pages, playing and measuring films, drafts and renders
  video/     The kit films are written with, the frame checks and the video components
  schema/    Schemas for films and components
  core/      Components as pure functions of progress (0 to 1)
  web/       The same components for the web
  tokens/    Design tokens: TypeScript, CSS variables and a Tailwind v4 theme
tooling/     Shared TypeScript and ESLint configs
scenes/      Example scenes
```

## Development

```bash
pnpm check                              # format, lint, types, build and tests
pnpm --filter @repo/agent test:package  # packs Cutside, installs it in an empty folder and makes a draft
```

CI runs both, the package on Linux and Windows. On a Mac, the package is tried every night, when a change touches what only a Mac does, and before each version is published.

## License

[MIT](LICENSE), for the code in this repository. It doesn't cover:

- **The agents' logos** in `apps/docs/public/agents`. They belong to their owners, and Cutside is not affiliated with or endorsed by them.
- **The sound effects** in `apps/studio/public/sfx`, from SFX Kit by Wyzowl: [CC0](apps/studio/public/sfx/LICENSE).
- **[Remotion](https://www.remotion.dev)**, which renders the films. It is free for individuals and small teams; some companies need [a license](https://www.remotion.dev/license).
