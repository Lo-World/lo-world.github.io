import * as THREE from "three/webgpu";
import { createEngineRenderer } from "./Renderer.js";
import { createEngineCamera } from "./Camera.js";
import { createParticleSystem, CAM_Z } from "../particles/ParticleSystem.js";

// ===== SETTINGS =====
const GHOST = 0.30;   // how visible the big Lo. is behind the stars (0 to 1)

// Your Lo. logo, traced from logo.png (1000 x 512)
const LOGO = "M996 456 989 445 978 437 968 436 956 442 931 462 920 496 949 507 967 503 987 489 998 477 999 464ZM839 385 839 400 836 417 821 435 807 445 782 456 730 469 672 477 643 475 593 459 576 448 569 438 570 429 579 415 600 394 641 363 671 347 757 329 769 329 786 333 818 353 833 370ZM869 386 860 358 843 326 829 314 807 303 780 294 728 297 657 315 630 327 614 337 539 406 530 424 530 439 537 458 550 473 588 496 615 505 640 510 665 512 695 509 794 485 826 473 845 463 857 451 865 432 869 412ZM128 5 99 101 36 346 0 466 19 479 41 489 86 494 134 495 346 480 476 488 473 469 359 450 202 451 129 459 95 460 68 455 52 444 48 430 151 23 141 0Z";

// Lyra: [right ascension, declination, glow size], same order as the links
const STARS = [[279.23,38.78,1.7],[281.08,39.67,1.1],[281.19,37.61,1.1],[283.63,36.90,1.1],[282.52,33.36,1.15],[284.74,32.69,1.2],[288.44,39.15,.6],[289.09,38.13,.6]];
const LINES = [[0,1],[0,2],[1,2],[2,3],[3,5],[5,4],[4,2],[3,7],[7,6]];

const links = [...document.querySelectorAll("nav a")];
links.forEach(a => { a.target = "_blank"; a.rel = "noopener"; });
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const clamp = x => Math.min(Math.max(x, 0), 1);
const PARALLAX = still ? 0 : .14;

// nudge any logo that would run off the side of the screen
function keepOnScreen() {
  links.forEach(a => {
    const s = a.querySelector("span");
    s.style.translate = "0px";
    const r = s.getBoundingClientRect();
    s.style.translate = Math.max(8 - r.left, 0) - Math.max(r.right - (innerWidth - 8), 0) + "px";
  });
}

async function init() {
  const renderer = await createEngineRenderer(document.getElementById("stage"), 1.5);
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // keeps your original colours
  const scene = new THREE.Scene();
  const camera = createEngineCamera();
  const N = Math.min(innerWidth, innerHeight) < 600 ? 26000 : 50000;
  const particles = createParticleSystem(N, { LOGO, STARS, LINES, GHOST });
  const U = particles.U;
  scene.add(particles.mesh);

  let W, H, s, stars;
  function layout() {
    W = innerWidth; H = innerHeight;
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
    renderer.setSize(W, H);
    s = 2 * CAM_Z * Math.tan(camera.fov * Math.PI / 360) / H;
    stars = particles.layout(W, H, Math.max(.8, Math.min(W, H) / 850), s, pos => {
      links.forEach((a, i) => { a.style.left = pos[i][0] + "px"; a.style.top = pos[i][1] + "px"; });
      keepOnScreen();
    });
  }

  let hot = -9, skip = still ? 20 : 0, last = performance.now(), camT = 0, slow = 0, quality = 1;
  const t0 = last, v = new THREE.Vector3();
  const away = () => U.mouse.value.set(999, 999);

  links.forEach((a, i) => {
    ["pointerenter", "focus"].forEach(e => a.addEventListener(e, () => hot = i));
    ["pointerleave", "blur"].forEach(e => a.addEventListener(e, () => hot = -9));
    a.querySelector("img").addEventListener("load", keepOnScreen);
  });
  addEventListener("pointermove", e => U.mouse.value.set((e.clientX - W / 2) * s, (H / 2 - e.clientY) * s));
  addEventListener("pointerup", e => { if (e.pointerType !== "mouse") away(); });
  document.addEventListener("pointerleave", away);
  addEventListener("pointerdown", () => {          // tap to skip the intro
    const t = (performance.now() - t0) / 1000 + skip;
    if (t < 3.8) skip += 3.8 - t;
  });
  addEventListener("keydown", e => { if (e.key === "Tab") skip = Math.max(skip, 20); });
  addEventListener("resize", layout);
  layout();

  renderer.setAnimationLoop(() => {
    const now = performance.now(), dt = Math.min(.1, (now - last) / 1000);
    last = now;
    // auto quality: draw fewer particles if frames stay slow
    slow = dt > .033 ? slow + 1 : Math.max(0, slow - 1);
    if (slow >= 12 && quality > .4) { particles.setActiveCount(quality -= .15); slow = 0; }

    const t = (now - t0) / 1000 + skip;
    const c = clamp((t - 3.8) / 2.6);
    document.body.classList.toggle("on", c > .75);
    U.time.value = still ? 0 : t;
    U.g.value = clamp((t - .2) / 2.4);
    U.c.value = c;
    U.hot.value = hot;
    U.flash.value = t > 2.5 ? Math.exp(-(t - 2.5) * 3.5) : 0;

    if (hot < 0) camT += dt;   // hold the camera while a link is hovered
    camera.position.set(Math.sin(camT * .35) * PARALLAX, Math.sin(camT * .25) * PARALLAX * .5, CAM_Z);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    stars.forEach((star, i) => {   // links follow their stars in 3D
      v.copy(star).project(camera);
      links[i].style.left = (v.x + 1) / 2 * W + "px";
      links[i].style.top = (1 - v.y) / 2 * H + "px";
    });
    renderer.render(scene, camera);
  });
}

init().catch(err => { console.error(err); document.body.className = "nogl"; });
