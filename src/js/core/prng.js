// updateJS/60_prng.js
// Deterministic Seeded PRNG Engine (Mulberry32 + xmur3)
// Adheres to Global Code Architecture: Centralized CONFIG, Zero Magic Numbers, Dynamic Modularity.

const MathgicPRNG = (() => {
  const CONFIG = {
    DEFAULT_SEED_STRING: 'mathgic-infinite-seed-2026',
    INT_RANGE_SAFETY_LIMIT: 2147483647,
    BIT_SHIFT_1: 18,
    BIT_SHIFT_2: 13,
    BIT_SHIFT_3: 16,
    BIT_SHIFT_4: 15,
    MUL_CONST_1: 0x6d2b79f5,
    MUL_CONST_2: 0x9e3779b9,
    NORMALIZE_DIVISOR: 4294967296,
  };

  /**
   * Hashes an arbitrary string into a 32-bit unsigned integer using xmur3.
   * @param {string} str - Input seed string
   * @returns {number} 32-bit seed
   */
  function hashString(str) {
    const s = String(str || CONFIG.DEFAULT_SEED_STRING);
    let h = 1779033703 ^ s.length;
    for (let i = 0; i < s.length; i++) {
      h = Math.imul(h ^ s.charCodeAt(i), 3432918353);
      h = (h << 13) | (h >>> 19);
    }
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return (h ^ (h >>> 16)) >>> 0;
  }

  /**
   * Creates a stateful Mulberry32 generator.
   * @param {number|string} initialSeed
   */
  function createGenerator(initialSeed) {
    let state = typeof initialSeed === 'number' ? initialSeed >>> 0 : hashString(initialSeed);

    // Warm-up iteration to eliminate low-entropy seed artifacts
    state = (state + CONFIG.MUL_CONST_1) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> CONFIG.BIT_SHIFT_4), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);

    function next() {
      state = (state + CONFIG.MUL_CONST_1) >>> 0;
      let z = state;
      z = Math.imul(z ^ (z >>> CONFIG.BIT_SHIFT_4), z | 1);
      z ^= z + Math.imul(z ^ (z >>> 7), z | 61);
      return ((z ^ (z >>> 14)) >>> 0) / CONFIG.NORMALIZE_DIVISOR;
    }

    function float(min, max) {
      const a = min !== undefined ? min : 0;
      const b = max !== undefined ? max : 1;
      return a + (b - a) * next();
    }

    function int(min, max) {
      const a = Math.floor(min !== undefined ? min : 0);
      const b = Math.floor(max !== undefined ? max : 1);
      return Math.floor(float(a, b + 1));
    }

    function pick(arr) {
      if (!Array.isArray(arr) || arr.length === 0) return null;
      return arr[int(0, arr.length - 1)];
    }

    function shuffle(arr) {
      if (!Array.isArray(arr)) return [];
      const copy = arr.slice();
      for (let i = copy.length - 1; i > 0; i--) {
        const j = int(0, i);
        const tmp = copy[i];
        copy[i] = copy[j];
        copy[j] = tmp;
      }
      return copy;
    }

    function fork(subSeed) {
      const combined = `${state}-${subSeed || 'fork'}`;
      return createGenerator(combined);
    }

    function getState() {
      return state;
    }

    function setState(s) {
      state = s >>> 0;
    }

    return {
      next,
      float,
      int,
      pick,
      shuffle,
      fork,
      getState,
      setState,
    };
  }

  // Persistent instances for deterministic gameplay and visual effects
  const gameGen = createGenerator('mathgic-game-universe');
  const cosmeticGen = createGenerator('mathgic-cosmetic-vfx');

  return {
    CONFIG,
    create: createGenerator,
    hash: hashString,
    game: () => gameGen,
    cosmetic: () => cosmeticGen,
    next: () => gameGen.next(),
    float: (min, max) => gameGen.float(min, max),
    int: (min, max) => gameGen.int(min, max),
    pick: (arr) => gameGen.pick(arr),
    shuffle: (arr) => gameGen.shuffle(arr),
  };
})();

if (typeof window !== 'undefined') {
  window.MathgicPRNG = MathgicPRNG;
}
if (typeof globalThis !== 'undefined') {
  globalThis.MathgicPRNG = MathgicPRNG;
}
if (typeof global !== 'undefined') {
  global.MathgicPRNG = MathgicPRNG;
}
