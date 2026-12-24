import { getHadith } from "../api/hadith";
import { getBookName } from "../api/catalog";
import { appStore } from "../state/store";
import { bindHadiths, esc, renderHadith } from "../components/hadith-card";
import { router } from "../router";
import { t, formatNumber } from "../i18n";

export async function renderHadithDetail(container: HTMLElement, bookId: string, number: string) {
  const lang = appStore.get().ui_language;
  const s = t(lang);
  container.innerHTML = `
    <div class="container page">
      <div class="page-top"><button id="back-btn" class="btn btn-ghost">← ${s.backBook}</button></div>
      <div id="hadith"><p class="empty">${s.loading}</p></div>
    </div>`;
  container.querySelector("#back-btn")!.addEventListener("click", () => router.navigate("/book", { id: bookId }));

  const content = container.querySelector<HTMLElement>("#hadith")!;
  try {
    content.innerHTML = renderHadith(await getHadith(bookId, number), true);
    bindHadiths(content);
  } catch (err) {
    console.error(err);
    const missing = String(err).includes("not found");
    content.innerHTML = `<p class="error">${missing ? s.notFound : s.loadError}<br />
      ${esc(getBookName(bookId, lang))} ${esc(formatNumber(number, lang))}</p>`;
  }
}
