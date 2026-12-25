// The pictures for the stores: the same walk through the app in one language.
// `js` evaluates one expression in the page, `shot` saves a picture.
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function takeScreens({ js, shot }, lang) {
  const until = async (what, expression) => {
    for (let i = 0; i < 60; i++) {
      if (await js(expression).catch(() => false)) return;
      await sleep(250);
    }
    throw new Error(`Timed out waiting for: ${what}`);
  };
  const click = (selector) => js(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const go = (address) => js(`(location.hash = ${JSON.stringify(address)})`);
  const count = (selector) => `document.querySelectorAll(${JSON.stringify(selector)}).length`;
  const choose = async (theme) => {
    await go("#/settings");
    await until("settings", `${count(".settings")} === 1`);
    await click(`[name=ui_language][value=${lang === "bn" ? "Bn" : "En"}]`);
    await sleep(300);
    await click(`[name=theme][value=${theme}]`);
    const english = await js(`document.querySelector("[name=content_languages][value=En]").checked`);
    if (english !== (lang === "en")) await click("[name=content_languages][value=En]");
    await sleep(300);
  };
  const picture = async (name) => {
    await js(`document.activeElement.blur()`);
    await js(`document.querySelector("#app-content").style.setProperty("scrollbar-width", "none")`);
    await sleep(700);
    await shot(name);
  };

  await choose("Light");
  await go("#/hadith?bookId=bukhari&number=8"); // so that home offers to continue somewhere
  await until("a hadith", `${count(".copy-link")} === 1`);
  await go("#/");
  await until("home", `${count(".book-card")} === 8 && ${count("#today")} === 1`);
  await picture("1-home");
  await js(`document.querySelector("#books-grid").scrollIntoView({ block: "start" })`);
  await js(`document.querySelector("#app-content").scrollTop -= 24`);
  await picture("2-books");
  await go("#/hadith?bookId=bukhari&number=6012");
  await until("a hadith", `${count(".copy-link")} === 1 && location.hash.endsWith("6012")`);
  await picture("3-hadith");
  await click("[data-picture]");
  await until("a picture", `document.querySelector(".picture img")?.naturalWidth === 1080`);
  await click(".picture [name=card][value=" + (lang === "bn" ? "both" : "english") + "]");
  await sleep(1000);
  await picture("4-picture");
  await click(".picture [data-do=close]");
  await sleep(500);
  await go(`#/search?query=${encodeURIComponent(lang === "bn" ? "প্রতিবেশী" : "neighbor")}`);
  await until("search results", `${count("#results .hadith")} > 3`);
  await picture("5-search");
  await go("#/book?id=muslim");
  await until("a book", `${count(".chapter-card, #contents a")} > 40`);
  await picture("6-book");
  await choose("Dark");
  await go("#/");
  await until("home", `${count(".book-card")} === 8`);
  await picture("7-dark");
}
