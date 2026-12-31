import { useState, useEffect } from "react";
import { groupMeals, mealTitle, precision } from "./meals.ts";
import { add, total, type Day } from "./store.ts";
type Props = {
  day: Day;
  t: (a: string, b: string) => string;
  busy: boolean;
  en: boolean;
  cloud: boolean;
  save: (fn: (d: Day) => void, close: boolean) => Promise<boolean>;
};
export function History({ day, t, busy, en, cloud, save }: Props) {
  const [older, load] = useState<Day[]>(),
    [failed, fail] = useState(false),
    [retry, again] = useState(0);
  const [message, report] = useState(""),
    [limit, more] = useState(5);
  useEffect(() => {
    let live = true;
    fail(false);
    if (!cloud) {
      load([]);
      return;
    }
    import("./cloud.ts")
      .then((c) => c.history(day.date))
      .then((rows) => {
        if (live) load(rows);
      })
      .catch(() => {
        if (live) fail(true);
      });
    return () => {
      live = false;
    };
  }, [cloud, day.date, retry]);
  const days = [day, ...(older || [])];
  const weights = days.filter((d) => d.weight !== undefined).reverse();
  const recent = days.flatMap((d) =>
    groupMeals(d.meals).map((g) => ({ ...g, date: d.date })),
  );
  const seen = new Set<string>();
  const unique = recent.filter((g) => {
    const key = JSON.stringify(
      g.items.map((m) => [m.name, m.grams, m.kcal, m.p, m.c, m.f]),
    );
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const low = Math.min(...weights.map((d) => d.weight!)),
    high = Math.max(...weights.map((d) => d.weight!));
  const start = Date.parse(weights[0]?.date),
    end = Date.parse(day.date);
  const logged = days.filter((d) => d.meals.length);
  return (
    <>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const value = Number(new FormData(e.currentTarget).get("weight"));
          if (
            await save((d) => {
              d.weight = value;
            }, false)
          )
            report(t("המשקל נשמר", "Weight saved"));
        }}
      >
        <label>
          {t("משקל גוף בק״ג", "Body weight in kg")} · {day.date}
          <input
            type="number"
            name="weight"
            inputMode="decimal"
            min="1"
            max="700"
            step="0.01"
            required
            defaultValue={day.weight}
          />
        </label>
        <button className="primary" disabled={busy}>
          {t("שמירת משקל", "Save weight")}
        </button>
      </form>
      <p role="status">{message}</p>
      {failed ? (
        <button onClick={() => again(retry + 1)}>
          {t("טעינה חוזרת", "Retry")}
        </button>
      ) : !older ? (
        <p role="status">…</p>
      ) : (
        <>
          <h3>{t("30 הימים האחרונים", "Past 30 days")}</h3>
          {logged.length > 0 && (
            <p>
              {t("ממוצע ליום מתועד", "Average per logged day")} ·{" "}
              <bdi>
                {Math.round(
                  logged.reduce((sum, d) => sum + total(d, "kcal"), 0) /
                    logged.length,
                )}{" "}
                kcal
              </bdi>{" "}
              ({logged.length})
            </p>
          )}
          {weights.length > 1 && (
            <svg className="trend" viewBox="0 0 320 100" aria-hidden="true">
              <polyline
                points={weights
                  .map((d) =>
                    [
                      8 + (304 * (Date.parse(d.date) - start)) / (end - start),
                      85 - (70 * (d.weight! - low)) / Math.max(1, high - low),
                    ].join(","),
                  )
                  .join(" ")}
                fill="none"
                stroke="var(--green)"
                strokeWidth="3"
                strokeLinejoin="round"
              />
            </svg>
          )}
          {!!weights.length && (
            <details>
              <summary>
                {t("מדידות", "Measurements")} ·{" "}
                <bdi>{weights.at(-1)?.weight} kg</bdi>
              </summary>
              {weights
                .slice()
                .reverse()
                .map((d) => (
                  <p key={d.date}>
                    {d.date} · <bdi>{d.weight} kg</bdi>
                  </p>
                ))}
            </details>
          )}
          <h3>{t("הוספה מארוחות קודמות", "Repeat a meal")}</h3>
          {!unique.length && t("אין ארוחות בתקופה הזו", "No meals in range")}
          {unique.slice(0, limit).map((g) => (
            <details key={g.date + g.id}>
              <summary>
                {mealTitle(g.items, en)} · <bdi>{Math.round(g.kcal)} kcal</bdi>
              </summary>
              <small>{g.date}</small>
              {g.items.map((m) => (
                <p key={m.id}>
                  {m.name} ·{" "}
                  <bdi>
                    {m.grams} g · {precision(m.kcal)} kcal
                  </bdi>
                </p>
              ))}
              <button
                disabled={busy}
                className="edit-action"
                onClick={async () => {
                  const id = crypto.randomUUID();
                  if (
                    await save(
                      (d) =>
                        g.items.forEach((m, i) =>
                          add(d, { ...m, id: id + "-" + i }),
                        ),
                      true,
                    )
                  )
                    report("");
                }}
              >
                {t("הוספה לתאריך", "Add to")} {day.date}
              </button>
            </details>
          ))}
          {limit < unique.length && (
            <button onClick={() => more(limit + 5)}>{t("עוד", "More")}</button>
          )}
        </>
      )}
    </>
  );
}
