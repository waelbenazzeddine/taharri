import { button, el } from "./dom";
import { editor, names, rowSummary } from "./editors";
import { t } from "./i18n";
import type { RowKey, Save } from "./schema";
import { validationMessage } from "./storage";

export type RecordsContext = {
  model: () => Save;
  edit: () => { key: RowKey; id: string | null } | undefined;
  setEdit: (next: { key: RowKey; id: string | null } | undefined) => void;
  page: (key: RowKey) => number;
  setPage: (key: RowKey, value: number) => void;
  update: (next: unknown) => void;
  feedback: (message: string, isError?: boolean) => void;
  render: (focus: boolean) => void;
};

export function recordsPanel(
  ctx: RecordsContext,
  key: RowKey,
  collapsed = false,
) {
  const model = ctx.model();
  const [title, singular] = names()[key];
  const items = model[key];
  const body = el("div", { class: "records-body" });
  const activeEdit = ctx.edit();

  if (!items.length) {
    body.append(
      el(
        "p",
        { class: "empty" },
        t("app.no_records_entered", title.toLowerCase()),
      ),
    );
  } else {
    const pageSize = 25;
    const page = Math.min(
      ctx.page(key),
      Math.ceil(items.length / pageSize) - 1,
    );
    const visible = items.slice(page * pageSize, (page + 1) * pageSize);
    body.append(
      el(
        "ul",
        { class: "records" },
        ...visible.map((row) => {
          const [rowTitle, detail] = rowSummary(key, row);
          const modify = button(
            t("app.edit"),
            () => {
              ctx.setEdit({ key, id: row.id });
              ctx.render(false);
              document
                .querySelector<HTMLElement>(".editor input, .editor select")
                ?.focus();
            },
            "text-button",
          );
          modify.setAttribute(
            "aria-label",
            t("app.edit_2", singular, rowTitle),
          );
          const remove = button(
            t("app.delete"),
            () => {
              try {
                ctx.update({
                  ...ctx.model(),
                  [key]: ctx.model()[key].filter((item) => item.id !== row.id),
                });
                ctx.setEdit(undefined);
                ctx.feedback(t("app.record_deleted"));
              } catch (issue) {
                ctx.feedback(validationMessage(issue), true);
              }
              ctx.render(false);
            },
            "text-button",
          );
          remove.setAttribute(
            "aria-label",
            t("app.delete_2", singular, rowTitle),
          );
          return el(
            "li",
            {},
            el(
              "div",
              {},
              el("strong", {}, rowTitle),
              detail ? el("small", {}, detail) : null,
            ),
            el("div", { class: "actions" }, modify, remove),
          );
        }),
      ),
    );
    if (visible.length < items.length) {
      const previous = button(t("app.previous_records"), () => {
        ctx.setPage(key, page - 1);
        ctx.render(false);
      });
      const next = button(t("app.more_records"), () => {
        ctx.setPage(key, page + 1);
        ctx.render(false);
      });
      previous.disabled = page === 0;
      next.disabled = (page + 1) * pageSize >= items.length;
      body.append(
        el(
          "div",
          { class: "actions paging" },
          previous,
          el(
            "span",
            { class: "muted" },
            t(
              "app.paging_range",
              page * pageSize + 1,
              Math.min((page + 1) * pageSize, items.length),
              items.length,
            ),
          ),
          next,
        ),
      );
    }
  }

  if (activeEdit?.key === key) {
    body.append(
      editor(
        key,
        model,
        activeEdit.id,
        (row) => {
          const current = ctx.model();
          const currentItems = current[key];
          const rows = activeEdit.id
            ? currentItems.map((item) =>
                item.id === activeEdit.id ? row : item,
              )
            : [...currentItems, row];
          ctx.update({ ...current, [key]: rows });
          ctx.setEdit(undefined);
          ctx.feedback(t("app.saved", singular));
          ctx.render(false);
        },
        () => {
          ctx.setEdit(undefined);
          ctx.render(false);
        },
      ),
    );
  } else {
    body.append(
      button(t("app.add", singular), () => {
        ctx.setEdit({ key, id: null });
        ctx.render(false);
        document
          .querySelector<HTMLElement>(".editor input, .editor select")
          ?.focus();
      }),
    );
  }

  if (!collapsed)
    return el(
      "section",
      { class: "record-section" },
      el("h3", {}, title),
      body,
    );
  const container = el(
    "details",
    { class: "record-section" },
    el("summary", {}, title + (items.length ? " (" + items.length + ")" : "")),
    body,
  );
  container.open = activeEdit?.key === key || items.length > 0;
  return container;
}
