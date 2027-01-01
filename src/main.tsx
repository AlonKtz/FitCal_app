import { DayWindow, offsetDay } from "./dayWindow.ts";
import { record } from "./monitor.ts";
import { Health } from "./Health.tsx";
import { ActivityFields } from "./Calculators.tsx";
import { WeightCard } from "./WeightCard.tsx";
import { History } from "./History.tsx";
import { groupMeals, mealTitle, precision } from "./meals.ts";
import { DeleteAccount } from "./DeleteAccount.tsx";
import { ArchivePanel } from "./ArchivePanel.tsx";
import { LabelFields } from "./LabelFields.tsx";
import { barcode, encodeLabel } from "./labels.ts";
import { foodKey, validNutrition } from "./nutrition.ts";
import { MealEditor } from "./MealEditor.tsx";
import { Goals, IsraeliFoods } from "./NutritionFields.tsx";
import { MealChat } from "./MealChat.tsx";
import React, { useMemo, useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Flame,
  Footprints,
  Menu,
  ChartLine,
  Smartphone,
  House,
  BookOpen,
  Settings,
  X,
  Plus,
  Utensils,
  Trash2,
  Activity,
} from "lucide-react";
import "@fontsource/heebo/hebrew-500.css";
import "@fontsource/heebo/hebrew-800.css";
import "@fontsource/barlow-condensed/latin-800-italic.css";
import "./style.css";
import { add, empty, total, type Day } from "./store.ts";

const today = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Jerusalem" }).format(
    new Date(),
  );
const fmt = (n: number) => Math.round(n).toLocaleString("en-US");
const demo = location.search === "?demo";
const sample = {
  ...empty(today()),
  goal: 2800,
  mode: 2,
  weight: 78.5,
  steps: 8500,
  active: 320,
  targets: [190, 300, 95],
  meals: [
    { id: "1", name: "Demo", grams: 0, kcal: 2100, p: 150, c: 240, f: 60 },
  ],
};
function Dial({ ratio }: { ratio: number }) {
  return (
    <svg viewBox="0 0 360 215" aria-hidden="true">
      {Array.from({ length: 67 }, (_, i) => (
        <path
          key={i}
          transform={"rotate(" + (-100 + (i * 200) / 66) + " 180 181)"}
          d="M180 10v24"
          strokeWidth="5.6"
          stroke={i < Math.round(ratio * 67) ? "var(--green)" : "#343537"}
          className={i < Math.round(ratio * 67) ? "lit" : undefined}
          style={{
            transitionDelay: i * 5 + "ms",
            animationDelay: i * 12 + "ms," + (1100 + i * 20) + "ms",
          }}
        />
      ))}
    </svg>
  );
}
function Credit({ en }: { en: boolean }) {
  return (
    <small className="credit" dir={en ? "ltr" : "rtl"}>
      {en ? "Built by Katz Ventures" : "נבנה על ידי כץ יזמות"} ·{" "}
      <bdi dir="ltr">© 2026</bdi>
    </small>
  );
}
function App() {
  const [en, setEn] = useState(localStorage.lang === "en");
  const t = (he: string, eng: string) => (en ? eng : he);
  const [date, setDate] = useState(today),
    [day, setDay] = useState<Day>(),
    [panel, open] = useState(""),
    [busy, setBusy] = useState(false),
    [error, fail] = useState(""),
    [count, more] = useState(10);
  const [cache] = useState(
    () =>
      new DayWindow((date) =>
        demo
          ? Promise.resolve({ ...sample, date })
          : cloudMode
            ? import("./cloud.ts").then((c) => c.loadDay(date))
            : import("./localStore.ts").then((c) => c.read(date)),
      ),
  );
  useEffect(() => {
    const error = () => record("runtime");
    window.addEventListener("error", error);
    window.addEventListener("unhandledrejection", error);
    return () => {
      window.removeEventListener("error", error);
      window.removeEventListener("unhandledrejection", error);
    };
  }, []);
  const [editing, setEditing] = useState("");
  const [ios, setIos] = useState(true);
  const [composer, setComposer] = useState<HTMLDivElement | null>(null);
  const ai = cloudMode && import.meta.env.VITE_GEMINI_ENABLED === "true";
  const dialog = useRef<HTMLDialogElement>(null),
    lock = useRef(false),
    token = useRef("");
  const modes = t(
    "ירידה במשקל|שמירה על המשקל|עלייה מבוקרת במסה|עלייה במסה|שיפור הרכב הגוף|התאמה אישית",
    "Cut|Maintain|Lean bulk|Bulk|Recomposition|Custom",
  ).split("|");
  const macros = t("חלבון|פחמימות|שומן", "Protein|Carbs|Fat").split("|");
  const titles: Record<string, string> = {
    history: t("מעקב וארוחות קודמות", "Trends & past meals"),
    menu: t("תפריט", "Menu"),
    install: t("הוספה למסך הבית", "Add to Home Screen"),
    chat: t("זיהוי ארוחה", "Meal analysis"),
    meal: t("הוספת מזון", "Add food"),
    goal: t("מטרות יומיות", "Daily goals"),
    activity: t("פעילות", "Activity"),
    journal: t("יומן", "Journal"),
    settings: t("הגדרות", "Settings"),
  };
  useEffect(() => {
    document.documentElement.dir = en ? "ltr" : "rtl";
    document.documentElement.lang = en ? "en" : "he";
    localStorage.lang = en ? "en" : "he";
  }, [en]);
  useEffect(() => {
    if (panel) {
      if (dialog.current) dialog.current.scrollTop = 0;
      token.current = crypto.randomUUID();
      dialog.current?.showModal();
    } else dialog.current?.close();
    fail("");
    more(10);
    setEditing("");
  }, [panel]);
  function report(e: unknown) {
    const code = e instanceof Error ? e.message : "unknown";
    console.error("FitCal", e instanceof Error ? e.name : "error");
    fail(
      code === "barcode"
        ? t("הברקוד אינו תקין", "Invalid barcode")
        : code === "nutrition"
          ? t(
              "בדקו משקל חיובי וערכים ל־100 גרם או למנה לפי הבחירה.",
              "Check weight and per-100g or serving values.",
            )
          : code === "conflict"
            ? t(
                "היום השתנה במכשיר אחר. רעננו לפני עריכה",
                "Day changed elsewhere. Reload before editing",
              )
            : code === "limit"
              ? t(
                  "יותר מדי פעולות. נסו שוב בעוד דקה",
                  "Too many changes. Retry in one minute",
                )
              : t(
                  "הפעולה נכשלה. בדקו את הנתונים והאחסון ונסו שוב",
                  "Operation failed. Check data and storage and retry",
                ),
    );
  }
  useEffect(() => {
    let live = true;
    const visible = cache.peek(date);
    const timer = setTimeout(() => {
      if (live && !visible) fail(t("הטעינה מתעכבת", "Loading timed out"));
    }, 8000);
    const request = cache.get(date);
    cache.warm(date, today());
    request
      .then((d) => {
        if (live && !lock.current && cache.peek(date) === d) {
          setDay(d);
          fail("");
        }
      })
      .catch((e) => {
        if (live) {
          record("load");
          if (!visible) report(e);
        }
      })
      .finally(() => clearTimeout(timer));
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [date]);
  async function save(change: (d: Day) => void, close = true) {
    if (lock.current || !day) return false;
    lock.current = true;
    setBusy(true);
    try {
      let saved: Day;
      if (demo) {
        saved = structuredClone(day);
        change(saved);
      } else if (cloudMode)
        saved = await (await import("./cloud.ts")).writeDay(day, change);
      else saved = await (await import("./localStore.ts")).update(date, change);
      cache.saved(saved);
      cache.warm(date, today());
      setDay(saved);
      if (close) open("");
      return true;
    } catch (e) {
      const message = e instanceof Error ? e.message : "";
      if (!["nutrition", "barcode"].includes(message))
        record(
          message === "conflict"
            ? "conflict"
            : message === "limit"
              ? "quota"
              : "save",
        );
      report(e);
      return false;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  const groups = useMemo(() => (day ? groupMeals(day.meals) : []), [day]);
  if (!day)
    return (
      <main role="status">
        {error || t("טוען…", "Loading…")}
        {error && (
          <button onClick={() => location.reload()}>
            {t("ניסיון חוזר", "Retry")}
          </button>
        )}
      </main>
    );
  const d = day,
    eaten = total(d, "kcal"),
    left = d.goal ? d.goal - Math.round(eaten) : eaten;

  const breakdown = (m: { p: number; c: number; f: number }) => (
    <small className="breakdown">
      {(["p", "c", "f"] as const).map((k, i) => (
        <span key={k}>
          {macros[i]} <bdi>{precision(m[k])} g</bdi>
        </span>
      ))}
    </small>
  );
  const field = (name: string, label: string, value?: number) => (
    <label key={name}>
      {label}
      <input
        type="number"
        inputMode="decimal"
        name={name}
        min="0"
        max="1000000"
        step="any"
        defaultValue={value}
        required
      />
    </label>
  );
  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget),
      n = (k: string) => Number(data.get(k));
    const id = token.current;
    save((row) => {
      if (panel === "meal") {
        if (data.get("lookup"))
          row.foodChoice = {
            lookup: String(data.get("lookup")),
            product: String(data.get("product")),
          };
        const grams = n("grams"),
          scale = data.get("basis") === "100" ? grams / 100 : 1;
        const base = data.get("basis") === "100" ? 1 : grams / 100;
        if (
          !base ||
          grams > 10000 ||
          !validNutrition({
            kcal: n("kcal") / base,
            p: n("p") / base,
            c: n("c") / base,
            f: n("f") / base,
          })
        )
          throw Error("nutrition");
        const alias = foodKey(String(data.get("alias") || "")),
          code = String(data.get("barcode") || "");
        if (code && !barcode(code)) throw Error("barcode");
        if (alias || code) {
          const product = encodeLabel(
            String(data.get("name")),
            ["kcal", "p", "c", "f"].map((k) => n(k) / base),
          );
          row.foodChoices = [...new Set([alias, code].filter(Boolean))].map(
            (lookup) => ({ lookup, product }),
          );
          delete row.foodChoice;
        }
        add(row, {
          id,
          source: data.get("product") && !alias && !code ? "catalog" : "label",
          lookup:
            alias || code || String(data.get("lookup") || "") || undefined,
          name: String(data.get("name")).trim(),
          grams,
          kcal: n("kcal") * scale,
          p: n("p") * scale,
          c: n("c") * scale,
          f: n("f") * scale,
        });
      }
      if (panel === "goal")
        Object.assign(row, {
          goal: n("goal"),
          mode: n("mode"),
          targets: ["p", "c", "f"].map(n),
        });
      if (panel === "activity")
        Object.assign(row, { steps: n("steps"), active: n("active") });
    });
  }
  function go(next: string) {
    if (next === date || lock.current || next > today()) return;
    fail("");
    setDay(cache.peek(next));
    setDate(next);
  }
  function shift(offset: number) {
    go(offsetDay(date, offset));
  }
  const tabs = [
    ["", t("בית", "Home"), House],
    ["journal", titles.journal, BookOpen],
    ["activity", titles.activity, Activity],
    ["history", titles.history, ChartLine],
    ["install", titles.install, Smartphone],
    ["settings", titles.settings, Settings],
  ] as const;
  return (
    <main className="dashboard">
      <header dir="ltr">
        <strong>
          Fit<span>Cal</span>
        </strong>
        <button className="pill" onClick={() => open("goal")}>
          {d.goal ? modes[d.mode] : t("הגדרת יעד", "Set goal")}{" "}
          <ChevronDown size={16} />
        </button>
        <button
          aria-label={titles.menu}
          className="hamburger"
          onClick={() => open("menu")}
        >
          <Menu />
        </button>
      </header>
      {demo && (
        <a href="./">
          {t("תצוגת דוגמה · חזרה ליומן שלי", "Demo · Return to my log")}
        </a>
      )}
      <section className="date" dir="ltr">
        <button
          aria-label={t("יום קודם", "Previous day")}
          onClick={() => shift(-1)}
        >
          <ChevronLeft />
        </button>
        <button onClick={() => go(today())}>
          {date === today() ? t("היום", "Today") : date}
        </button>
        <button
          disabled={date >= today()}
          aria-label={t("יום הבא", "Next day")}
          onClick={() => shift(1)}
        >
          <ChevronRight />
        </button>
      </section>
      <section className="dial" aria-live="polite">
        <Dial key={date} ratio={d.goal ? eaten / d.goal : 0} />
        <div>
          <b style={{ fontSize: Math.abs(left) > 9999 ? "15cqw" : undefined }}>
            {fmt(Math.abs(left))}
          </b>
          {!d.goal
            ? t("קלוריות שנאכלו", "Calories eaten")
            : left < 0
              ? t("קלוריות מעל היעד", "kcal over goal")
              : t("קלוריות נותרו", "kcal left")}
        </div>
      </section>
      <section className="pair">
        <div>
          {t("נאכלו", "Eaten")}
          <b>{fmt(eaten)}</b>
        </div>
        <button onClick={() => open("goal")}>
          {t("יעד", "Goal")}
          <b>{d.goal ? fmt(d.goal) : "＋"}</b>
        </button>
      </section>
      <section className="macros">
        {(["p", "c", "f"] as const).map((k, i) => {
          const v = total(d, k),
            target = d.targets[i];
          return (
            <div key={k}>
              <span>{macros[i]}</span>
              <span
                className="track"
                role="progressbar"
                aria-label={macros[i]}
                aria-valuemin={0}
                aria-valuenow={target ? Math.min(target, v) : 0}
                aria-valuemax={target || 1}
              >
                <span
                  className="filled"
                  key={date}
                  style={{
                    width:
                      (target ? Math.min(100, (100 * v) / target) : 0) + "%",
                  }}
                />
              </span>
              <span dir="ltr">
                {precision(v)} / {target || "–"} g
              </span>
            </div>
          );
        })}
      </section>
      <button className="pair activity" onClick={() => open("activity")}>
        <div>
          <Footprints />
          <span>
            <b>{fmt(d.steps)}</b>
            {t("צעדים", "Steps")}
          </span>
        </div>
        <div>
          <Flame />
          <span>
            <b>{fmt(d.active)}</b>
            {t("קלוריות פעילות", "Active kcal")}
          </span>
        </div>
      </button>
      <WeightCard
        key={d.date}
        day={d}
        t={t}
        cloud={cloudMode}
        demo={demo}
        open={() => open("history")}
      />
      <section className="recent">
        {!d.meals.length ? (
          <div>
            {t("עוד לא נרשמו ארוחות", "No meals yet")} ·{" "}
            <a href="?demo">{t("צפייה בדוגמה", "View demo")}</a>
          </div>
        ) : (
          <button onClick={() => open("journal")}>
            <Utensils size={19} />
            <span>
              <small className="latest">{t("ארוחה אחרונה", "Last meal")}</small>
              {mealTitle(groups[0].items, en)}
            </span>
            <bdi>{fmt(groups[0].kcal)} kcal</bdi>
          </button>
        )}
      </section>
      <footer>
        {ai ? (
          <div ref={setComposer} />
        ) : (
          <button className="entry" onClick={() => open("meal")}>
            <Plus />
            {t("הוסף ארוחה", "Add meal")}
            <Utensils size={19} />
          </button>
        )}

        <Credit en={en} />
      </footer>
      <dialog
        className={panel}
        ref={dialog}
        onCancel={(e) => (busy ? e.preventDefault() : open(""))}
      >
        <header>
          <h2>{titles[panel]}</h2>
          <button
            disabled={busy}
            onClick={() => open("")}
            aria-label={t("סגירה", "Close")}
          >
            <X />
          </button>
        </header>
        {error && <p role="alert">{error}</p>}
        {ai && composer && (
          <MealChat
            key={date}
            host={composer}
            active={panel === "chat"}
            open={open}
            en={en}
            busy={busy}
            save={save}
          />
        )}
        {panel === "menu" ? (
          <nav>
            {tabs.map(([key, label, Icon]) => (
              <button key={key} onClick={() => open(key)}>
                <Icon size={21} />
                {label}
              </button>
            ))}
          </nav>
        ) : panel === "history" ? (
          <History
            demo={demo}
            today={today()}
            modeName={modes[d.mode]}
            t={t}
            day={d}
            en={en}
            busy={busy}
            cloud={cloudMode}
            save={save}
          />
        ) : panel === "install" ? (
          <>
            <div className="platform">
              {["Apple", "Android"].map((label, i) => (
                <button
                  key={label}
                  aria-pressed={ios === (i === 0)}
                  onClick={() => setIos(i === 0)}
                >
                  {label}
                </button>
              ))}
            </div>
            <ol>
              {(ios
                ? [
                    t("פתחו את FitCal ב־Safari.", "Open FitCal in Safari."),
                    t(
                      "לחצו על שיתוף, דרך כפתור עוד אם צריך.",
                      "Tap Share, under More if needed.",
                    ),
                    t(
                      "בחרו הוספה למסך הבית, הפעילו פתיחה כיישום אינטרנט ולחצו הוספה.",
                      "Choose Add to Home Screen, enable Open as Web App and tap Add.",
                    ),
                  ]
                : [
                    t("פתחו את FitCal ב־Chrome.", "Open FitCal in Chrome."),
                    t(
                      "פתחו את תפריט ⋮ ובחרו הוספה למסך הבית.",
                      "Tap ⋮ and choose Add to Home screen.",
                    ),
                    t(
                      "בחרו התקנה או יצירת קיצור דרך ואשרו.",
                      "Choose Install or Create shortcut and confirm.",
                    ),
                  ]
              ).map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ol>
          </>
        ) : panel === "chat" ? null : panel === "settings" ? (
          <>
            <button className="primary" onClick={() => setEn(!en)}>
              {en ? "עברית" : "English"}
            </button>
            {cloudMode ? (
              <>
                <button type="button" onClick={() => open("goal")}>
                  {t("פרופיל אישי ומטרות", "Personal profile and goals")}
                </button>
                <Health en={en} />
                <ArchivePanel t={t} busy={busy} setBusy={setBusy} />
                <Privacy t={t} />
                <Logout disabled={busy} />
                <DeleteAccount t={t} busy={busy} wait={setBusy} />
              </>
            ) : (
              <>
                <p>
                  {t(
                    "הנתונים נשמרים בדפדפן בלבד. הכניסה לענן פותחת יומן נפרד.",
                    "Data stays in this browser. Cloud opens a separate journal.",
                  )}
                </p>
                {!demo && (
                  <a href="?cloud">{t("כניסה ליומן בענן", "Cloud sign-in")}</a>
                )}
              </>
            )}
            {!demo && !cloudMode && (
              <>
                <button
                  onClick={async () => {
                    try {
                      const a = document.createElement("a");
                      a.href = URL.createObjectURL(
                        new Blob([
                          await (await import("./localStore.ts")).backup(),
                        ]),
                      );
                      a.download = "fitcal.json";
                      a.click();
                      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
                    } catch (e) {
                      report(e);
                    }
                  }}
                >
                  {t("הורדת גיבוי", "Download backup")}
                </button>
                <label>
                  {t("שחזור גיבוי", "Restore backup")} (2 MB)
                  <input
                    type="file"
                    accept=".json"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      try {
                        if (file.size > 2000000) throw Error("size");
                        await (
                          await import("./localStore.ts")
                        ).restore(await file.text());
                        location.reload();
                      } catch (e) {
                        report(e);
                      }
                    }}
                  />
                </label>
              </>
            )}
          </>
        ) : panel === "journal" ? (
          <>
            {!d.meals.length && t("אין ארוחות ביום זה", "No meals this day")}
            <p>
              {date} · <bdi>{fmt(eaten)} kcal</bdi>
            </p>
            {groups.slice(0, count).map((group) =>
              editing === group.id ? (
                <MealEditor
                  key={group.id}
                  group={group}
                  busy={busy}
                  t={t}
                  save={save}
                  done={() => setEditing("")}
                />
              ) : (
                <article key={group.id}>
                  <h3>
                    {mealTitle(group.items, en)}{" "}
                    <bdi>{fmt(group.kcal)} kcal</bdi>
                  </h3>
                  {breakdown(group)}
                  <button
                    className="edit-action"
                    disabled={busy || !!editing}
                    onClick={() => setEditing(group.id)}
                  >
                    {t("עריכת ארוחה", "Edit meal")}
                  </button>
                  {group.items.map((m) => (
                    <div className="row" key={m.id}>
                      <div>
                        {m.name} ·{" "}
                        <bdi>
                          {m.grams ? m.grams + "g · " : ""}
                          {precision(m.kcal)} kcal
                        </bdi>
                        {m.source && (
                          <small className="origin">
                            {m.source === "catalog"
                              ? t("מאגר ישראלי", "Israeli catalog")
                              : m.source === "estimate"
                                ? t("הערכת Gemini", "Gemini estimate")
                                : t("הזנה ידנית", "Manual")}
                          </small>
                        )}
                        {breakdown(m)}
                      </div>
                      <button
                        disabled={busy || !!editing}
                        aria-label={t("מחיקה", "Delete") + " " + m.name}
                        onClick={() =>
                          confirm(t("למחוק את הרשומה?", "Delete entry?")) &&
                          save((row) => {
                            row.meals = row.meals.filter((v) => v.id !== m.id);
                          }, false)
                        }
                      >
                        <Trash2 />
                      </button>
                    </div>
                  ))}
                </article>
              ),
            )}
            {count < groups.length && (
              <button onClick={() => more(count + 10)}>
                {t("עוד", "More")}
              </button>
            )}
          </>
        ) : (
          <form key={panel} onSubmit={submit}>
            {panel === "meal" && (
              <>
                <IsraeliFoods cloud={cloudMode && !demo} t={t} />
                {field("grams", t("משקל בגרמים", "Grams"))}
                <label>
                  {t("ערכים תזונתיים", "Nutrition")}
                  <select name="basis">
                    <option value="100">{t("ל־100 גרם", "Per 100 g")}</option>
                    <option value="portion">
                      {t("למנה כולה", "Whole portion")}
                    </option>
                  </select>
                </label>
                {field("kcal", t("קלוריות", "Calories"))}
              </>
            )}
            {panel === "goal" ? (
              <Goals
                cloud={cloudMode && !demo}
                today={today()}
                day={d}
                t={t}
                ai={ai}
                names={macros}
                modes={modes}
              />
            ) : panel === "activity" ? (
              <>
                {field("steps", t("סך צעדים", "Total steps"), d.steps)}
                <ActivityFields t={t} weight={d.weight} active={d.active} />
              </>
            ) : (
              ["p", "c", "f"].map((k, i) => field(k, macros[i] + " (g)", 0))
            )}
            {panel === "meal" && cloudMode && <LabelFields t={t} />}
            <button disabled={busy} className="primary">
              {busy ? "…" : t("שמירה", "Save")}
            </button>
          </form>
        )}
      </dialog>
    </main>
  );
}
const cloudMode =
  !demo && (location.hostname !== "127.0.0.1" || location.search === "?cloud");
const cloudURL = location.origin + location.pathname + "?cloud";
function Gate() {
  const [state, set] = useState("loading");
  const en = localStorage.lang === "en";
  const t = (he: string, english: string) => (en ? english : he);
  useEffect(() => {
    document.documentElement.dir = en ? "ltr" : "rtl";
    document.documentElement.lang = en ? "en" : "he";
    let live = true;
    let cleanup: (() => void) | undefined;
    let signedOut = false;
    import("./cloud.ts")
      .then(async ({ client, owner }) => {
        if (!live) return;
        let account: string | undefined;
        const listener = client.auth.onAuthStateChange((event, session) => {
          if (
            event === "SIGNED_IN" &&
            account &&
            session?.user.id !== account
          ) {
            set("loading");
            sessionStorage.removeItem("mealConsent");
            location.reload();
            return;
          }
          if (event === "SIGNED_IN")
            sessionStorage.removeItem("fitcal.deleted");
          if (event === "SIGNED_OUT") {
            signedOut = true;
            sessionStorage.removeItem("mealConsent");
            set("login");
          }
        });
        cleanup = () => listener?.data.subscription.unsubscribe();
        const { data, error } = await client.auth.getSession();
        if (!live || signedOut) return;
        if (error) throw error;
        account = data.session?.user?.id;
        const next = data.session
          ? (await owner())
            ? "ready"
            : "denied"
          : "login";
        if (live && !signedOut) set(next);
      })
      .catch(() => {
        if (live && !signedOut) set("error");
      });
    return () => {
      cleanup?.();
      live = false;
    };
  }, []);
  if (state === "ready") return <App />;
  return (
    <main className="gate">
      <h1>
        Fit<span>Cal</span>
      </h1>
      {state === "login" &&
        sessionStorage.getItem("fitcal.deleted") === "yes" && (
          <p role="status">
            {t("חשבון FitCal נמחק", "FitCal account deleted")}
          </p>
        )}
      {state === "loading" ? (
        <p role="status">{t("בודק גישה…", "Checking access…")}</p>
      ) : (
        <>
          {state === "denied" ? (
            <>
              <p>{t("החשבון אינו מורשה ליומן", "Account not authorized")}</p>
              <Logout />
            </>
          ) : (
            <>
              {state === "error" && (
                <p role="alert">
                  {t(
                    "הכניסה נכשלה. יש לבדוק חיבור והגדרות Google בפרויקט",
                    "Check connection and Google provider settings",
                  )}
                </p>
              )}
              <button
                className="primary"
                onClick={async () => {
                  set("loading");
                  try {
                    const { client } = await import("./cloud.ts");
                    const { error } = await client.auth.signInWithOAuth({
                      provider: "google",
                      options: { redirectTo: cloudURL },
                    });
                    if (error) throw error;
                  } catch {
                    set("error");
                  }
                }}
              >
                {t("כניסה עם Google", "Sign in with Google")}
              </button>
            </>
          )}
          <p>
            {t(
              "כניסה והרשמה באמצעות חשבון Gmail מאומת",
              "Sign in or register with a verified Gmail account",
            )}
          </p>
        </>
      )}
      <Privacy t={t} />
      <Credit en={en} />
    </main>
  );
}
function Privacy({ t }: { t: (a: string, b: string) => string }) {
  return (
    <details className="privacy">
      <summary>{t("איך הנתונים נשמרים", "How your data is used")}</summary>
      <p>
        {t(
          "Google משמשת להתחברות. הפרופיל האישי, היומן, היעדים, הפעילות והעדפות המזון נשמרים ב־Supabase לפי החשבון שלך. השפה נשמרת בדפדפן.",
          "Google handles sign-in. Supabase stores your personal profile, journal, goals, activity and food preferences for your account. Language is saved in your browser.",
        )}
      </p>
      <p>
        {t(
          "חיפוש מזון במאגר מתבצע במכשיר. כשנדרשת הערכה ולאחר אישור בלשונית, תיאור או תמונה נשלחים ל־Gemini דרך השרת. במסלול החינמי התוכן עשוי לשמש לבדיקה ולאימון. אין לשלוח מידע מזהה או רגיש.",
          "Catalog search runs locally. After consent in this tab, descriptions or photos for estimates go to Gemini via the server. Free-tier inputs may be reviewed or used for training. Omit identifying or sensitive data.",
        )}
      </p>
      <p>
        {t(
          "אפשר להוריד את היומן בהגדרות ולמחוק מרכיבים ביומן. התנתקות אינה מוחקת חשבון.",
          "Download your journal in settings and delete ingredients in the journal. Signing out does not delete your account.",
        )}
      </p>
    </details>
  );
}
function Logout({ disabled = false }: { disabled?: boolean }) {
  return (
    <button
      disabled={disabled}
      onClick={async () => {
        const { client } = await import("./cloud.ts");
        const { error } = await client.auth.signOut({ scope: "local" });
        if (error)
          alert(
            localStorage.lang === "en" ? "Sign out failed" : "ההתנתקות נכשלה",
          );
        else location.replace("./");
      }}
    >
      {localStorage.lang === "en" ? "Sign out" : "התנתקות"}
    </button>
  );
}
createRoot(document.getElementById("root")!).render(
  cloudMode ? <Gate /> : <App />,
);
