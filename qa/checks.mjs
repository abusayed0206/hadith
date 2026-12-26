// The same walk through the app for every desktop platform.
// `js` evaluates one expression in the page, `shot` saves a screenshot.

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const main = `document.querySelector("#app-content")`;
const go = (address) => `(location.hash = ${JSON.stringify(address)})`;
const has = (text) => `${main}.innerText.includes(${JSON.stringify(text)})`;
const count = (selector) => `document.querySelectorAll(${JSON.stringify(selector)}).length`;
const click = (selector) => `document.querySelector(${JSON.stringify(selector)}).click()`;
const fill = (selector, value) => `(document.querySelector(${JSON.stringify(selector)}).value = ${JSON.stringify(value)})`;
const booksShown = `${count(".book-card")} === 8`;
const theme = `document.documentElement.dataset.theme`;

export async function checkApp({ js, shot }) {
  async function until(what, seconds, expression) {
    for (let i = 0; i < seconds * 2; i++) {
      if (await js(expression).catch(() => false)) return console.log(`ok  ${what}`);
      await sleep(500);
    }
    await shot("failed").catch(() => {});
    console.log(await js(`${main}.innerText.slice(0, 500)`).catch(String));
    throw new Error(`Timed out waiting for: ${what}`);
  }
  const jump = async (book, number) => {
    await js(go("#/"));
    await until("home", 10, booksShown);
    await js(fill("#search [name=query]", `${book} ${number}`));
    await js(click("#search button"));
  };

  await until("the database is ready and shows 8 books", 240, booksShown);
  if (process.env.EXPECT_LIGHT) await until("settings of the old version are kept", 5, `${theme} === "light"`);
  await shot("1-home");
  const fits = (where) => until(`${where} fits the window`, 5, `document.documentElement.scrollWidth <= innerWidth && ${main}.scrollWidth <= ${main}.clientWidth`);
  await fits("home");
  await until("today's hadith", 5, `${count("#today .hadith-bangla")} === 1`);
  await until("Bangla font", 15, `[...document.fonts].some((f) => f.family.includes("Noto Serif Bengali") && f.status === "loaded")`);

  for (const query of ["রোযা", "fasting", "الصَّلَاة"]) {
    await js(fill("#search [name=query]", query));
    await js(click("#search button"));
    await until(`search for ${query}`, 20, `document.querySelector("#search [name=query]")?.defaultValue === ${JSON.stringify(query)} && ${count("#results .hadith")} === 20`);
  }
  await js(click("#results .load-more"));
  await until("more results", 20, `${count("#results .hadith")} === 40`);
  await shot("2-search");
  await fits("search");

  // Back returns to the same hadith in the same long list
  await js(`document.querySelectorAll("#results .hadith-number")[30].scrollIntoView({ behavior: "instant" })`);
  const top = await js(`${main}.scrollTop`);
  if (!(top > 500)) throw new Error(`The results do not scroll (${top})`);
  await js(`document.querySelectorAll("#results .hadith-number")[30].click()`);
  await until("a hadith from the results", 15, `${count(".copy-link")} === 1`);
  await js("history.back()");
  await until("the same place after Back", 20, `${count("#results .hadith")} === 40 && Math.abs(${main}.scrollTop - ${top}) < 5`);

  await js(go("#/book?id=muslim"));
  await until("chapters of a book", 15, `${count(".chapter-card")} > 50`);
  await shot("3-book");
  await js(`document.querySelectorAll(".chapter-card")[1].click()`);
  await until("hadiths of a chapter", 15, `${count(".hadith")} === 20`);
  await js(`document.querySelector(".hadith .hadith-number").click()`);
  await until("one hadith", 15, `${count(".hadith")} === 1 && ${count(".copy-link")} === 1`);
  const before = await js("location.hash");
  await js(click(".pager [rel=next]"));
  await until("the next hadith", 15, `location.hash !== ${JSON.stringify(before)} && ${count(".pager a")} === 2 && ${count("#contents [aria-current]")} === 1`);

  await jump("বুখারী", "১");
  await until("Bukhari 1 with its second translation", 15, `${count("#hadith .hadith-second")} === 1 && ${has("হিজরত")}`);
  await until("Arabic font", 15, `[...document.fonts].some((f) => f.family.includes("Scheherazade New") && f.status === "loaded") || !${count(".hadith-arabic")}`);
  await shot("4-hadith");
  await fits("a hadith");

  await js(click("[data-keep]"));
  await until("the hadith is kept", 5, `document.querySelector("[data-keep]").ariaPressed === "true"`);
  await js(click("[data-picture]"));
  const drawn = `document.querySelector(".picture img")?.naturalWidth === 1080 && !document.querySelector(".picture [data-do=save]").disabled`;
  await until("a picture of the hadith", 5, drawn);
  await shot("5-picture");
  await js(click(".picture [name=card][value=both]"));
  await js(click(".picture [name=shape][value=story]"));
  await until("a tall picture in Arabic and Bangla", 5, `${drawn} && document.querySelector(".picture img").naturalHeight === 1920`);
  await shot("5-picture-story");
  await js(click(".picture [name=shape][value=wallpaper]"));
  await until("a wallpaper in 4K", 10, `document.querySelector(".picture img").naturalWidth === 3840 && !document.querySelector(".picture [data-do=save]").disabled`);
  await shot("5-wallpaper");
  await js(click(".picture [data-do=close]"));
  await until("the hadith after closing the picture", 10, `${count("dialog")} === 0 && ${count(".copy-link")} === 1`);
  await jump("daraqutni", "1");
  await until("a hadith that is only in Bangla", 15, `${count("#hadith .hadith-bangla")} > 0 && ${count("#hadith .hadith-english")} === 0`);
  await shot("4-only-bangla");
  await js(go("#/book?id=bukhari"));
  await until("the number box of a book", 10, `${count("#app-content .jump")} === 1`);
  await js(fill("#app-content .jump [name=number]", "99999"));
  await js(click("#app-content .jump button"));
  await until("a clear message for a wrong number", 15, has("এই হাদিসটি পাওয়া যায়নি".normalize("NFC")) + ` || ${count("#hadith .error")} === 1`);
  await until("no empty values", 5, `!/undefined|null|NaN/.test(${main}.innerText)`);

  await js(go("#/ai"));
  await until("AI and MCP", 10, has("https://hadith.sayed.app/mcp"));
  await js(go("#/about"));
  await until("credits", 10, has("fawazahmed0/hadith-api"));
  await until("privacy policy", 10, has("hadith.sayed.app/privacy"));
  await shot("6-about");
  await js(go("#/"));
  await until("home again", 10, booksShown);
  await js(go("#/kept"));
  await until("the list of kept hadiths", 10, `${count("#kept .hadith")} === 1`);
  await js(go("#/settings"));
  await until("settings", 10, `${count(".settings")} === 1`);
  await until("the version and the update button", 5, `${count("#version a[href$=latest]")} === 1`);
  await js(click("[name=theme][value=Dark]"));
  await until("dark theme", 10, `${theme} === "dark"`);
  await shot("7-dark");
  await js(click("[name=theme][value=Light]"));
  await js(click("[name=ui_language][value=En]"));
  await until("light theme and English", 10, `${theme} === "light" && ${has("App language")}`);
  await js(go("#/"));
  await until("home in English", 10, `${booksShown} && ${has("Sahih al-Bukhari")}`);
  await shot("8-light-english");
}

/** After closing and reopening: no second unpacking, and the choices are remembered. `started`: when the app was opened. */
export async function checkRestart({ js, started }) {
  const waiting = Date.now();
  while (!(await js(`${booksShown} && performance.getEntriesByName("ready").length > 0`).catch(() => false))) {
    if (Date.now() - waiting > 15000) throw new Error("The books are not shown 15 s after a restart");
    await sleep(100);
  }
  if (!(await js(`${theme} === "light" && ${has("Sahih al-Bukhari")}`))) throw new Error("Theme or language was forgotten");
  if (!(await js(`${count("#continue")} === 1`))) throw new Error("The last hadith was forgotten");
  const page = Math.round(await js(`performance.getEntriesByName("ready")[0].startTime`));
  const all = Math.round((await js(`performance.timeOrigin + performance.getEntriesByName("ready")[0].startTime`)) - started);
  console.log(`ok  START: the home page is ready ${all} ms after opening the app; our own page took ${page} ms of it`);
  await js(go("#/kept"));
  while (!(await js(`${count("#kept .hadith")} === 1`))) {
    if (Date.now() - waiting > 25000) throw new Error("The kept hadith was forgotten");
    await sleep(100);
  }
}
