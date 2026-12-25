import { listBooks, listGrades } from "../api/catalog";
import { prepareSearch, searchHadiths } from "../api/hadith";
import { askLink } from "../components/ask-ai";
import { esc } from "../components/hadith-card";
import { renderHadithList } from "../components/hadith-list";
import { icon } from "../components/icons";
import { t, formatNumber } from "../i18n";
import { isPhone } from "../platform";
import { openQuery, showTitle } from "../shell";
import { appStore } from "../state/store";

/** The search is in the address, so Back returns to the same results. */
export async function renderSearch(container: HTMLElement, params: Record<string, string>) {
  const lang = appStore.get().ui_language;
  const s = t(lang);
  showTitle(s.appTitle);
  const value = (name: string) => `value="${esc(params[name] ?? "")}"`;
  const narrowed = ["book_id", "narrator", "grade", "chapter"].some(name => params[name]);
  const [books, grades] = await Promise.all([listBooks(), listGrades().catch(() => [])]);
  if (!container.isConnected) return; // the reader went on
  container.innerHTML = `
    <div class="page">
      <h1 class="sr-only">${s.searchBtn}</h1>
      <form id="search" class="search" role="search">
        <div class="big-search">
          <input name="query" type="search" autocomplete="off" ${value("query")} placeholder="${s.queryPlaceholder}" aria-label="${s.queryPlaceholder}" />
          <button class="button" aria-label="${s.searchBtn}">${icon("search")}</button>
        </div>
        <details ${narrowed ? "open" : ""}>
          <summary>${s.filters}</summary>
          <div class="filters">
            <label>${s.book}<select name="book_id"><option value="">${s.allBooks}</option>${books.map(b =>
              `<option value="${b.id}" ${b.id === params.book_id ? "selected" : ""}>${esc(lang === "Bn" ? b.name_bn : b.name_en)}</option>`).join("")}</select></label>
            <label>${s.narrator}<input name="narrator" ${value("narrator")} placeholder="${s.narratorPH}" /></label>
            <label>${s.grade}<input name="grade" list="grades" ${value("grade")} placeholder="${s.statusPH}" /></label>
            <label>${s.chapter}<input name="chapter" ${value("chapter")} /></label>
            <datalist id="grades">${grades.map(g => `<option value="${esc(g)}"></option>`).join("")}</datalist>
          </div>
        </details>
      </form>
      ${params.query ? `<p class="ask">${askLink(params.query)}</p>` : ""}
      <div id="results"><p class="empty">${s.searchHint}</p></div>
    </div>`;

  const form = container.querySelector<HTMLFormElement>("#search")!;
  form.addEventListener("submit", e => {
    e.preventDefault();
    openQuery(new FormData(form));
  });
  if (Object.keys(params).length) {
    const results = container.querySelector<HTMLElement>("#results")!;
    results.innerHTML = `<p class="empty">${s.loading}</p>`;
    // Only in the first minute after an install or update
    await prepareSearch(percent => {
      results.innerHTML = `<p class="empty">${s.preparingSearch} ${formatNumber(percent, lang)}%</p>`;
    }).catch(console.error);
    if (!container.isConnected) return;
    await renderHadithList(results, s.noResults, (limit, offset) =>
      searchHadiths({ ...params, limit, offset }), true);
  } else if (!isPhone) {
    form.querySelector<HTMLInputElement>("[name=query]")!.focus();
  }
}
