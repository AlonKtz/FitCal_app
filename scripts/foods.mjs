import fs from "node:fs";
const url =
  "https://data.gov.il/api/3/action/datastore_search?resource_id=c3cb0630-0650-46c1-a068-82d575c094b2&limit=10000";
const rows = process.argv[2]
  ? JSON.parse(fs.readFileSync(process.argv[2], "utf8").replace(/^\uFEFF/, ""))
  : (await (await fetch(url)).json()).result.records;
const foods = rows
  .filter(
    (r) =>
      r.shmmitzrach &&
      [r.food_energy, r.protein, r.carbohydrates, r.total_fat].every(
        (n) => Number.isFinite(n) && n >= 0,
      ),
  )
  .map((r) => [
    r.shmmitzrach.trim().replace(/\s+/g, " "),
    r.food_energy,
    r.protein,
    r.carbohydrates,
    r.total_fat,
    r.english_name || "",
  ]);
if (foods.length < 4000) throw Error("Incomplete dataset");
fs.writeFileSync("public/foods-il.json", JSON.stringify(foods));
console.log(foods.length);
