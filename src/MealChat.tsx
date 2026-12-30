import { useState, useRef } from "react";
import { Camera, Send } from "lucide-react";
import { type Meal, add, type Day } from "./store.ts";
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
  en,
  save,
  busy,
}: {
  en: boolean;
  save: (fn: (d: Day) => void) => void;
  busy: boolean;
}) {
  const t = (h: string, e: string) => (en ? e : h);
  const [text, setText] = useState(""),
    [thread, setThread] = useState(""),
    [image, setImage] = useState(""),
    [reply, setReply] = useState(""),
    [items, setItems] = useState<Item[]>([]),
    [pending, wait] = useState(false),
    [ok, consent] = useState(false),
    [error, fail] = useState("");
  const token = useRef(""),
    lock = useRef(false);
  async function ask() {
    if (lock.current || pending || !ok || (!image && !text.trim())) return;
    lock.current = true;
    wait(true);
    fail("");
    setItems([]);
    try {
      const { client } = await import("./cloud.ts");
      const id = crypto.randomUUID();
      const { data, error } = await client.functions.invoke("meal", {
        body: { text: thread + text, image, id },
        signal: AbortSignal.timeout(27000),
      });
      if (error) throw error;
      token.current = id;
      const context = thread + text + "\n" + data.reply + "\n";
      if (!data.items.length && context.length < 1450) {
        setThread(context);
        setText("");
      }
      setReply(!data.items.length && context.length < 1450 ? "" : data.reply);
      setItems(data.items);
    } catch (e: any) {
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
  return (
    <section className="chat">
      {thread && (
        <>
          <p dir="auto" style={{ whiteSpace: "pre-wrap" }}>
            {thread}
          </p>
          <button
            disabled={pending || busy}
            onClick={() => {
              setThread("");
              setReply("");
              setText("");
              setItems([]);
              setImage("");
            }}
          >
            {t("התחלה מחדש", "Start over")}
          </button>
        </>
      )}
      <p>
        {t(
          "לניתוח יישלחו רק הטקסט והתמונה ל־Google Gemini. במסלול החינמי תיתכן בדיקה ואימון. אין לצרף מידע אישי או רגיש.",
          "Text and photo go to Google Gemini. Free tier data may be reviewed and used for training. Omit sensitive or personal information.",
        )}
      </p>
      <label>
        <input
          type="checkbox"
          checked={ok}
          onChange={(e) => consent(e.target.checked)}
        />
        {t("מאשר שליחה לניתוח", "Allow analysis")}
      </label>
      <textarea
        maxLength={2000 - thread.length}
        dir="auto"
        disabled={pending || busy}
        value={text}
        placeholder={t(
          "לדוגמה, 150 גרם חזה עוף צלוי",
          "Example: 150g grilled chicken",
        )}
        onChange={(e) => {
          setText(e.target.value);
          setItems([]);
        }}
      />
      <label>
        <Camera size={20} />
        {t("צילום או בחירת תמונה עד 10MB", "Take or select photo ≤10MB")}
        <input
          type="file"
          accept="image/*"
          disabled={pending || busy}
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            wait(true);
            fail("");
            setItems([]);
            setImage("");
            try {
              setImage(await jpeg(file));
            } catch {
              fail(
                t(
                  "בחרו תמונה תקינה עד 10MB",
                  "Select a valid image up to 10 MB",
                ),
              );
            } finally {
              wait(false);
            }
          }}
        />
      </label>
      {image && (
        <button
          onClick={() => {
            setImage("");
            setItems([]);
          }}
        >
          <img width={64} alt="" src={"data:image/jpeg;base64," + image} />
          {t("הסרה", "Remove")}
        </button>
      )}
      <button
        className="primary"
        disabled={busy || pending || !ok || (!image && !text.trim())}
        onClick={ask}
      >
        <Send size={18} />
        {pending
          ? t("מעבד…", "Processing…")
          : t("ניתוח עם Gemini", "Analyze with Gemini")}
      </button>
      {error && <p role="alert">{error}</p>}
      <p aria-live="polite" dir="auto">
        {reply}
      </p>
      {items.length > 0 && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save((d) =>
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
              }),
            );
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
    </section>
  );
}
