import { useEffect, useState } from "react";
import { categories } from "./monitor.ts";
export function Health({ en }: { en: boolean }) {
  const [stats, set] =
    useState<{ day: string; category: string; hits: number }[]>();
  useEffect(() => {
    let live = true;
    import("./cloud.ts")
      .then(async ({ client }) => {
        const { data } = await client
          .from("fitcal_owner")
          .select("user_id")
          .maybeSingle();
        if (!data || !live) return;
        const result = await client.rpc("fitcal_health").throwOnError();
        if (live) set(result.data);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  if (!stats) return null;
  const labels = en
    ? [
        "Loading",
        "Saving",
        "Conflicts",
        "Rate limits",
        "AI",
        "Catalog",
        "Runtime",
        "Backup",
      ]
    : [
        "טעינה",
        "שמירה",
        "התנגשויות",
        "מכסות",
        "בינה מלאכותית",
        "מאגר",
        "שגיאות יישום",
        "גיבוי",
      ];
  return (
    <details>
      <summary>
        {en ? "Error reports · 30 days" : "דיווחי תקלות · 30 יום"}
      </summary>
      <small>
        {en
          ? "Aggregated reports, without meal contents. Repeats are sampled."
          : "דיווחים מצטברים ללא תוכן הארוחות. דיווחים חוזרים נדגמים."}
      </small>
      {categories.map((c, i) => (
        <div className="row" key={c}>
          {labels[i]}
          <span>
            {stats
              .filter((s) => s.category === c)
              .reduce((sum, s) => sum + Number(s.hits), 0)}
          </span>
        </div>
      ))}
    </details>
  );
}
