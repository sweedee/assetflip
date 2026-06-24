import * as THREE from 'three';
import { SHAPE_IDS, shapeLabel, type ShapeId } from '../assets/AssetFactory';
import { MATERIAL_IDS, MATERIALS, type MaterialId } from '../assets/materials';

export interface HudCallbacks {
  onSelectShape: (id: ShapeId) => void;
  onSelectMaterial: (id: MaterialId) => void;
  onToggleMute: () => void;
  onOpenWorkbench: () => void;
}

/** HTML/CSS overlay: score, combo, result breakdown, asset picker, drag power bar/aim line, mute toggle. */
export class Hud {
  private readonly scoreEl: HTMLElement;
  private readonly highScoreEl: HTMLElement;
  private readonly comboEl: HTMLElement;
  private readonly resultEl: HTMLElement;
  private readonly fpsEl: HTMLElement;
  private readonly muteBtn: HTMLElement;
  private readonly fuseBtn: HTMLElement;
  private readonly powerBarWrap: HTMLElement;
  private readonly powerBarFill: HTMLElement;
  private readonly aimLine: HTMLElement;
  private readonly shapeButtons: Map<ShapeId, HTMLElement> = new Map();
  private readonly materialButtons: Map<MaterialId, HTMLElement> = new Map();

  constructor(root: HTMLElement, callbacks: HudCallbacks) {
    const shapeButtonsHtml = SHAPE_IDS.map((id) => `<button class="picker-btn" data-shape="${id}">${shapeLabel(id)}</button>`).join('');
    const materialButtonsHtml = MATERIAL_IDS.map(
      (id) => `<button class="picker-btn" data-material="${id}" style="--swatch:#${MATERIALS[id].color.toString(16).padStart(6, '0')}">${MATERIALS[id].label}</button>`,
    ).join('');

    root.innerHTML = `
      <div class="stat" id="score-stat">Score: 0</div>
      <div class="stat" id="highscore-stat" style="top: 44px; font-size: 14px; opacity: 0.7;"></div>
      <div class="stat" id="combo-stat" style="top: 68px; font-size: 14px; color: #facc15;"></div>
      <div class="stat" id="result-stat" style="top: 96px; font-size: 16px; opacity: 0.9;"></div>
      <div class="stat" id="fps-stat" style="top: 16px; left: auto; right: 56px;">-- fps</div>
      <button id="mute-btn" title="Mute">🔊</button>
      <div id="asset-picker">
        <div class="picker-row">${shapeButtonsHtml}</div>
        <div class="picker-row">${materialButtonsHtml}</div>
        <button id="fuse-btn" class="picker-btn">🔧 Fuse parts</button>
      </div>
      <div id="power-bar-wrap"><div id="power-bar-fill"></div></div>
      <div id="aim-line"></div>
    `;

    this.scoreEl = root.querySelector('#score-stat')!;
    this.highScoreEl = root.querySelector('#highscore-stat')!;
    this.comboEl = root.querySelector('#combo-stat')!;
    this.resultEl = root.querySelector('#result-stat')!;
    this.fpsEl = root.querySelector('#fps-stat')!;
    this.muteBtn = root.querySelector('#mute-btn')!;
    this.fuseBtn = root.querySelector('#fuse-btn')!;
    this.powerBarWrap = root.querySelector('#power-bar-wrap')!;
    this.powerBarFill = root.querySelector('#power-bar-fill')!;
    this.aimLine = root.querySelector('#aim-line')!;

    for (const id of SHAPE_IDS) {
      const btn = root.querySelector<HTMLElement>(`[data-shape="${id}"]`)!;
      this.shapeButtons.set(id, btn);
      btn.addEventListener('click', () => callbacks.onSelectShape(id));
    }
    for (const id of MATERIAL_IDS) {
      const btn = root.querySelector<HTMLElement>(`[data-material="${id}"]`)!;
      this.materialButtons.set(id, btn);
      btn.addEventListener('click', () => callbacks.onSelectMaterial(id));
    }
    this.muteBtn.addEventListener('click', callbacks.onToggleMute);
    this.fuseBtn.addEventListener('click', callbacks.onOpenWorkbench);
  }

  setScore(score: number): void {
    this.scoreEl.textContent = `Score: ${score}`;
  }

  setHighScore(score: number): void {
    this.highScoreEl.textContent = `Best: ${score}`;
  }

  setCombo(combo: number): void {
    this.comboEl.textContent = combo > 0 ? `Combo x${combo}` : '';
  }

  setFps(fps: number): void {
    this.fpsEl.textContent = `${fps} fps`;
  }

  showResult(text: string): void {
    this.resultEl.textContent = text;
  }

  setSelectedShape(id: ShapeId): void {
    for (const [shapeId, btn] of this.shapeButtons) btn.classList.toggle('selected', shapeId === id);
  }

  setSelectedMaterial(id: MaterialId): void {
    for (const [materialId, btn] of this.materialButtons) btn.classList.toggle('selected', materialId === id);
  }

  setMuted(muted: boolean): void {
    this.muteBtn.textContent = muted ? '🔇' : '🔊';
  }

  setPickerEnabled(enabled: boolean): void {
    const root = this.powerBarWrap.parentElement!;
    root.querySelector('#asset-picker')!.classList.toggle('disabled', !enabled);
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
