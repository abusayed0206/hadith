import { changeSettings } from "../api/settings";
import { icon } from "../components/icons";
import { t } from "../i18n";
import { versionLine } from "../release";
import { showTitle } from "../shell";
import { appStore, type AppState } from "../state/store";

export function renderSettings(container: HTMLElement) {
  const state = appStore.get();
  const s = t(state.ui_language);
  showTitle(s.appTitle);
  const radio = (name: keyof AppState, options: [string, string][]) => `
    <div class="choice">${options.map(([value, label]) =>
      `<label><input type="radio" name="${name}" value="${value}" ${String(state[name]) === value ? "checked" : ""} /><span>${label}</span></label>`).join("")}</div>`;
  const check = (value: string, label: string) =>
    `<label><input type="checkbox" name="content_languages" value="${value}" ${state.content_languages.includes(value) ? "checked" : ""} /><span>${label}</span></label>`;
  container.innerHTML = `
    <div class="page">
      <h1 class="sr-only">${s.settings}</h1>
      <form class="settings">
        <fieldset><legend>${s.contentLang}</legend>
          <div class="choice">${check("Ar", s.arabic)}${check("En", s.english)}</div><p>${s.banglaAlways}</p></fieldset>
        <fieldset><legend>${s.textSize}</legend>${radio("text_size", [["100", s.sizeNormal], ["118", s.sizeLarge], ["138", s.sizeLarger]])}
          <p class="hadith-bangla" lang="bn">কাজ (এর প্রাপ্য হবে) নিয়্যাত অনুযায়ী।</p></fieldset>
        <fieldset><legend>${s.theme}</legend>${radio("theme", [["Light", s.light], ["Dark", s.dark]])}</fieldset>
        <fieldset><legend>${s.appLanguage}</legend>${radio("ui_language", [["Bn", "বাংলা"], ["En", "English"]])}</fieldset>
      </form>
      <a id="to-ai" class="more" href="#/ai">${icon("ai")}<span>${s.aiTitle}</span>${icon("forward")}</a>
      <a id="to-about" class="more" href="#/about">${icon("about")}<span>${s.aboutTitle}</span>${icon("forward")}</a>
      ${versionLine()}
    </div>`;
  container.querySelector("form")!.addEventListener("change", e => {
    const { name, value, checked } = e.target as HTMLInputElement;
    const languages = appStore.get().content_languages.filter(l => l !== value);
    changeSettings(name === "content_languages"
      ? { content_languages: checked ? [...languages, value] : languages }
      : { [name]: name === "text_size" ? Number(value) : value } as Partial<AppState>);
    container.querySelector<HTMLInputElement>(`[name=${name}][value=${value}]`)?.focus();
  });
}
