import * as THREE from "three/webgpu";
import { abs, clamp, cos, exp, float, instancedBufferAttribute, length, mix, positionLocal,
  sin, smoothstep, sqrt, step, uniform, uv, vec3, vec4 } from "three/tsl";

export const CAM_Z = 4.2;
const STAR_Z = [.25, -.1, -.35, .1, -.25, .35, 0, -.3];
const R = Math.random;
const gauss = () => Math.sqrt(-2 * Math.log(R() || 1e-6)) * Math.cos(6.2832 * R());

export function createParticleSystem(N, { LOGO, STARS, LINES, GHOST }) {
  const m = document.createElement("canvas");
  m.width = 1000; m.height = 512;
  const ctx = m.getContext("2d");
  ctx.fill(new Path2D(LOGO), "evenodd");
  const px = ctx.getImageData(0, 0, 1000, 512).data, ink = [];
  for (let i = 0; i < 512000; i++) if (px[i * 4 + 3] > 128) ink.push(i);

  // f picks the group at random, so lowering the count thins every group evenly
  const seed = Array.from({ length: N }, () => ({
    r: [R(), R(), R(), R()], k: ink[R() * ink.length | 0],
    f: R(), u: R(), v: R(), a: gauss(), b: gauss()
  }));
  const attrs = [3, 3, 4, 4].map(n => new THREE.InstancedBufferAttribute(new Float32Array(N * n), n));
  const [aLogo, aEnd, aLook, aRand] = attrs.map(a => instancedBufferAttribute(a));

  const U = {
    time: uniform(0), g: uniform(0), c: uniform(0), flash: uniform(0), hot: uniform(-9),
    unit: uniform(1), s: uniform(.004), mouse: uniform(new THREE.Vector2(999, 999))
  };
  // start sphere is worked out on the GPU: WebGPU allows only 8 vertex buffers
  const theta = aRand.x.mul(6.2832), up = aRand.y.mul(2).sub(1);
  const ring = sqrt(float(1).sub(up.mul(up))), rad = aRand.z.mul(2.4).add(3.2);
  const aFrom = vec3(cos(theta).mul(ring), up.mul(.75), sin(theta).mul(ring)).mul(rad);
  const is = kind => step(abs(aLook.z.sub(kind)), float(.5));

  const k = clamp(U.g.mul(1.35).sub(aRand.z.mul(.35)), 0, 1);
  const g = k.mul(k).mul(k);
  const c = smoothstep(0, 1, clamp(U.c.mul(1.5).sub(aRand.x.mul(.5)), 0, 1));
  const hot = step(abs(aLook.w.sub(U.hot)), float(.5)).mul(c);
  const wave = sin(c.mul(3.14159));
  const swirl = vec3(
    sin(c.mul(3.14159).add(aRand.x.mul(6.28))).mul(.12),
    cos(c.mul(3.14159).add(aRand.y.mul(6.28))).mul(.12),
    wave.mul(.18)).mul(wave);
  const wobble = vec3(
    sin(U.time.mul(.8).add(aRand.x.mul(40))),
    cos(U.time.mul(.7).add(aRand.y.mul(40))),
    sin(U.time.mul(.5).add(aRand.z.mul(19))).mul(3)
  ).mul(U.s).mul(U.unit).mul(g).mul(is(3).mul(2).add(1));
  const p = mix(mix(aFrom, aLogo, g), aEnd, c).add(swirl).add(wobble);

  // pointer pushes particles aside
  const depth = float(CAM_Z).sub(p.z).div(CAM_Z);
  const reach = U.s.mul(U.unit).mul(depth);
  const away = p.xy.sub(U.mouse.mul(depth));
  const d = length(away).div(reach.mul(70));
  const push = away.div(length(away).add(.00001)).mul(exp(d.mul(d).negate()))
    .mul(reach.mul(28)).mul(float(1).sub(is(2).mul(c)));

  const size = aRand.w.mul(1.5).add(1).mul(U.unit).mul(mix(float(1), aLook.x, c))
    .mul(hot.mul(.5).add(1)).mul(U.s).mul(1.45);

  const twinkle = sin(U.time.mul(aRand.y.mul(2).add(1)).add(aRand.z.mul(30))).mul(.2).add(.8);
  const alpha = mix(aRand.w.mul(.55).add(.45), aLook.y.mul(twinkle), c)
    .mul(hot.mul(.9).add(1)).mul(U.flash.mul(1.6).add(1));
  const warm = mix(vec3(.95, .97, 1), vec3(1, .94, .8), aRand.y.mul(.45));
  const tint = mix(warm, vec3(.68, .8, 1), c.mul(step(float(.5), aRand.z)));
  const dist = length(uv().sub(.5).mul(2));
  const mask = clamp(smoothstep(.85, .2, dist).add(exp(dist.mul(dist).mul(-11)).mul(.11)), 0, 1);

  const material = new THREE.MeshBasicNodeMaterial({
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending
  });
  material.positionNode = vec3(p.xy.add(push), p.z).add(positionLocal.mul(size));
  material.colorNode = vec4(tint.mul(mask).mul(alpha), 1);

  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), material, N);
  mesh.frustumCulled = false;

  // screen pixels to world units, corrected for depth so the layout matches at rest
  function layout(W, H, unit, s, keepLinks) {
    const world = (x, y, z) => {
      const q = s * (CAM_Z - z) / CAM_Z;
      return [(x - W / 2) * q, (H / 2 - y) * q, z];
    };
    const pts = STARS.map(t => [-(t[0] - 284.16) * .809, -(t[1] - 36.18)]);
    const top = H * .16, bottom = H - 96, side = Math.max(62, W * .12);
    let sx = (W - 2 * side) / 8, sy = (bottom - top) / 7;
    sx = Math.min(sx, sy * 1.5); sy = Math.min(sy, sx * 1.7);
    const pos = pts.map(t => [W / 2 + t[0] * sx, (top + bottom) / 2 + t[1] * sy]);
    keepLinks(pos);

    const big = Math.min(W * .9, H * 1.3, 1100);
    const ghosts = Math.min(N * .25, big * 7) / N;
    U.unit.value = unit; U.s.value = s;

    seed.forEach((o, i) => {
      const lx = ((o.k % 1000) + o.u) / 1000 - .5;
      const ly = (((o.k / 1000 | 0) + o.v) / 512 - .5) * .512;
      const x = W / 2 + lx * big, y = H / 2 + ly * big;
      let end, size, alpha, kind, id = -9;

      if (o.f < ghosts) {               // the faint Lo. left behind
        end = world(x + o.a * 2 * unit, y + o.b * 2 * unit, -.5 + (o.r[0] - .5) * .2);
        size = o.r[1] > .97 ? 1.7 : .8; alpha = GHOST * (.6 + .9 * o.r[2]); kind = 4;
      } else if (o.f < ghosts + .2) {   // constellation lines
        const [a, b] = LINES[i % LINES.length], A = pos[a], B = pos[b];
        const t = .06 + .88 * o.u, j = o.a * (o.r[1] < .9 ? .8 : 5) * unit;
        const dx = B[0] - A[0], dy = B[1] - A[1], L = Math.hypot(dx, dy);
        end = world(A[0] + dx * t - dy / L * j, A[1] + dy * t + dx / L * j,
          STAR_Z[a] + (STAR_Z[b] - STAR_Z[a]) * t);
        size = .85; alpha = (a > 5 || b > 5) ? .2 : .42; kind = 1;
      } else if (o.f < ghosts + .4) {   // stars: core, halo, four rays
        id = i % 8;
        const w = STARS[id][2] * unit, r = o.r[1];
        let ox = o.a * 3 * w, oy = o.b * 3 * w;
        if (r > .7) { ox *= 4; oy *= 4; }
        if (r > .9) {
          const q = o.a * 11 * w;
          if (o.u < .5) { ox = q; oy = o.b * .4; } else { ox = o.b * .4; oy = q; }
        }
        end = world(pos[id][0] + ox, pos[id][1] + oy, STAR_Z[id]);
        size = r > .7 ? .7 : 1.2 * STARS[id][2]; alpha = r > .7 ? .28 : .7; kind = 2;
      } else {                          // background sky, spread deep
        end = world(o.u * W * 1.1 - W * .05, o.v * H * 1.1 - H * .05, .4 - o.r[3] * 3);
        size = o.r[1] > .995 ? 2.2 : .6; alpha = .05 + .3 * o.r[2] ** 4; kind = 3;
      }
      attrs[0].array.set(world(x, y, (o.r[1] - .5) * .06), i * 3);
      attrs[1].array.set(end, i * 3);
      attrs[2].array.set([size, alpha, kind, id], i * 4);
      attrs[3].array.set(o.r, i * 4);
    });
    attrs.forEach(a => a.needsUpdate = true);
    return pos.map((q, i) => new THREE.Vector3(...world(q[0], q[1], STAR_Z[i])));
  }

  const setActiveCount = ratio => mesh.count = Math.round(N * ratio);
  return { mesh, U, layout, setActiveCount };
}