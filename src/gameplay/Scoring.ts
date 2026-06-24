export interface FlipResult {
  rotations: number;
  upright: boolean;
  points: number;
}

const ROTATION_POINTS = 100;
const UPRIGHT_BONUS = 250;

/** Tracks cumulative score across flips and turns a landing into a points breakdown. */
export class Scoring {
  total = 0;
  last: FlipResult | null = null;

  recordFlip(rotations: number, upright: boolean): FlipResult {
    const points = Math.floor(rotations) * ROTATION_POINTS + (upright ? UPRIGHT_BONUS : 0);
    const result: FlipResult = { rotations, upright, points };
    this.last = result;
    this.total += points;
    return result;
  }
}
