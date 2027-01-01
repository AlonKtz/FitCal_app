import { Budget } from "./Calculators.tsx";
import { useState, useEffect, useMemo } from "react";
import {
  splits,
  grams,
  foodKey,
  search,
  loadCatalog,
  type Food,
} from "./nutrition.ts";
import type { Day } from "./store.ts";
type T = (he: string, en: string) => string;
export function Goals({
  day,
  cloud,
  today,
  t,
  ai,
  names,
  modes,
}: {
  day: Day;
  cloud: boolean;
  today: string;
  t: T;
  ai: boolean;
  names: string[];
  modes: string[];
}) {
  const [goal, setGoal] = useState(String(day.goal || "")),
    [mode, setMode] = useState(day.mode);
  const [split, setSplit] = useState(() =>
    day.targets.every((v) => !v)
      ? 0
      : splits.findIndex((_, i) =>
          grams(day.goal, i).every((v, j) => day.targets[j] === v),
        ),
  );
  const [manual, setManual] = useState(day.targets.map(String)),
    [pending, wait] = useState(false),
    [msg, notify] = useState(""),
    [pref, setPref] = useState("");
  const values = split < 0 ? manual : grams(Number(goal), split).map(String);
  const labels = [
    t("מאוזן", "Balanced"),
    t("יותר חלבון", "Higher protein"),
    t("יותר פחמימות", "Higher carbs"),
  ];
  async function suggest() {
    wait(true);
    notify("");
    try {
      const { client } = await import("./cloud.ts");
      const { data, error } = await client.functions.invoke("meal", {
        body: {
          id: crypto.randomUUID(),
          task: "split",
          mode,
          text: pref.trim() || "Balanced",
        },
        signal: AbortSignal.timeout(27000),
      });
      if (error || !Number.isInteger(data?.index) || !splits[data.index])
        throw Error();
      setSplit(data.index);
      notify(t("הצעת Gemini · ", "Gemini suggestion · ") + labels[data.index]);
    } catch {
      notify(
        t(
          "אין הצעה כרגע. החישוב המקומי זמין",
          "No suggestion available. Local calculation still works.",
        ),
      );
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <label>
        {t("מטרה", "Mode")}
        <select
          name="mode"
          value={mode}
          onChange={(e) => {
            setMode(+e.target.value);
            notify("");
          }}
        >
          {modes.map((m, i) => (
            <option key={i} value={i}>
              {m}
            </option>
          ))}
        </select>
      </label>
      <label>
        {t("יעד קלוריות", "Calorie goal")}
        <input
          type="number"
          inputMode="numeric"
          required
          min="1"
          max="100000"
          name="goal"
          value={goal}
          onChange={(e) => setGoal(e.target.value)}
        />
      </label>
      <Budget
        weight={day.weight}
        cloud={cloud}
        today={today}
        mode={mode}
        t={t}
        apply={(value, index) => {
          setGoal(value);
          if (index !== undefined) setSplit(index);
          notify("");
        }}
      />
      <label>
        {t("חלוקת קלוריות", "Calorie split")}
        <select
          aria-label={t("חלוקת קלוריות", "Calorie split")}
          value={split}
          onChange={(e) => {
            setManual(values);
            setSplit(+e.target.value);
            notify("");
          }}
        >
          {labels.map((l, i) => (
            <option value={i} key={i}>
              {l} · {splits[i].join(" / ")}
            </option>
          ))}
          <option value="-1">{t("ידני", "Manual")}</option>
        </select>
      </label>
      <small>
        {t(
          "חלוקה לדוגמה לפי אחוזי חלבון, פחמימות ושומן. עריכת גרמים עוברת למצב ידני.",
          "Example percentages for protein, carbs and fat. Editing grams switches to manual.",
        )}
      </small>
      <div className="macro-fields">
        {["p", "c", "f"].map((k, i) => (
          <label key={k}>
            {names[i]}
            {split >= 0 && <small> {splits[split][i]}%</small>}
            <input
              name={k}
              aria-label={names[i] + " (g)"}
              type="number"
              inputMode="decimal"
              required
              min="0"
              step="any"
              value={values[i]}
              onChange={(e) => {
                setManual(values.map((v, j) => (i === j ? e.target.value : v)));
                setSplit(-1);
                notify("");
              }}
            />
          </label>
        ))}
      </div>
      <small>
        {t("בגרמים · סה״כ כ־", "Grams · approx. ")}
        {Math.round(+values[0] * 4 + +values[1] * 4 + +values[2] * 9)} kcal
      </small>
      {ai && (
        <details>
          <summary>
            {t("הצעת חלוקה מ־Gemini", "Gemini split suggestion")}
          </summary>
          <p>
            {t(
              "יישלחו רק סוג המטרה וההעדפה. אין להזין מידע אישי. ייתכן שימוש לאימון. החישוב נעשה במכשיר.",
              "Only goal type and preference are sent. Avoid personal data. May be used for training. Grams calculated locally.",
            )}
          </p>
          <input
            maxLength={150}
            aria-label={t("העדפה", "Preference")}
            placeholder={t("למשל, יותר חלבון", "e.g. more protein")}
            value={pref}
            onChange={(e) => setPref(e.target.value)}
          />
          <button type="button" disabled={pending || !+goal} onClick={suggest}>
            {pending ? "…" : t("שליחה וקבלת הצעה", "Send for suggestion")}
          </button>
          <p role="status">{msg}</p>
        </details>
      )}
    </>
  );
}

export function IsraeliFoods({
  t,
  cloud,
  initial = "",
}: {
  t: T;
  cloud: boolean;
  initial?: string;
}) {
  const [lookup, setLookup] = useState(""),
    [favorite, setFavorite] = useState<string>();
  const [q, setQ] = useState(initial),
    [rows, setRows] = useState<Food[]>(),
    [chosen, choose] = useState<Food>(),
    [limit, setLimit] = useState(6),
    [error, fail] = useState(false);
  useEffect(() => {
    if (rows || q.trim().length < 2) return;
    loadCatalog()
      .then((data) => {
        setRows(data);
        fail(false);
      })
      .catch(() => {
        fail(true);
      });
  }, [q, rows]);
  useEffect(() => {
    setFavorite(undefined);
    if (!cloud || chosen || !rows || q.trim().length < 2) return;
    let live = true;
    const timer = setTimeout(() => {
      import("./cloud.ts")
        .then((c) => c.preferredFood(foodKey(q)))
        .then((name) => {
          if (live) setFavorite(name);
        })
        .catch(() => {});
    }, 350);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [cloud, chosen, q, rows]);
  const matches = useMemo(
    () => (rows && q.trim().length >= 2 && !chosen ? search(rows, q) : []),
    [q, rows, chosen],
  );
  const results = favorite ? matches.slice() : matches;
  const index = results.findIndex((row) => row[0] === favorite);
  if (index > 0) results.unshift(...results.splice(index, 1));
  return (
    <>
      {cloud && chosen && lookup && (
        <>
          <input type="hidden" name="lookup" value={lookup} />
          <input type="hidden" name="product" value={chosen[0]} />
        </>
      )}
      <label>
        {t("שם המזון", "Food")}
        <input
          name="name"
          required
          maxLength={100}
          pattern=".*\S.*"
          value={q}
          placeholder={t(
            "חיפוש בישראל או הקלדה ידנית",
            "Israel search or manual name",
          )}
          onChange={(e) => {
            if (chosen) {
              const form = e.currentTarget.form!;
              for (const name of ["kcal", "p", "c", "f"])
                (form.elements.namedItem(name) as HTMLInputElement).value =
                  name === "kcal" ? "" : "0";
            }
            setQ(e.target.value);
            choose(undefined);
            setLimit(6);
          }}
        />
      </label>
      <a
        className="source"
        href="https://data.gov.il/datasets/ministry-health/nutrition-database"
        target="_blank"
        rel="noreferrer"
      >
        {t(
          "משרד הבריאות · ישראל בלבד · ל־100 גרם",
          "Israel Ministry of Health · per 100 g",
        )}
      </a>
      {!chosen && q.trim().length >= 2 && (
        <div className="matches">
          {error
            ? t("המאגר לא זמין", "Unavailable")
            : !rows
              ? "…"
              : !results.length
                ? t(
                    "אין התאמה. אפשר להזין מהתווית",
                    "No match. Enter label values manually",
                  )
                : results.slice(0, limit).map((row, i) => (
                    <button
                      type="button"
                      key={i}
                      onClick={(e) => {
                        const form = e.currentTarget.form!;
                        setLookup(foodKey(q));
                        choose(row);
                        setQ(row[0].slice(0, 100));
                        for (const [j, key] of [
                          "kcal",
                          "p",
                          "c",
                          "f",
                        ].entries())
                          (
                            form.elements.namedItem(key) as HTMLInputElement
                          ).value = String(row[j + 1]);
                        (
                          form.elements.namedItem("basis") as HTMLSelectElement
                        ).value = "100";
                        (
                          form.elements.namedItem("grams") as HTMLInputElement
                        ).focus();
                      }}
                    >
                      {row[0]} <bdi>{row[1]} kcal</bdi>
                    </button>
                  ))}
          {limit < results.length && (
            <button type="button" onClick={() => setLimit(limit + 6)}>
              {t("עוד", "More")}
            </button>
          )}
        </div>
      )}
    </>
  );
}
