// The same walk through the app for every desktop platform.
// `js` evaluates one expression in the page, `shot` saves a screenshot.

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const main = `document.querySelector("#app-content")`;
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
    await js(`(location.hash = "#/")`);
    await until("home", 10, `${booksShown} && document.querySelector("#jump-book").options.length === 8`);
    await js(fill("#jump-book", book));
    await js(fill("#jump-number", number));
    await js(click("#jump button"));
  };

  await until("the database is ready and shows 8 books", 240, booksShown);
  if (process.env.EXPECT_LIGHT) await until("settings of the old version are kept", 5, `${theme} === "light"`);
  await shot("1-home");
  await until("page fits the window", 5, "document.documentElement.scrollWidth <= innerWidth");
  await until("Bangla font", 15, `document.fonts.check('16px "BCC Purno Black"', "হাদিস")`);

  for (const query of ["রোযা", "fasting", "الصَّلَاة"]) {
    await js(fill("#search [name=query]", query));
    await js(click("#search button"));
    await until(`search for ${query}`, 20, `${count("#results .hadith")} === 20`);
  }
  await js(click("#results .load-more"));
  await until("more results", 20, `${count("#results .hadith")} === 40`);
  await shot("2-search");

  await js(`(location.hash = "#/book?id=muslim")`);
  await until("chapters of a book", 15, `${count(".chapter-card")} > 50`);
  await shot("3-book");
  await js(`document.querySelectorAll(".chapter-card")[1].click()`);
  await until("hadiths of a chapter", 15, `${count(".hadith")} === 20`);
  await js(`document.querySelector(".hadith .hadith-number").click()`);
  await until("one hadith", 15, `${count(".hadith")} === 1 && ${count(".copy-link")} === 1`);

  await jump("bukhari", "১");
  await until("Bukhari 1 with its second translation", 15, `${count("#hadith .hadith-second")} === 1 && ${has("নিয়ত".normalize("NFC"))}`);
  await until("Arabic font", 15, `[...document.fonts].some((f) => f.family.includes("Noto Naskh Arabic") && f.status === "loaded") || !${count(".hadith-arabic")}`);
  await shot("4-hadith");
  await jump("daraqutni", "1");
  await until("a hadith that is only in Bangla", 15, `${count("#hadith .hadith-bangla")} > 0 && ${count("#hadith .hadith-english")} === 0`);
  await shot("4-only-bangla");
  await jump("bukhari", "99999");
  await until("a clear message for a wrong number", 15, has("এই হাদিসটি পাওয়া যায়নি".normalize("NFC")) + ` || ${count("#hadith .error")} === 1`);
  await until("no empty values", 5, `!/undefined|null|NaN/.test(${main}.innerText)`);

  await js(`(location.hash = "#/ack")`);
  await until("credits", 10, has("fawazahmed0/hadith-api"));
  await shot("5-credits");
  await js(`(location.hash = "#/")`);
  await until("home again", 10, booksShown);
  if (await js(`${theme} === "dark"`)) await js(click("#theme-toggle"));
  await js(click("#ui-lang-toggle"));
  await until("light theme and English", 10, `${theme} === "light" && ${has("Sahih al-Bukhari")}`);
  await sleep(1000); // colours fade over
  await shot("6-light-english");
}

/** After closing and reopening: no second unpacking, and the choices are remembered. */
export async function checkRestart({ js }) {
  const started = Date.now();
  while (!(await js(booksShown).catch(() => false))) {
    if (Date.now() - started > 15000) throw new Error("The books are not shown 15 s after a restart");
    await sleep(250);
  }
  if (!(await js(`${theme} === "light" && ${has("Sahih al-Bukhari")}`))) throw new Error("Theme or language was forgotten");
  console.log(`ok  opens straight to the books after a restart (${Date.now() - started} ms)`);
}
