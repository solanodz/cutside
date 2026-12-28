/**
 * What a film can start from, and what the person says to their agent for each. The requests are
 * only this long because cutside itself tells the agent the rest: to ask for the length, the format
 * and the music, to wait for the person at each step, and to render when they say so (INSTRUCTIONS
 * in apps/agent/src/server.ts). Whatever they leave out, the request has the agent ask for.
 */
export type Start = {
  id: "edit" | "page" | "files" | "idea";
  name: string;
  /** What the giant line asks for, for who can't see it, and what it shows until it is typed. */
  field: string;
  example: string;
  help: string;
  /** The request around what they typed. */
  around: readonly [before: string, after: string];
  /** The request when they typed nothing. */
  open: string;
};

export const starts: readonly Start[] = [
  {
    id: "edit",
    name: "Edit a video",
    field: "Where your video is",
    example: "my-video.mp4",
    help: "Captions, graphics, words behind someone, cuts. Type where your video is, or just copy and your agent asks.",
    around: ["Edit my video ", " with cutside. Ask me what I want done to it."],
    open: "Edit a video of mine with cutside. Ask me where it is and what I want done to it.",
  },
  {
    id: "page",
    name: "From a web page",
    field: "Your page’s address",
    example: "your-site.com",
    help: "A film made of its words, type, colors and components. Type its address, or just copy and your agent asks.",
    around: ["Make a film from https://", " with cutside."],
    open: "Make a film from my web page with cutside. Ask me for its address.",
  },
  {
    id: "files",
    name: "From my files",
    field: "Where your clips and photos are",
    example: "my-clips",
    help: "A new film made of your clips and photos. Type the folder they are in, or just copy and your agent asks.",
    around: ["Make a film with cutside from the videos and pictures in ", "."],
    open: "Make a film with cutside from videos and pictures of mine. Ask me where they are.",
  },
  {
    id: "idea",
    name: "From scratch",
    field: "Your idea",
    example: "your idea",
    help: "No page and no files: type, shapes and drawings in motion. Say what it is about, or just copy and your agent asks.",
    around: ["Make a film from scratch with cutside, about this: ", "."],
    open: "Make a film from scratch with cutside. Ask me what it is about.",
  },
];

/** The whole request, with what they typed or without it. */
export const requestFor = (start: Start, typed: string) =>
  typed ? start.around.join(typed) : start.open;
