import { el, link } from "./dom";
import { t } from "./i18n";

function infoIcon() {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  const circle = document.createElementNS(ns, "circle");
  circle.setAttribute("cx", "12");
  circle.setAttribute("cy", "12");
  circle.setAttribute("r", "9.25");
  const line = document.createElementNS(ns, "path");
  line.setAttribute("d", "M12 8v5m0 3.2v.1");
  svg.append(circle, line);
  return svg;
}

export function scholarlyNotice(compact = false) {
  return el(
    "aside",
    {
      class: compact ? "scholarly-notice compact" : "scholarly-notice",
      "aria-label": t("app.scholarly_notice_title"),
    },
    el(
      "div",
      { class: "scholarly-notice-head" },
      infoIcon(),
      el("h2", {}, t("app.scholarly_notice_title")),
    ),
    el("p", { class: "scholarly-body" }, t("app.scholarly_notice_body")),
    el(
      "div",
      { class: "links" },
      link(
        t("app.methodology"),
        "https://github.com/waelbenazzeddine/taharri/blob/main/docs/FIQH.md",
      ),
      link(
        t("app.scholarly_review_questions"),
        "https://github.com/waelbenazzeddine/taharri/blob/main/docs/SCHOLARLY_REVIEW.md",
      ),
    ),
  );
}
