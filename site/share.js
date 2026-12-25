// Adds the language choice and a "Share" button to every hadith.
// The visitor's own browser draws the share card, so no images are stored.
(() => {
  const SITE = "https://hadith.sayed.app";
  const WIDTH = 1080, EDGE = 84, MOST = 10;
  // Feeds show 4:5 in full. Stories are 9:16, and the apps cover their top and bottom with their own buttons.
  const SIZES = { post: { height: 1350, top: 62, bottom: 84 }, story: { height: 1920, top: 270, bottom: 400 } };
  const SERIF = '"Hadith Card", "Scheherazade New", serif';
  const LANGS = {
    bn: { name: "বাংলা", text: ".hadith-bangla", note: ".about-bangla", font: SERIF, line: 1.65 },
    en: { name: "English", text: ".hadith-english", note: ".about-english", font: SERIF, line: 1.5 },
    ar: { name: "العربية", text: ".hadith-arabic", note: ".about-arabic", font: '"Scheherazade New", serif', line: 1.9 },
  };
  const ARABIC = {
    bukhari: "صحيح البخاري", muslim: "صحيح مسلم", abudawud: "سنن أبي داود", tirmidhi: "جامع الترمذي",
    nasai: "سنن النسائي", ibnmajah: "سنن ابن ماجه", malik: "موطأ مالك",
  };
  const wait = (image) => new Promise((done, fail) => { image.onload = () => done(image); image.onerror = fail; });
  let logo, size = "post";

  const reading = () => (document.documentElement.dataset.read === "en" ? "en" : "bn");
  const say = (bn, en) => (reading() === "en" ? en : bn);
  function read(lang) {
    document.documentElement.dataset.read = lang;
    try { localStorage.setItem("hadith-read", lang); } catch { /* private window: the choice lasts for this page */ }
    document.querySelectorAll("[data-read-in]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.readIn === lang));
    document.querySelectorAll(".share-open").forEach((b) => { b.textContent = say("শেয়ার", "Share"); });
  }

  function collect(heading) {
    const parts = [];
    for (let e = heading.nextElementSibling; e && e.tagName !== "H2"; e = e.nextElementSibling) parts.push(e);
    const find = (selector) => parts.map((e) => (e.matches(selector) ? e : e.querySelector(selector))).find(Boolean);
    const words = (selector, lang) => {
      const copy = find(selector)?.cloneNode(true);
      copy?.querySelectorAll(lang === "bn" ? ".in-english" : ".in-bangla").forEach((e) => e.remove());
      return copy?.textContent.trim();
    };
    const en = heading.querySelector(".second-line").textContent.trim();
    const bn = heading.querySelector("span").textContent.replace(en, "").trim();
    const [book, number] = heading.id.split("-");
    const refs = { bn, en, ar: `${ARABIC[book]} ${number.replace(/\d/g, (d) => "٠١٢٣٤٥٦٧٨٩"[d])}` };
    const cards = {};
    for (const [lang, { text, note }] of Object.entries(LANGS)) {
      const found = find(text);
      if (!found) continue;
      // A doubt about the text and the grades go on every card, so that it never travels without them.
      const doubt = words(note, lang === "bn" ? "bn" : "en");
      cards[lang] = { ref: refs[lang], text: withBreaks(found), extra: [words(".cited", lang), doubt, words(".grades", lang)].filter(Boolean) };
    }
    return { cards, link: `${SITE}${location.pathname}#${heading.id}`, id: heading.id };
  }

  function withBreaks(element) {
    const copy = element.cloneNode(true);
    copy.querySelectorAll("br").forEach((br) => br.replaceWith("\n"));
    return copy.textContent.trim();
  }

  function wrap(pen, text, width) {
    const lines = [];
    for (const paragraph of text.split(/\n+/)) {
      let line = "";
      for (const word of paragraph.split(/\s+/).filter(Boolean)) {
        const longer = line ? `${line} ${word}` : word;
        if (line && pen.measureText(longer).width > width) { lines.push(line); line = word; } else line = longer;
      }
      if (line) lines.push(line);
    }
    // Each line is drawn alone. Where Arabic goes on over a break, a direction mark on both sides
    // keeps brackets and full stops in their place. The same as in the app.
    const rtl = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/;
    for (let i = 1; i < lines.length; i++) {
      const before = lines[i - 1].match(/\p{L}(?=\P{L}*$)/u)?.[0], after = lines[i].match(/\p{L}/u)?.[0];
      if (before && after && rtl.test(before) && rtl.test(after)) { lines[i - 1] += "\u200f"; lines[i] = `\u200f${lines[i]}`; }
    }
    return lines;
  }

  async function draw({ ref, text, extra }, lang) {
    const { font, line } = LANGS[lang], wide = WIDTH - 2 * EDGE;
    const { height: HEIGHT, top: HEAD, bottom: FOOT } = SIZES[size], TOP = HEAD + 148;
    await Promise.all([document.fonts.load(`40px ${font}`, text + ref), document.fonts.load(`40px ${SERIF}`, "হাদিস a")]);
    if (!logo) {
      const image = new Image();
      image.src = "/logo/logo.png";
      logo = await wait(image);
    }
    const pen = document.createElement("canvas").getContext("2d");
    pen.font = `31px ${SERIF}`;
    const small = extra.flatMap((x) => wrap(pen, x, wide));
    const bottom = HEIGHT - FOOT - 70 - small.length * 45 - (small.length ? 22 : 0);
    const room = bottom - 40 - TOP;
    let px = 68, lines;
    do {
      px -= 4;
      pen.font = `${px}px ${font}`;
      lines = wrap(pen, text, wide);
    } while (px > 40 && lines.length * px * line > room);
    const count = Math.ceil(lines.length / Math.floor(room / (px * line)));
    if (count > MOST) return [];
    const each = Math.ceil(lines.length / count);

    return Promise.all(Array.from({ length: count }, (_, n) => {
      const canvas = document.createElement("canvas");
      canvas.width = WIDTH;
      canvas.height = HEIGHT;
      const p = canvas.getContext("2d");
      const put = (words, x, y, points, color, face = SERIF, align = "left", direction = "ltr") => {
        Object.assign(p, { font: `${points}px ${face}`, fillStyle: color, textAlign: align, direction, textBaseline: "middle" });
        p.fillText(words, x, y, wide);
      };
      p.fillStyle = "#0c3b38";
      p.fillRect(0, 0, WIDTH, HEIGHT);
      p.drawImage(logo, EDGE, HEAD, 104, 104);
      put("হাদিস বাংলা", EDGE + 128, HEAD + 54, 44, "#ecd08c");
      if (count > 1) put(`${n + 1} / ${count}`, WIDTH - EDGE, HEAD + 54, 34, "#ecd08c", SERIF, "right");
      const own = lines.slice(n * each, (n + 1) * each), step = px * line;
      const start = TOP + (count > 1 ? 0 : (room - own.length * step) / 2) + step / 2;
      const rtl = lang === "ar";
      own.forEach((x, i) => put(x, rtl ? WIDTH - EDGE : EDGE, start + i * step, px, "#ffffff", font, rtl ? "right" : "left", rtl ? "rtl" : "ltr"));
      p.fillStyle = "#7fa8a1";
      p.fillRect(EDGE, bottom, wide, 2);
      small.forEach((x, i) => put(x, EDGE, bottom + 40 + i * 45, 31, "#bcd6d1"));
      put(ref, EDGE, HEIGHT - FOOT - 14, 44, "#ecd08c", font);
      put(SITE.replace("https://", ""), WIDTH - EDGE, HEIGHT - FOOT - 14, 36, "#ffffff", SERIF, "right");
      return new Promise((done, fail) => canvas.toBlob((blob) => (blob ? done(blob) : fail(new Error("no image"))), "image/png"));
    }));
  }

  function open(heading) {
    const { cards, link, id } = collect(heading);
    const box = document.createElement("dialog");
    box.className = "share-box";
    box.setAttribute("aria-label", say("হাদিসটি শেয়ার করুন", "Share this hadith"));
    box.innerHTML = `<div class="share-row" data-langs></div>
      <div class="share-row"><button type="button" data-size="post">${say("পোস্ট", "Post")} 4:5</button><button type="button" data-size="story">${say("স্টোরি", "Story")} 9:16</button></div>
      <div class="share-cards" tabindex="0"></div>
      <p class="share-status" role="status"></p>
      <div class="share-row">
        <button type="button" class="share-main" data-do="share">${say("শেয়ার করুন", "Share")}</button>
        <button type="button" data-do="copy">${say("ছবি কপি", "Copy image")}</button><button type="button" data-do="save">${say("ডাউনলোড", "Download")}</button>
        <button type="button" data-do="link">${say("লিংক কপি", "Copy link")}</button><button type="button" data-do="close">${say("বন্ধ", "Close")}</button>
      </div>`;
    const strip = box.querySelector(".share-cards"), status = box.querySelector(".share-status");
    const button = (name) => box.querySelector(`[data-do="${name}"]`);
    let files = [], turn = 0, current;

    const clear = () => { strip.querySelectorAll("img").forEach((i) => URL.revokeObjectURL(i.src)); strip.replaceChildren(); files = []; };
    const refresh = () => {
      button("share").hidden = !(files.length && navigator.canShare?.({ files }));
      button("copy").hidden = !window.ClipboardItem;
      button("copy").disabled = button("save").disabled = !files.length;
    };
    async function show(lang) {
      const mine = ++turn;
      current = lang;
      clear();
      refresh();
      box.querySelectorAll("[data-lang]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.lang === lang));
      box.querySelectorAll("[data-size]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.size === size));
      strip.hidden = false;
      status.textContent = "…";
      try {
        const blobs = await draw(cards[lang], lang);
        if (mine !== turn) return;
        files = blobs.map((b, n) => new File([b], `${id}-${lang}${size === "story" ? "-story" : ""}${blobs.length > 1 ? `-${n + 1}` : ""}.png`, { type: "image/png" }));
        strip.replaceChildren(...files.map((file) => Object.assign(new Image(), { src: URL.createObjectURL(file), alt: `${cards[lang].ref}: ${cards[lang].text}` })));
        status.textContent = !files.length ? say("হাদিসটি কার্ডের জন্য অনেক বড়। লিংক শেয়ার করতে পারেন।", "This hadith is too long for cards. You can share its link.")
          : files.length > 1 ? say(`${files.length.toLocaleString("bn")}টি কার্ড। সব দেখতে পাশে সরান।`, `${files.length} cards. Swipe or scroll to see them all.`) : "";
      } catch {
        if (mine === turn) status.textContent = say("কার্ড তৈরি করা যায়নি। লিংক শেয়ার করতে পারেন।", "The card could not be made. You can still share the link.");
      }
      strip.hidden = !files.length;
      refresh();
    }

    const actions = {
      share: async () => {
        const full = { files, text: link };
        await navigator.share(navigator.canShare(full) ? full : { files });
      },
      copy: async () => {
        const n = Math.round(strip.scrollLeft / strip.clientWidth);
        await navigator.clipboard.write([new ClipboardItem({ "image/png": files[n] })]);
        status.textContent = say("ছবি কপি হয়েছে। এখন পেস্ট করুন।", files.length > 1 ? `Card ${n + 1} copied. Paste it anywhere.` : "Image copied. Paste it anywhere.");
      },
      save: () => {
        files.forEach((file, n) => Object.assign(document.createElement("a"), { href: strip.children[n].src, download: file.name }).click());
        status.textContent = files.length > 1 ? say("ডাউনলোড হচ্ছে। ব্রাউজার জিজ্ঞাসা করলে অনুমতি দিন।", "Downloading. If your browser asks, allow several files.") : say("ডাউনলোড হচ্ছে।", "Downloading.");
      },
      link: async () => {
        await navigator.clipboard.writeText(link);
        status.textContent = say("লিংক কপি হয়েছে।", "Link copied.");
      },
      close: () => box.close(),
    };
    for (const lang of Object.keys(cards)) {
      const b = Object.assign(document.createElement("button"), { type: "button", textContent: LANGS[lang].name, lang });
      b.dataset.lang = lang;
      box.querySelector("[data-langs]").append(b);
    }
    box.addEventListener("click", async (event) => {
      if (event.target === box) return box.close();
      const { lang, size: shape, do: action } = event.target.closest("button")?.dataset ?? {};
      if (shape) { size = shape; return show(current); }
      if (lang) return show(lang);
      try {
        await actions[action]?.();
      } catch (error) {
        if (error.name !== "AbortError") status.textContent = say("এখানে কাজ করেনি। ডাউনলোড করে দেখুন।", "That did not work here. Please try Download.");
      }
    });
    box.addEventListener("close", () => { turn++; clear(); box.remove(); });
    document.body.append(box);
    box.showModal();
    show(cards[reading()] ? reading() : Object.keys(cards)[0]);
  }

  // The headings carry the English name too, because search depends on it. The page list shows only Bangla.
  function shortenList() {
    for (const link of document.querySelectorAll('a[href^="#"]:not(h2 a)')) {
      const en = document.getElementById(link.hash.slice(1))?.querySelector("h2 .second-line")?.textContent;
      if (!en || !link.textContent.includes(en)) continue;
      const texts = document.createTreeWalker(link, NodeFilter.SHOW_TEXT);
      while (texts.nextNode()) texts.currentNode.nodeValue = texts.currentNode.nodeValue.replace(en, "").trimEnd();
    }
  }

  function addButtons() {
    shortenList();
    for (const heading of document.querySelectorAll("h2[id]")) {
      if (!/^[a-z]+-[\d.]+$/.test(heading.id) || !heading.querySelector(".second-line") || heading.querySelector(".hadith-tools")) continue;
      const { cards } = collect(heading);
      const tools = Object.assign(document.createElement("div"), { className: "hadith-tools" });
      const choice = `<div class="read-choice" role="group" aria-label="Translation"><button type="button" data-read-in="bn" lang="bn">বাংলা</button><button type="button" data-read-in="en" lang="en">English</button></div>`;
      tools.innerHTML = `${cards.bn && cards.en ? choice : ""}<button type="button" class="share-open">${say("শেয়ার", "Share")}</button>`;
      tools.querySelectorAll("[data-read-in]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.readIn === reading()));
      tools.addEventListener("click", (event) => {
        event.stopPropagation();
        const { readIn } = event.target.dataset;
        if (event.target.matches(".share-open")) return open(heading);
        if (!readIn) return;
        // Every hadith changes its length, so keep the one being read where it is on the screen.
        const before = heading.getBoundingClientRect().top;
        read(readIn);
        let page = heading.parentElement;
        while (page.parentElement && !(page.scrollHeight > page.clientHeight && /auto|scroll/.test(getComputedStyle(page).overflowY))) page = page.parentElement;
        page.scrollTop += heading.getBoundingClientRect().top - before;
      });
      heading.append(tools);
    }
  }

  // The site changes pages without a reload, so look again whenever the page changes.
  let waiting = false;
  new MutationObserver(() => {
    if (waiting) return;
    waiting = true;
    requestAnimationFrame(() => { waiting = false; addButtons(); });
  }).observe(document.body, { childList: true, subtree: true });
  let saved;
  try { saved = localStorage.getItem("hadith-read"); } catch { /* private window */ }
  if (saved === "en") {
    read("en");
    document.getElementById(location.hash.slice(1))?.scrollIntoView();
  }
  addButtons();
})();
