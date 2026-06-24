const HIGH_SCORE_KEY = 'assetflip.highScore';

export function getHighScore(): number {
  return Number(localStorage.getItem(HIGH_SCORE_KEY) ?? 0);
}

/** Persists the score if it beats the current high score. Returns true if it's a new high score. */
export function setHighScoreIfBetter(score: number): boolean {
  if (score <= getHighScore()) return false;
  localStorage.setItem(HIGH_SCORE_KEY, String(score));
  return true;
}
