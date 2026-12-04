/** 稳定字符串 hash（FNV-1a），用于模拟数据种子。 */
export function hashString(input: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** mulberry32：确定性伪随机数生成器，返回 [0, 1)。 */
export function mulberry32(seed: number): () => number {
  let value = seed >>> 0;
  return () => {
    value = (value + 0x6d2b79f5) >>> 0;
    let next = value;
    next = Math.imul(next ^ (next >>> 15), next | 1);
    next ^= next + Math.imul(next ^ (next >>> 7), next | 61);
    return ((next ^ (next >>> 14)) >>> 0) / 4294967296;
  };
}

export function randomBetween(rng: () => number, min: number, max: number): number {
  return min + rng() * (max - min);
}

export function randomInt(rng: () => number, min: number, max: number): number {
  return Math.floor(randomBetween(rng, min, max + 1));
}

export function cycleVariance(cycleId: number): number {
  if (cycleId <= 0) {
    return 1;
  }
  const rng = mulberry32(hashString(`chem-cockpit|cycle|${cycleId}`));
  return 0.975 + rng() * 0.05;
}

/** 按业务日期产生 ±4% 的稳定波动，使同比/环比不是简单复制。 */
export function dateVariance(dateKey: string, salt = 'base'): number {
  const rng = mulberry32(hashString(`chem-cockpit|date|${dateKey}|${salt}`));
  return 0.96 + rng() * 0.08;
}

export function mediumVariance(medium: string, dateKey: string, cycleId: number): number {
  const rng = mulberry32(hashString(`chem-cockpit|medium|${medium}|${dateKey}|${cycleId}`));
  return 0.975 + rng() * 0.05;
}
