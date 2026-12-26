// The colors of the words: what the person can pick from, how the rest follows what they picked,
// and the picker both pages that ask for them share. Any color can be written.

export type CaptionColors = {
  /** The words. */
  text?: string | undefined;
  /** The word being said. */
  word?: string | undefined;
  /** What is behind them: the plate, or the outline. */
  behind?: string | undefined;
};

/**
 * Every color of some captions. What the person didn't pick follows what they did, so one pick
 * alone still reads. It runs in the page too: it uses nothing from outside.
 */
export function captionColors(
  picked: CaptionColors,
  /** The color of the word being said when they pick none, as it reads on the dark plate. */
  accent: string,
): { text: string; word: string; behind: string; clear: boolean } {
  const DARK = "#0a0c14";
  const parts = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const light = (rgb: number[]) => {
    const [r = 0, g = 0, b = 0] = rgb.map((v) => {
      const c = v / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const apart = (a: number[], b: number[]) => {
    const [x, y] = [light(a), light(b)];
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  };
  const text = picked.text ?? "#ffffff";
  const behind =
    picked.behind ??
    (apart(parts(text), parts(DARK)) >= apart(parts(text), [255, 255, 255]) ? DARK : "#ffffff");
  let word = picked.word;
  if (!word) {
    // Away from what is behind it, until it reads.
    const ground = parts(behind);
    const to = apart([255, 255, 255], ground) >= apart([0, 0, 0], ground) ? 255 : 0;
    let rgb = parts(accent);
    for (let i = 0; i < 40 && apart(rgb, ground) < 4.5; i++)
      rgb = rgb.map((v) => v + (to - v) * 0.1);
    word = `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
  }
  return { text, word, behind, clear: apart(parts(text), parts(behind)) >= 3 };
}

export const colorsCss = `
  .picker { display: grid; gap: 10px; } .picker .parts { display: flex; flex-wrap: wrap; gap: 4px; }
  .tool .picker .part { display: inline-flex; align-items: center; gap: 7px; height: 34px; padding: 0 10px; background: var(--well); color: var(--muted); font-size: 13px; } .tool .picker .part[aria-pressed="true"] { background: var(--key); color: var(--text); }
  .part i { width: 13px; height: 13px; border-radius: 50%; box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.35); } .part i.auto { background: conic-gradient(#ff6b5e, #ffd84d, #5fe08f, #5b95ff, #c78bff, #ff6b5e); }
  .swatches { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; } .tool .swatches .swatch { width: 32px; height: 32px; padding: 0; border-radius: 50%; box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.25); } .tool .swatches :is(.swatch, .any)[aria-pressed="true"], .swatches .other.on { box-shadow: 0 0 0 2px var(--card), 0 0 0 4px var(--pick); }
  .tool .picker .swatches .key.any { height: 32px; padding: 0 12px; font-size: 13px; background: var(--key); }
  .swatches .other { display: flex; align-items: center; height: 32px; border-radius: 9px; background: var(--well); } .tool .swatches .other input { display: block; min-height: 0; margin: 0; border: 0; background: none; color: var(--text); } .tool .swatches .other input[type="color"] { flex: none; width: 34px; height: 32px; padding: 6px 0 6px 8px; cursor: pointer; } .other input::-webkit-color-swatch-wrapper { padding: 0; } .other input::-webkit-color-swatch { border: 0; border-radius: 50%; } .tool .swatches .other input[type="text"] { width: 88px; height: 32px; padding: 0 8px; font: 400 13px/1 var(--sans); }
  .picker .warn { color: #ffb4a0; font-size: 13px; line-height: 1.45; } .picker .warn:empty { display: none; }
  @media (max-width: 819px) { .tool .picker .part { height: 44px; } .tool .swatches .swatch { width: 40px; height: 40px; } .tool .picker .swatches .key.any, .swatches .other { height: 44px; } .tool .swatches .other input[type="color"] { height: 44px; padding-block: 12px; } .tool .swatches .other input[type="text"] { height: 44px; font-size: 16px; } }`;

/**
 * For a page's script. picker(box, { palette, parts, get, set, warn }): parts are [id, name], get
 * gives the color picked for one ("" when none is) and set takes it. Call paint() when they change.
 */
export const colorsScript = `
  const asColor = (t) => { const m = t.trim().match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i); return m ? "#" + (m[1].length === 3 ? [...m[1]].map((c) => c + c).join("") : m[1]).toLowerCase() : ""; };
  const picker = (box, { palette, parts, get, set, warn = () => "" }) => {
    let on = "", typing = false;
    const el = (tag, cls, more = {}) => Object.assign(document.createElement(tag), { className: cls }, more);
    const tabs = el("div", "parts"), row = el("div", "swatches"), note = el("p", "warn"), any = el("button", "key any", { type: "button", textContent: "Auto" });
    const other = el("span", "other"), well = el("input", "", { type: "color" }), hex = el("input", "", { type: "text", placeholder: "#ff5500", maxLength: 7, autocomplete: "off", spellcheck: false });
    note.setAttribute("role", "status"); hex.setAttribute("aria-label", "Another color, as #ff5500"); well.setAttribute("aria-label", "Another color");
    const dots = palette.map((c) => { const b = el("button", "swatch", { type: "button" }); b.style.background = c; b.dataset.c = c; b.setAttribute("aria-label", "Color " + c); b.onclick = () => put(c); return b; });
    other.append(well, hex); row.append(any, ...dots, other); box.classList.add("picker"); box.replaceChildren(tabs, row, note);
    const put = (c) => { set(on, c); paint(); };
    any.onclick = () => put(""); well.oninput = () => put(well.value);
    hex.oninput = () => { typing = true; const c = asColor(hex.value); hex.setAttribute("aria-invalid", String(!!hex.value.trim() && !c)); if (c || !hex.value.trim()) put(c); };
    hex.onblur = () => { typing = false; hex.removeAttribute("aria-invalid"); paint(); };
    hex.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); hex.blur(); } };
    const paint = () => {
      const all = parts(); if (!all.some(([id]) => id === on)) on = all[0][0];
      if (tabs.dataset.of !== all.join()) {
        tabs.dataset.of = all.join(); tabs.hidden = all.length < 2;
        tabs.replaceChildren(...all.map(([id, name]) => { const b = el("button", "part", { type: "button" }); b.dataset.id = id; b.append(el("i", ""), name); b.onclick = () => { on = id; typing = false; paint(); }; return b; }));
      }
      for (const b of tabs.children) { const c = get(b.dataset.id), dot = b.querySelector("i"); b.setAttribute("aria-pressed", String(b.dataset.id === on)); dot.className = c ? "" : "auto"; dot.style.background = c; }
      const now = get(on), known = palette.includes(now);
      row.setAttribute("role", "group"); row.setAttribute("aria-label", all.find(([id]) => id === on)[1]);
      any.setAttribute("aria-pressed", String(!now)); for (const b of dots) b.setAttribute("aria-pressed", String(b.dataset.c === now));
      other.classList.toggle("on", !!now && !known); well.value = now || "#ff5500";
      if (!typing) hex.value = now && !known ? now : "";
      const says = warn(); if (note.textContent !== says) note.textContent = says;
    };
    paint(); return { paint };
  };
`;
