import { createPortal } from "react-dom";
import { useState, useRef, useEffect } from "react";
import { Camera, Send, X } from "lucide-react";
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
  useEffect(() => {
    if (!active) {
      generation.current++;
      setItems([]);
      setThread("");
      setReply("");
      fail("");
    }
  }, [active]);
  function send() {
    if (pending || busy || (!text.trim() && !image)) return;
    open("chat");
    if (ok) void ask();
  }
  async function ask(approved = ok) {
    const request = generation.current;
    if (lock.current || pending || !approved || (!image && !text.trim()))
      return;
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
      if (request !== generation.current) return;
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
      {!ok ? (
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
      ) : pending ? (
        <p role="status">{t("מנתח את הארוחה…", "Analyzing meal…")}</p>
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
      {items.length > 0 && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const saved = await save((d) =>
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
