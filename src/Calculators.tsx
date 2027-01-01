import { grams } from "./nutrition.ts";
import { useState, useEffect } from "react";
import {
  maintenance,
  activityEnergy,
  targetFromMaintenance,
  mets,
} from "./calculations.ts";
type T = (he: string, en: string) => string;
export function ActivityFields({
  t,
  weight,
  active,
}: {
  t: T;
  weight?: number;
  active: number;
}) {
  const [kg, setKg] = useState(String(weight ?? "")),
    [minutes, setMinutes] = useState(""),
    [index, choose] = useState(0),
    [value, set] = useState(String(active));
  const estimate = activityEnergy(index, Number(kg), Number(minutes));
  return (
    <>
      <label>
        {t("קלוריות פעילות", "Active calories")}
        <input
          type="number"
          name="active"
          min="0"
          max="1000000"
          required
          step="any"
          value={value}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      <details>
        <summary>
          {t("אומדן לפי סוג הפעילות", "Estimate from activity")}
        </summary>
        <label>
          {t("סוג הפעילות", "Activity type")}
          <select
            value={index}
            onChange={(e) => choose(Number(e.target.value))}
          >
            {[
              t("הליכה במישור · 4.5–5.5 קמ״ש", "Level walk · 4.5–5.5 km/h"),
              t("ריצה · 8–8.4 קמ״ש", "Run · 8–8.4 km/h"),
              t("אימון כוח · 8–15 חזרות", "Resistance training · 8–15 reps"),
              t("הרמת משקולות עצימה", "Vigorous lifting"),
            ].map((s, i) => (
              <option key={i} value={i}>
                {s}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t("משקל בק״ג", "Weight in kg")}
          <input
            type="number"
            step="any"
            inputMode="decimal"
            value={kg}
            onChange={(e) => {
              setKg(e.target.value);
            }}
          />
        </label>
        <label>
          {t("משך בדקות", "Duration in minutes")}
          <input
            type="number"
            step="any"
            inputMode="decimal"
            value={minutes}
            onChange={(e) => setMinutes(e.target.value)}
          />
        </label>
        <small>
          {t(
            "אומדן למבוגרים מעל ההוצאה במנוחה. אל תוסיפו פעילות שכבר נספרה בשעון. החלפת הסכום לא משנה את יעד האכילה.",
            "Adult estimate above rest. Avoid counting exercise already in watch totals. Replacing the total leaves the food goal unchanged.",
          )}
        </small>
        <a
          className="source"
          href="https://pacompendium.com/"
          target="_blank"
          rel="noreferrer"
        >
          Compendium · {mets[index]} MET
        </a>
        {estimate !== undefined && (
          <button
            type="button"
            className="edit-action"
            onClick={() => set(String(estimate))}
          >
            {t("החלפת הסכום היומי באומדן", "Replace daily total with estimate")}{" "}
            · {estimate} kcal
          </button>
        )}
      </details>
    </>
  );
}
export function Budget({
  weight,
  cloud,
  today,
  t,
  mode,
  apply,
}: {
  t: T;
  mode: number;
  weight?: number;
  cloud: boolean;
  today: string;
  apply: (v: string, index?: number) => void;
}) {
  const [known, toggle] = useState(false),
    [sex, chooseSex] = useState(""),
    [level, chooseLevel] = useState(""),
    [age, setAge] = useState(""),
    [height, setHeight] = useState(""),
    [kg, setKg] = useState(String(weight ?? ""));

  const [state, status] = useState(cloud ? "loading" : "ready"),
    [date, stamp] = useState(""),
    [retry, reload] = useState(0),
    [saved, remember] = useState("");
  const signature = [age, height, sex, level].join("/");
  useEffect(() => {
    if (!cloud) return;
    let live = true;
    status("loading");
    import("./cloud.ts")
      .then((c) => c.readProfile(today))
      .then(({ profile: p, weight: w }) => {
        if (!live) return;
        if (p) {
          setAge(String(p.age));
          setHeight(String(p.height));
          chooseSex(String(p.sex));
          chooseLevel(String(p.level));
          remember([p.age, p.height, p.sex, p.level].join("/"));
        }
        if (w) {
          setKg(String(w.kg));
          stamp(w.day);
        }
        status("ready");
      })
      .catch(() => {
        if (live) status("error");
      });
    return () => {
      live = false;
    };
  }, [cloud, today, retry]);
  async function save() {
    status("saving");
    try {
      const c = await import("./cloud.ts");
      await c.saveProfile({
        age: +age,
        height: +height,
        sex: +sex,
        level: +level,
      });
      remember(signature);
      status("ready");
    } catch {
      status("failed");
    }
  }
  const estimate = maintenance(
    sex ? Number(sex) : -1,
    level ? Number(level) : -1,
    +age,
    +height,
    +kg,
  );
  const [manual, set] = useState(""),
    [adjustments, update] = useState<Record<number, string>>({});
  const pct = adjustments[mode] ?? ["10", "0", "5", "10", "0", "0"][mode];
  const index = [1, 0, 0, 2, 1, 0][mode];
  const base = known ? manual : String(estimate ?? "");
  const direction = mode === 0 ? -1 : mode === 2 || mode === 3 ? 1 : 0;
  const target =
    pct || !direction
      ? targetFromMaintenance(Number(base), Number(pct), direction)
      : undefined;
  const custom = mode === 5;
  const suggestion =
    target !== undefined && !custom ? (
      <div className="profile-offer" role="status">
        <strong>
          {t("הצעה יומית", "Daily suggestion")} · <bdi>{target} kcal</bdi>
        </strong>
        <small>
          {known
            ? t("לפי תחזוקה ידנית", "Manual maintenance")
            : kg + " kg " + date}{" "}
          · {base} kcal{" "}
          {direction
            ? (direction < 0 ? " − " : " + ") + pct + "%"
            : t(" לשמירה", " maintenance")}
        </small>
        <div>
          {grams(target, index).map((v, i) => (
            <span key={i}>
              {
                [
                  t("חלבון", "Protein"),
                  t("פחמימות", "Carbs"),
                  t("שומן", "Fat"),
                ][i]
              }{" "}
              <bdi>{v}g</bdi>
            </span>
          ))}
        </div>
        <small>
          {t(
            "אומדן לגיל 19 ומעלה, למעט הריון והנקה. ניתן לערוך לפני השמירה.",
            "Estimate for ages 19+, excluding pregnancy and breastfeeding. Editable before saving.",
          )}
        </small>
        <button
          type="button"
          className="edit-action"
          onClick={() => apply(String(target), index)}
        >
          {t("החלת קלוריות ומאקרו", "Apply calories and macros")}
        </button>
      </div>
    ) : null;
  return (
    <>
      {suggestion}
      {state === "loading" ? (
        <small role="status">
          {t("טוען פרופיל ושקילה…", "Loading profile and weight…")}
        </small>
      ) : state === "error" ? (
        <button type="button" onClick={() => reload(retry + 1)}>
          {t(
            "טעינת הפרופיל נכשלה · ניסיון נוסף",
            "Could not load profile · Retry",
          )}
        </button>
      ) : null}
      {cloud && state === "ready" && !date && !kg && (
        <small>
          {t(
            "אין שקילה ביומן. אפשר להזין משקל זמני במחשבון.",
            "No weigh-in yet. Enter a temporary weight below.",
          )}
        </small>
      )}
      {custom && (
        <small>
          {t(
            "בחרו מטרה אחרת להצעה אוטומטית.",
            "Choose a non-custom goal for a suggestion.",
          )}
        </small>
      )}
      <details>
        <summary>
          {cloud && t("פרופיל אישי · ", "Personal profile · ")}
          {t("איך לחשב את היעד שלי?", "Help me calculate my goal")}
        </summary>
        <p>
          {t(
            "קלוריות תחזוקה הן הכמות היומית הממוצעת ששומרת על משקל יציב לאורך זמן, כולל הפעילות הרגילה שלך. אפשר להעריך אותה כאן או להזין יעד ישירות למעלה.",
            "Maintenance calories are the average daily amount that keeps weight stable over time, including usual activity. Estimate it here or set a goal directly above.",
          )}
        </p>
        <div className="platform">
          <button
            type="button"
            aria-pressed={!known}
            onClick={() => toggle(false)}
          >
            {t("חישוב לפי הנתונים שלי", "Estimate for me")}
          </button>
          <button
            type="button"
            aria-pressed={known}
            onClick={() => toggle(true)}
          >
            {t("המספר ידוע לי", "I know my number")}
          </button>
        </div>
        {known ? (
          <label>
            {t("קלוריות תחזוקה יומיות ידועות", "Known daily maintenance kcal")}
            <input
              type="number"
              inputMode="numeric"
              step="any"
              value={manual}
              onChange={(e) => set(e.target.value)}
            />
          </label>
        ) : (
          <>
            <small>
              {t(
                "מגיל 19, לא בהריון או בהנקה. החישוב מקומי וכולל פעילות. אין צורך להוסיף שוב את קלוריות האימון.",
                "For ages 19+, excluding pregnancy and breastfeeding. Calculated locally. Exercise is already included.",
              )}
            </small>
            <fieldset
              className="profile-inputs"
              disabled={["loading", "saving", "error"].includes(state)}
            >
              <div className="budget-grid">
                <label>
                  {t("מין לחישוב", "Equation")}
                  <select
                    value={sex}
                    onChange={(e) => chooseSex(e.target.value)}
                  >
                    <option value="">—</option>
                    <option value="0">{t("גבר", "Male")}</option>
                    <option value="1">{t("אישה", "Female")}</option>
                  </select>
                </label>
                <label>
                  {t("גיל", "Age")}
                  <input
                    type="number"
                    step="any"
                    inputMode="numeric"
                    value={age}
                    onChange={(e) => setAge(e.target.value)}
                  />
                </label>
                <label>
                  {t("גובה בס״מ", "Height (cm)")}
                  <input
                    type="number"
                    step="any"
                    inputMode="decimal"
                    value={height}
                    onChange={(e) => setHeight(e.target.value)}
                  />
                </label>
                <label>
                  {t("משקל בק״ג", "Weight (kg)")}
                  <input
                    type="number"
                    step="any"
                    inputMode="decimal"
                    value={kg}
                    onChange={(e) => {
                      setKg(e.target.value);
                      stamp("");
                    }}
                  />
                </label>
              </div>
              <label>
                {t("רמת פעילות בשגרה", "Usual activity")}
                <select
                  value={level}
                  onChange={(e) => chooseLevel(e.target.value)}
                >
                  <option value="">—</option>
                  {t(
                    "מעט מאוד פעילות|פעילות קלה|פעילות בינונית|פעילות רבה מאוד",
                    "Inactive|Low active|Active|Very active",
                  )
                    .split("|")
                    .map((v, i) => (
                      <option key={v} value={i}>
                        {v}
                      </option>
                    ))}
                </select>
              </label>
            </fieldset>
            {date && (
              <small>
                {t("שקילה אחרונה", "Latest weigh-in")} · {date}
              </small>
            )}
            {cloud && (
              <>
                <small>
                  {t(
                    "גיל, גובה, מין ופעילות יישמרו בענן. שינוי המשקל כאן זמני בלבד.",
                    "Age, height, sex and activity sync to your account. Weight edits here are temporary.",
                  )}
                </small>
                <button
                  type="button"
                  className="edit-action"
                  disabled={
                    ["loading", "saving", "error"].includes(state) ||
                    signature === saved ||
                    !sex ||
                    !level ||
                    !maintenance(+sex, +level, +age, +height, 70)
                  }
                  onClick={save}
                >
                  {state === "saving"
                    ? "…"
                    : signature === saved
                      ? t("הפרופיל שמור בענן", "Profile saved")
                      : t("שמירת פרופיל בענן", "Save cloud profile")}
                </button>
                {state === "failed" && (
                  <small role="alert">
                    {t(
                      "שמירת הפרופיל נכשלה, נסו שוב",
                      "Profile save failed. Retry.",
                    )}
                  </small>
                )}
              </>
            )}
            {estimate ? (
              <p className="estimate" role="status">
                {t("אומדן לשמירה על המשקל", "Estimated maintenance")} ·{" "}
                <bdi>{estimate} kcal</bdi>
              </p>
            ) : sex && age && height && kg && level ? (
              <p role="alert">
                {t(
                  "בדקו את הנתונים. החישוב זמין מגיל 19.",
                  "Check inputs. Ages 19+ only.",
                )}
              </p>
            ) : null}
            <a
              className="source"
              href="https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/dietary-reference-intakes/tables/equations-estimate-energy-requirement.html"
              target="_blank"
              rel="noreferrer"
            >
              Health Canada · EER
            </a>
          </>
        )}
        {!!direction && (
          <p>
            {direction < 0
              ? t(
                  "גירעון הוא הפחתה מהתחזוקה. למשל, 10% פחות מ־2,400 הם 2,160 קלוריות ביום.",
                  "A deficit is a reduction. For example, 10% below 2,400 gives 2,160 kcal/day.",
                )
              : t(
                  "עודף הוא תוספת לתחזוקה. למשל, 5% מעל 2,400 הם 2,520 קלוריות ביום.",
                  "A surplus is an increase. For example, 5% above 2,400 gives 2,520 kcal/day.",
                )}
          </p>
        )}
        {!!direction && (
          <label>
            {direction < 0
              ? t("גירעון באחוזים", "Deficit %")
              : t("עודף באחוזים", "Surplus %")}
            <input
              type="number"
              step="any"
              inputMode="decimal"
              value={pct}
              onChange={(e) =>
                update({ ...adjustments, [mode]: e.target.value })
              }
            />
          </label>
        )}
        <small>
          {t(
            "חישוב לפי הבחירה שלך בלבד. אינו קובע אם היעד מתאים לך.",
            "Uses your inputs only. Does not assess suitability.",
          )}
        </small>
        {!custom && target !== undefined && (
          <button
            type="button"
            className="edit-action"
            onClick={() => apply(String(target))}
          >
            {t("שימוש ביעד", "Use goal")} · {target} kcal
          </button>
        )}
      </details>
    </>
  );
}
