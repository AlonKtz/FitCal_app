import { useState, useEffect } from "react";
import { weeksOf, feedback, bandFor } from "./progress.ts";
import type { Profile } from "./cloud.ts";
import type { Day } from "./store.ts";

const short = (date: string) => date.slice(5).split("-").reverse().join("/");
const signed = (n: number) => (n >= 0 ? "+" : "−") + Math.abs(n).toFixed(2);
export function Progress({
  days,
  current,
  t,
  modeName,
  cloud,
  busy,
  save,
}: {
  days: Day[];
  current: boolean;
  t: (he: string, en: string) => string;
  modeName: string;
  cloud: boolean;
  busy: boolean;
  save: (fn: (d: Day) => void, close: boolean) => Promise<boolean>;
}) {
  const day = days[0],
    weeks = weeksOf(days),
    all = weeks.flatMap((w) => w.points.map((d) => d.weight!));
  const [selected, pick] = useState(3),
    [profile, set] = useState<Profile | null>(),
    [error, fail] = useState(false),
    [retry, again] = useState(0),
    [done, finish] = useState(false);
  const check = feedback(weeks, day),
    need = current && cloud && check === "profile";
  useEffect(() => {
    if (!need) return;
    let live = true;
    fail(false);
    import("./cloud.ts")
      .then(async ({ readProfile }) => {
        const { profile } = await readProfile(day.date);
        if (live) set(profile);
      })
      .catch(() => {
        if (live) fail(true);
      });
    return () => {
      live = false;
    };
  }, [need, retry, day.date]);
  if (!all.length)
    return (
      <p>
        {t(
          "שמרו שקילה ראשונה כדי להתחיל מעקב של 4 שבועות.",
          "Save a weigh-in to start tracking four weeks.",
        )}
      </p>
    );
  const min = Math.min(...all),
    max = Math.max(...all),
    span = Math.max(1, max - min);
  const x = (i: number) => 39 + 78 * i,
    y = (kg: number) => 70 - (86 * (kg - (min + max) / 2)) / span;
  const w = weeks[selected],
    prev = weeks[selected - 1]?.avg;
  const band = bandFor(day.mode),
    result = feedback(weeks, day, profile);
  const messages = {
    goal: t(
      "בחרו מטרה ויעד קלורי במטרות יומיות לקבלת הצעה.",
      "Choose a non-custom goal and calories in Daily goals.",
    ),
    samples: t(
      "להצעה נדרשות לפחות 3 שקילות בכל אחד מ־3 השבועות האחרונים.",
      "Log at least 3 weights in each of the latest 3 weeks.",
    ),
    review: t(
      "הנתונים מחוץ לטווח ההצעה האוטומטית. כדאי לבדוק את המדידות ולהתייעץ עם איש מקצוע.",
      "Outside the automatic suggestion range. Check measurements and consult a professional.",
    ),
    steady: t(
      "הקצב בטווח שבחרנו למעקב. אפשר להישאר עם היעד הנוכחי.",
      "Within the tracking range. Keep the current goal.",
    ),
    mixed: t(
      "המגמה עדיין לא עקבית. נמתין לעוד שקילות.",
      "No consistent trend yet. Keep tracking.",
    ),
    composition: t(
      "משקל לבדו לא מראה שינוי בהרכב הגוף. אין עדכון אוטומטי.",
      "Weight alone cannot measure recomposition. No change suggested.",
    ),
    changed: t(
      "המטרה או היעד השתנו. נדרשים 3 שבועות עם אותו יעד.",
      "Goal changed. Track 3 weeks at the same goal.",
    ),
    logs: t(
      "נדרשים לפחות 4 ימי תיעוד אכילה בכל שבוע, ללא היום הנוכחי.",
      "Log food on 4 or more days each week, excluding today.",
    ),
    intake: t(
      "ממוצע האכילה המתועד שונה מהיעד ביותר מ־10% באחד השבועות. בדקו את התיעוד לפני שינוי.",
      "Logged intake differs from the goal by over 10% in a week. Check your log before adjusting.",
    ),
    profile: t(
      "להצעה יש לשמור פרופיל אישי בהגדרות.",
      "Save a personal profile in Settings for suggestions.",
    ),
  };
  return (
    <section className="weight-chart">
      <h3>
        {t("מגמת משקל", "Weight trend")} · {t("4 שבועות", "4 weeks")}
      </h3>
      <small>
        {t(
          "נקודות לבנות הן שקילות. בירוק ממוצע כל 7 ימים, ללא ימים חסרים.",
          "White dots show weigh-ins. Green shows each 7-day mean, skipping missing days.",
        )}
      </small>
      <svg
        style={{ direction: "ltr" }}
        viewBox="0 0 312 140"
        className="trend"
        aria-hidden="true"
      >
        {[1, 2, 3].map((i) => (
          <path
            key={i}
            d={"M" + 78 * i + " 6v128"}
            stroke="#ffffff18"
            strokeDasharray="3 4"
          />
        ))}
        {weeks.map((v, i) => (
          <g key={v.from}>
            {selected === i && (
              <rect
                x={78 * i + 1}
                width="76"
                height="140"
                rx="10"
                fill="#cbff3910"
              />
            )}
            {v.points.map((d) => (
              <circle
                key={d.date}
                cx={
                  i * 78 +
                  9 +
                  (10 * (Date.parse(d.date) - Date.parse(v.from))) / 86400000
                }
                cy={y(d.weight!)}
                r="2.7"
                fill="#ffffff99"
              />
            ))}
            {v.avg !== undefined && weeks[i - 1]?.avg !== undefined && (
              <line
                x1={x(i - 1)}
                x2={x(i)}
                y1={y(weeks[i - 1].avg!)}
                y2={y(v.avg)}
                stroke="var(--green)"
                strokeWidth="2.4"
              />
            )}
          </g>
        ))}
        {weeks.map(
          (v, i) =>
            v.avg !== undefined && (
              <g key={i}>
                <circle
                  cx={x(i)}
                  cy={y(v.avg)}
                  r="5"
                  fill="var(--green)"
                  stroke="#191b19"
                  strokeWidth="2"
                />
                <text
                  x={x(i)}
                  y={y(v.avg) - 11}
                  textAnchor="middle"
                  fontSize="12"
                  fontWeight="700"
                  fill="var(--green)"
                  stroke="#161916"
                  strokeWidth="3"
                  paintOrder="stroke"
                >
                  {v.avg.toFixed(2)}
                </text>
              </g>
            ),
        )}
      </svg>
      <div className="weight-tabs" dir="ltr">
        {weeks.map((v, i) => (
          <button
            type="button"
            key={i}
            aria-pressed={selected === i}
            onClick={() => pick(i)}
            aria-label={
              v.from + " – " + v.to + " · " + (v.avg?.toFixed(2) ?? "—") + " kg"
            }
          >
            {short(v.from)}
          </button>
        ))}
      </div>
      <p aria-live="polite">
        <bdi>
          {short(w.from)} – {short(w.to)}
        </bdi>{" "}
        · {w.points.length} {t("שקילות", "weigh-ins")} ·{" "}
        <bdi>{w.avg?.toFixed(2) ?? "—"} kg</bdi>
      </p>
      {prev !== undefined && w.avg !== undefined && (
        <small>
          {t("לעומת השבוע הקודם", "vs. previous week")} ·{" "}
          <bdi>
            {signed(w.avg - prev)} kg ({signed((100 * (w.avg - prev)) / prev)}%)
          </bdi>
        </small>
      )}
      {current && (
        <div className="profile-offer">
          <strong>
            {modeName} · {t("בדיקת קצב שבועי", "Weekly check-in")}
          </strong>
          {band && (
            <small>
              {t("טווח השוואה באפליקציה", "App comparison range")}{" "}
              <bdi>
                {signed(band[0])}% … {signed(band[1])}%
              </bdi>
            </small>
          )}
          {weeks.slice(1).every((v) => v.avg !== undefined) && (
            <small>
              {t("שני השינויים האחרונים", "Last two changes")}{" "}
              <bdi>
                {[2, 3]
                  .map(
                    (i) =>
                      signed(
                        (100 * (weeks[i].avg! - weeks[i - 1].avg!)) /
                          weeks[i - 1].avg!,
                      ) + "%",
                  )
                  .join(" → ")}
              </bdi>
            </small>
          )}
          {done ? (
            <p role="status">
              {t("היעד והמאקרו עודכנו להיום", "Today's goals updated")}
            </p>
          ) : need && error ? (
            <button onClick={() => again(retry + 1)}>
              {t(
                "טעינת הפרופיל נכשלה · נסו שוב",
                "Profile unavailable · Retry",
              )}
            </button>
          ) : need && profile === undefined ? (
            "…"
          ) : typeof result === "string" ? (
            <small>{messages[result]}</small>
          ) : (
            <>
              <small>
                {result.sign > 0
                  ? t(
                      "הקצב נמוך מהטווח בשתי ההשוואות. מוצעת תוספת קטנה.",
                      "Both changes fell below range. Consider a small increase.",
                    )
                  : t(
                      "הקצב גבוה מהטווח בשתי ההשוואות. מוצעת הפחתה קטנה.",
                      "Both changes exceeded range. Consider a small reduction.",
                    )}
              </small>
              <strong>
                <bdi>
                  {day.goal} → {result.kcal} kcal
                </bdi>
              </strong>
              <div>
                {result.targets.map((v, i) => (
                  <span key={i}>
                    {
                      [
                        t("חלבון", "Protein"),
                        t("פחמימות", "Carbs"),
                        t("שומן", "Fat"),
                      ][i]
                    }{" "}
                    <bdi>{v} g</bdi>
                  </span>
                ))}
              </div>
              <small>
                {t(
                  "אומדן בלבד לגיל 19 ומעלה, למעט הריון והנקה. בהנחה שהיומן מלא.",
                  "Estimate for ages 19+, excluding pregnancy and breastfeeding. Assumes complete logs.",
                )}
              </small>
              <button
                className="edit-action"
                disabled={busy}
                onClick={async () => {
                  if (
                    await save((d) => {
                      d.goal = result.kcal;
                      d.targets = result.targets;
                    }, false)
                  )
                    finish(true);
                }}
              >
                {t(
                  "אישור עדכון קלוריות ומאקרו להיום",
                  "Apply calories and macros today",
                )}
              </button>
            </>
          )}
        </div>
      )}
    </section>
  );
}
