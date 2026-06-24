export type MaterialId = 'metal' | 'wood' | 'glass' | 'rubber' | 'plastic' | 'stone';

export interface MaterialPreset {
  id: MaterialId;
  label: string;
  color: number;
  /** Relative density (Rapier mass = density * collider volume) — ratios matter more than real-world units. */
  density: number;
  restitution: number;
  friction: number;
  shatters: boolean; // glass-like: breaks apart on a hard enough impact
  burns: boolean; // wood-like: scorches/ignites near fire
  dents: boolean; // metal-like: squashes visually on a hard impact
}

export const MATERIALS: Record<MaterialId, MaterialPreset> = {
  metal: {
    id: 'metal',
    label: 'Metal',
    color: 0x9aa5ad,
    density: 7.8,
    restitution: 0.05,
    friction: 0.6,
    shatters: false,
    burns: false,
    dents: true,
  },
  wood: {
    id: 'wood',
    label: 'Wood',
    color: 0x8b5a2b,
    density: 0.6,
    restitution: 0.2,
    friction: 0.7,
    shatters: false,
    burns: true,
    dents: false,
  },
  glass: {
    id: 'glass',
    label: 'Glass',
    color: 0xaee4f4,
    density: 2.5,
    restitution: 0.1,
    friction: 0.3,
    shatters: true,
    burns: false,
    dents: false,
  },
  rubber: {
    id: 'rubber',
    label: 'Rubber',
    color: 0x2b2b2b,
    density: 1.1,
    restitution: 0.85,
    friction: 0.9,
    shatters: false,
    burns: false,
    dents: false,
  },
  plastic: {
    id: 'plastic',
    label: 'Plastic',
    color: 0xf4d35e,
    density: 0.9,
    restitution: 0.4,
    friction: 0.4,
    shatters: false,
    burns: false,
    dents: false,
  },
  stone: {
    id: 'stone',
    label: 'Stone',
    color: 0x77807a,
    density: 2.7,
    restitution: 0.05,
    friction: 0.8,
    shatters: false,
    burns: false,
    dents: false,
  },
};

export const MATERIAL_IDS = Object.keys(MATERIALS) as MaterialId[];
