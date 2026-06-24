import * as THREE from 'three';
import { RAPIER } from '../core/Physics';
import { buildAsset, type ShapeId } from '../assets/AssetFactory';
import { MATERIALS, type MaterialId } from '../assets/materials';

/** One welded piece of a fused flipper, positioned in the compound's local space. */
export interface FusionPart {
  shapeId: ShapeId;
  materialId: MaterialId;
  offset: THREE.Vector3;
}

/**
 * A representative material summary for a (possibly multi-material) build, used by
 * gameplay/FX that only need a single set of properties: any part that shatters
 * makes the whole thing shatter, etc. Density is the part average for sound pitch.
 */
export interface BlendedMaterial {
  color: number;
  density: number;
  shatters: boolean;
  dents: boolean;
  burns: boolean;
}

export interface BuiltCompound {
  /** A group of child meshes, each placed at its part offset. Synced to the body each frame. */
  object: THREE.Group;
  /** One collider desc per part, translated to its (recentered) offset, ready for createCollider. */
  colliderDescs: RAPIER.ColliderDesc[];
  blended: BlendedMaterial;
  /** Overall half-extents of the recentered bounding box. */
  halfExtents: THREE.Vector3;
}

/** Convenience: wrap a single shape/material as a one-part compound at the origin. */
export function singlePart(shapeId: ShapeId, materialId: MaterialId): FusionPart[] {
  return [{ shapeId, materialId, offset: new THREE.Vector3() }];
}

/**
 * Builds the meshes + collider descriptors for a fused asset. The parts are
 * recentered on their combined bounding-box center so the body origin sits in the
 * middle of the structure (Rapier still derives the true center of mass from the
 * per-collider density/placement — an asymmetric build self-rights accordingly).
 */
export function buildCompound(parts: FusionPart[]): BuiltCompound {
  const built = parts.map((part) => ({ part, asset: buildAsset(part.shapeId, part.materialId) }));

  const min = new THREE.Vector3(Infinity, Infinity, Infinity);
  const max = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
  for (const { part, asset } of built) {
    min.min(part.offset.clone().sub(asset.halfExtents));
    max.max(part.offset.clone().add(asset.halfExtents));
  }
  const center = min.clone().add(max).multiplyScalar(0.5);

  const group = new THREE.Group();
  const colliderDescs: RAPIER.ColliderDesc[] = [];
  let shatters = false;
  let dents = false;
  let burns = false;
  let densitySum = 0;

  for (const { part, asset } of built) {
    const local = part.offset.clone().sub(center);

    const mesh = new THREE.Mesh(asset.geometry, new THREE.MeshStandardMaterial({ color: asset.material.color }));
    mesh.castShadow = true;
    mesh.position.copy(local);
    group.add(mesh);

    colliderDescs.push(asset.colliderDesc.setTranslation(local.x, local.y, local.z));

    const m = MATERIALS[part.materialId];
    shatters = shatters || m.shatters;
    dents = dents || m.dents;
    burns = burns || m.burns;
    densitySum += m.density;
  }

  const blended: BlendedMaterial = {
    color: MATERIALS[parts[0]!.materialId].color,
    density: densitySum / parts.length,
    shatters,
    dents,
    burns,
  };

  return {
    object: group,
    colliderDescs,
    blended,
    halfExtents: max.clone().sub(min).multiplyScalar(0.5),
  };
}
