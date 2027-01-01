import type { Day } from "./store.ts";
export function offsetDay(date: string, delta: number) {
  const time = new Date(date);
  time.setUTCDate(time.getUTCDate() + delta);
  return time.toISOString().slice(0, 10);
}
// One instance per signed-in App. Keep original objects for optimistic revisions.
export class DayWindow {
  private days = new Map<string, { day: Day; at: number }>();
  private requests = new Map<string, Promise<Day>>();
  private read: (date: string) => Promise<Day>;
  constructor(read: (date: string) => Promise<Day>) {
    this.read = read;
  }
  peek(date: string) {
    return this.days.get(date)?.day;
  }
  get(date: string) {
    const hit = this.days.get(date);
    if (hit && Date.now() - hit.at < 30000) return Promise.resolve(hit.day);
    const pending = this.requests.get(date);
    if (pending) return pending;
    const request = this.read(date)
      .then((day) => {
        if (this.requests.get(date) === request)
          this.days.set(date, { day, at: Date.now() });
        return day;
      })
      .finally(() => {
        if (this.requests.get(date) === request) this.requests.delete(date);
      });
    this.requests.set(date, request);
    return request;
  }
  warm(date: string, today: string) {
    const neighbors = [-1, 1]
      .map((n) => offsetDay(date, n))
      .filter((d) => d <= today);
    for (const d of [...this.days.keys(), ...this.requests.keys()]) {
      if (d !== date && !neighbors.includes(d)) {
        this.days.delete(d);
        this.requests.delete(d);
      }
    }
    for (const d of neighbors) void this.get(d).catch(() => {});
  }
  saved(day: Day) {
    const previous = this.peek(day.date);
    this.requests.delete(day.date);
    this.days.set(day.date, { day, at: Date.now() });
    if (
      previous &&
      previous.goal === day.goal &&
      previous.mode === day.mode &&
      previous.targets.every((v, i) => v === day.targets[i])
    )
      return;
    // A later empty day can inherit goals from the edited day.
    const next = offsetDay(day.date, 1);
    this.requests.delete(next);
    this.days.delete(next);
  }
}
