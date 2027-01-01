import { useEffect, useRef, useState } from "react";
type T = (he: string, en: string) => string;
export function DeleteAccount({
  t,
  busy,
  wait,
}: {
  t: T;
  busy: boolean;
  wait: (v: boolean) => void;
}) {
  const [account, setAccount] = useState<{ id: string; email?: string }>(),
    [word, type] = useState(""),
    [error, fail] = useState(""),
    [recent, relogin] = useState(false);
  const lock = useRef(false);
  useEffect(() => {
    let live = true;
    import("./cloud.ts")
      .then(async ({ client }) => {
        const { data } = await client.auth.getSession();
        if (live && data.session?.user) setAccount(data.session.user);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  async function remove() {
    if (!account?.id || busy || lock.current || word !== "DELETE") return;
    if (
      !confirm(
        t(
          "למחוק לצמיתות את חשבון FitCal וכל נתוניו?",
          "Permanently delete this FitCal account and all its data?",
        ),
      )
    )
      return;
    lock.current = true;
    wait(true);
    fail("");
    try {
      const { client } = await import("./cloud.ts");
      const { data, error } = await client.rpc("delete_fitcal_account", {
        expected_user: account.id,
        confirmation: word,
      });
      if (error?.message === "recent_login_required") {
        relogin(true);
        return;
      }
      if (error || data !== true) throw Error();
      sessionStorage.removeItem("mealConsent");
      localStorage.removeItem("fitcal.pro");
      await client.auth.signOut({ scope: "local" }).catch(() => {});
      sessionStorage.setItem("fitcal.deleted", "yes");
      location.replace(location.pathname + "?cloud");
    } catch {
      fail(
        t(
          "לא התקבל אישור מחיקה. בדקו את החיבור ורעננו לפני ניסיון נוסף.",
          "Deletion could not be confirmed. Check your connection and reload before trying again.",
        ),
      );
    } finally {
      lock.current = false;
      wait(false);
      type("");
    }
  }
  return (
    <details
      className="danger"
      onToggle={(e) => {
        if (!e.currentTarget.open) type("");
      }}
    >
      <summary>{t("מחיקת חשבון", "Delete account")}</summary>
      <p dir="ltr">{account?.email}</p>
      <p>
        {t(
          "החשבון ב־FitCal, היומן, המדידות, המוצרים וההעדפות יימחקו לצמיתות. גם הרשאת בעלים תוסר אם קיימת. חשבון Google וקבצים שהורדת יישארו אצלך. אפשר להוריד גיבוי למעלה לפני המחיקה. לא ניתן לייבא אותו לחשבון חדש.",
          "Permanently removes your FitCal account, journal, measurements, products, preferences and any owner access. Your Google account and downloaded files remain. Export above first if needed. Backups cannot be restored to a new account.",
        )}
      </p>
      {recent ? (
        <p role="alert">
          {t(
            "נדרשת כניסה מה־10 דקות האחרונות. התנתקו, היכנסו שוב וחזרו לכאן לאישור חוזר.",
            "Sign out and back in, then confirm again within ten minutes of sign-in.",
          )}
        </p>
      ) : (
        <>
          <label>
            {t("לאישור הקלידו DELETE", "Type DELETE to confirm")}
            <input
              dir="ltr"
              autoComplete="off"
              disabled={busy}
              value={word}
              onChange={(e) => type(e.target.value)}
            />
          </label>
          <button
            disabled={!account?.id || busy || word !== "DELETE"}
            onClick={remove}
          >
            {busy
              ? t("מוחק…", "Deleting…")
              : t("מחיקה לצמיתות", "Delete permanently")}
          </button>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </details>
  );
}
