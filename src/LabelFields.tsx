import { useRef, useState } from "react";
import { barcode, detector, detectCode } from "./labels.ts";
export function LabelFields({ t }: { t: (a: string, b: string) => string }) {
  const [code, set] = useState(""),
    [error, fail] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const Detector = detector();
  return (
    <details>
      <summary>
        {t("שמירה כמוצר אישי וברקוד", "Personal product and barcode")}
      </summary>
      <label>
        {t("שם קצר לחיפוש בצ׳אט", "Short name for chat")}
        <input
          name="alias"
          maxLength={80}
          placeholder={t("למשל היוגורט שלי", "e.g. my yogurt")}
        />
      </label>
      <label>
        {t("ברקוד אופציונלי", "Optional barcode")}
        <input
          name="barcode"
          inputMode="numeric"
          maxLength={14}
          value={code}
          onChange={(e) => {
            set(e.target.value.trim());
            fail(false);
          }}
        />
      </label>
      {Detector && (
        <>
          <input
            type="file"
            style={{ display: "none" }}
            ref={file}
            accept="image/*"
            capture="environment"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (!f) return;
              try {
                if (f.size > 10000000) throw Error();
                const found = await detectCode(f);
                if (!found) throw Error();
                set(found);
                fail(false);
              } catch {
                fail(true);
              }
            }}
          />
          <button type="button" onClick={() => file.current?.click()}>
            {t("צילום ברקוד", "Scan barcode")}
          </button>
        </>
      )}
      {(error || (code && !barcode(code))) && (
        <small role="alert">
          {t("בדקו את ספרות הברקוד", "Check barcode digits")}
        </small>
      )}
      <p>
        {t(
          "השמירה מחליפה את הבחירה הקודמת לאותו שם או ברקוד. בשימוש הבא כתבו את השם או המספר עם משקל בגרמים.",
          "Saving replaces the previous choice for this name or barcode. Next time type it with a weight in grams.",
        )}
      </p>
    </details>
  );
}
