// 2024 Adult Compendium codes 17190, 12030, 02054 and 02050.
export const mets = [3.8, 8.5, 3.5, 6];
export function activityEnergy(index: number, kg: number, minutes: number) {
  if (!mets[index] || !(kg >= 1 && kg <= 700 && minutes > 0 && minutes <= 1440))
    return;
  return Math.round(((mets[index] - 1) * kg * minutes) / 60);
}
export function targetFromMaintenance(
  base: number,
  percent: number,
  direction: number,
) {
  if (!(
    base > 0 &&
    base <= 100000 &&
    percent >= 0 &&
    percent < 100 &&
    [-1, 0, 1].includes(direction)
  ))
    return;
  const target = Math.round(base * (1 + (direction * percent) / 100));
  if (target > 0 && target <= 100000) return target;
}
