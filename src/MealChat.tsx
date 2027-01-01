import { detectCode, decodeLabel, labelPrefix, encodeLabel } from "./labels.ts";
import { record } from "./monitor.ts";
import { createPortal } from "react-dom";
import { useState, useRef, useEffect } from "react";
import { Plus, Camera, Send, X } from "lucide-react";
import { type Meal, add, type Day } from "./store.ts";
import {
  validNutrition,
  unusualEnergy,
  loadCatalog,
  matchFood,
  foodKey,
  weighedMeal,
  type Food,
} from "./nutrition.ts";
type Item = Omit<Meal, "id">;
type Slot = {
  query: string;
  weight: number;
  options: Food[];
  lookup: string;
  usual: boolean;
  personal?: boolean;
  choice?: Day["foodChoice"];
  item?: Item;
};
function portion([name, kcal, p, c, f]: Food, grams: number): Item {
  return { name: name.slice(0, 100), grams, kcal, p, c, f };
}
async function jpeg(file: File) {
  if (file.size > 10000000 || !file.type.startsWith("image/")) throw Error();
  const img = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 1200 / Math.max(img.width, img.height));
    const canvas = document.createElement("canvas");
    canvas.width = img.width * scale;
    canvas.height = img.height * scale;
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    const data = canvas.toDataURL("image/jpeg", 0.76).split(",")[1];
    if (data.length > 1400000) throw Error();
    return data;
  } finally {
    img.close();
  }
}
export function MealChat({
  host,
  active,
  open,
  en,
  save,
  busy,
}: {
  host: HTMLDivElement;
  active: boolean;
  open: (panel: string) => void;
  en: boolean;
  save: (fn: (d: Day) => void) => Promise<boolean>;
  busy: boolean;
}) {
  const t = (h: string, e: string) => (en ? e : h);
  const [text, setText] = useState(""),
    [thread, setThread] = useState(""),
    [image, setImage] = useState(""),
    [reply, setReply] = useState(""),
    [items, setItems] = useState<Item[]>([]),
    [pending, wait] = useState(false),
    [ok, consent] = useState(() => sessionStorage.mealConsent === "yes"),
    [error, fail] = useState("");
  const token = useRef(""),
    lock = useRef(false);
  const upload = useRef<HTMLInputElement>(null);
  const generation = useRef(0);
  const controller = useRef<AbortController | null>(null);
  useEffect(
    () => () => {
      generation.current++;
      controller.current?.abort();
    },
    [],
  );
  const [slots, setSlots] = useState<Slot[]>([]),
    [editing, edit] = useState(-1),
    [limit, setLimit] = useState(6),
    [source, setSource] = useState(""),
    [lookupFailed, setLookupFailed] = useState(false);
  const current = slots[editing],
    matches = current?.options ?? [];
  function review(next: Slot[]) {
    setSlots(next);
    setLimit(6);
    const index = next.findIndex((s) => !s.item);
    edit(index);
    if (index === -1) setItems(next.map((s) => s.item!));
  }
  function selectFood(food: Food) {
    const next = slots.map((s, i) => ({ ...s, item: items[i] ?? s.item }));
    next[editing] = {
      ...current,
      usual: false,
      personal: food[5] === labelPrefix,
      choice: current.lookup
        ? {
            lookup: current.lookup,
            product:
              food[5] === labelPrefix
                ? encodeLabel(food[0], food.slice(1, 5) as number[])
                : food[0],
          }
        : undefined,
      item: portion(food, items[editing]?.grams ?? current.weight),
    };
    review(next);
  }
  useEffect(() => {
    if (!active) {
      generation.current++;
      controller.current?.abort();
      lock.current = false;
      wait(false);
      setSlots([]);
      edit(-1);
      setLimit(6);
      setSource("");
      setLookupFailed(false);
      setItems([]);
      setThread("");
      setReply("");
      fail("");
    }
  }, [active]);
  function send() {
    if (pending || busy || (!text.trim() && !image)) return;
    open("chat");
    void ask();
  }
  async function ask(approved = ok) {
    const request = generation.current;
    if (lock.current || pending || (!image && !text.trim())) return;
    lock.current = true;
    const abort = new AbortController();
    controller.current = abort;
    wait(true);
    fail("");
    setItems([]);
    setSlots([]);
    edit(-1);
    setLookupFailed(false);
    setSource("");
    setReply("");
    try {
      const weighed = !image && !thread ? weighedMeal(text) : undefined;
      const prompt = thread + text;
      if (!weighed && /\d{8,14}/.test(text)) {
        setLookupFailed(true);
        fail(
          t(
            "הוסיפו משקל בגרמים לצד הברקוד",
            "Add a weight in grams beside the barcode",
          ),
        );
        return;
      }
      if (weighed) {
        if (!weighed.length) {
          setLookupFailed(true);
          fail(
            t(
              "יש להפריד בפסיק בין המוצרים ולציין משקל לכל מוצר (עד 20 מוצרים)",
              "Separate up to 20 products with commas and specify each weight",
            ),
          );
          return;
        }
        if (weighed.some((w) => w.weight <= 0 || w.weight > 10000)) {
          setLookupFailed(true);
          fail(
            t(
              "יש להזין משקל חיובי עד 10,000 גרם",
              "Enter a positive weight up to 10,000 g",
            ),
          );
          return;
        }
        const lookups = weighed
          .map((w) => foodKey(w.query))
          .map((k) => (k.length <= 256 ? k : ""));
        const keys = lookups.filter(Boolean);
        const preferences = keys.length
          ? import("./cloud.ts")
              .then((c) => c.preferences(keys, abort.signal))
              .catch(() => null)
          : null;
        let rows: Food[];
        try {
          rows = await loadCatalog();
        } catch {
          record("catalog");
          if (request !== generation.current) return;
          setLookupFailed(true);
          fail(
            t(
              "המאגר הישראלי לא נטען. נסו שוב או הזינו ידנית.",
              "Catalog unavailable. Retry or enter manually.",
            ),
          );
          return;
        }
        if (request !== generation.current) return;
        const next: Slot[] = weighed.map((w, i) => {
          const { options, preferred } = matchFood(rows, w.query);
          const food =
            preferred ?? (options.length === 1 ? options[0] : undefined);
          return {
            ...w,
            options,
            lookup: lookups[i],
            usual: false,
            item: food ? portion(food, w.weight) : undefined,
          };
        });
        if (preferences) {
          try {
            const saved = await preferences;
            if (!saved) throw Error("preferences");
            for (const s of next) {
              const custom = decodeLabel(saved.get(s.lookup));
              if (custom) {
                s.personal = true;
                s.options = [custom, ...s.options];
              }
              const food =
                custom ?? s.options.find((f) => f[0] === saved.get(s.lookup));
              if (food) {
                s.item = portion(food, s.weight);
                s.usual = true;
              }
            }
          } catch {
            if (request === generation.current)
              fail(
                t(
                  "ההעדפות לא נטענו. בדקו את המוצרים לפני השמירה.",
                  "Preferences unavailable. Check products before saving.",
                ),
              );
          }
          if (request !== generation.current) return;
        }
        const missing = next.filter((s) => !s.options.length);
        if (missing.some((s) => /\d{8,14}/.test(s.query))) {
          setLookupFailed(true);
          fail(
            t(
              "הברקוד לא נמצא במוצרים האישיים. הוסיפו אותו בהזנה ידנית.",
              "Barcode not found. Save it with manual entry.",
            ),
          );
          return;
        }
        token.current = crypto.randomUUID();
        if (!missing.length) {
          setSource(
            next.some((s) => s.personal)
              ? t("כולל ערכים מהתווית האישית", "Includes personal label data")
              : t("מאגר משרד הבריאות · ישראל", "Israel Ministry of Health"),
          );
          review(next);
          return;
        }
        setSource(
          t("הערכת Gemini רק עבור: ", "Gemini estimate only for: ") +
            missing.map((s) => s.query).join(", "),
        );
        if (!approved) return;
        if (next.length > 1) {
          if (missing.length > 12) {
            setLookupFailed(true);
            fail(
              t(
                "אפשר להעריך עד 12 מוצרים בהודעה",
                "Estimate up to 12 products per message",
              ),
            );
            return;
          }
          const { client } = await import("./cloud.ts");
          const { data, error } = await client.functions.invoke("meal", {
            body: {
              text:
                "החזר פריט נפרד לכל שורה לפי הסדר, עם המשקל הנתון:\n" +
                missing
                  .map((s) => s.query + " " + s.weight + " גרם")
                  .join("\n"),
              image: "",
              id: token.current,
            },
            signal: AbortSignal.any([abort.signal, AbortSignal.timeout(27000)]),
          });
          if (request !== generation.current) return;
          if (error) throw error;
          if (
            data.items.length !== missing.length ||
            (missing.length > 1 &&
              missing.some((s, i) => data.items[i].grams !== s.weight))
          ) {
            setReply(data.reply);
            fail(
              t(
                "לא התקבלה הערכה נפרדת לכל מוצר. אפשר לדייק את הפירוט בהודעה ולשלוח שוב.",
                "Could not match every estimate. Edit the description and retry.",
              ),
            );
            return;
          }
          setReply(data.reply);
          missing.forEach((s, i) => {
            s.item = { ...data.items[i], grams: s.weight };
          });
          review(next);
          return;
        }
      }
      if (!approved) return;
      const { client } = await import("./cloud.ts");
      const id = crypto.randomUUID();
      const { data, error } = await client.functions.invoke("meal", {
        body: { text: prompt, image, id },
        signal: AbortSignal.any([abort.signal, AbortSignal.timeout(27000)]),
      });
      if (request !== generation.current) return;
      if (error) throw error;
      token.current = id;
      const context = thread + text + "\n" + data.reply + "\n";
      if (!data.items.length && context.length < 1450) {
        setThread(context);
        setText("");
      }
      setReply(!data.items.length && context.length < 1450 ? "" : data.reply);
      setItems(
        weighed && data.items.length === 1
          ? [{ ...data.items[0], grams: weighed[0].weight }]
          : data.items,
      );
    } catch (e: any) {
      if (request !== generation.current) return;
      record(e.context?.status === 429 ? "quota" : "ai");
      fail(
        e.context?.status === 429
          ? t("הגעת למכסה. אפשר להזין ידנית", "Limit reached. Use manual entry")
          : t(
              "הניתוח לא הושלם. נסו שוב או הזינו ידנית",
              "Analysis failed. Retry or enter manually",
            ),
      );
    } finally {
      if (request === generation.current) {
        controller.current = null;
        wait(false);
        lock.current = false;
      }
    }
  }

  const input = (home: boolean) => (
    <input
      autoFocus={home && expanded}
      className="draft"
      type="text"
      enterKeyHint="send"
      aria-label={t("תיאור ארוחה", "Meal description")}
      placeholder={t("מה אכלת היום?", "What did you eat?")}
      value={text}
      maxLength={2000 - thread.length}
      disabled={pending || busy}
      onChange={(e) => {
        setText(e.target.value);
        setItems([]);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" && !e.nativeEvent.isComposing) {
          e.preventDefault();
          home ? send() : void ask();
        }
      }}
    />
  );
  const manual = (
    <button
      type="button"
      className="manual"
      disabled={busy || pending}
      onClick={() => open("meal")}
    >
      {t("חיפוש בישראל · הזנה ידנית", "Israel search · Manual entry")}
    </button>
  );
  const preview = image && (
    <button
      type="button"
      className="attachment"
      disabled={pending || busy}
      aria-label={t("הסרת תמונה", "Remove photo")}
      onClick={() => {
        setImage("");
        setItems([]);
      }}
    >
      <img
        width={44}
        height={44}
        alt=""
        src={"data:image/jpeg;base64," + image}
      />
      <X size={16} />
    </button>
  );
  const [expanded, expand] = useState(false);
  const home = (
    <>
      {preview}
      <div className="entry composer">
        {!expanded && !image && !text ? (
          <button className="add-meal" onClick={() => expand(true)}>
            <Plus />
            {t("הוסף ארוחה", "Add meal")}
          </button>
        ) : (
          <>
            <button
              type="button"
              className="send"
              disabled={pending || busy || (!text.trim() && !image)}
              aria-label={t("שליחה לניתוח", "Send for analysis")}
              onClick={send}
            >
              <Send size={22} />
            </button>
            {input(true)}
          </>
        )}
        <button
          type="button"
          disabled={pending || busy}
          aria-label={t("צילום או בחירת תמונה", "Take or select photo")}
          onClick={() => upload.current?.click()}
        >
          <Camera size={25} />
        </button>
        <input
          hidden
          style={{ display: "none" }}
          type="file"
          accept="image/*"
          ref={upload}
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            wait(true);
            fail("");
            expand(true);
            setImage("");
            try {
              const code =
                !text.trim() && file.size <= 10000000
                  ? await detectCode(file).catch(() => undefined)
                  : undefined;
              if (code) {
                setText(code + " ");
                fail(
                  t(
                    "זוהה ברקוד. הוסיפו משקל בגרמים לפני השליחה.",
                    "Barcode detected. Add a weight in grams before sending.",
                  ),
                );
                return;
              }
              setImage(await jpeg(file));
            } catch {
              fail(
                t("בחרו תמונה תקינה עד 10MB", "Choose an image up to 10 MB"),
              );
            } finally {
              wait(false);
            }
          }}
        />
      </div>
      {pending && <span role="status">{t("מעבד…", "Processing…")}</span>}
      {error && <span role="alert">{error}</span>}
      {(expanded || image || text) && manual}
    </>
  );
  if (!active) return createPortal(home, host);
  return (
    <section className="chat">
      {thread && (
        <p dir="auto" style={{ whiteSpace: "pre-wrap" }}>
          {thread}
        </p>
      )}
      {preview}
      {text && <p dir="auto">{text}</p>}
      {source && <p role="status">{source}</p>}
      {pending ? (
        <p role="status">{t("בודק את הארוחה…", "Checking meal…")}</p>
      ) : matches.length ? (
        <>
          <p>
            {t(
              "איזה מוצר לבחור? · משרד הבריאות, ישראל",
              "Choose a product · Israel Ministry of Health",
            )}
          </p>
          <strong>
            {current.query} · {items[editing]?.grams ?? current.weight} g
          </strong>
          <div className="matches">
            {matches.slice(0, limit).map((food, i) => (
              <button key={i} type="button" onClick={() => selectFood(food)}>
                {food[0]} <bdi>{food[1]} kcal / 100g</bdi>
              </button>
            ))}
            {matches.length > limit && (
              <button onClick={() => setLimit(limit + 6)}>
                {t("עוד תוצאות", "More results")}
              </button>
            )}
          </div>
          <button className="manual" onClick={() => open("")}>
            {t("עריכת החיפוש", "Edit search")}
          </button>
        </>
      ) : items.length ? null : !ok && !lookupFailed ? (
        <>
          <p>
            {t(
              "הטקסט והתמונה יישלחו ל־Google Gemini. במסלול החינמי ייתכנו בדיקה ואימון. אין לשלוח מידע אישי או רגיש. האישור תקף ללשונית זו.",
              "Text and photo go to Google Gemini. Free tier data may be reviewed and used for training. Omit sensitive or personal information. Consent lasts for this tab.",
            )}
          </p>
          <button
            className="primary"
            disabled={!image && !text.trim()}
            onClick={() => {
              sessionStorage.mealConsent = "yes";
              consent(true);
              void ask(true);
            }}
          >
            {t("אישור ושליחה", "Agree and send")}
          </button>
        </>
      ) : (
        !items.length && (
          <div className="composer entry">
            {input(false)}
            <button
              className="send"
              disabled={!image && !text.trim()}
              aria-label={t("שליחה", "Send")}
              onClick={() => ask()}
            >
              <Send size={20} />
            </button>
          </div>
        )
      )}
      {error && <p role="alert">{error}</p>}
      <p aria-live="polite" dir="auto">
        {reply}
      </p>
      {editing < 0 && items.length > 0 && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const saved = await save((d) => {
              const choices = slots.flatMap((s) =>
                s.choice ? [s.choice] : [],
              );
              if (choices.length) d.foodChoices = choices;
              items.forEach((m, i) => {
                const scale = m.grams / 100;
                add(d, {
                  ...m,
                  source: slots[i]?.personal
                    ? "label"
                    : slots[i]?.options.length
                      ? "catalog"
                      : "estimate",
                  lookup: slots[i]?.lookup || undefined,
                  id: token.current + "-" + i,
                  kcal: m.kcal * scale,
                  p: m.p * scale,
                  c: m.c * scale,
                  f: m.f * scale,
                });
              });
            });
            if (saved) {
              expand(false);
              setText("");
              setImage("");
            }
          }}
        >
          {items.map((m, i) => (
            <div key={i}>
              {slots[i]?.personal && (
                <small>{t("תווית אישית", "Personal label")} · </small>
              )}
              {slots[i]?.usual && (
                <small>{t("הבחירה הקבועה שלך", "Your usual choice")}</small>
              )}
              {slots[i]?.choice && (
                <small>
                  {t("הבחירה תישמר בחשבון", "Choice will sync on save")}
                </small>
              )}
              {slots[i] && !slots[i].options.length && (
                <small>Gemini · {slots[i].query}</small>
              )}
              {!validNutrition(m) ? (
                <p role="alert">
                  {t(
                    "ערכים לא תקינים ל־100 גרם. הזינו מהתווית.",
                    "Invalid per-100g values. Enter manually.",
                  )}
                </p>
              ) : (
                unusualEnergy(m) && (
                  <small>
                    {t(
                      "פער בין הקלוריות למאקרו. מומלץ לאמת מול התווית.",
                      "Energy and macros differ. Check the label.",
                    )}
                  </small>
                )
              )}
              <label>
                {m.name} · {Math.round((m.kcal * m.grams) / 100)} kcal ·{" "}
                {t("גרם", "grams")}
                <input
                  required
                  type="number"
                  step="any"
                  min="0.01"
                  max="10000"
                  value={m.grams || ""}
                  onChange={(e) =>
                    setItems(
                      items.map((x, j) =>
                        i === j ? { ...x, grams: Number(e.target.value) } : x,
                      ),
                    )
                  }
                />
              </label>
              <small className="breakdown">
                {["p", "c", "f"].map((key, j) => (
                  <span key={key}>
                    {t(
                      ["חלבון", "פחמימות", "שומן"][j],
                      ["Protein", "Carbs", "Fat"][j],
                    )}{" "}
                    <bdi>
                      {Number(
                        ((m[key as "p" | "c" | "f"] * m.grams) / 100).toFixed(
                          1,
                        ),
                      )}{" "}
                      g
                    </bdi>
                  </span>
                ))}
              </small>
              {slots[i]?.options.length > 1 && (
                <button
                  type="button"
                  className="manual"
                  disabled={busy}
                  onClick={() => {
                    edit(i);
                    setLimit(6);
                  }}
                >
                  {t("החלפת מוצר", "Change product")}
                </button>
              )}
            </div>
          ))}
          <button
            className="primary"
            disabled={busy || !items.every(validNutrition)}
          >
            {t("אישור ושמירה", "Confirm and save")} ·{" "}
            {Math.round(
              items.reduce((sum, m) => sum + (m.kcal * m.grams) / 100, 0),
            )}{" "}
            kcal
          </button>
        </form>
      )}
      {manual}
      {ok && (
        <button
          className="manual"
          disabled={pending || busy}
          onClick={() => {
            sessionStorage.removeItem("mealConsent");
            consent(false);
            open("");
          }}
        >
          {t("ביטול אישור Gemini", "Revoke Gemini consent")}
        </button>
      )}
    </section>
  );
}
