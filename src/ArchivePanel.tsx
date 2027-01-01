import { record } from "./monitor.ts";
import { useState, useRef } from "react";
export function ArchivePanel({
  t,
  busy,
  setBusy,
}: {
  busy: boolean;
  setBusy: (b: boolean) => void;
  t: (a: string, b: string) => string;
}) {
  const [status, setStatus] = useState(""),
    [loading, wait] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  async function run(upload?: File) {
    if (loading || busy) return;
    setBusy(true);
    wait(true);
    setStatus(t("מעבד…", "Working…"));
    try {
      const { archiveLimit, exportArchive, importArchive } =
        await import("./archive.ts");
      if (upload) {
        if (upload.size > archiveLimit) throw Error("size");
        const restored = await importArchive(
          await upload.text(),
          (days, prefs) =>
            confirm(
              t(
                "בקובץ יש " +
                  days +
                  " ימים ו־" +
                  prefs +
                  " העדפות. להשלים רק ימים והעדפות חסרים? רשומות קיימות לא ישתנו.",
                "Backup contains " +
                  days +
                  " days and " +
                  prefs +
                  " preferences. Restore missing days and preferences only? Existing entries stay unchanged.",
              ),
            ),
        );
        setStatus("");
        if (restored) {
          alert(
            t(
              "השחזור הסתיים. היומן ייטען מחדש.",
              "Restore finished. Reloading journal.",
            ),
          );
          location.reload();
        }
      } else {
        const raw = await exportArchive();
        const a = document.createElement("a");
        a.href = URL.createObjectURL(
          new Blob([raw], { type: "application/json" }),
        );
        a.download =
          "FitCal-" + new Date().toISOString().slice(0, 10) + ".json";
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 30000);
        setStatus(t("קובץ הגיבוי הוכן", "Backup ready"));
      }
    } catch {
      record("backup");
      setStatus(
        t(
          "הפעולה לא הושלמה. בדקו את החיבור, החשבון והקובץ. ניתן לנסות שוב ללא דריסה.",
          "Incomplete. Check connection, account and file. Safe to retry.",
        ),
      );
    } finally {
      setBusy(false);
      wait(false);
    }
  }
  return (
    <details>
      <summary>{t("גיבוי ושחזור בענן", "Cloud journal backup")}</summary>
      <p>
        {t(
          "הקובץ כולל יומן והעדפות אישיות ואינו מוצפן. שמרו במקום פרטי. שחזור לאותו חשבון בלבד, עד 10 MB.",
          "Unencrypted file containing journal and preferences. Keep it private. Same account only, up to 10 MB.",
        )}
      </p>
      <button disabled={busy || loading} onClick={() => run()}>
        {t("הורדת גיבוי", "Download backup")}
      </button>
      <button disabled={busy || loading} onClick={() => file.current?.click()}>
        {t("שחזור מקובץ", "Restore file")}
      </button>
      <input
        type="file"
        hidden
        style={{ display: "none" }}
        ref={file}
        accept=".json"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void run(f);
        }}
      />
      <p role="status">{status}</p>
    </details>
  );
}
