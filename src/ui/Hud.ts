import * as THREE from 'three';

/** HTML/CSS overlay: score, last-flip result, drag power bar, and an aim line. Plain DOM — simpler than an in-canvas GUI for this. */
export class Hud {
  private readonly scoreEl: HTMLElement;
  private readonly resultEl: HTMLElement;
  private readonly fpsEl: HTMLElement;
  private readonly powerBarWrap: HTMLElement;
  private readonly powerBarFill: HTMLElement;
  private readonly aimLine: HTMLElement;

  constructor(root: HTMLElement) {
    root.innerHTML = `
      <div class="stat" id="score-stat">Score: 0</div>
      <div class="stat" id="result-stat" style="top: 48px; font-size: 16px; opacity: 0.85;"></div>
      <div class="stat" id="fps-stat" style="top: 16px; left: auto; right: 16px;">-- fps</div>
      <div id="power-bar-wrap"><div id="power-bar-fill"></div></div>
      <div id="aim-line"></div>
    `;
    this.scoreEl = root.querySelector('#score-stat')!;
    this.resultEl = root.querySelector('#result-stat')!;
    this.fpsEl = root.querySelector('#fps-stat')!;
    this.powerBarWrap = root.querySelector('#power-bar-wrap')!;
    this.powerBarFill = root.querySelector('#power-bar-fill')!;
    this.aimLine = root.querySelector('#aim-line')!;
  }

  setScore(score: number): void {
    this.scoreEl.textContent = `Score: ${score}`;
  }

  setFps(fps: number): void {
    this.fpsEl.textContent = `${fps} fps`;
  }

  showResult(text: string): void {
    this.resultEl.textContent = text;
  }

  updateDrag(active: boolean, power: number, start: THREE.Vector2, drag: THREE.Vector2): void {
    this.powerBarWrap.style.display = active ? 'block' : 'none';
    this.powerBarFill.style.width = `${Math.round(power * 100)}%`;

    this.aimLine.style.display = active ? 'block' : 'none';
    if (active) {
      const length = drag.length();
      const angle = Math.atan2(drag.y, drag.x);
      this.aimLine.style.left = `${start.x}px`;
      this.aimLine.style.top = `${start.y}px`;
      this.aimLine.style.width = `${length}px`;
      this.aimLine.style.transform = `rotate(${angle}rad)`;
    }
  }
}
