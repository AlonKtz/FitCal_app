import type { Day } from "./store.ts";
import type { Profile } from "./cloud.ts";
import { offsetDay } from "./dayWindow.ts";
import { maintenance } from "./calculations.ts";
import { grams } from "./nutrition.ts";

export function weeksOf<T extends Pick<Day, "date" | "weight"> = Day>(
  days: T[],
) {
  const end = days[0].date;
  return [3, 2, 1, 0].map((i) => {
    const from = offsetDay(end, -7 * i - 6),
      to = offsetDay(end, -7 * i);
    const rows = days.filter((d) => d.date >= from && d.date <= to);
    const points = rows.filter((d) => d.weight !== undefined);
    const avg = points.length
      ? points.reduce((s, d) => s + d.weight!, 0) / points.length
      : undefined;
    return { from, to, points, avg, rows };
  });
}
// Product defaults for comparing weekly percentage changes, not clinical thresholds.
const bands = [
  [-0.75, -0.25],
  [-0.2, 0.2],
  [0.1, 0.25],
  [0.2, 0.5],
  [-0.2, 0.2],
];
export function feedback(
  weeks: ReturnType<typeof weeksOf<Day>>,
  day: Day,
  p?: Profile | null,
) {
  const band = bands[day.mode];
  if (!band || !day.goal) return "goal";
  const recent = weeks.slice(-3);
  if (recent.some((w) => w.points.length < 3)) return "samples";
  const [a, b, c] = recent.map((w) => w.avg!);
  const rates = [(100 * (b - a)) / a, (100 * (c - b)) / b];
  if (
    rates.some((v) => Math.abs(v) > 1) ||
    recent.some((w) => w.points.some((d) => d.weight! < 25 || d.weight! > 350))
  )
    return "review";
  const sign = rates.every((v) => v < band[0] - 1e-6)
    ? 1
    : rates.every((v) => v > band[1] + 1e-6)
      ? -1
      : 0;
  if (day.mode === 4) return "composition";
  if (
    recent.some((w) =>
      w.rows.some((d) => d.mode !== day.mode || d.goal !== day.goal),
    )
  )
    return "changed";
  if (!sign)
    return rates.every((v) => v >= band[0] - 1e-6 && v <= band[1] + 1e-6)
      ? "steady"
      : "mixed";

  for (const week of recent) {
    const logs = week.rows.filter((d) => d.date !== day.date && d.meals.length);
    if (logs.length < 4) return "logs";
    const intake =
      logs.reduce(
        (sum, d) => sum + d.meals.reduce((s, m) => s + m.kcal, 0),
        0,
      ) / logs.length;
    if (Math.abs(intake - day.goal) > day.goal * 0.1) return "intake";
  }
  if (!p) return "profile";
  const base = maintenance(p.sex, p.level, p.age, p.height, c);
  const kcal = Math.round(day.goal + sign * Math.min(100, day.goal * 0.04));
  if (
    !base ||
    c / (p.height / 100) ** 2 < 18.5 ||
    kcal < Math.max(1500, base * 0.8) ||
    kcal > base * 1.2
  )
    return "review";
  const energy = day.targets.reduce((s, v, i) => s + v * (i === 2 ? 9 : 4), 0);
  const targets =
    energy && day.targets.every((v) => v > 0)
      ? day.targets.map((v) => Math.round(((v * kcal) / energy) * 10) / 10)
      : grams(kcal, [1, 0, 0, 2][day.mode]);
  return { kcal, targets, sign };
}
export function bandFor(mode: number) {
  return bands[mode];
}
