import { onBackButtonPress } from "@tauri-apps/api/app";
import type { PluginListener } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { listBooks } from "./api/catalog";
import { boot } from "./api/boot";
import { prepareDatabase, prepareSearch } from "./api/hadith";
import { changeSettings } from "./api/settings";
import { showRows } from "./components/hadith-list";
import { t } from "./i18n";
import { renderAbout } from "./pages/about";
import { renderBook } from "./pages/book";
import { renderChapter } from "./pages/chapter";
import { renderHadithDetail } from "./pages/hadith-detail";
import { renderHome } from "./pages/home";
import { renderKept } from "./pages/kept";
import { renderSearch } from "./pages/search";
import { renderSettings } from "./pages/settings";
import { isMac, isPhone } from "./platform";
import { router } from "./router";
import { openQuery, renderShell, showContents, showTitle } from "./shell";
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
  else if (path === "/kept") await renderKept(page);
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
  main.innerHTML = `<div class="prepare"><h1>${s.appTitle}</h1><p>${s.preparing}</p><progress max="100" value="0" hidden></progress></div>`;
  const bar = main.querySelector("progress")!;
  try {
    await prepareDatabase(percent => {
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
    openQuery(new FormData(e.target as HTMLFormElement));
  });
  // The "Go" menu that src-tauri/src/lib.rs adds on macOS
  if (isMac) listen<string>("menu", ({ payload }) => {
    if (payload === "back") history.back();
    else if (payload === "forward") history.forward();
    else if (payload === "search") openSearch();
    else router.navigate(payload);
  }).catch(console.error);
}

/** Android asks us what Back does while there is a page to go back to. On the first page the system closes the app. */
let onBack: Promise<PluginListener> | undefined;
function followBack() {
  if (!isPhone) return;
  if (router.canGoBack) {
    onBack ??= onBackButtonPress(() => { history.back(); });
  } else {
    onBack?.then(listener => listener.unregister()).catch(console.error);
    onBack = undefined;
  }
}

/** The hadith at the top of a long list is where the reader is. */
function rememberPlace() {
  let timer = 0;
  main.addEventListener("scroll", () => {
    clearTimeout(timer);
    timer = window.setTimeout(() => {
      if (router.currentRoute.path !== "/chapter" || !main.scrollTop) return;
      const top = main.getBoundingClientRect().top + 60;
      const id = [...main.querySelectorAll<HTMLElement>(".hadith")].find(h => h.getBoundingClientRect().bottom > top)?.dataset.hadith;
      if (id && id !== appStore.get().last) changeSettings({ last: id });
    }, 800);
  }, { passive: true });
}

function applyLook() {
  const { theme, text_size } = appStore.get();
  document.documentElement.dataset.theme = theme.toLowerCase();
  document.documentElement.style.setProperty("--text", String(text_size / 100));
}

async function init() {
  document.documentElement.dataset.platform = isMac ? "mac" : isPhone ? "phone" : "pc";
  if (boot) appStore.set(boot.settings);
  applyLook();
  // Rust sent the books with the page, unless this is the first start after an install or update
  if (!boot?.books.length) await waitForDatabase();
  delete document.body.dataset.preparing;
  bindKeys();
  rememberPlace();

  let before = appStore.get();
  appStore.subscribe(state => {
    const texts = state.ui_language !== before.ui_language || String(state.content_languages) !== String(before.content_languages);
    before = state;
    applyLook();
    if (texts) renderPage(here());
  });
  router.subscribe(() => {
    if (drawn) places.set(shown, here());
    followBack();
    renderPage(router.returning ? places.get(router.position) : undefined);
    main.focus({ preventScroll: true });
  });
  await renderPage();
  requestAnimationFrame(() => setTimeout(() => {
    performance.mark("ready"); // the tests measure the start with it
    prepareSearch().catch(console.error);
  }));
}

init();
