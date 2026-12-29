import blossom from "./assets/identity/blossom.svg?inline";
import { button, el, select } from "./dom";
import { language, t, type Language } from "./i18n";

const iconPaths = {
  guide:
    "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm-2.3 6.6a2.4 2.4 0 1 1 3.7 2c-.9.5-1.4 1-1.4 2v.4m0 3v.1",
  theme: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 0v18m0-16 7 11m-7-7 5 8",
  pause: "M9 5v14m6-14v14",
  play: "m8 5 11 7-11 7Z",
};

export function headerIcon(name: keyof typeof iconPaths) {
  const namespace = "http://www.w3.org/2000/svg";
  const icon = document.createElementNS(namespace, "svg");
  const path = document.createElementNS(namespace, "path");
  icon.setAttribute("viewBox", "0 0 24 24");
  icon.setAttribute("aria-hidden", "true");
  icon.setAttribute("focusable", "false");
  path.setAttribute("d", iconPaths[name]);
  icon.append(path);
  return icon;
}

export function iconLabel(control: HTMLButtonElement, label: string) {
  control.setAttribute("aria-label", label);
  control.title = label;
}

function todayIcon() {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  const circle = document.createElementNS(ns, "circle");
  circle.setAttribute("cx", "12");
  circle.setAttribute("cy", "12");
  circle.setAttribute("r", "3.5");
  const rays = document.createElementNS(ns, "path");
  rays.setAttribute(
    "d",
    "M12 2.5v3m0 13v3m9.5-9.5h-3m-13 0h-3m16.2-6.7-2 2m-9.4 9.4-2 2m13.4 0-2-2M7.3 7.3l-2-2",
  );
  svg.append(circle, rays);
  return svg;
}

export type MastheadOptions = {
  isHome: boolean;
  settled: boolean;
  dark: boolean;
  guideOpen: boolean;
  onLanguage: (next: Language) => void;
  onToggleGuide: () => void;
  onToggleTheme: () => void;
  onToggleMotion: () => void;
  saveControls: () => HTMLElement;
};

export function renderMasthead(opts: MastheadOptions): HTMLElement {
  const localeControl = select("language", language(), [
    ["en", "English"],
    ["fr", "Français"],
    ["ar", "العربية"],
  ]);
  localeControl.id = "language-control";
  localeControl.setAttribute("aria-label", t("app.language"));
  localeControl.dir = "auto";
  [...localeControl.options].forEach((option) => {
    option.lang = option.value;
  });
  localeControl.addEventListener("change", () =>
    opts.onLanguage(localeControl.value as Language),
  );

  const brandName = t("app.brand_name");
  const guideBtn = button(t("guide.toggle"), opts.onToggleGuide, "text-button");
  guideBtn.id = "guide-control";
  guideBtn.setAttribute("aria-expanded", String(opts.guideOpen));
  guideBtn.setAttribute("aria-controls", "taharri-guide");
  iconLabel(guideBtn, t("guide.toggle"));
  guideBtn.replaceChildren(headerIcon("guide"));

  const themeBtn = button(
    opts.dark ? t("app.light_theme") : t("app.dark_theme"),
    opts.onToggleTheme,
    "text-button",
  );
  themeBtn.id = "theme-control";
  themeBtn.setAttribute("aria-pressed", String(opts.dark));
  iconLabel(themeBtn, opts.dark ? t("app.light_theme") : t("app.dark_theme"));
  themeBtn.replaceChildren(headerIcon("theme"));

  const motionBtn = button(
    t("app.pause_motion"),
    opts.onToggleMotion,
    "text-button",
  );
  motionBtn.id = "motion-control";

  const utilityBar = el(
    "div",
    { class: "shell utility-bar" },
    !opts.isHome
      ? el(
          "div",
          { class: "brand-compact" },
          el("img", {
            class: "identity",
            src: blossom,
            width: "30",
            height: "30",
            alt: brandName,
          }),
          el("span", { class: "brand-compact-name" }, brandName),
        )
      : null,
    el(
      "div",
      { class: "actions top-actions" },
      localeControl,
      guideBtn,
      themeBtn,
      motionBtn,
    ),
  );

  const headerBody = opts.isHome
    ? [
        el(
          "div",
          { class: "hero" },
          el(
            "div",
            { class: "hero-inner" },
            el("img", {
              class: "identity hero-blossom",
              src: blossom,
              width: "70",
              height: "70",
              alt: brandName,
            }),
            el("h1", { class: "hero-wordmark" }, brandName),
          ),
        ),
        el(
          "section",
          { class: "daily-section shell" },
          el(
            "div",
            { class: "daily-card home-card" },
            el("div", { class: "daily-bough", "aria-hidden": "true" }),
            el(
              "div",
              { class: "daily-header" },
              el(
                "span",
                { class: "today-mark", "aria-hidden": "true" },
                todayIcon(),
              ),
              el(
                "h2",
                { class: "daily-kicker" },
                t("app.missed_zakat_calculator"),
              ),
            ),
            el(
              "div",
              { class: "daily-content" },
              el("p", { class: "daily-quote" }, t("app.hero_quote")),
              opts.saveControls(),
            ),
          ),
        ),
      ]
    : [
        el(
          "div",
          { class: "shell interior-heading" },
          el("h1", {}, t("app.missed_zakat_calculator")),
          opts.saveControls(),
        ),
      ];

  return el(
    "header",
    {
      class: "masthead",
      "data-language": language(),
      "data-mode": `${language()}:${opts.isHome ? "home" : "inner"}`,
      ...(opts.settled ? { "data-settled": "" } : {}),
    },
    utilityBar,
    ...headerBody,
  );
}
