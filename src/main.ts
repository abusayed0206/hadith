import { listen } from "@tauri-apps/api/event";
import { listBooks } from "./api/catalog";
import { prepareDatabase } from "./api/hadith";
import { fetchSettings } from "./api/settings";
import { showRows } from "./components/hadith-list";
import { t } from "./i18n";
import { renderAbout } from "./pages/about";
import { renderBook } from "./pages/book";
import { renderChapter } from "./pages/chapter";
import { renderHadithDetail } from "./pages/hadith-detail";
import { renderHome } from "./pages/home";
import { renderSearch } from "./pages/search";
import { renderSettings } from "./pages/settings";
import { isMac, isPhone } from "./platform";
import { router } from "./router";
import { renderShell, showContents, showTitle } from "./shell";
import { appStore } from "./state/store";
import "./styles/styles.css";

const main = document.getElementById("app-content")!;

interface Place { top: number; rows: number }
/** Where the reader was on each page of the history, so that Back returns to the same line. */
const places = new Map<number, Place>();
let shown = router.position;
let drawn = false;
const here = (): Place => ({ top: main.scrollTop, rows: main.querySelectorAll(".hadith").length });

async function renderPage(place?: Place) {
  const { path, params } = router.currentRoute;
  const position = (shown = router.position);
  drawn = false;
  showRows(place?.rows ?? 0);
  await renderShell();
  if (!["/book", "/chapter", "/hadith"].includes(path)) showContents();
  // Its own box for every page: one that is still loading when the reader goes on never draws over the next
  if (position !== router.position) return;
  const page = document.createElement("div");
  main.replaceChildren(page);
  main.scrollTop = 0;

  if (path === "/") await renderHome(page);
  else if (path === "/book" && params.id) await renderBook(page, params.id);
  else if (path === "/chapter" && params.bookId) await renderChapter(page, params.bookId, params.chapter ? Number(params.chapter) : null);
  else if (path === "/hadith" && params.bookId && params.number) await renderHadithDetail(page, params.bookId, params.number);
  else if (path === "/search") await renderSearch(page, params);
  else if (path === "/settings") renderSettings(page);
  else if (path === "/about") renderAbout(page);
  else {
    const s = t(appStore.get().ui_language);
    showTitle(s.appTitle);
    page.innerHTML = `<div class="page"><p class="empty">${s.pageMissing}</p><a class="button" href="#/">${s.booksHeading}</a></div>`;
  }
  if (!page.isConnected) return;
  if (place) main.scrollTop = place.top;
  drawn = true;
}

async function waitForDatabase(): Promise<void> {
  const s = t(appStore.get().ui_language);
  main.innerHTML = `<div class="prepare"><h1>${s.appTitle}</h1><p>${s.loading}</p><progress max="100" value="0" hidden></progress></div>`;
  const bar = main.querySelector("progress")!;
  try {
    await prepareDatabase(percent => {
      main.querySelector("p")!.textContent = s.preparing;
      bar.hidden = false;
      bar.value = percent;
    });
    await listBooks();
  } catch (err) {
    console.error(err);
    main.innerHTML = `<div class="prepare"><h1>${s.appTitle}</h1><p role="alert">${s.prepareError}</p><button class="button">${s.tryAgain}</button></div>`;
    await new Promise(retry => main.querySelector("button")!.addEventListener("click", retry));
    return waitForDatabase();
  }
}

function openSearch() {
  const quick = document.querySelector<HTMLInputElement>("#quick-search input")!;
  if (quick.checkVisibility({ visibilityProperty: true })) quick.select();
  else if (router.currentRoute.path === "/search") main.querySelector<HTMLInputElement>("[name=query]")!.select();
  else router.navigate("/search");
}

function bindKeys() {
  addEventListener("keydown", e => {
    const command = e.ctrlKey || e.metaKey;
    if (command && e.key.toLowerCase() === "k") {
      e.preventDefault();
      return openSearch();
    }
    if (command || e.altKey || e.shiftKey || document.querySelector("dialog[open]")
      || (e.target as HTMLElement).closest("input, select, textarea")) return;
    if (e.key === "/") {
      e.preventDefault();
      openSearch();
    } else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      main.querySelector<HTMLElement>(`.pager [rel=${e.key === "ArrowLeft" ? "prev" : "next"}]`)?.click();
    }
  });
  document.getElementById("quick-search")!.addEventListener("submit", e => {
    e.preventDefault();
    const query = String(new FormData(e.target as HTMLFormElement).get("query")).trim();
    if (query) router.navigate("/search", { query });
  });
  // The "Go" menu that src-tauri/src/lib.rs adds on macOS
  if (isMac) listen<string>("menu", ({ payload }) => {
    if (payload === "back") history.back();
    else if (payload === "forward") history.forward();
    else if (payload === "search") openSearch();
    else router.navigate(payload);
  }).catch(console.error);
}

async function init() {
  document.documentElement.dataset.platform = isMac ? "mac" : isPhone ? "phone" : "pc";
  // Settings come from Rust before anything is drawn, so the wrong theme never flashes
  try { await fetchSettings(); } catch (e) { console.warn("Could not load settings, using defaults:", e); }
  document.documentElement.dataset.theme = appStore.get().theme.toLowerCase();

  await waitForDatabase();
  delete document.body.dataset.preparing;
  bindKeys();

  let before = appStore.get();
  appStore.subscribe(state => {
    const texts = state.ui_language !== before.ui_language || String(state.content_languages) !== String(before.content_languages);
    before = state;
    if (texts) renderPage(here());
    else document.documentElement.dataset.theme = state.theme.toLowerCase();
  });
  router.subscribe(() => {
    if (drawn) places.set(shown, here());
    renderPage(router.returning ? places.get(router.position) : undefined);
    main.focus({ preventScroll: true });
  });
  renderPage();
}

init();
