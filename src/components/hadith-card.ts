import type { Hadith } from "../api/hadith";
import { keep } from "../api/settings";
import { getBookName, hadithAddress, hadithLabel } from "../api/catalog";
import { appStore } from "../state/store";
import { t, formatNumber } from "../i18n";
import { askLink } from "./ask-ai";
import { icon } from "./icons";
import { openPicture } from "./picture";

export const esc = (text: string) =>
  text.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export function keepButton(id: string): string {
  const { ui_language, saved } = appStore.get();
  const s = t(ui_language), on = saved.includes(id);
  return `<button class="quiet keep" data-keep="${id}" aria-pressed="${on}">${icon("bookmark")}<span>${on ? s.kept : s.keep}</span></button>`;
}

/** One hadith. `full` adds what only its own page shows. `withBook`: the list mixes books. */
export function renderHadith(h: Hadith, full: boolean, withBook = full): string {
  const { ui_language: lang, content_languages: shown } = appStore.get();
  const s = t(lang);
  const second = h.islamic_foundation;
  const bangla = h.bangla ?? second?.text;
  const label = hadithLabel(h.id, lang);
  const grades = [
    ...h.grades.map(g => `${g.grade} (${g.scholar})`),
    ...(h.bangla_grade ? [h.bangla_grade] : []),
    ...(second?.grade && !h.bangla ? [second.grade] : []),
  ].join(" · ");

  const notes = (layer: string) => h.notes.filter(n => n.layer === layer).map(n => lang === "Bn" ? n.bn : n.en);
  const others = (layer: string) => (h.notes.find(n => n.layer === layer && n.other)?.other ?? "").split(", ").filter(Boolean);
  const plainNotes = (layer: string) =>
    notes(layer).map(n => n.replace("{other}", others(layer).map(id => hadithLabel(id, lang)).join(", ")));
  const linkTo = (id: string) => `<a href="${esc(hadithAddress(id))}">${esc(hadithLabel(id, lang))}</a>`;
  const noteHTML = (layer: string) =>
    notes(layer).map(n => `<p class="hadith-note">${esc(n).replace("{other}", others(layer).map(linkTo).join(", "))}</p>`).join("");

  // A copied text never travels without its source, grades and doubts.
  const copy = (text: string, layer: string) => {
    const all = [text, label, ...plainNotes(layer), grades && `${s.grade}: ${grades}`, h.link].filter(Boolean).join("\n\n");
    return `<button class="quiet" data-copy="${esc(all)}">${icon("copy")}<span>${s.copyBtn}</span></button>`;
  };
  const block = (text: string, layer: string, attributes: string) =>
    `<div class="hadith-text"><p ${attributes}>${esc(text)}</p>${full ? copy(text, layer) : ""}</div>`;

  const parts: string[] = [];
  if (shown.includes("Ar")) {
    parts.push((h.arabic ? block(h.arabic, "arabic", 'lang="ar" class="hadith-arabic"') : "") + noteHTML("arabic"));
  }
  if (bangla) parts.push(block(bangla, "bangla", 'lang="bn" class="hadith-bangla"') + noteHTML("bangla"));
  // Without Bangla the English is always shown, whatever the reader chose.
  if (shown.includes("En") || !bangla) {
    parts.push((bangla ? "" : noteHTML("bangla"))
      + (h.english ? block(h.english, "english", 'lang="en" class="hadith-english"') : "") + noteHTML("english"));
  }
  if (grades) parts.push(`<p class="hadith-more"><strong>${s.grade}:</strong> ${esc(grades)}</p>`);
  if (full && second) {
    const note = second.note?.replace(/<br\s*\/?>/g, "");
    const rows = [
      second.heading && `<p>${esc(second.heading)}</p>`,
      second.narrator && `<p>${s.narrator}: ${esc(second.narrator)}</p>`,
      h.bangla && second.text && `<p lang="bn" class="hadith-bangla">${esc(second.text)}</p>`,
      h.bangla && second.grade && `<p><strong>${s.grade}:</strong> ${esc(second.grade)}</p>`,
      note && `<p><strong>${s.note}:</strong> ${esc(note)}</p>`,
    ].filter(Boolean).join("");
    if (rows) {
      parts.push(`<details class="hadith-second" open>
        <summary>${s.secondTranslation} (${s.number} ${formatNumber(second.number, lang)})</summary>${rows}</details>`);
    }
  }
  if (full && h.related.length) {
    parts.push(`<p class="hadith-more"><strong>${s.related}:</strong> ${h.related.map(linkTo).join(", ")}</p>`);
  }
  // In a list one button copies every text that is shown
  const layers = [
    ...(shown.includes("Ar") && h.arabic ? [["arabic", h.arabic]] : []),
    ...(bangla ? [["bangla", bangla]] : []),
    ...((shown.includes("En") || !bangla) && h.english ? [["english", h.english]] : []),
  ];
  const all = [...layers.map(([, text]) => text), label, ...new Set(layers.flatMap(([layer]) => plainNotes(layer))),
    grades && `${s.grade}: ${grades}`, h.link].filter(Boolean).join("\n\n");
  parts.push(`<div class="actions">
    ${keepButton(h.id)}
    ${full ? "" : `<button class="quiet" data-copy="${esc(all)}">${icon("copy")}<span>${s.copyBtn}</span></button>`}
    <button class="quiet" data-picture="${h.id}">${icon("picture")}<span>${s.picture}</span></button>
    ${full ? `<button class="quiet copy-link" data-copy="${esc(h.link)}">${icon("link")}<span>${s.copyLink}</span></button>${askLink("", h.link)}` : ""}
  </div>`);

  const cited = h.cited_as ? `<span class="hadith-cited">${s.citedAs} ${formatNumber(h.cited_as.split(".")[0], lang)}</span>` : "";
  const number = `<span class="number">${formatNumber(h.number, lang)}</span>`;
  const heading = `${withBook ? esc(getBookName(h.book_id, lang)) : s.hadith} ${number}`;
  return `
    <article class="hadith" data-hadith="${h.id}">
      <header>
        ${full ? `<h1>${heading}</h1>` : `<h2><a class="hadith-number" href="${esc(hadithAddress(h.id))}" aria-label="${esc(label)}">${heading}</a></h2>`}
        ${cited}
      </header>
      ${parts.join("")}
    </article>`;
}

/** The buttons of all hadiths in a container. Call once per container. */
export function bindHadiths(container: HTMLElement): void {
  container.addEventListener("click", async e => {
    const target = e.target as HTMLElement;
    const picture = target.closest<HTMLElement>("[data-picture]");
    if (picture) return openPicture(picture.dataset.picture!);
    const keeper = target.closest<HTMLElement>("[data-keep]");
    if (keeper) {
      const id = keeper.dataset.keep!;
      keep(id, !appStore.get().saved.includes(id));
      keeper.outerHTML = keepButton(id);
      return container.querySelector<HTMLElement>(`[data-keep="${id}"]`)!.focus();
    }
    const button = target.closest<HTMLElement>("[data-copy]");
    if (!button) return;
    const s = t(appStore.get().ui_language);
    const words = button.querySelector("span")!;
    const ok = await navigator.clipboard.writeText(button.dataset.copy!).then(() => true, () => false);
    words.textContent = ok ? s.copied : s.copyFailed;
    setTimeout(() => { words.textContent = button.classList.contains("copy-link") ? s.copyLink : s.copyBtn; }, 2000);
  });
}
