import { getBookChapters, getBookName, listBooks } from "./api/catalog";
import { findReference } from "./api/hadith";
import { icon } from "./components/icons";
import { esc } from "./components/hadith-card";
import { formatNumber, t } from "./i18n";
import { isMac } from "./platform";
import { router } from "./router";
import { appStore } from "./state/store";

const byId = (id: string) => document.getElementById(id)!;

export interface Crumb { name: string; href: string }

/** Everything around the page. Runs after every change of route, language or theme. */
export async function renderShell() {
  const { ui_language: lang, theme } = appStore.get();
  const s = t(lang);
  const { path, params } = router.currentRoute;
  document.documentElement.lang = lang.toLowerCase();
  document.documentElement.dataset.theme = theme.toLowerCase();
  document.body.dataset.route = path.slice(1) || "home";

  const reading = ["/", "/book", "/chapter", "/hadith"].includes(path);
  const places = [
    ["/", "books", s.booksHeading, reading],
    ["/search", "search", s.searchBtn, path === "/search"],
    ["/kept", "bookmark", s.keptHadiths, path === "/kept"],
    ["/settings", "settings", s.settings, ["/settings", "/about", "/ai"].includes(path)],
  ] as const;
  const links = (from: number) => places.slice(from).map(([to, name, label, here]) =>
    `<a href="#${to}" id="nav-${name}" ${here ? 'aria-current="page"' : ""}>${icon(name)}<span>${label}</span></a>`).join("");

  byId("site-header").innerHTML = `
    <button id="go-back" class="tool" aria-label="${s.back}" ${router.canGoBack ? "" : "disabled"}>${icon("back")}</button>
    <button id="go-forward" class="tool" aria-label="${s.forward}" ${router.canGoForward ? "" : "disabled"}>${icon("forward")}</button>
    <a id="brand" href="#/">${s.appTitle}</a>
    <p id="title" data-tauri-drag-region></p>`;
  byId("go-back").addEventListener("click", () => history.back());
  byId("go-forward").addEventListener("click", () => history.forward());

  byId("places").setAttribute("aria-label", s.places);
  byId("sidebar").setAttribute("aria-label", s.places);
  const search = byId("quick-search");
  if (!search.children.length) search.innerHTML = `${icon("search")}<input type="search" name="query" autocomplete="off" />`;
  const input = search.querySelector("input")!;
  input.placeholder = s.searchBtn;
  input.setAttribute("aria-label", s.queryPlaceholder);
  if (path !== "/search") input.value = "";

  if (!isMac) {
    byId("places").innerHTML = links(0);
    return;
  }
  const bookId = path === "/book" ? params.id : params.bookId;
  const books = await listBooks().catch(() => []);
  byId("sidebar").innerHTML = `
    <div class="window-buttons" data-tauri-drag-region></div>
    <nav>
      <h2>${s.booksHeading}</h2>
      ${books.map(b => `<a href="#/book?id=${b.id}" ${b.id === bookId ? 'aria-current="page"' : ""}>${icon("books")}<span>${esc(getBookName(b.id, lang))}</span></a>`).join("")}
    </nav>
    <nav class="other-places">${links(1)}</nav>`;
}

/** The title in the bar, and the way up for pages inside a book. */
export function showTitle(title: string, crumbs: Crumb[] = []): string {
  const { ui_language: lang } = appStore.get();
  byId("title").textContent = title;
  document.title = title === t(lang).appTitle ? title : `${title} | ${t(lang).appTitle}`;
  return crumbs.length
    ? `<nav class="crumbs">${crumbs.map(c => `<a href="${esc(c.href)}">${esc(c.name)}</a>`).join(icon("forward"))}</nav>`
    : "";
}

export const chapterAddress = (bookId: string, chapter: number | null) =>
  `#/chapter?${new URLSearchParams({ bookId, ...(chapter !== null && { chapter: String(chapter) }) })}`;

/** The chapters of the open book, beside the text. Call without a book to hide them. */
export async function showContents(bookId?: string, chapter?: number | null) {
  const pane = byId("contents");
  if (!bookId) {
    pane.hidden = true;
    return;
  }
  const { ui_language: lang } = appStore.get();
  const s = t(lang);
  const chapters = await getBookChapters(bookId);
  if (!["chapter", "hadith", "book"].includes(document.body.dataset.route!)) return; // the reader went on
  const key = `${bookId} ${lang}`;
  if (pane.dataset.shows !== key) {
    pane.dataset.shows = key;
    pane.setAttribute("aria-label", s.chaptersHeading);
    pane.innerHTML = `
      <h2><a href="#/book?id=${bookId}">${esc(getBookName(bookId, lang))}</a></h2>
      ${jumpForm(bookId)}
      <nav>${chapters.map(c => `<a href="${chapterAddress(bookId, c.number)}" data-chapter="${c.number}">
        <span class="number">${c.number === null ? "" : formatNumber(c.number, lang)}</span>
        <span>${esc((lang === "Bn" ? c.name_bn : c.name_en) ?? s.allHadiths)}</span></a>`).join("")}</nav>`;
    bindJump(pane, bookId);
  }
  pane.hidden = false;
  pane.querySelector("[aria-current]")?.removeAttribute("aria-current");
  const current = pane.querySelector<HTMLElement>(`[data-chapter="${chapter}"]`);
  current?.setAttribute("aria-current", "true");
  if (current) {
    const [box, view] = [current.getBoundingClientRect(), pane.getBoundingClientRect()];
    if (box.top < view.top || box.bottom > view.bottom) pane.scrollTop += box.top - view.top - view.height / 3;
  }
}

export function jumpForm(bookId: string): string {
  const s = t(appStore.get().ui_language);
  return `
    <form class="jump" data-book="${bookId}">
      <input name="number" inputmode="decimal" autocomplete="off" required placeholder="${s.hadithNumberPH}" aria-label="${s.jumpToHadith}: ${s.hadithNumberPH}" />
      <button class="button" aria-label="${s.goBtn}">${icon("forward")}</button>
    </form>`;
}

export function bindJump(container: HTMLElement, bookId?: string) {
  const form = container.querySelector<HTMLFormElement>(".jump")!;
  form.addEventListener("submit", e => {
    e.preventDefault();
    const data = new FormData(form);
    router.navigate("/hadith", { bookId: bookId ?? String(data.get("book")), number: String(data.get("number")).trim() });
  });
}

/** Goes to the hadith if that is what was typed, or else searches. `form` has a "query" and maybe filters. */
export async function openQuery(form: FormData) {
  const filled = Object.fromEntries([...form].map(([k, v]) => [k, String(v).trim()]).filter(([, v]) => v));
  if (!Object.keys(filled).length) return;
  const found = Object.keys(filled).length === 1 && filled.query ? await findReference(filled.query).catch(() => null) : null;
  if (!found) return router.navigate("/search", filled);
  const [bookId, number] = found.split("-");
  router.navigate("/hadith", { bookId, number });
}

export function pager(links: { rel: "prev" | "next"; href: string; label: string; name: string }[]): string {
  if (!links.length) return "";
  return `<nav class="pager">${links.map(l => `
    <a rel="${l.rel}" href="${esc(l.href)}">${l.rel === "prev" ? icon("back") : ""}
      <span><small>${l.label}</small>${esc(l.name)}</span>${l.rel === "next" ? icon("forward") : ""}</a>`).join("")}</nav>`;
}
