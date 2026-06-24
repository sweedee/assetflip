import * as THREE from 'three';
import { SHAPE_IDS, shapeLabel, shapeHalfExtents, type ShapeId } from '../assets/AssetFactory';
import { MATERIAL_IDS, MATERIALS, type MaterialId } from '../assets/materials';
import { buildCompound, type FusionPart } from './CompoundAsset';

export interface WorkbenchCallbacks {
  /** The player welds the current build and takes it into the level. */
  onApply: (parts: FusionPart[]) => void;
  /** The player backs out without changing their flipper. */
  onExit: () => void;
}

type Axis = 'x' | 'y' | 'z';

const DIRECTIONS: { label: string; axis: Axis; sign: 1 | -1 }[] = [
  { label: 'Up', axis: 'y', sign: 1 },
  { label: 'Down', axis: 'y', sign: -1 },
  { label: 'Left', axis: 'x', sign: -1 },
  { label: 'Right', axis: 'x', sign: 1 },
  { label: 'Front', axis: 'z', sign: 1 },
  { label: 'Back', axis: 'z', sign: -1 },
];

const MAX_PARTS = 6;

/**
 * The fusion workbench: build a compound flipper by snapping primitives face-to-face,
 * preview it spinning on a turntable, then weld it and take it into the level.
 */
export class Workbench {
  active = false;

  private readonly root: HTMLElement;
  private readonly scene: THREE.Scene;
  private readonly anchor: THREE.Vector3;
  private readonly callbacks: WorkbenchCallbacks;

  private readonly shapeButtons = new Map<ShapeId, HTMLElement>();
  private readonly materialButtons = new Map<MaterialId, HTMLElement>();
  private readonly countEl: HTMLElement;

  private parts: FusionPart[] = [];
  private shapeId: ShapeId = 'brick';
  private materialId: MaterialId = 'metal';
  private preview: THREE.Group | null = null;
  private spin = 0;

  constructor(root: HTMLElement, scene: THREE.Scene, anchor: THREE.Vector3, callbacks: WorkbenchCallbacks) {
    this.root = root;
    this.scene = scene;
    this.anchor = anchor.clone();
    this.callbacks = callbacks;

    const shapeHtml = SHAPE_IDS.map((id) => `<button class="picker-btn" data-wb-shape="${id}">${shapeLabel(id)}</button>`).join('');
    const materialHtml = MATERIAL_IDS.map(
      (id) => `<button class="picker-btn" data-wb-material="${id}" style="--swatch:#${MATERIALS[id].color.toString(16).padStart(6, '0')}">${MATERIALS[id].label}</button>`,
    ).join('');
    const dirHtml = DIRECTIONS.map((d, i) => `<button class="picker-btn" data-wb-dir="${i}">+ ${d.label}</button>`).join('');

    root.innerHTML = `
      <div id="workbench-panel">
        <div class="wb-title">🔧 Fusion Workbench</div>
        <div class="wb-hint">Pick a shape + material, then snap it onto your build.</div>
        <div class="picker-row">${shapeHtml}</div>
        <div class="picker-row">${materialHtml}</div>
        <div class="wb-section">Snap a new part</div>
        <div class="wb-dir-grid">${dirHtml}</div>
        <div class="wb-count" id="wb-count">1 part</div>
        <div class="wb-actions">
          <button class="wb-action" id="wb-undo">Undo</button>
          <button class="wb-action" id="wb-clear">Clear</button>
          <button class="wb-action" id="wb-exit">Cancel</button>
          <button class="wb-action wb-primary" id="wb-apply">Flip it! →</button>
        </div>
      </div>
    `;

    this.countEl = root.querySelector('#wb-count')!;

    for (const id of SHAPE_IDS) {
      const btn = root.querySelector<HTMLElement>(`[data-wb-shape="${id}"]`)!;
      this.shapeButtons.set(id, btn);
      btn.addEventListener('click', () => this.selectShape(id));
    }
    for (const id of MATERIAL_IDS) {
      const btn = root.querySelector<HTMLElement>(`[data-wb-material="${id}"]`)!;
      this.materialButtons.set(id, btn);
      btn.addEventListener('click', () => this.selectMaterial(id));
    }
    root.querySelectorAll<HTMLElement>('[data-wb-dir]').forEach((btn) => {
      const i = Number(btn.dataset.wbDir);
      btn.addEventListener('click', () => this.addPart(DIRECTIONS[i]!.axis, DIRECTIONS[i]!.sign));
    });
    root.querySelector('#wb-undo')!.addEventListener('click', () => this.undo());
    root.querySelector('#wb-clear')!.addEventListener('click', () => this.clear());
    root.querySelector('#wb-exit')!.addEventListener('click', () => this.callbacks.onExit());
    root.querySelector('#wb-apply')!.addEventListener('click', () => this.callbacks.onApply(this.parts.map((p) => ({ ...p, offset: p.offset.clone() }))));

    root.style.display = 'none';
  }

  /** Open the workbench, seeding the build from the player's current single asset. */
  open(seedShape: ShapeId, seedMaterial: MaterialId): void {
    this.active = true;
    this.shapeId = seedShape;
    this.materialId = seedMaterial;
    this.parts = [{ shapeId: seedShape, materialId: seedMaterial, offset: new THREE.Vector3() }];
    this.spin = 0;
    this.root.style.display = 'block';
    this.refreshSelections();
    this.rebuildPreview();
  }

  close(): void {
    this.active = false;
    this.root.style.display = 'none';
    this.disposePreview();
  }

  /** Spin the preview turntable; call each render frame while active. */
  update(dt: number): void {
    if (!this.active || !this.preview) return;
    this.spin += dt * 0.8;
    this.preview.rotation.y = this.spin;
  }

  private selectShape(id: ShapeId): void {
    this.shapeId = id;
    this.refreshSelections();
  }

  private selectMaterial(id: MaterialId): void {
    this.materialId = id;
    this.refreshSelections();
  }

  private addPart(axis: Axis, sign: 1 | -1): void {
    if (this.parts.length >= MAX_PARTS) return;
    const last = this.parts[this.parts.length - 1]!;
    const lastHe = shapeHalfExtents(last.shapeId);
    const newHe = shapeHalfExtents(this.shapeId);
    const offset = last.offset.clone();
    offset[axis] += sign * (lastHe[axis] + newHe[axis]);
    this.parts.push({ shapeId: this.shapeId, materialId: this.materialId, offset });
    this.rebuildPreview();
  }

  private undo(): void {
    if (this.parts.length <= 1) return;
    this.parts.pop();
    this.rebuildPreview();
  }

  private clear(): void {
    this.parts = [{ shapeId: this.shapeId, materialId: this.materialId, offset: new THREE.Vector3() }];
    this.rebuildPreview();
  }

  private refreshSelections(): void {
    for (const [id, btn] of this.shapeButtons) btn.classList.toggle('selected', id === this.shapeId);
    for (const [id, btn] of this.materialButtons) btn.classList.toggle('selected', id === this.materialId);
  }

  private rebuildPreview(): void {
    this.disposePreview();
    const built = buildCompound(this.parts);
    built.object.position.copy(this.anchor);
    built.object.rotation.y = this.spin;
    this.scene.add(built.object);
    this.preview = built.object;
    this.countEl.textContent = `${this.parts.length} part${this.parts.length > 1 ? 's' : ''}`;
  }

  private disposePreview(): void {
    if (!this.preview) return;
    this.scene.remove(this.preview);
    this.preview.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        (child.material as THREE.Material).dispose();
      }
    });
    this.preview = null;
  }
}
