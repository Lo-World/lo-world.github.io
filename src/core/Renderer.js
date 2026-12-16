import * as THREE from "three/webgpu";

export async function createEngineRenderer(container, maxDpr = 1.5) {
  const renderer = new THREE.WebGPURenderer({
    antialias: false,
    powerPreference: "high-performance"
  });

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setClearColor(0x020204, 1);

  container.innerHTML = "";
  container.appendChild(renderer.domElement);

  await renderer.init();
  return renderer;
}
