import type { Hadith } from "../api/hadith";
import { getBookName, hadithAddress, hadithLabel } from "../api/catalog";
import { appStore } from "../state/store";
import { t, formatNumber } from "../i18n";

export const esc = (text: string) =>
  text.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** One hadith. `full` adds what only its own page shows: chapter, second translation, related hadiths. */
export function renderHadith(h: Hadith, full: boolean): string {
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
    return `<button class="copy-btn" data-copy="${esc(all)}">${s.copyBtn}</button>`;
  };
  const block = (text: string, layer: string, attributes: string) =>
    `<div class="hadith-text">${copy(text, layer)}<p ${attributes}>${esc(text)}</p></div>`;

  const parts: string[] = [];
  if (full && h.chapter !== null) {
    const name = lang === "Bn" ? h.chapter_bn : h.chapter_en;
    parts.push(`<p class="hadith-chapter"><span>${s.chapter}</span> ${esc(name ?? "")}</p>`);
  }
  if (shown.includes("Ar")) {
    parts.push((h.arabic ? block(h.arabic, "arabic", 'lang="ar" class="font-arabic hadith-arabic"') : "") + noteHTML("arabic"));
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
  if (full) parts.push(`<button class="copy-btn copy-link" data-copy="${esc(h.link)}">${s.copyLink}</button>`);

  const cited = h.cited_as ? `<span class="hadith-cited">${s.citedAs} ${formatNumber(h.cited_as.split(".")[0], lang)}</span>` : "";
  return `
    <article class="glass-strong hadith ${full ? "" : "card-hover"}" data-hadith="${h.id}">
      <header class="hadith-head">
        <span>${esc(getBookName(h.book_id, lang))}</span>
        ${cited}
        <a class="hadith-number" href="${esc(hadithAddress(h.id))}">${s.hadith} ${formatNumber(h.number, lang)}</a>
      </header>
      ${parts.join("")}
    </article>`;
}

/** Copy buttons, and cards in a list that open their hadith. Call once per container. */
export function bindHadiths(container: HTMLElement): void {
  container.addEventListener("click", async e => {
    const target = e.target as HTMLElement;
    const button = target.closest<HTMLElement>("[data-copy]");
    if (button) {
      const s = t(appStore.get().ui_language);
      const before = button.textContent;
      const ok = await navigator.clipboard.writeText(button.dataset.copy!).then(() => true, () => false);
      button.textContent = ok ? s.copied : s.copyFailed;
      setTimeout(() => { button.textContent = before; }, 2000);
      return;
    }
    if (target.closest("a, button, summary") || getSelection()?.toString()) return;
    const card = target.closest<HTMLElement>(".card-hover[data-hadith]");
    if (card) location.hash = hadithAddress(card.dataset.hadith!);
  });
}
