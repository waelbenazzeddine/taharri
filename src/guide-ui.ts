import { button, el } from "./dom";
import { localDecimal, t } from "./i18n";

export type GuideOptions = {
  step: number;
  onClose: () => void;
  onGoStep: (step: number) => void;
};

export function howItWorksStrip(onOpenGuide: () => void): HTMLElement {
  const items: [string, string][] = [
    [t("guide.step1_title"), t("guide.step1_short")],
    [t("guide.step2_title"), t("guide.step2_short")],
    [t("guide.step3_title"), t("guide.step3_short")],
    [t("guide.step4_title"), t("guide.step4_short")],
  ];
  const openBtn = button(t("guide.open_full_guide"), onOpenGuide, "secondary");
  openBtn.id = "open-guide-strip";
  return el(
    "section",
    { class: "how-it-works", "aria-label": t("guide.how_it_works_heading") },
    el(
      "div",
      { class: "how-it-works-head" },
      el("h2", {}, t("guide.how_it_works_heading")),
      openBtn,
    ),
    el(
      "ol",
      { class: "how-steps" },
      ...items.map(([title, summary], index) =>
        el(
          "li",
          {},
          el(
            "span",
            { class: "how-step-num", "aria-hidden": "true" },
            localDecimal(String(index + 1)),
          ),
          el("div", {}, el("strong", {}, title), el("p", {}, summary)),
        ),
      ),
    ),
  );
}

export function renderGuidePanel({
  step,
  onClose,
  onGoStep,
}: GuideOptions): HTMLElement {
  const clamped = Math.max(0, Math.min(3, step));
  const stepTips = [
    t("guide.tip_step1"),
    t("guide.tip_step2"),
    t("guide.tip_step3"),
    t("guide.tip_step4"),
  ];
  const stepSummaries: [string, string][] = [
    [t("guide.step1_title"), t("guide.step1_short")],
    [t("guide.step2_title"), t("guide.step2_short")],
    [t("guide.step3_title"), t("guide.step3_short")],
    [t("guide.step4_title"), t("guide.step4_short")],
  ];
  const terms: [string, string][] = [
    [t("guide.term_nisab_title"), t("guide.term_nisab_body")],
    [t("guide.term_hawl_title"), t("guide.term_hawl_body")],
    [t("guide.term_gaps_title"), t("guide.term_gaps_body")],
    [t("guide.term_currencies_title"), t("guide.term_currencies_body")],
    [t("guide.term_privacy_title"), t("guide.term_privacy_body")],
  ];

  const closeBtn = button(t("guide.close"), onClose, "text-button");
  closeBtn.id = "close-guide";

  return el(
    "section",
    {
      id: "taharri-guide",
      class: "guide-panel",
      "aria-label": t("guide.title"),
    },
    el(
      "div",
      { class: "guide-head" },
      el("h2", {}, t("guide.title")),
      closeBtn,
    ),
    el(
      "div",
      { class: "guide-now" },
      el(
        "strong",
        {},
        t(
          "guide.current_step_heading",
          localDecimal(String(clamped + 1)),
          stepSummaries[clamped][0],
        ),
      ),
      el("p", {}, stepTips[clamped]),
    ),
    el(
      "ol",
      { class: "guide-steps" },
      ...stepSummaries.map(([title, summary], index) => {
        const active = index === clamped;
        const jump = el(
          "button",
          {
            type: "button",
            class: active ? "guide-step-btn active" : "guide-step-btn",
            ...(active ? { "aria-current": "step" } : {}),
          },
          el(
            "span",
            { class: "how-step-num", "aria-hidden": "true" },
            localDecimal(String(index + 1)),
          ),
          el(
            "span",
            { class: "guide-step-copy" },
            el("strong", {}, title),
            el("small", {}, summary),
          ),
        );
        jump.addEventListener("click", () => {
          onGoStep(index);
        });
        return el("li", {}, jump);
      }),
    ),
    el(
      "dl",
      { class: "guide-terms" },
      ...terms.flatMap(([term, desc]) => [
        el("dt", {}, term),
        el("dd", {}, desc),
      ]),
    ),
  );
}
