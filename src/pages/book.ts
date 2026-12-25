import { getBookChapters, getBookName, listBooks } from "../api/catalog";
import { esc } from "../components/hadith-card";
import { t, formatNumber } from "../i18n";
import { isMac } from "../platform";
import { bindJump, chapterAddress, jumpForm, showContents, showTitle } from "../shell";
import { appStore } from "../state/store";
import { renderChapter } from "./chapter";

export async function renderBook(container: HTMLElement, bookId: string) {
  const lang = appStore.get().ui_language;
  const s = t(lang);
  try {
    const chapters = await getBookChapters(bookId);
    if (!container.isConnected) return; // the reader went on
    // The Mac window has the chapters in their own column, so a book opens at its first text
    if (isMac && chapters.length) return renderChapter(container, bookId, chapters[0].number);
    showContents();
    const name = getBookName(bookId, lang);
    const arabic = (await listBooks()).find(b => b.id === bookId)?.name_ar ?? "";
    container.innerHTML = `
      <div class="page">
        ${showTitle(name, [{ name: s.booksHeading, href: "#/" }])}
        <header class="book-head"><h1 class="in-bar">${esc(name)}</h1><p class="arabic-name" lang="ar">${esc(arabic)}</p>
          <div class="jump-line"><span>${s.jumpToHadith}</span>${jumpForm(bookId)}</div></header>
        <h2>${s.chaptersHeading}</h2>
        <div id="chapters">${chapters.map(c => {
          const [first, second] = lang === "Bn" ? [c.name_bn, c.name_en] : [c.name_en, c.name_bn];
          return `
          <a class="chapter-card" href="${chapterAddress(bookId, c.number)}">
            <span class="number">${c.number === null ? "" : formatNumber(c.number, lang)}</span>
            <span><strong>${esc(first ?? s.allHadiths)}</strong>${second ? `<span>${esc(second)}</span>` : ""}</span>
            <span class="range">${formatNumber(c.first, lang)}–${formatNumber(c.last, lang)}</span>
          </a>`;
        }).join("")}</div>
      </div>`;
    bindJump(container, bookId);
  } catch (err) {
    console.error(err);
    container.innerHTML = `<div class="page"><p class="error" role="alert">${s.loadError}</p></div>`;
  }
}
