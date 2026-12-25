import { invoke } from "@tauri-apps/api/core";
import { getBookName, hadithLabel, listBooks } from "../api/catalog";
import { getHadith, type Hadith } from "../api/hadith";
import { formatNumber, t, type UILang } from "../i18n";
import { canShare, isPhone } from "../platform";
import { appStore } from "../state/store";
import { icon } from "./icons";

// The same card as on the website (site/share.js), drawn on this device.
const MOST = 10;
// Feeds show 4:5 in full. Stories are 9:16, and the apps cover their top and bottom with their own buttons.
// A wallpaper is 4K, with room at the bottom for the taskbar. `scale`: how much larger the file is than these numbers.
const SHAPES = {
  post:      { width: 1080, height: 1350, edge: 84,  top: 62,  bottom: 84,  scale: 1 },
  story:     { width: 1080, height: 1920, edge: 84,  top: 270, bottom: 400, scale: 1 },
  wallpaper: { width: 1920, height: 1080, edge: 330, top: 80,  bottom: 150, scale: 2 },
};
const COLOURS = {
  green: { ground: "#0c3b38", text: "#ffffff", quiet: "#bcd6d1", accent: "#ffb4a8" },
  white: { ground: "#ffffff", text: "#10201d", quiet: "#44605b", accent: "#b3201d" },
};
const BANGLA = '"Noto Serif Bengali", "Scheherazade New", serif';
const LAYERS = {
  bangla:  { font: BANGLA, line: 1.65, scale: 1 },
  english: { font: '"Gentium", "Scheherazade New", serif', line: 1.45, scale: 1.06 },
  arabic:  { font: '"Scheherazade New", serif', line: 1.75, scale: 1.2 },
};
type Layer = keyof typeof LAYERS;
interface Card { texts: { layer: Layer; text: string }[]; ref: string; extra: string[]; numberFont: string; lang: UILang }
interface Line { text: string; layer: Layer; gap: number }

const logo = Object.assign(new Image(), { src: "/logo.png" });

let shape: keyof typeof SHAPES = "post";
let colour: keyof typeof COLOURS = "green";

async function cardsOf(h: Hadith): Promise<Record<string, Card>> {
  const { ui_language } = appStore.get();
  const second = h.islamic_foundation;
  const make = (layers: Layer[], lang: UILang, ref: string): Card => {
    const s = t(lang);
    const text = { bangla: h.bangla ?? second?.text, english: h.english, arabic: h.arabic };
    const grades = [
      ...h.grades.map(g => `${g.grade} (${g.scholar})`),
      ...(h.bangla_grade ? [h.bangla_grade] : []),
      ...(second?.grade && !h.bangla ? [second.grade] : []),
    ].join(" · ");
    // A doubt about the text and the grades go on every card, so that it never travels without them.
    const doubts = h.notes.filter(n => layers.includes(n.layer)).map(n =>
      (lang === "Bn" ? n.bn : n.en).replace("{other}", n.other.split(", ").filter(Boolean).map(id => hadithLabel(id, lang)).join(", ")));
    return {
      texts: layers.map(layer => ({ layer, text: text[layer]! })),
      ref,
      lang,
      extra: [...new Set(doubts), grades && `${s.grade}: ${grades}`].filter(Boolean),
      numberFont: LAYERS[layers.length > 1 ? "bangla" : layers[0]].font,
    };
  };
  const arabicBook = (await listBooks()).find(b => b.id === h.book_id)?.name_ar ?? getBookName(h.book_id, "En");
  const arabicRef = `${arabicBook} ${h.number.replace(/\d/g, d => "٠١٢٣٤٥٦٧٨٩"[Number(d)])}`;
  const bangla = h.bangla ?? second?.text;
  return {
    ...(bangla && { bangla: make(["bangla"], "Bn", hadithLabel(h.id, "Bn")) }),
    ...(bangla && h.arabic && { both: make(["arabic", "bangla"], "Bn", hadithLabel(h.id, "Bn")) }),
    ...(h.arabic && { arabic: make(["arabic"], ui_language, arabicRef) }),
    ...(h.english && { english: make(["english"], "En", hadithLabel(h.id, "En")) }),
  };
}

const RTL_LETTER = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/;

function wrap(pen: CanvasRenderingContext2D, text: string, width: number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split(/\n+/)) {
    let line = "";
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const longer = line ? `${line} ${word}` : word;
      if (line && pen.measureText(longer).width > width) { lines.push(line); line = word; } else line = longer;
    }
    if (line) lines.push(line);
  }
  // Each line is drawn alone. Where Arabic goes on over a break, a direction mark on both sides
  // keeps brackets and full stops in their place.
  for (let i = 1; i < lines.length; i++) {
    const before = lines[i - 1].match(/\p{L}(?=\P{L}*$)/u)?.[0], after = lines[i].match(/\p{L}/u)?.[0];
    if (before && after && RTL_LETTER.test(before) && RTL_LETTER.test(after)) {
      lines[i - 1] += "\u200f";
      lines[i] = `\u200f${lines[i]}`;
    }
  }
  return lines;
}

/** PNG files of one card, or none if the text needs more than MOST of them. */
async function draw({ texts, ref, extra, numberFont, lang }: Card): Promise<Blob[]> {
  const { width: WIDTH, height, edge: EDGE, top, bottom: foot, scale } = SHAPES[shape], wide = WIDTH - 2 * EDGE, { ground, text: ink, quiet, accent } = COLOURS[colour];
  await Promise.all([
    logo.decode(),
    ...texts.map(({ layer, text }) => document.fonts.load(`40px ${LAYERS[layer].font}`, text + ref)),
    document.fonts.load(`40px ${numberFont}`, ref),
    document.fonts.load(`600 40px ${BANGLA}`, "হাদিস বাংলা a"),
    document.fonts.load(`31px ${BANGLA}`, extra.join(" ") + "a"),
  ]);
  const pen = document.createElement("canvas").getContext("2d")!;
  pen.font = `31px ${BANGLA}`;
  const small = extra.flatMap(x => wrap(pen, x, wide));
  const start = top + 148;
  const bottom = height - foot - 74 - small.length * 45 - (small.length ? 22 : 0);
  const room = bottom - 36 - start;

  // The largest size that fits on one picture, or else a comfortable size on several
  let px = 72, lines: Line[] = [];
  const high = (l: Line) => px * LAYERS[l.layer].scale * LAYERS[l.layer].line + l.gap;
  const total = () => lines.reduce((sum, l) => sum + high(l), 0);
  do {
    px -= 4;
    lines = texts.flatMap(({ layer, text }, n) => {
      pen.font = `${px * LAYERS[layer].scale}px ${LAYERS[layer].font}`;
      return wrap(pen, text, wide).map((text, i) => ({ text, layer, gap: n && !i ? px * 0.6 : 0 }));
    });
  } while (px > 40 && total() > room);
  const share = total() / Math.ceil(total() / room);
  const pages: Line[][] = [[]];
  let used = 0;
  for (const line of lines) {
    const full = used + high(line) > room || (used >= share - 1 && pages.length * share < total() - 1);
    if (full && pages[pages.length - 1].length) { pages.push([]); used = 0; }
    pages[pages.length - 1].push(line);
    used += high(line);
  }
  if (pages.length > MOST) return [];

  return pages.map((page, n) => {
    const canvas = Object.assign(document.createElement("canvas"), { width: WIDTH * scale, height: height * scale });
    const p = canvas.getContext("2d")!;
    p.scale(scale, scale);
    const put = (words: string, y: number, font: string, fillStyle: string, right = false, rtl = false, indent = 0) => {
      Object.assign(p, { font, fillStyle, textAlign: right ? "right" : "left", direction: rtl ? "rtl" : "ltr", textBaseline: "middle" });
      p.fillText(words, right ? WIDTH - EDGE : EDGE + indent, y, wide);
    };
    p.fillStyle = ground;
    p.fillRect(0, 0, WIDTH, height);
    p.drawImage(logo, EDGE, top, 104, 104);
    put("হাদিস বাংলা", top + 54, `600 42px ${BANGLA}`, ink, false, false, 128);
    if (pages.length > 1) put(formatNumber(`${n + 1} / ${pages.length}`, lang), top + 54, `36px ${BANGLA}`, quiet, true);
    let y = start + (pages.length > 1 ? 0 : (room - total()) / 2);
    for (const line of page) {
      const { font, scale } = LAYERS[line.layer], arabic = line.layer === "arabic";
      y += line.gap;
      put(line.text, y + (high(line) - line.gap) / 2, `${px * scale}px ${font}`, ink, arabic, arabic);
      y += high(line) - line.gap;
    }
    p.fillStyle = quiet;
    p.globalAlpha = 0.45;
    p.fillRect(EDGE, bottom, wide, 2);
    p.globalAlpha = 1;
    small.forEach((x, i) => put(x, bottom + 40 + i * 45, `31px ${BANGLA}`, quiet));
    put(ref, height - foot - 14, `46px ${numberFont}`, accent);
    put("hadith.sayed.app", height - foot - 14, `34px ${LAYERS.english.font}`, quiet, true);
    // Not toBlob: it waits for an idle moment, and a Pixel needed 13 seconds to find one
    const png = atob(canvas.toDataURL("image/png").split(",")[1]);
    return new Blob([Uint8Array.from(png, c => c.charCodeAt(0))], { type: "image/png" });
  });
}

export async function openPicture(id: string) {
  const { ui_language: lang } = appStore.get();
  const s = t(lang);
  const [book, number] = id.split("-");
  const hadith = await getHadith(book, number);
  const cards = await cardsOf(hadith);
  const names: Record<string, string> = { bangla: s.bangla, both: s.arabicBangla, arabic: s.arabic, english: s.english };
  let card = Object.keys(cards)[0], blobs: Blob[] = [], page = 0, turn = 0;

  const radio = (name: string, label: string, options: [string, string][], chosen: string) => `
    <fieldset><legend>${label}</legend><div class="choice">${options.map(([value, text]) =>
      `<label><input type="radio" name="${name}" value="${value}" ${value === chosen ? "checked" : ""} /><span>${text}</span></label>`).join("")}</div></fieldset>`;
  const box = document.createElement("dialog");
  box.className = "picture";
  box.setAttribute("aria-label", s.pictureTitle);
  box.innerHTML = `
    <header><h2>${s.pictureTitle}</h2><button class="tool" data-do="close" aria-label="${s.close}">${icon("close")}</button></header>
    <div class="preview">
      <img alt="" hidden />
      <div class="turn" hidden><button class="tool" data-do="previous" aria-label="${s.previousPicture}">${icon("back")}</button>
        <span></span><button class="tool" data-do="next" aria-label="${s.nextPicture}">${icon("forward")}</button></div>
    </div>
    <form>
      ${radio("card", s.pictureText, Object.keys(cards).map(k => [k, names[k]]), card)}
      ${radio("shape", s.pictureShape, [["post", `${s.post} 4:5`], ["story", `${s.story} 9:16`], ...(isPhone ? [] : [["wallpaper", `${s.wallpaper} 16:9`] as [string, string]])], shape)}
      ${radio("colour", s.pictureColour, [["green", s.green], ["white", s.white]], colour)}
    </form>
    <p role="status"></p>
    <footer>
      ${canShare ? `<button class="button" data-do="share">${icon("share")}<span>${s.share}</span></button>` : ""}
      <button class="button ${canShare ? "plain" : ""}" data-do="save">${icon("save")}<span>${s.save}</span></button>
      ${window.ClipboardItem ? `<button class="button plain" data-do="copy" aria-label="${s.copyPicture}">${icon("copy")}<span>${s.copyBtn}</span></button>` : ""}
    </footer>`;
  const img = box.querySelector("img")!, status = box.querySelector("[role=status]")!;
  const button = (name: string) => box.querySelector<HTMLButtonElement>(`[data-do=${name}]`);

  const show = () => {
    URL.revokeObjectURL(img.src);
    img.hidden = !blobs.length;
    if (blobs.length) img.src = URL.createObjectURL(blobs[page]);
    img.alt = `${cards[card].ref}: ${cards[card].texts.map(x => x.text).join(" ")}`;
    box.querySelector<HTMLElement>(".turn")!.hidden = blobs.length < 2;
    box.querySelector(".turn span")!.textContent = formatNumber(`${page + 1} / ${blobs.length}`, lang);
    button("previous")!.disabled = page === 0;
    button("next")!.disabled = page >= blobs.length - 1;
    for (const name of ["share", "save", "copy"]) if (button(name)) button(name)!.disabled = !blobs.length;
  };
  const redraw = async () => {
    const mine = ++turn;
    status.textContent = "";
    const made = await draw(cards[card]).catch(err => { console.error(err); return null; });
    if (mine !== turn) return;
    blobs = made ?? [];
    page = 0;
    if (!blobs.length) status.textContent = made ? s.pictureTooLong : s.pictureFailed;
    show();
  };
  const file = async () => ({
    name: `${id}-${card}${shape === "post" ? "" : `-${shape}`}${blobs.length > 1 ? `-${page + 1}` : ""}.png`,
    png: Array.from(new Uint8Array(await blobs[page].arrayBuffer())),
  });
  const actions: Record<string, () => Promise<unknown> | void> = {
    close: () => box.close(),
    previous: () => { page--; show(); },
    next: () => { page++; show(); },
    share: async () => {
      const at = button("share")!.getBoundingClientRect();
      await invoke("share_picture", { ...(await file()), x: at.x, y: at.y });
    },
    save: async () => { if (await invoke("save_picture", await file())) status.textContent = s.pictureSaved; },
    copy: async () => {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blobs[page] })]);
      status.textContent = s.pictureCopied;
    },
  };
  box.querySelector("form")!.addEventListener("change", e => {
    const { name, value } = e.target as HTMLInputElement;
    if (name === "card") card = value;
    if (name === "shape") shape = value as typeof shape;
    if (name === "colour") colour = value as typeof colour;
    redraw();
  });
  box.addEventListener("click", async e => {
    if (e.target === box) return box.close();
    const action = (e.target as HTMLElement).closest<HTMLElement>("[data-do]")?.dataset.do;
    if (!action) return;
    status.textContent = "";
    try { await actions[action](); } catch (err) { console.error(err); status.textContent = s.pictureFailed; }
  });
  // An extra step in the history, so that Back closes the picture and stays on the hadith
  history.pushState(history.state, "");
  let left = false;
  const leave = () => { left = true; box.close(); };
  addEventListener("popstate", leave);
  box.addEventListener("close", () => {
    removeEventListener("popstate", leave);
    if (!left) history.back();
    URL.revokeObjectURL(img.src);
    box.remove();
  });
  document.body.append(box);
  box.showModal();
  await redraw();
}
