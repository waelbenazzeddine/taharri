import { el, formData, valueInput } from "./dom";
import { t } from "./i18n";
import { localDate, validationMessage } from "./storage";

export function annualForm(
  label: string,
  children: HTMLElement[],
  submit: string,
  apply: (data: FormData) => void,
  secondary?: HTMLElement | HTMLElement[],
) {
  const alert = el("p", { class: "error", role: "alert" });
  const submitButton = el(
    "button",
    { type: "submit", class: "primary" },
    submit,
  );
  const extras = secondary
    ? Array.isArray(secondary)
      ? secondary
      : [secondary]
    : [];
  const node = el(
    "form",
    { class: "editor", "aria-label": label },
    ...children,
    alert,
    extras.length
      ? el("div", { class: "actions" }, submitButton, ...extras)
      : submitButton,
  );
  node.addEventListener("submit", (event) => {
    event.preventDefault();
    try {
      const data = formData(node);
      for (const input of node.querySelectorAll<HTMLInputElement>(
        'input[type="date"][max], input[data-historical-date][max]',
      )) {
        const entered = data.get(input.name);
        if (
          typeof entered === "string" &&
          /^\d{4}-\d{2}-\d{2}$/.test(entered) &&
          entered > input.max
        )
          throw new Error(t("annual-input.date_not_in_future"));
      }
      apply(data);
    } catch (issue) {
      alert.textContent = validationMessage(issue);
    }
  });
  return node;
}

export function formValue(data: FormData, key: string) {
  return String(data.get(key) ?? "").trim();
}

export function dateInput(name: string, initial = "", required = false) {
  const input = valueInput(name, initial, "date", required);
  input.max = localDate();
  return input;
}

export function dateText(name: string, initial = "", required = false) {
  const input = valueInput(name, initial, "text", required);
  input.dataset.historicalDate = "";
  input.dir = "ltr";
  input.placeholder = t("annual-input.date_placeholder");
  return input;
}

export const dateHelp = () => t("annual-input.date_help");
