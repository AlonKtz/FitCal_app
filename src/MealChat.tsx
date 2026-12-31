import { createPortal } from "react-dom";
import { useState, useRef, useEffect } from "react";
import { Camera, Send, X } from "lucide-react";
import { type Meal, add, type Day } from "./store.ts";
import {
  loadCatalog,
  matchFood,
  foodKey,
  weighedProduct,
  type Food,
} from "./nutrition.ts";
type Item = Omit<Meal, "id">;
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
  const [matches, setMatches] = useState<Food[]>([]),
    [alternatives, setAlternatives] = useState<Food[]>([]),
    [choice, setChoice] = useState<Day["foodChoice"]>(),
    [lookup, setLookup] = useState(""),
    [usual, setUsual] = useState(false),
    [portion, setPortion] = useState(0),
    [limit, setLimit] = useState(6),
    [source, setSource] = useState(""),
    [lookupFailed, setLookupFailed] = useState(false);
  function selectFood([name, kcal, p, c, f]: Food, grams: number) {
    token.current = crypto.randomUUID();
    setMatches([]);
    setItems([{ name: name.slice(0, 100), grams, kcal, p, c, f }]);
    setSource(t("מאגר משרד הבריאות · ישראל", "Israel Ministry of Health"));
    setReply("");
  }
  useEffect(() => {
    if (!active) {
      generation.current++;
      setMatches([]);
      setAlternatives([]);
      setChoice(undefined);
      setLookup("");
      setUsual(false);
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
    wait(true);
    fail("");
    setItems([]);
    setMatches([]);
    setChoice(undefined);
    setLookup("");
    setUsual(false);
    setAlternatives([]);
    setLookupFailed(false);
    setSource("");
    setReply("");
    try {
      const weighed = !image && !thread ? weighedProduct(text) : undefined;
      if (weighed) {
        if (weighed.weight <= 0 || weighed.weight > 10000) {
          setLookupFailed(true);
          fail(
            t(
              "יש להזין משקל חיובי עד 10,000 גרם",
              "Enter a positive weight up to 10,000 g",
            ),
          );
          return;
        }
        let rows: Food[];
        try {
          rows = await loadCatalog();
        } catch {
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
        const key = foodKey(weighed.query);
        const { options: found, preferred: defaultFood } = matchFood(
          rows,
          weighed.query,
        );
        let saved: string | undefined;
        if (found.length > 1 && key && key.length <= 256) {
          saved = await import("./cloud.ts")
            .then((c) => c.preferredFood(key))
            .catch(() => {
              if (request === generation.current)
                fail(
                  t(
                    "ההעדפה לא נטענה. כדאי לבדוק את המוצר לפני השמירה.",
                    "Preference unavailable. Check the product before saving.",
                  ),
                );
              return undefined;
            });
          if (request !== generation.current) return;
          setLookup(key);
        }
        const remembered = found.find((r) => r[0] === saved);
        const preferred = remembered ?? defaultFood;
        setUsual(!!remembered);
        setPortion(weighed.weight);
        setAlternatives(found);
        if (preferred || found.length === 1) {
          selectFood(preferred ?? found[0], weighed.weight);
          return;
        }
        if (found.length) {
          setMatches(found);
          setLimit(6);
          return;
        }
        setSource(
          t(
            "לא נמצאה התאמה במאגר הישראלי · הערכת Gemini",
            "No Israeli catalog match · Gemini estimate",
          ),
        );
      }
      if (!approved) return;
      const { client } = await import("./cloud.ts");
      const id = crypto.randomUUID();
      const { data, error } = await client.functions.invoke("meal", {
        body: { text: thread + text, image, id },
        signal: AbortSignal.timeout(27000),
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
          ? [{ ...data.items[0], grams: weighed.weight }]
          : data.items,
      );
    } catch (e: any) {
      if (request !== generation.current) return;
      fail(
        e.context?.status === 429
          ? t("הגעת למכסה. אפשר להזין ידנית", "Limit reached. Use manual entry")
          : t(
              "הניתוח לא הושלם. נסו שוב או הזינו ידנית",
              "Analysis failed. Retry or enter manually",
            ),
      );
    } finally {
      wait(false);
      lock.current = false;
    }
  }

  const input = (home: boolean) => (
    <input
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
  const home = (
    <>
      {preview}
      <div className="entry composer">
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
            setImage("");
            try {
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
      {manual}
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
          <div className="matches">
            {matches.slice(0, limit).map((food, i) => (
              <button
                key={i}
                type="button"
                onClick={() => {
                  if (lookup) setChoice({ lookup, product: food[0] });
                  setUsual(false);
                  selectFood(food, portion);
                }}
              >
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
      {usual && <small>{t("הבחירה הקבועה שלך", "Your usual choice")}</small>}
      {choice && (
        <small>
          {t(
            "הבחירה שלך תישמר בחשבון לאחר שמירת הארוחה",
            "Your choice will sync when you save the meal",
          )}
        </small>
      )}
      {items.length > 0 && alternatives.length > 1 && (
        <button
          type="button"
          disabled={busy}
          className="manual"
          onClick={() => {
            setPortion(items[0].grams || portion);
            setMatches(alternatives);
            setItems([]);
          }}
        >
          {t("החלפת מוצר", "Change product")}
        </button>
      )}
      {items.length > 0 && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const saved = await save((d) => {
              if (choice) d.foodChoice = choice;
              items.forEach((m, i) => {
                const scale = m.grams / 100;
                add(d, {
                  ...m,
                  id: token.current + "-" + i,
                  kcal: m.kcal * scale,
                  p: m.p * scale,
                  c: m.c * scale,
                  f: m.f * scale,
                });
              });
            });
            if (saved) {
              setText("");
              setImage("");
            }
          }}
        >
          {items.map((m, i) => (
            <label key={i}>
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
          ))}
          <button className="primary" disabled={busy}>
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
