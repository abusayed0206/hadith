import { router, Route } from "./router";
import { appStore } from "./state/store";
import "./styles/styles.css";
import { fetchSettings, saveSettings } from "./api/settings";
import { renderHome } from "./pages/home";
import { renderBook } from "./pages/book";
import { renderChapter } from "./pages/chapter";
import { renderHadithDetail } from "./pages/hadith-detail";
import { renderAbout } from "./pages/about";
import { renderAck } from "./pages/ack";
import { renderDownload } from "./pages/download";
import { t } from "./i18n";
import { listBooks } from "./api/catalog";
import { prepareDatabase } from "./api/hadith";

// ─── Shell UI: apply state to the static HTML shell ──────────────────────────

function updateShellUI() {
  const state = appStore.get();
  const s = t(state.ui_language);
  const route = router.currentRoute;

  // Theme
  if (state.theme === "Dark") {
    document.documentElement.setAttribute("data-theme", "dark");
    (document.querySelector(".icon-sun") as HTMLElement | null)?.style.setProperty("display", "none");
    (document.querySelector(".icon-moon") as HTMLElement | null)?.style.setProperty("display", "block");
  } else {
    document.documentElement.setAttribute("data-theme", "light");
    (document.querySelector(".icon-sun") as HTMLElement | null)?.style.setProperty("display", "block");
    (document.querySelector(".icon-moon") as HTMLElement | null)?.style.setProperty("display", "none");
  }

  // UI Language indicator shows the language the toggle will switch TO
  const langIndicator = document.getElementById("lang-indicator");
  if (langIndicator) langIndicator.textContent = state.ui_language === "Bn" ? "English" : "বাংলা";
  document.documentElement.lang = state.ui_language.toLowerCase();

  // Topbar title based on current route
  const titleEl = document.getElementById("topbar-title");
  if (titleEl) {
    if (route.path === "/") titleEl.textContent = s.appTitle;
    else if (route.path === "/about") titleEl.textContent = s.aboutTitle;
    else if (route.path === "/ack") titleEl.textContent = s.ackTitle;
    else if (route.path === "/download") titleEl.textContent = s.downloadTitle;
    else if (route.path === "/book") titleEl.textContent = s.book;
    else if (route.path === "/chapter") titleEl.textContent = s.chapter;
    else if (route.path === "/hadith") titleEl.textContent = s.hadith;
    else titleEl.textContent = s.appTitle;
  }

  // Panel titles and nav labels
  const panelTitle = document.getElementById("settings-panel-title");
  if (panelTitle) panelTitle.textContent = s.settings;
  const menuTitle = document.getElementById("main-menu-title");
  if (menuTitle) menuTitle.textContent = s.menu;
  const navHome = document.getElementById("nav-home");
  if (navHome) navHome.textContent = s.home;
  const navAbout = document.getElementById("nav-about");
  if (navAbout) navAbout.textContent = s.about;
  const navAck = document.getElementById("nav-ack");
  if (navAck) navAck.textContent = s.acknowledgments;
  const navDownload = document.getElementById("nav-download");
  if (navDownload) navDownload.textContent = s.download;

  // Content language labels
  const lblContentLang = document.getElementById("lbl-content-lang");
  if (lblContentLang) lblContentLang.textContent = s.contentLang;
  const contentLangHint = document.getElementById("content-lang-hint");
  if (contentLangHint) contentLangHint.textContent = s.contentLangHint;
  const btnAr = document.getElementById("btn-content-ar");
  if (btnAr) btnAr.textContent = s.arabic;
  const btnBn = document.getElementById("btn-content-bn") as HTMLButtonElement | null;
  if (btnBn) btnBn.textContent = s.bangla;
  const btnEn = document.getElementById("btn-content-en");
  if (btnEn) btnEn.textContent = s.english;

  // Content language button active states — Bangla is always on and disabled
  ["Ar", "En"].forEach(lang => {
    const btn = document.getElementById(`btn-content-${lang.toLowerCase()}`);
    if (btn) {
      const active = state.content_languages.includes(lang);
      btn.classList.toggle("btn-gold", active);
      btn.classList.toggle("btn-ghost", !active);
    }
  });
  if (btnBn) {
    btnBn.classList.add("btn-gold");
    btnBn.classList.remove("btn-ghost");
    btnBn.disabled = true;
  }
}

// ─── Shell events: bind once, delegate to store ───────────────────────────────

function bindShellEvents() {
  // Logo → home
  document.getElementById("topbar-title")?.addEventListener("click", () => router.navigate("/"));

  // Home button (center)
  document.getElementById("topbar-center")?.addEventListener("click", () => router.navigate("/"));

  // Theme toggle
  document.getElementById("theme-toggle")?.addEventListener("click", async () => {
    const next = appStore.get().theme === "Dark" ? "Light" as const : "Dark" as const;
    appStore.set({ theme: next });
    // updateShellUI is called by subscribe; just persist
    await saveSettings(appStore.get()).catch(console.error);
  });

  // UI language toggle (topbar)
  document.getElementById("ui-lang-toggle")?.addEventListener("click", async () => {
    const next = appStore.get().ui_language === "Bn" ? "En" as const : "Bn" as const;
    appStore.set({ ui_language: next });
    await saveSettings(appStore.get()).catch(console.error);
  });

  // ─── Settings panel (right-sliding) ─────────────────────────────────────────
  const settingsPanel   = document.getElementById("settings-panel");
  const settingsOverlay = document.getElementById("main-overlay");

  const closeSettings = () => {
    settingsPanel?.style.setProperty("transform", "translateX(100%)");
    if (settingsOverlay) settingsOverlay.setAttribute("aria-hidden", "true");
  };
  const openSettings = () => {
    settingsPanel?.style.setProperty("transform", "translateX(0)");
    if (settingsOverlay) settingsOverlay.setAttribute("aria-hidden", "false");
  };

  document.getElementById("settings-trigger")?.addEventListener("click", openSettings);
  document.getElementById("settings-close")?.addEventListener("click", closeSettings);
  settingsOverlay?.addEventListener("click", closeSettings);

  // ─── Main menu panel (left-sliding) ─────────────────────────────────────────
  const menuPanel   = document.getElementById("main-menu-panel");
  const menuOverlay = document.getElementById("main-menu-overlay");

  const closeMenu = () => {
    menuPanel?.style.setProperty("transform", "translateX(-100%)");
    if (menuOverlay) menuOverlay.setAttribute("aria-hidden", "true");
  };
  const openMenu = () => {
    menuPanel?.style.setProperty("transform", "translateX(0)");
    if (menuOverlay) menuOverlay.setAttribute("aria-hidden", "false");
  };

  document.getElementById("main-menu-trigger")?.addEventListener("click", openMenu);
  document.getElementById("main-menu-close")?.addEventListener("click", closeMenu);
  menuOverlay?.addEventListener("click", closeMenu);

  // Navigation links
  document.getElementById("nav-home")?.addEventListener("click", () => {
    closeMenu();
    router.navigate("/");
  });
  document.getElementById("nav-about")?.addEventListener("click", () => {
    closeMenu();
    router.navigate("/about");
  });
  document.getElementById("nav-ack")?.addEventListener("click", () => {
    closeMenu();
    router.navigate("/ack");
  });
  const navDownload = document.getElementById("nav-download");
  if (navDownload) navDownload.addEventListener("click", () => {
    closeMenu();
    router.navigate("/download");
  });

  // Content language toggles (Bangla is always on, so only Ar/En toggle)
  const toggleContentLang = async (lang: string) => {
    const current = appStore.get().content_languages;
    const next = current.includes(lang)
      ? current.filter(l => l !== lang)
      : [...current, lang];
    appStore.set({ content_languages: next });
    await saveSettings(appStore.get()).catch(console.error);
  };

  document.getElementById("btn-content-ar")?.addEventListener("click", () => toggleContentLang("Ar"));
  document.getElementById("btn-content-en")?.addEventListener("click", () => toggleContentLang("En"));
}

// ─── Page router ─────────────────────────────────────────────────────────────

function updateHomeButtonVisibility(_route: Route) {
  const homeBtn = document.getElementById("topbar-center");
  if (homeBtn) homeBtn.style.display = "flex";
}

async function renderPage(route: Route) {
  const main = document.getElementById("app-content");
  if (!main) return;
  window.scrollTo({ top: 0, behavior: "instant" });

  updateHomeButtonVisibility(route);

  if (route.path === "/") {
    await renderHome(main);
  } else if (route.path === "/book" && route.params.id) {
    await renderBook(main, route.params.id);
  } else if (route.path === "/chapter" && route.params.bookId) {
    await renderChapter(main, route.params.bookId, route.params.chapter ? Number(route.params.chapter) : null);
  } else if (route.path === "/hadith" && route.params.bookId && route.params.number) {
    await renderHadithDetail(main, route.params.bookId, route.params.number);
  } else if (route.path === "/about") {
    await renderAbout(main);
  } else if (route.path === "/ack") {
    await renderAck(main);
  } else if (route.path === "/download") {
    await renderDownload(main);
  } else {
    main.innerHTML = `<div class="container" style="padding-top:var(--space-8)"><h1 class="font-bengali" style="color:var(--color-gold)">404 – Not Found</h1></div>`;
  }
}

async function waitForDatabase(): Promise<void> {
  const main = document.getElementById("app-content")!;
  const s = t(appStore.get().ui_language);
  main.innerHTML = `<div class="container page prepare"><p>${s.loading}</p><progress max="100" value="0" hidden></progress></div>`;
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
    main.innerHTML = `<div class="container page prepare"><p class="error">${s.prepareError}</p><button class="btn btn-gold">${s.tryAgain}</button></div>`;
    await new Promise(retry => main.querySelector("button")!.addEventListener("click", retry));
    return waitForDatabase();
  }
}

// ─── Init ─────────────────────────────────────────────────────────────────────

async function init() {
  // 1. Load persisted settings from Rust before anything is rendered
  try { await fetchSettings(); } catch (e) { console.warn("Could not load settings, using defaults:", e); }

  // 2. Apply shell UI immediately (theme, labels, button states)
  updateShellUI();
  // The save dialog needs a normal file path, which phones do not give
  if (/Android|iPhone|iPad/.test(navigator.userAgent)) document.getElementById("nav-download")!.hidden = true;

  // 3. Unpack the database after an install or update; load the book names that all pages use
  await waitForDatabase();

  // 4. Bind permanent shell interactions
  bindShellEvents();

  // 4. Subscribe: updateShellUI runs on every state change (cheap DOM ops)
  //    Re-render the page only when content-relevant fields change.
  let prev = appStore.get();
  appStore.subscribe(state => {
    updateShellUI();

    const contentChanged =
      state.ui_language      !== prev.ui_language      ||
      JSON.stringify(state.content_languages) !== JSON.stringify(prev.content_languages);

    prev = state;

    if (contentChanged) {
      renderPage(router.currentRoute);
    }
  });

  // 5. Route changes
  router.subscribe(route => {
    updateShellUI();
    renderPage(route);
  });

  // 6. Initial page render
  renderPage(router.currentRoute);
}

document.addEventListener("DOMContentLoaded", init);
