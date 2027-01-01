import { useEffect, useState } from "react";
import { ChartLine } from "lucide-react";
import { type Day } from "./store.ts";
import { weeksOf } from "./progress.ts";
import { offsetDay } from "./dayWindow.ts";

type Reading = Pick<Day, "date" | "weight">;
export function demoWeights(date: string): Day[] {
  return Array.from({ length: 27 }, (_, i) => ({
    date: offsetDay(date, -1 - i),
    weight: Math.round((78.4 - i * 0.04 + 0.25 * Math.sin(i * 2)) * 100) / 100,
    goal: 2800,
    mode: 2,
    targets: [190, 300, 95],
    steps: 0,
    active: 0,
    meals: [],
  }));
}
export function WeightCard({
  day,
  cloud,
  demo,
  t,
  open,
}: {
  day: Day;
  cloud: boolean;
  demo: boolean;
  t: (he: string, en: string) => string;
  open: () => void;
}) {
  const [rows, set] = useState<Reading[] | null>();
  const date = day.date;
  useEffect(() => {
    let live = true;
    const request = demo
      ? Promise.resolve(demoWeights(date))
      : cloud
        ? import("./cloud.ts").then((c) => c.previousWeights(date))
        : import("./localStore.ts").then(({ days }) =>
            days
              .where("date")
              .below(date)
              .reverse()
              .filter((d) => d.weight !== undefined)
              .limit(13)
              .toArray(),
          );
    request
      .then((data) => {
        if (live) set(data);
      })
      .catch(() => {
        if (live) set(null);
      });
    return () => {
      live = false;
    };
  }, [date, cloud, demo]);
  const latest = day.weight !== undefined ? day : rows?.[0];
  const [, , prior, week] = weeksOf<Reading>([day, ...(rows ?? [])]);
  const diff =
    week.avg !== undefined && prior.avg !== undefined
      ? week.avg - prior.avg
      : undefined;
  const missing = rows === undefined ? "…" : "—";
  return (
    <button
      type="button"
      className="weight-card"
      aria-haspopup="dialog"
      onClick={open}
    >
      <ChartLine size={19} aria-hidden="true" />
      {!latest ? (
        <span>
          {rows === undefined
            ? t("טוען משקל…", "Loading weight…")
            : rows === null
              ? t("לפתיחת מעקב המשקל", "Open weight history")
              : t("הוספת שקילה ראשונה", "Log first weight")}
        </span>
      ) : (
        <>
          <span title={latest.date}>
            {t("משקל אחרון", "Last weight")}
            <bdi>{latest.weight} kg</bdi>
          </span>
          <span>
            {t("ממוצע שבועי", "7-day avg")}
            <bdi>
              {rows && week.avg !== undefined
                ? week.avg.toFixed(2) + " kg"
                : missing}
            </bdi>
          </span>
          <span>
            {t("מול שבוע קודם", "vs last week")}
            <bdi>
              {diff !== undefined
                ? (diff >= 0.005 ? "+" : diff <= -0.005 ? "−" : "") +
                  Math.abs(diff).toFixed(2) +
                  " kg"
                : missing}
            </bdi>
          </span>
        </>
      )}
    </button>
  );
}
