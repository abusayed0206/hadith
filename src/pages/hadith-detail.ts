import { changeSettings } from "../api/settings";
import { getAround, getHadith } from "../api/hadith";
import { getBookName, hadithAddress, hadithLabel } from "../api/catalog";
import { bindHadiths, esc, renderHadith } from "../components/hadith-card";
import { t, formatNumber } from "../i18n";
import { chapterAddress, pager, showContents, showTitle } from "../shell";
import { appStore } from "../state/store";

export async function renderHadithDetail(container: HTMLElement, bookId: string, number: string) {
  const lang = appStore.get().ui_language;
  const s = t(lang);
  const book = getBookName(bookId, lang);
  const up = [{ name: s.booksHeading, href: "#/" }, { name: book, href: `#/book?id=${bookId}` }];
  try {
    const hadith = await getHadith(bookId, number);
    const chapter = lang === "Bn" ? hadith.chapter_bn : hadith.chapter_en;
    if (chapter) up.push({ name: chapter, href: chapterAddress(bookId, hadith.chapter) });
    if (appStore.get().last !== hadith.id) changeSettings({ last: hadith.id });
    const [previous, next] = await getAround(hadith.id);
    if (!container.isConnected) return; // the reader went on
    container.innerHTML = `
      <div class="page">
        ${showTitle(chapter ?? book, up)}
        <div id="hadith">${renderHadith(hadith, true)}</div>
        ${pager([
          ...(previous ? [{ rel: "prev" as const, label: s.previousHadith, id: previous }] : []),
          ...(next ? [{ rel: "next" as const, label: s.nextHadith, id: next }] : []),
        ].map(({ rel, label, id }) => ({ rel, label, name: hadithLabel(id, lang), href: hadithAddress(id) })))}
      </div>`;
    bindHadiths(container.querySelector("#hadith")!);
    showContents(bookId, hadith.chapter).catch(console.error);
  } catch (err) {
    console.error(err);
    if (!container.isConnected) return; // the reader went on
    const missing = String(err).includes("not found");
    showContents();
    container.innerHTML = `<div class="page">${showTitle(book, up)}<div id="hadith"><p class="error" role="alert">${missing ? s.notFound : s.loadError}<br />
      ${esc(book)} ${esc(formatNumber(number, lang))}</p></div></div>`;
  }
}
