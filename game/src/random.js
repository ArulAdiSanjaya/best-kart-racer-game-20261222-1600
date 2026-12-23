// Small seeded random generator so screenshot scenes and item rolls can be reproduced.
export function createRandom(seed) {
  let state = (seed >>> 0) || 1;
  return {
    next() {
      state ^= state << 13; state ^= state >>> 17; state ^= state << 5;
      return ((state >>> 0) % 100000) / 100000;
    },
    range(lo, hi) { return lo + this.next() * (hi - lo); },
    pick(list) { return list[Math.floor(this.next() * list.length) % list.length]; },
  };
}
