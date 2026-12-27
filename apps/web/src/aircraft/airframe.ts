// SPDX-License-Identifier: MIT
// Original Flight 404 twinjet. +Z is forward, Y is up. One unit is roughly 2 m.
import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

function surface(vertices: number[], uv: number[], width: number, reverse = false) {
  const geom = new T.BufferGeometry();
  const indices: number[] = [];
  for (let i = 0; i < vertices.length / 3 - width; i++) {
    if ((i + 1) % width === 0) continue;
    const j = i + width;
    if (reverse) indices.push(i, j, i + 1, i + 1, j, j + 1);
    else indices.push(i, i + 1, j, i + 1, j + 1, j);
  }
  geom.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
  geom.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

// Stations describe longitudinal position, radius and vertical displacement.
// The upswept tail and drooped radome have independent centre lines.
export function loft(stations: number[][], segments = 64) {
  const v: number[] = [],
    uv: number[] = [];
  for (const [z, r, y = 0] of stations) {
    for (let i = 0; i <= segments; i++) {
      const a = (i * 2 * Math.PI) / segments;
      v.push(-r * Math.sin(a), y - r * Math.cos(a), z);
      uv.push((z + 10) / 20, i / segments);
    }
  }
  return surface(v, uv, segments + 1, true);
}

const sections = [
  [-10, 0.045, 0.65],
  [-9.75, 0.14, 0.64],
  [-9, 0.31, 0.55],
  [-8, 0.58, 0.37],
  [-7, 0.82, 0.18],
  [-6, 0.995, 0.04],
  [-5, 1.05],
  [-4.65, 1.05],
  [0, 1.05],
  [6.25, 1.05],
  [6.7, 1.05],
  [7.45, 1.02],
  [8, 0.96, -0.035],
  [8.48, 0.847, -0.095],
  [8.87, 0.709, -0.18],
  [9.3, 0.562, -0.22],
  [9.62, 0.43, -0.24],
  [9.87, 0.268, -0.245],
  [9.97, 0.15, -0.24],
  [10, 0, -0.24],
];
const profile = new T.CatmullRomCurve3(sections.map(([z, r, y = 0]) => new T.Vector3(z, r, y)));
export const hull = loft(profile.getPoints(108).map((p) => p.toArray()));
// Wrap each oval onto the skin. The window reveals have a separate specular response.
function windows(radius: number, inset: number) {
  const rings: T.BufferGeometry[] = [];
  for (const side of [-1, 1])
    for (let i = 0; i < 29; i++) {
      const z = -4.82 + i * 0.38;
      const shape = new T.Shape();
      shape.absellipse(0, 0, radius, radius * 1.38, 0, Math.PI * 2, false, 0);
      const g = new T.ShapeGeometry(shape, 10);
      const a = g.attributes.position;
      for (let j = 0; j < a.count; j++) {
        const y = 0.135 + a.getY(j);
        a.setXYZ(j, side * (Math.sqrt(1.05 ** 2 - y * y) + inset), y, z + a.getX(j));
      }
      g.computeVertexNormals();
      rings.push(g);
    }
  return mergeGeometries(rings);
}
export const reveals = windows(0.089, 0.005);
export const panes = windows(0.073, 0.009);

export const nacelle = loft(
  [
    [-1.04, 0.43],
    [-0.78, 0.57],
    [-0.42, 0.643],
    [0.58, 0.67],
    [0.87, 0.65],
    [0.98, 0.61],
    [0.99, 0.55],
    [0.9, 0.527],
    [0.57, 0.51],
  ],
  64,
);

// Continuous swept, cambered airfoils, including the blended tip extension.
function foil(stations: number[][]) {
  const v: number[] = [],
    uv: number[] = [];
  for (const [x, y, z, chord, thickness] of stations) {
    for (let i = 0; i <= 24; i++) {
      const a = (i * Math.PI) / 12;
      const t = (1 - Math.cos(a)) / 2;
      const h = thickness * (Math.sin(a) * (1 - 0.78 * t) + 0.16 * Math.sin(a) ** 2);
      v.push(x, y + h, z - chord * t);
      uv.push(x / 9.5, 1 - t);
    }
  }
  return surface(v, uv, 25, true);
}

export const wing = foil([
  [0.68, -0.39, 2.5, 5.15, 0.27],
  [2, -0.37, 1.72, 4.1, 0.221],
  [4.4, -0.18, 0.35, 2.52, 0.155],
  [8.65, 0.24, -2.04, 1.08, 0.067],
  [8.92, 0.32, -2.18, 0.99, 0.06],
  [9.08, 0.47, -2.33, 0.89, 0.05],
  [9.24, 0.89, -2.71, 0.63, 0.035],
  [9.43, 1.48, -3.28, 0.27, 0.008],
]);
export const stabilizer = foil([
  [0, 0.52, -6.75, 2.65, 0.154],
  [3.84, 1, -8.95, 0.8, 0.055],
  [3.93, 1, -9.06, 0.65, 0.01],
]);
export const fin = foil([
  [0, 0, -4.87, 4.3, 0.155],
  [1, 0, -6.32, 2.95, 0.12],
  [3.16, 0, -8.56, 1.1, 0.067],
  [3.22, 0, -8.68, 1, 0.008],
])
  .rotateZ(Math.PI / 2)
  .translate(0, 0.54, 0);

// Project paint onto each side in fin coordinates.
for (let i = 0; i < fin.attributes.position.count; i++) {
  const a = fin.attributes.position;
  fin.attributes.uv.setXY(i, (-a.getZ(i) - 4.8) / 5, (a.getY(i) - 0.54) / 3.22);
}
export const pylon = foil([
  [0, 0, 2.34, 1.54, 0.19],
  [0.46, 0, 1.92, 2.55, 0.16],
  [0.74, 0, 1.18, 2.12, 0.09],
])
  .rotateZ(Math.PI / 2)
  .translate(0, -0.92, 0);
export const exhaust = loft([
  [-1.86, 0],
  [-1.62, 0.135],
  [-1.29, 0.235],
  [-1.24, 0.36],
  [-1.1, 0.395],
  [-0.88, 0.43],
]);
export const strut = loft(
  [
    [-0.94, 0.045],
    [-0.8, 0.06],
    [-0.78, 0.087],
    [-0.54, 0.087],
    [-0.52, 0.063],
    [0.36, 0.06],
    [0.4, 0.088],
    [0.9, 0.088],
  ],
  12,
).rotateX(-Math.PI / 2);
export const hub = loft(
  [
    [-0.085, 0.12],
    [-0.078, 0.14],
    [0.078, 0.14],
    [0.09, 0.12],
    [0.074, 0.09],
    [0.074, 0.045],
    [0.094, 0.04],
    [0.095, 0],
  ],
  24,
);
export const gearDoor = foil([
  [0, 0, 0.5, 1.16, 0.053],
  [0.1, 0, 0.46, 1.09, 0.047],
  [0.57, 0, 0.28, 0.78, 0.031],
  [0.62, 0, 0.22, 0.64, 0.01],
]).rotateZ(-Math.PI / 2);
function fanBlade() {
  const v: number[] = [],
    uv: number[] = [];
  for (let i = 0; i <= 12; i++) {
    const r = i / 12;
    for (let k = 0; k <= 5; k++) {
      const u = k / 5;
      v.push(
        0.106 * r * r + (u - 0.5) * (0.054 + 0.091 * r),
        0.09 + 0.425 * r,
        0.065 * r * r + 0.07 * (u - 0.5) * (1.3 - r) + 0.018 * Math.sin(u * Math.PI),
      );
      uv.push(u, r);
    }
  }
  return surface(v, uv, 6);
}
export const blades = mergeGeometries(
  Array.from({ length: 24 }, (_, i) => fanBlade().rotateZ((i * Math.PI) / 12)),
);
// Curved flight deck glazing follows the changing nose section.
export function windshield(side: number) {
  const v: number[] = [],
    indices: number[] = [];
  // Interpolate each pane over a series of cross-sections, from crown to side.
  const strips = [
    [
      [9.32, 0.565, -0.22, 0.04, 0.21],
      [9.25, 0.6, -0.22, 0.04, 0.52],
      [9.1, 0.66, -0.21, 0.04, 0.79],
      [8.89, 0.718, -0.18, 0.04, 0.98],
      [8.77, 0.76, -0.16, 0.9, 1.025],
    ],
    [
      [8.71, 0.79, -0.14, 0.91, 1.07],
      [8.52, 0.86, -0.1, 0.97, 1.18],
      [8.31, 0.907, -0.07, 1.01, 1.245],
    ],
    [
      [8.25, 0.925, -0.06, 1.035, 1.26],
      [8, 0.986, -0.035, 1.09, 1.33],
      [7.8, 1.01, -0.02, 1.12, 1.35],
    ],
  ];
  for (const strip of strips)
    strip.forEach(([z, r, y, a, b], i) => {
      const j = v.length / 3;
      for (let k = 0; k <= 6; k++) {
        const theta = a + ((b - a) * k) / 6;
        v.push(side * r * Math.sin(theta), y + r * Math.cos(theta), z);
        if (i && k) indices.push(j + k - 8, j + k - 1, j + k, j + k, j + k - 7, j + k - 8);
      }
    });
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(v, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}
