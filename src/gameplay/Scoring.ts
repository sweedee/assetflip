import type { LandingResult } from './Flipper';

export interface FlipResult extends LandingResult {
  points: number;
  combo: number;
}

const ROTATION_POINTS = 100;
const UPRIGHT_BONUS = 250;
const BOUNCE_POINTS = 50;
const HOOP_POINTS = 300;
const COIN_POINTS = 150;
const BURN_BONUS = 75;
const SHATTER_CONSOLATION = 50;
const MAX_COMBO_MULTIPLIER_STACKS = 10;
const COMBO_STEP = 0.1;

/** Tracks cumulative score and a landing-streak combo multiplier; turns a landing into a points breakdown. */
export class Scoring {
  total = 0;
  combo = 0;
  last: FlipResult | null = null;

  recordFlip(result: LandingResult): FlipResult {
    if (result.shattered) {
      this.combo = 0;
      const points = SHATTER_CONSOLATION;
      return this.finish(result, points);
    }

    const base =
      Math.floor(result.rotations) * ROTATION_POINTS +
      (result.upright ? UPRIGHT_BONUS : 0) +
      result.bounces * BOUNCE_POINTS +
      result.hoopCount * HOOP_POINTS +
      result.coinCount * COIN_POINTS +
      (result.burned ? BURN_BONUS : 0);

    const multiplier = 1 + Math.min(this.combo, MAX_COMBO_MULTIPLIER_STACKS) * COMBO_STEP;
    const points = Math.round(base * multiplier);
    this.combo += 1;
    return this.finish(result, points);
  }

  private finish(result: LandingResult, points: number): FlipResult {
    const flipResult: FlipResult = { ...result, points, combo: this.combo };
    this.last = flipResult;
    this.total += points;
    return flipResult;
  }
}
