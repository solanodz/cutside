import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { MARK, MARK_BOX } from "@repo/tokens";
import { starts } from "./_landing/ask";
import { pageWords } from "./_landing/product";

export const alt = "Cutside. Make and edit videos with your agent.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** What a link to the site looks like when it is shared. */
export default async function Image() {
  const face = (weight: number) =>
    readFile(
      join(
        process.cwd(),
        `node_modules/@fontsource/funnel-display/files/funnel-display-latin-${String(weight)}-normal.woff`,
      ),
    );
  const [bold, regular] = await Promise.all([face(700), face(400)]);
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: "64px 72px",
        background: "#000000",
        color: "#ffffff",
        fontFamily: "Funnel Display",
      }}
    >
      <div
        style={{ display: "flex", alignItems: "center", gap: 18, fontSize: 40, fontWeight: 700 }}
      >
        <svg width="44" height="44" viewBox={MARK_BOX.join(" ")} fill="#ffffff">
          {MARK.map(({ part, points }) => (
            <polygon key={part} points={points.map((p) => p.join(",")).join(" ")} />
          ))}
        </svg>
        Cutside
      </div>
      <div
        style={{
          display: "flex",
          maxWidth: 1056,
          fontSize: 100,
          fontWeight: 700,
          lineHeight: 0.98,
          letterSpacing: "-0.045em",
        }}
      >
        {pageWords.title}
      </div>
      <div style={{ display: "flex", gap: 40, fontSize: 32, fontWeight: 400, color: "#c4c4c4" }}>
        {starts.map((s) => (
          <span key={s.id}>{s.name}</span>
        ))}
      </div>
    </div>,
    {
      ...size,
      fonts: [
        { name: "Funnel Display", data: bold, weight: 700 },
        { name: "Funnel Display", data: regular, weight: 400 },
      ],
    },
  );
}
