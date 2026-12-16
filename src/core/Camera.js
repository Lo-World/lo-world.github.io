import * as THREE from "three/webgpu";

export function createEngineCamera() {
  const camera = new THREE.PerspectiveCamera(
    45,
    window.innerWidth / window.innerHeight,
    0.1,
    100
  );
  camera.position.set(0, 0, 4.2);
  camera.lookAt(0, 0, 0);
  return camera;
}
