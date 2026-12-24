import { listBooks, listGrades } from "../api/catalog";
import { searchHadiths } from "../api/hadith";
import { esc } from "../components/hadith-card";
import { renderHadithList } from "../components/hadith-list";
import { router } from "../router";
import { appStore } from "../state/store";
import { t, formatNumber } from "../i18n";

export async function renderHome(container: HTMLElement) {
  const lang = appStore.get().ui_language;
  const s = t(lang);
  container.innerHTML = `
    <div class="container page">
      <form id="search" class="glass-strong panel search">
        <input name="query" type="search" class="input" placeholder="${s.queryPlaceholder}" aria-label="${s.queryPlaceholder}" />
        <div class="filters">
          <select name="book_id" class="input books" aria-label="${s.book}"><option value="">${s.allBooks}</option></select>
          <input name="narrator" class="input" placeholder="${s.narratorPH}" aria-label="${s.narrator}" />
          <input name="grade" class="input" placeholder="${s.statusPH}" aria-label="${s.grade}" list="grades" />
          <input name="chapter" class="input" placeholder="${s.chapterPH}" aria-label="${s.chapter}" />
          <datalist id="grades"></datalist>
        </div>
        <button class="btn btn-gold">${s.searchBtn}</button>
      </form>

      <form id="jump" class="glass-strong panel jump">
        <label for="jump-book">${s.jumpToHadith}</label>
        <select id="jump-book" class="input books" required></select>
        <input id="jump-number" class="input" inputmode="decimal" autocomplete="off" placeholder="${s.hadithNumberPH}" aria-label="${s.hadithNumberPH}" required />
        <button class="btn btn-gold">${s.goBtn}</button>
      </form>

      <section id="results-section" hidden>
        <h2 class="section-heading">${s.searchResults}</h2>
        <div id="results"></div>
      </section>

      <h2 class="section-heading">${s.booksHeading}</h2>
      <div id="books-grid"></div>
    </div>`;

  const search = container.querySelector<HTMLFormElement>("#search")!;
  search.addEventListener("submit", e => {
    e.preventDefault();
    const params = Object.fromEntries(new FormData(search)) as Record<string, string>;
    if (!Object.values(params).some(value => value.trim())) return;
    container.querySelector<HTMLElement>("#results-section")!.hidden = false;
    renderHadithList(container.querySelector("#results")!, s.noResults, (limit, offset) =>
      searchHadiths({ ...params, limit, offset }));
  });

  container.querySelector("#jump")!.addEventListener("submit", e => {
    e.preventDefault();
    router.navigate("/hadith", {
      bookId: container.querySelector<HTMLSelectElement>("#jump-book")!.value,
      number: container.querySelector<HTMLInputElement>("#jump-number")!.value.trim(),
    });
  });

  const grid = container.querySelector<HTMLElement>("#books-grid")!;
  try {
    const books = await listBooks();
    const name = (b: (typeof books)[number]) => esc(lang === "Bn" ? b.name_bn : b.name_en);
    container.querySelectorAll(".books").forEach(select =>
      select.insertAdjacentHTML("beforeend", books.map(b => `<option value="${b.id}">${name(b)}</option>`).join("")));
    grid.innerHTML = books.map(b => `
      <a class="glass-strong card-hover book-card" href="#/book?id=${b.id}">
        <span class="chapter-name">${name(b)}</span>
        <span class="font-arabic book-arabic" lang="ar">${esc(b.name_ar)}</span>
        <span class="chapter-second">${formatNumber(b.hadith_count, lang)} ${s.hadithCount}</span>
      </a>`).join("");
    container.querySelector("#grades")!.innerHTML =
      (await listGrades()).map(grade => `<option value="${esc(grade)}"></option>`).join("");
  } catch (err) {
    console.error(err);
    grid.innerHTML = `<p class="error">${s.loadBooksError}</p>`;
  }
}
