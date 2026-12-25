import { listBooks } from "../api/catalog";
import { esc } from "../components/hadith-card";
import { icon } from "../components/icons";
import { t, formatNumber } from "../i18n";
import { router } from "../router";
import { bindJump, showTitle } from "../shell";
import { appStore } from "../state/store";

export async function renderHome(container: HTMLElement) {
  const lang = appStore.get().ui_language;
  const s = t(lang);
  showTitle(s.appTitle);
  try {
    const books = await listBooks();
    const name = (b: (typeof books)[number]) => esc(lang === "Bn" ? b.name_bn : b.name_en);
    container.innerHTML = `
      <div class="cover">
        <h1>${s.appTitle}</h1>
        <form id="search" class="big-search" role="search">
          ${icon("search")}
          <input name="query" type="search" autocomplete="off" required placeholder="${s.queryPlaceholder}" aria-label="${s.queryPlaceholder}" />
          <button class="button">${s.searchBtn}</button>
        </form>
        <form id="jump" class="jump">
          <label for="jump-book">${s.jumpToHadith}</label>
          <select id="jump-book" name="book">${books.map(b => `<option value="${b.id}">${name(b)}</option>`).join("")}</select>
          <input id="jump-number" name="number" inputmode="decimal" autocomplete="off" required placeholder="${s.hadithNumberPH}" aria-label="${s.hadithNumberPH}" />
          <button class="button">${s.goBtn}</button>
        </form>
      </div>
      <div class="page books">
        <h2>${s.booksHeading}</h2>
        <div id="books-grid">${books.map(b => `
          <a class="book-card" href="#/book?id=${b.id}">
            <span><strong>${name(b)}</strong>${formatNumber(b.hadith_count, lang)}${s.hadithCount}</span>
            <span class="arabic-name" lang="ar">${esc(b.name_ar)}</span>
          </a>`).join("")}</div>
      </div>`;
    container.querySelector("#search")!.addEventListener("submit", e => {
      e.preventDefault();
      const query = String(new FormData(e.target as HTMLFormElement).get("query")).trim();
      if (query) router.navigate("/search", { query });
    });
    bindJump(container);
  } catch (err) {
    console.error(err);
    container.innerHTML = `<div class="page"><p class="error" role="alert">${s.loadBooksError}</p></div>`;
  }
}
