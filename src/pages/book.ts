import { getBookChapters, getBookName } from "../api/catalog";
import { esc } from "../components/hadith-card";
import { appStore } from "../state/store";
import { router } from "../router";
import { t, formatNumber } from "../i18n";

export async function renderBook(container: HTMLElement, bookId: string) {
  const lang = appStore.get().ui_language;
  const s = t(lang);
  container.innerHTML = `
    <div class="container page">
      <div class="page-top">
        <button id="back-btn" class="btn btn-ghost">← ${s.backCollections}</button>
        <h1 class="page-title">${esc(getBookName(bookId, lang))}</h1>
      </div>
      <form id="jump" class="glass-strong panel jump">
        <label for="jump-number">${s.jumpToHadith}</label>
        <input id="jump-number" class="input" inputmode="decimal" autocomplete="off" placeholder="${s.hadithNumberPH}" required />
        <button class="btn btn-gold">${s.goBtn}</button>
      </form>
      <h2 class="section-heading">${s.chaptersHeading}</h2>
      <div id="chapters" class="hadith-list"></div>
    </div>`;
  container.querySelector("#back-btn")!.addEventListener("click", () => router.navigate("/"));
  container.querySelector("#jump")!.addEventListener("submit", e => {
    e.preventDefault();
    const number = container.querySelector<HTMLInputElement>("#jump-number")!.value.trim();
    router.navigate("/hadith", { bookId, number });
  });

  const list = container.querySelector<HTMLElement>("#chapters")!;
  try {
    const chapters = await getBookChapters(bookId);
    list.innerHTML = chapters.map(c => {
      const address = new URLSearchParams({ bookId, ...(c.number !== null && { chapter: String(c.number) }) });
      const [name, second] = lang === "Bn" ? [c.name_bn, c.name_en] : [c.name_en, c.name_bn];
      return `
        <a class="glass-strong card-hover chapter-card" href="#/chapter?${esc(String(address))}">
          ${c.number ? `<span class="chapter-number">${formatNumber(c.number, lang)}</span>` : ""}
          <span>
            <span class="chapter-name">${esc(name ?? s.allHadiths)}</span>
            ${second ? `<span class="chapter-second">${esc(second)}</span>` : ""}
            <span class="chapter-second">${s.hadithRange} ${formatNumber(c.first, lang)}–${formatNumber(c.last, lang)} · ${formatNumber(c.hadith_count, lang)} ${s.hadithCount}</span>
          </span>
        </a>`;
    }).join("");
  } catch (err) {
    console.error(err);
    list.innerHTML = `<p class="error">${s.loadError}</p>`;
  }
}
