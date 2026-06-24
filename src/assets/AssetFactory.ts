import * as THREE from 'three';
import { RAPIER } from '../core/Physics';
import { MATERIALS, type MaterialId, type MaterialPreset } from './materials';

export type ShapeId = 'brick' | 'can' | 'ball';

interface ShapeDef {
  id: ShapeId;
  label: string;
  /** Half-extents of the shape's bounding box, used by FX (e.g. shard scatter). */
  halfExtents: THREE.Vector3;
  createGeometry(): THREE.BufferGeometry;
  createColliderDesc(): RAPIER.ColliderDesc;
}

const SHAPES: Record<ShapeId, ShapeDef> = {
  brick: {
    id: 'brick',
    label: 'Brick',
    halfExtents: new THREE.Vector3(0.2, 0.5, 0.125),
    createGeometry: () => new THREE.BoxGeometry(0.4, 1.0, 0.25),
    createColliderDesc: () => RAPIER.ColliderDesc.cuboid(0.2, 0.5, 0.125),
  },
  can: {
    id: 'can',
    label: 'Can',
    halfExtents: new THREE.Vector3(0.25, 0.45, 0.25),
    createGeometry: () => new THREE.CylinderGeometry(0.25, 0.25, 0.9, 20),
    createColliderDesc: () => RAPIER.ColliderDesc.cylinder(0.45, 0.25),
  },
  ball: {
    id: 'ball',
    label: 'Ball',
    halfExtents: new THREE.Vector3(0.35, 0.35, 0.35),
    createGeometry: () => new THREE.SphereGeometry(0.35, 24, 16),
    createColliderDesc: () => RAPIER.ColliderDesc.ball(0.35),
  },
};

export const SHAPE_IDS = Object.keys(SHAPES) as ShapeId[];

export interface AssetBuild {
  shapeId: ShapeId;
  materialId: MaterialId;
  material: MaterialPreset;
  halfExtents: THREE.Vector3;
  geometry: THREE.BufferGeometry;
  colliderDesc: RAPIER.ColliderDesc;
}

/** Builds a fresh mesh geometry + collider descriptor for a shape/material combo. */
export function buildAsset(shapeId: ShapeId, materialId: MaterialId): AssetBuild {
  const shape = SHAPES[shapeId];
  const material = MATERIALS[materialId];
  const colliderDesc = shape
    .createColliderDesc()
    .setDensity(material.density)
    .setRestitution(material.restitution)
    .setFriction(material.friction);

  return {
    shapeId,
    materialId,
    material,
    halfExtents: shape.halfExtents,
    geometry: shape.createGeometry(),
    colliderDesc,
  };
}

export function shapeLabel(id: ShapeId): string {
  return SHAPES[id].label;
}

/** Half-extents of a shape's bounding box — used by the fusion workbench for face-snapping. */
export function shapeHalfExtents(id: ShapeId): THREE.Vector3 {
  return SHAPES[id].halfExtents.clone();
}
