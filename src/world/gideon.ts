import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export function buildGideon(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'npc-gideon-human';
  const inks = {
    ink: 0x192532,
    coat: 0x206065,
    jade: 0x369892,
    leather: 0x713f2d,
    brass: 0xeeb754,
    skin: 0xb96543,
    ivory: 0xefe4c8,
    shadow: 0xa39b88,
    seal: 0xb63833,
  };
  type Ink = keyof typeof inks;
  const parts = new Map<Ink, THREE.BufferGeometry[]>();
  function piece(
    c: Ink,
    geo: THREE.BufferGeometry,
    x: number,
    y: number,
    z: number,
    roll = 0,
    pitch = 0,
  ) {
    geo.rotateX(pitch);
    geo.rotateZ(roll);
    geo.translate(x, y, z);
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.computeVertexNormals();
    if (g !== geo) geo.dispose();
    if (!parts.has(c)) parts.set(c, []);
    parts.get(c)!.push(g);
  }
  function ring(
    c: Ink,
    x: number,
    y: number,
    z: number,
    a: number,
    b: number,
    h: number,
    depth: number,
    r = 0,
    p = 0,
  ) {
    piece(
      c,
      new THREE.CylinderGeometry(a, b, h, 8).rotateY(Math.PI / 8).scale(1, 1, depth),
      x,
      y,
      z,
      r,
      p,
    );
  }
  function block(
    c: Ink,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    r = 0,
    p = 0,
  ) {
    piece(c, new THREE.BoxGeometry(w, h, d), x, y, z, r, p);
  }
  for (const i of [-1, 1]) {
    ring('ink', i * 0.154, 0.41, 0, 0.135, 0.105, 0.64, 0.95);
    block('leather', i * 0.154, 0.099, 0.045, 0.222, 0.19, 0.34);
    ring('brass', i * 0.154, 0.234, 0, 0.119, 0.121, 0.04, 1);
  }
  ring('coat', 0, 0.67, -0.05, 0.285, 0.425, 0.57, 0.74);
  ring('ink', 0, 0.99, 0, 0.414, 0.285, 0.66, 0.62);
  ring('coat', 0, 1.19, -0.014, 0.49, 0.32, 0.376, 0.63);
  ring('leather', 0, 0.847, 0, 0.345, 0.34, 0.145, 0.693);
  block('brass', 0, 0.85, 0.223, 0.143, 0.125, 0.032, Math.PI / 4);
  block('ink', 0, 0.85, 0.245, 0.075, 0.076, 0.022, Math.PI / 4);
  block('leather', -0.054, 1.112, 0.222, 0.142, 0.669, 0.054, -0.81);
  ring('jade', 0, 1.356, -0.022, 0.268, 0.508, 0.223, 0.712, 0, 0.08);
  ring('brass', 0, 1.252, -0.017, 0.51, 0.504, 0.033, 0.714, 0, 0.08);
  for (const i of [-1, 1]) {
    ring('coat', i * 0.426, 1.16, 0.013, 0.144, 0.116, 0.38, 1, i * 0.17);
    ring('leather', i * 0.452, 1.042, 0.175, 0.12, 0.103, 0.327, 0.945, 0, -1.035);
    ring('brass', i * 0.452, 1.097, 0.252, 0.123, 0.122, 0.056, 0.99, 0, -1.035);
    ring('ink', i * 0.445, 1.155, 0.345, 0.104, 0.093, 0.176, 0.98, 0, -0.87);
    block('leather', i * 0.386, 1.192, 0.368, 0.07, 0.083, 0.097, i * 0.5);
  }
  ring('brass', -0.432, 1.346, 0.017, 0.12, 0.238, 0.156, 0.968, -0.29);
  ring('ink', -0.451, 1.286, 0.018, 0.241, 0.243, 0.033, 0.952, -0.29);
  block('brass', 0.26, 1.315, 0.276, 0.152, 0.152, 0.061, Math.PI / 4);
  block('seal', 0.26, 1.315, 0.316, 0.094, 0.094, 0.03, Math.PI / 4);
  ring('skin', 0, 1.65, 0.005, 0.221, 0.205, 0.42, 0.872);
  ring('shadow', 0, 1.617, -0.07, 0.237, 0.219, 0.421, 0.757);
  for (const i of [-1, 1]) {
    block('skin', i * 0.211, 1.603, 0.019, 0.071, 0.124, 0.088);
    block('ink', i * 0.086, 1.648, 0.181, 0.044, 0.034, 0.022);
    block('ivory', i * 0.092, 1.692, 0.19, 0.129, 0.037, 0.03, i * 0.14);
    block('shadow', i * 0.164, 1.536, 0.138, 0.057, 0.184, 0.066, -i * 0.233);
  }
  block('brass', 0.225, 1.533, 0.077, 0.043, 0.063, 0.039, Math.PI / 4);
  block('skin', 0, 1.599, 0.208, 0.064, 0.077, 0.078);
  ring('shadow', 0, 1.422, 0.112, 0.207, 0.08, 0.297, 0.75);
  ring('ivory', 0, 1.406, 0.181, 0.183, 0.024, 0.312, 0.646, 0, -0.19);
  for (const i of [-1, 1])
    block('ivory', i * 0.076, 1.526, 0.245, 0.18, 0.061, 0.055, -i * 0.306);
  ring('brass', 0, 1.275, 0.212, 0.081, 0.064, 0.041, 0.86);
  ring('ink', 0, 1.82, -0.011, 0.251, 0.274, 0.171, 0.947, -0.054);
  ring('jade', -0.014, 1.913, -0.017, 0.147, 0.267, 0.105, 0.96, 0.102);
  ring('brass', 0, 1.76, 0.004, 0.269, 0.269, 0.029, 0.953, -0.053);
  block('brass', -0.036, 1.853, 0.241, 0.111, 0.111, 0.031, Math.PI / 4);
  block('seal', -0.036, 1.853, 0.262, 0.065, 0.065, 0.017, Math.PI / 4);
  for (const [name, geos] of parts) {
    const geo = mergeGeometries(geos);
    const material = new THREE.MeshStandardMaterial({
      color: inks[name],
      flatShading: true,
      roughness: name === 'brass' ? 0.42 : 0.91,
      metalness: name === 'brass' ? 0.32 : 0,
    });
    const mesh = new THREE.Mesh(geo, material);
    mesh.name = 'gideon_' + name;
    mesh.castShadow = true;
    group.add(mesh);
    geos.forEach((g) => g.dispose());
  }
  return group;
}
