import type { SceneDraft } from './sceneModel.ts';

export const SCENE_ORBIT_DURATION_MS = 6000;

export function sceneOrbitCamera(camera: SceneDraft['camera'], elapsedMs: number): SceneDraft['camera'] {
  if (!Number.isFinite(elapsedMs) || elapsedMs <= 0) return camera;
  const offset = elapsedMs % SCENE_ORBIT_DURATION_MS * 360 / SCENE_ORBIT_DURATION_MS;
  if (offset === 0) return camera;
  return { ...camera, azimuth: (camera.azimuth + offset) % 360 };
}
