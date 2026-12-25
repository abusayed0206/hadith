import { hadithAddress, hadithLabel, listBooks } from "../api/catalog";
import { getToday } from "../api/hadith";
import { bookCover } from "../components/book-cover";
import { bindHadiths, esc, keepButton } from "../components/hadith-card";
import { icon } from "../components/icons";
import { t, formatNumber } from "../i18n";
import { changeSettings } from "../api/settings";
import { updateReminder, version } from "../release";
import { openQuery, showTitle } from "../shell";
import { appStore } from "../state/store";

export async function renderHome(container: HTMLElement) {
  const { ui_language: lang, content_languages: shown, last } = appStore.get();
  const s = t(lang);
  showTitle(s.appTitle);
  try {
    const [books, today] = await Promise.all([listBooks(), getToday()]);
    container.innerHTML = `
      <h1 class="sr-only">${s.appTitle}</h1>
      <div class="cover">
        <form id="search" class="big-search" role="search">
          <input name="query" type="search" autocomplete="off" required placeholder="${s.queryPlaceholder}" aria-label="${s.queryPlaceholder}" />
          <button class="button" aria-label="${s.searchBtn}">${icon("search")}</button>
        </form>
        ${today ? `
        <section id="today" aria-labelledby="today-title">
          <h2 id="today-title">${s.today}</h2>
          <div class="today-texts">
            ${shown.includes("Ar") && today.arabic ? `<p lang="ar" class="hadith-arabic">${esc(today.arabic)}</p>` : ""}
            ${lang === "En" ? `<p lang="en" class="hadith-english">${esc(today.english ?? "")}</p>` : `<p lang="bn" class="hadith-bangla">${esc(today.bangla ?? "")}</p>`}
          </div>
          <div class="actions">
            <a class="quiet" href="${esc(hadithAddress(today.id))}">${icon("books")}<span>${esc(hadithLabel(today.id, lang))}</span></a>
            ${keepButton(today.id)}
            <button class="quiet" data-picture="${today.id}">${icon("picture")}<span>${s.picture}</span></button>
          </div>
        </section>` : ""}
      </div>
      <div class="page books">
        ${updateReminder()}
        ${last ? `<a id="continue" href="${esc(hadithAddress(last))}">${icon("bookmark")}
          <span><small>${s.continueReading}</small>${esc(hadithLabel(last, lang))}</span>${icon("forward")}</a>` : ""}
        <h2 class="sr-only">${s.booksHeading}</h2>
        <div id="books-grid">${books.map(b => `
          <a class="book-card" href="#/book?id=${b.id}">
            ${bookCover(b)}
            <strong>${esc(lang === "Bn" ? b.name_bn : b.name_en)}</strong>
            <small>${formatNumber(b.hadith_count, lang)}${s.hadithCount}</small>
          </a>`).join("")}</div>
      </div>`;
    container.querySelector("#search")!.addEventListener("submit", e => {
      e.preventDefault();
      openQuery(new FormData(e.target as HTMLFormElement));
    });
    bindHadiths(container);
    const reminder = container.querySelector("#reminder");
    reminder?.querySelector("button")!.addEventListener("click", () => {
      changeSettings({ reminder_closed: version });
      reminder.remove();
    });
  } catch (err) {
    console.error(err);
    container.innerHTML = `<div class="page"><p class="error" role="alert">${s.loadBooksError}</p></div>`;
  }
}
