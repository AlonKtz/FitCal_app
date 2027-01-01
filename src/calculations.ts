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

// Health Canada DRI equations for estimated energy requirements, adults 19+.
// [intercept, coefficient for age, height (cm), weight (kg)].
const adultEER = [
  [
    [753.07, -10.83, 6.5, 14.1],
    [581.47, -10.83, 8.3, 14.94],
    [1004.82, -10.83, 6.52, 15.91],
    [-517.88, -10.83, 15.61, 19.11],
  ],
  [
    [584.9, -7.01, 5.72, 11.71],
    [575.77, -7.01, 6.6, 12.14],
    [710.25, -7.01, 6.54, 12.34],
    [511.83, -7.01, 9.07, 12.56],
  ],
];
export function maintenance(
  sex: number,
  level: number,
  age: number,
  height: number,
  weight: number,
) {
  const row = adultEER[sex]?.[level];
  if (
    !row ||
    !Number.isInteger(age) ||
    age < 19 ||
    age > 120 ||
    !(height >= 100 && height <= 250 && weight >= 25 && weight <= 350)
  )
    return;
  const [a, b, c, d] = row;
  const estimate = Math.round(a + b * age + c * height + d * weight);
  return estimate > 0 ? estimate : undefined;
}
