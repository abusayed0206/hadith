import { saveSettings } from "../api/settings";
import { t } from "../i18n";
import { showTitle } from "../shell";
import { appStore, type AppState } from "../state/store";

export function renderSettings(container: HTMLElement) {
  const state = appStore.get();
  const s = t(state.ui_language);
  showTitle(s.settings);
  const radio = (name: keyof AppState, options: [string, string][]) => `
    <div class="choice">${options.map(([value, label]) =>
      `<label><input type="radio" name="${name}" value="${value}" ${state[name] === value ? "checked" : ""} /><span>${label}</span></label>`).join("")}</div>`;
  const check = (value: string, label: string) =>
    `<label><input type="checkbox" name="content_languages" value="${value}" ${state.content_languages.includes(value) ? "checked" : ""} /><span>${label}</span></label>`;
  container.innerHTML = `
    <div class="page">
      <h1>${s.settings}</h1>
      <form class="settings">
        <fieldset><legend>${s.contentLang}</legend>
          <div class="choice">${check("Ar", s.arabic)}${check("En", s.english)}</div><p>${s.banglaAlways}</p></fieldset>
        <fieldset><legend>${s.theme}</legend>${radio("theme", [["Light", s.light], ["Dark", s.dark]])}</fieldset>
        <fieldset><legend>${s.appLanguage}</legend>${radio("ui_language", [["Bn", "বাংলা"], ["En", "English"]])}</fieldset>
      </form>
    </div>`;
  container.querySelector("form")!.addEventListener("change", e => {
    const { name, value, checked } = e.target as HTMLInputElement;
    const languages = appStore.get().content_languages.filter(l => l !== value);
    appStore.set(name === "content_languages"
      ? { content_languages: checked ? [...languages, value] : languages }
      : { [name]: value } as Partial<AppState>);
    saveSettings(appStore.get()).catch(console.error);
    container.querySelector<HTMLInputElement>(`[name=${name}][value=${value}]`)?.focus();
  });
}
