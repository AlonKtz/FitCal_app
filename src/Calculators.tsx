import { useState } from "react";
import { activityEnergy, targetFromMaintenance, mets } from "./calculations.ts";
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
  t,
  mode,
  apply,
}: {
  t: T;
  mode: number;
  apply: (v: string) => void;
}) {
  const [base, set] = useState(""),
    [pct, change] = useState("");
  const direction = mode === 0 ? -1 : mode === 1 ? 0 : 1;
  const target =
    pct || !direction
      ? targetFromMaintenance(Number(base), Number(pct), direction)
      : undefined;
  if (mode > 3) return null;
  return (
    <details>
      <summary>
        {t("חישוב לפי קלוריות תחזוקה", "Calculate from maintenance")}
      </summary>
      <label>
        {t("קלוריות תחזוקה יומיות ידועות", "Known daily maintenance kcal")}
        <input
          type="number"
          inputMode="numeric"
          step="any"
          value={base}
          onChange={(e) => set(e.target.value)}
        />
      </label>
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
