import { useState } from "react";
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
            onChange={(e) => setKg(e.target.value)}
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
  t,
  mode,
  apply,
}: {
  t: T;
  mode: number;
  weight?: number;
  apply: (v: string) => void;
}) {
  const [known, toggle] = useState(false),
    [sex, chooseSex] = useState(""),
    [level, chooseLevel] = useState(""),
    [age, setAge] = useState(""),
    [height, setHeight] = useState(""),
    [kg, setKg] = useState(String(weight ?? ""));
  const estimate = maintenance(
    sex ? Number(sex) : -1,
    level ? Number(level) : -1,
    +age,
    +height,
    +kg,
  );
  const [manual, set] = useState(""),
    [pct, change] = useState("");
  const base = known ? manual : String(estimate ?? "");
  const direction = mode === 0 ? -1 : mode === 1 ? 0 : 1;
  const target =
    pct || !direction
      ? targetFromMaintenance(Number(base), Number(pct), direction)
      : undefined;
  if (mode > 3) return null;
  return (
    <details>
      <summary>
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
        <button type="button" aria-pressed={known} onClick={() => toggle(true)}>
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
          <div className="budget-grid">
            <label>
              {t("מין לחישוב", "Equation")}
              <select value={sex} onChange={(e) => chooseSex(e.target.value)}>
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
                onChange={(e) => setKg(e.target.value)}
              />
            </label>
          </div>
          <label>
            {t("רמת פעילות בשגרה", "Usual activity")}
            <select value={level} onChange={(e) => chooseLevel(e.target.value)}>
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
            onChange={(e) => change(e.target.value)}
          />
        </label>
      )}
      <small>
        {t(
          "חישוב לפי הבחירה שלך בלבד. אינו קובע אם היעד מתאים לך.",
          "Uses your inputs only. Does not assess suitability.",
        )}
      </small>
      {target !== undefined && (
        <button
          type="button"
          className="edit-action"
          onClick={() => apply(String(target))}
        >
          {t("שימוש ביעד", "Use goal")} · {target} kcal
        </button>
      )}
    </details>
  );
}
