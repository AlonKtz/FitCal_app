import { useState, useEffect, useMemo } from "react";
import {
  draft,
  calculate,
  validDraft,
  replaceFood,
  applyEdit,
  type Draft,
} from "./edit.ts";
import {
  unusualEnergy,
  loadCatalog,
  foodKey,
  matchFood,
  type Food,
} from "./nutrition.ts";
import { precision, type groupMeals } from "./meals.ts";
import type { Day } from "./store.ts";
type T = (he: string, en: string) => string;
function Picker({
  t,
  onPick,
}: {
  t: T;
  onPick: (f: Food, key: string) => void;
}) {
  const [q, set] = useState(""),
    [rows, load] = useState<Food[]>(),
    [error, fail] = useState(false),
    [limit, more] = useState(6);
  useEffect(() => {
    if (q.trim().length >= 2 && !rows)
      loadCatalog()
        .then((r) => {
          load(r);
          fail(false);
        })
        .catch(() => fail(true));
  }, [q, rows]);
  const results = useMemo(
    () => (rows && q.trim().length >= 2 ? matchFood(rows, q).options : []),
    [q, rows],
  );
  return (
    <>
      <input
        type="search"
        placeholder={t("חיפוש במאגר הישראלי", "Search Israeli catalog")}
        aria-label={t("חיפוש מוצר", "Find product")}
        value={q}
        onChange={(e) => {
          set(e.target.value);
          more(6);
        }}
      />
      {q.trim().length >= 2 && (
        <div className="matches">
          {error
            ? t("המאגר לא נטען", "Catalog unavailable")
            : !rows
              ? "…"
              : !results.length
                ? t("אין התאמה", "No match")
                : results.slice(0, limit).map((f) => (
                    <button
                      key={f[0]}
                      type="button"
                      onClick={() => {
                        onPick(f, foodKey(q));
                        set("");
                      }}
                    >
                      {f[0]} <bdi>{f[1]} kcal / 100g</bdi>
                    </button>
                  ))}
          {results.length > limit && (
            <button type="button" onClick={() => more(limit + 6)}>
              {t("עוד", "More")}
            </button>
          )}
        </div>
      )}
    </>
  );
}
export function MealEditor({
  group,
  t,
  busy,
  save,
  done,
}: {
  group: ReturnType<typeof groupMeals>[number];
  t: T;
  busy: boolean;
  save: (fn: (d: Day) => void, close: boolean) => Promise<boolean>;
  done: () => void;
}) {
  const [items, set] = useState(() => group.items.map(draft)),
    [title, rename] = useState(group.items[0].title || "");
  const totals = items.map(calculate).reduce(
    (a, m) => ({
      kcal: a.kcal + m.kcal,
      p: a.p + m.p,
      c: a.c + m.c,
      f: a.f + m.f,
    }),
    { kcal: 0, p: 0, c: 0, f: 0 },
  );
  function update(i: number, d: Draft) {
    set(items.map((m, j) => (j === i ? d : m)));
  }
  return (
    <article className="editor">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (
            await save(
              (day) => applyEdit(day, group.items, items, title),
              false,
            )
          )
            done();
        }}
      >
        <fieldset disabled={busy}>
          <label>
            {t("שם הארוחה", "Meal title")}
            <input
              maxLength={60}
              placeholder={t("כותרת אוטומטית", "Automatic title")}
              value={title}
              onChange={(e) => rename(e.target.value)}
            />
          </label>
          {items.map((d, i) => (
            <section key={d.id}>
              <div className="row">
                <span>{d.name || t("מרכיב חדש", "New ingredient")}</span>
                <bdi>{precision(calculate(d).kcal)} kcal</bdi>
              </div>
              <label>
                {t("משקל בגרמים", "Weight in grams")}
                <input
                  className="weight"
                  type="number"
                  inputMode="decimal"
                  required
                  min="0.01"
                  max="10000"
                  step="any"
                  value={d.grams}
                  onChange={(e) => update(i, { ...d, grams: e.target.value })}
                />
              </label>
              <details
                open={!group.items.some((m) => m.id === d.id) || undefined}
              >
                <summary>
                  {t(
                    "החלפת מוצר או תיקון תווית",
                    "Replace product or correct label",
                  )}
                </summary>
                <Picker
                  t={t}
                  onPick={(food, key) =>
                    update(
                      i,
                      replaceFood(
                        d,
                        food,
                        d.lookup &&
                          d.lookup
                            .split(" ")
                            .every((w) =>
                              foodKey(food[0]).split(" ").includes(w),
                            )
                          ? d.lookup
                          : key,
                      ),
                    )
                  }
                />
                <label>
                  {t("שם המרכיב", "Ingredient name")}
                  <input
                    required
                    maxLength={100}
                    value={d.name}
                    onChange={(e) =>
                      update(i, {
                        ...d,
                        name: e.target.value,
                        choice: "",
                        lookup: undefined,
                        source: "label",
                      })
                    }
                  />
                </label>
                <small>{t("ערכים ל־100 גרם", "Values per 100 g")}</small>
                <div className="label-grid">
                  {[
                    t("קלוריות", "Calories"),
                    t("חלבון", "Protein"),
                    t("פחמימות", "Carbs"),
                    t("שומן", "Fat"),
                  ].map((label, k) => (
                    <label key={k}>
                      {label}
                      <input
                        type="number"
                        required
                        min="0"
                        max={k ? 100 : 910}
                        inputMode="decimal"
                        step="any"
                        value={d.values[k]}
                        onChange={(e) =>
                          update(i, {
                            ...d,
                            values: d.values.map((v, j) =>
                              j === k ? e.target.value : v,
                            ),
                            choice: "",
                            source: "label",
                          })
                        }
                      />
                    </label>
                  ))}
                </div>
                {d.source === "label" && d.lookup && (
                  <label className="remember">
                    <input
                      type="checkbox"
                      checked={d.remember}
                      onChange={(e) =>
                        update(i, { ...d, remember: e.target.checked })
                      }
                    />
                    {t("שמירת התיקון גם לחיפוש", "Remember correction for")} “
                    {d.lookup}”
                  </label>
                )}
                {items.length > 1 && (
                  <button
                    type="button"
                    onClick={() => set(items.filter((_, j) => j !== i))}
                  >
                    {t("הסרת מרכיב", "Remove ingredient")}
                  </button>
                )}
              </details>
              {validDraft(d) && unusualEnergy(calculate(d)) && (
                <small role="status">
                  {t(
                    "פער בין הקלוריות למאקרו. כדאי לבדוק מול התווית.",
                    "Energy and macros differ. Check the label.",
                  )}
                </small>
              )}
              {d.choice && (
                <small>
                  {t("הבחירה תישמר עבור", "Remember for")} {d.lookup}
                </small>
              )}
              {!validDraft(d) && (
                <p role="alert">
                  {t(
                    "בדקו שם, משקל וערכים ל־100 גרם",
                    "Check name, weight and values per 100 g",
                  )}
                </p>
              )}
            </section>
          ))}
          <button
            className="edit-action"
            type="button"
            onClick={() =>
              set([
                ...items,
                draft({
                  id: group.id + "-" + Date.now(),
                  name: "",
                  grams: 100,
                  kcal: 0,
                  p: 0,
                  c: 0,
                  f: 0,
                  source: "label",
                }),
              ])
            }
          >
            {t("+ הוספת מרכיב", "+ Add ingredient")}
          </button>
          <p aria-live="polite">
            <bdi>{precision(totals.kcal)} kcal</bdi> · {t("חלבון", "Protein")}{" "}
            {precision(totals.p)}g · {t("פחמימות", "Carbs")}{" "}
            {precision(totals.c)}g · {t("שומן", "Fat")} {precision(totals.f)}g
          </p>
          <button className="primary" disabled={!items.every(validDraft)}>
            {t("שמירת שינויים", "Save changes")}
          </button>
          <button type="button" onClick={done}>
            {t("ביטול", "Cancel")}
          </button>
        </fieldset>
      </form>
    </article>
  );
}
