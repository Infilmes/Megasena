import assert from 'node:assert/strict';
import test from 'node:test';
import { PerspectiveCamera, Vector3 } from 'three';
import { addSceneObject, blankScene, cameraPosition } from './sceneModel.ts';
import { SCENE_ORBIT_DURATION_MS, sceneOrbitCamera } from './sceneOrbit.ts';

test('the Scene Animation orbit changes the rendered camera direction and returns to the saved view', () => {
  const scene = addSceneObject(blankScene(), 'cube', 'cube');
  scene.camera = { azimuth: 0, elevation: 20, distance: 7, target: [1, 0, 0] };
  const saved = JSON.stringify(scene);
  const lens = new PerspectiveCamera(45, 9 / 16, 0.1, 100);
  const projectedVertex = (timeMs: number) => {
    const view = sceneOrbitCamera(scene.camera, timeMs);
    lens.position.set(...cameraPosition(view));
    lens.lookAt(...view.target!);
    lens.updateMatrixWorld();
    return new Vector3(0.5, 0.5, 0.5).project(lens).toArray();
  };
  const start = projectedVertex(0);
  const quarter = projectedVertex(SCENE_ORBIT_DURATION_MS / 4);
  assert.notDeepEqual(quarter, start);
  assert.deepEqual(projectedVertex(SCENE_ORBIT_DURATION_MS), start);
  assert.deepEqual(projectedVertex(SCENE_ORBIT_DURATION_MS * 1.25), quarter);
  assert.equal(JSON.stringify(scene), saved);
  assert.equal(sceneOrbitCamera(scene.camera, Number.NaN), scene.camera);
});
