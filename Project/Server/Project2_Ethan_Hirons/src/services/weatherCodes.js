const CODE_GROUPS = {
  clear: [0, 1],
  cloudy: [2, 3, 45, 48],
  rain: [51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82],
  snow: [71, 73, 75, 77, 85, 86],
  storm: [95, 96, 97, 99]
};

export const CONDITIONS = Object.freeze(Object.keys(CODE_GROUPS));

export function conditionFromCode(code) {
  for (const [condition, codes] of Object.entries(CODE_GROUPS)) {
    if (codes.includes(code)) return condition;
  }
  return null;
}
