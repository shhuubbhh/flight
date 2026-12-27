import palette from "../palette.json";
import * as THREE from "three";

/**
 * High-resolution procedural PBR CanvasTextures for Flight 404.
 * 100% original assets, instant load, crisp aviation livery, panel seams,
 * rivets, windows, terminal floors, gate signage, and soft volumetric cloud puffs.
 */

let cachedFuselageTex: THREE.CanvasTexture | null = null;

let cachedCloudTex: THREE.CanvasTexture | null = null;
let cachedFloorTex: THREE.CanvasTexture | null = null;
let cachedWingTex: THREE.CanvasTexture | null = null;

export function getFuselageLiveryTexture(): THREE.CanvasTexture {
  if (cachedFuselageTex) return cachedFuselageTex;

  const w = 2048;
  const h = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;

  // Canvas origin is the belly. Mirror each side about the crown.
  ctx.fillStyle = palette.pearl;
  ctx.fillRect(0, 0, w, h);
  for (const sign of [-1, 1]) {
    ctx.save();
    if (sign < 0) {
      ctx.translate(0, h);
      ctx.scale(1, -1);
    }
    for (const [offset, color] of [
      [28, "#ab89fc"],
      [20, "#faf5ff"],
      [17, "#723ee4"],
      [0, "#311165"],
    ] as const) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, 460 + offset);
      ctx.bezierCurveTo(460, 200 + offset, 770, 181 + offset, 1310, 212 + offset);
      ctx.quadraticCurveTo(1820, 242 + offset, 2048, 139 + offset);
      ctx.lineTo(2048, 0);
      ctx.fill();
    }
    ctx.strokeStyle = "rgba(35,23,50,.11)";
    ctx.lineWidth = 1.5;
    for (let x = 84; x < w; x += 86) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h / 2);
      ctx.stroke();
    }
    for (const x of [443, 1715]) {
      ctx.strokeStyle = "#5b546c";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.roundRect(x - 24, 187, 48, 166, 10);
      ctx.stroke();
      ctx.fillStyle = palette.deep;
      ctx.beginPath();
      ctx.roundRect(x - 7, 284, 14, 22, 6);
      ctx.fill();
      ctx.fillStyle = "#817b8e";
      ctx.fillRect(x - 14, 247, 21, 5);
      ctx.fillStyle = palette.crimson;
      ctx.fillRect(x - 9, 329, 18, 5);
    }
    ctx.restore();
    ctx.save();
    ctx.translate(sign > 0 ? 1140 : 1570, sign > 0 ? 704 : 320);
    if (sign < 0) ctx.rotate(Math.PI);
    ctx.scale(1, 1.26);
    ctx.font = "italic 900 59px Arial";
    ctx.fillStyle = palette.storm;
    ctx.fillText("FLIGHT", 0, 0);
    ctx.fillStyle = "#672cca";
    ctx.fillText("404", 247, 0);
    ctx.font = "bold 13px monospace";
    ctx.fillStyle = palette.deep;
    ctx.fillText("N404-PY", sign > 0 ? -565 : 914, 4);
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  cachedFuselageTex = tex;
  return tex;
}

export function getWingSurfaceTexture(): THREE.CanvasTexture {
  if (cachedWingTex) return cachedWingTex;
  const w = 512;
  const h = 512;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#dddce5";
  ctx.fillRect(0, 0, w, h);
  // Subtle walkways & flap lines
  ctx.fillStyle = "#94A3B8";
  ctx.fillRect(0, h * 0.72, w, h * 0.28);
  ctx.strokeStyle = "rgba(15, 23, 42, 0.22)";
  ctx.lineWidth = 3;
  for (let x = 48; x < w; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  ctx.strokeStyle = "rgba(239, 68, 68, 0.45)";
  ctx.lineWidth = 4;
  ctx.strokeRect(18, 22, w * 0.55, h * 0.16);
  ctx.fillStyle = "#482091";
  ctx.fillRect(486, 0, 26, h);
  ctx.fillStyle = "#b590fc";
  ctx.fillRect(480, 0, 4, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cachedWingTex = tex;
  return tex;
}

export function getSoftCloudTexture(): THREE.CanvasTexture {
  if (cachedCloudTex) return cachedCloudTex;
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 12, size / 2, size / 2, size / 2);
  grad.addColorStop(0.0, "rgba(255, 255, 255, 0.92)");
  grad.addColorStop(0.38, "rgba(241, 245, 249, 0.62)");
  grad.addColorStop(0.7, "rgba(203, 213, 225, 0.22)");
  grad.addColorStop(1.0, "rgba(148, 163, 184, 0.0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedCloudTex = tex;
  return tex;
}

export function getAirportFloorTexture(): THREE.CanvasTexture {
  if (cachedFloorTex) return cachedFloorTex;
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#3e324b";
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = "rgba(148, 163, 184, 0.16)";
  ctx.lineWidth = 3;
  for (let i = 0; i <= size; i += 128) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }
  // Subtle terrazzo speckle
  for (let i = 0; i < 900; i++) {
    const x = (i * 73) % size;
    const y = (i * 137) % size;
    ctx.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.035)" : "rgba(56,189,248,0.03)";
    ctx.fillRect(x, y, 3, 3);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(10, 13);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedFloorTex = tex;
  return tex;
}

export function createGateSignTexture(gate: string, flightNumber: string): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = palette.deep;
  ctx.fillRect(0, 0, 1024, 256);
  ctx.fillStyle = "#F59E0B";
  ctx.fillRect(0, 0, 26, 256);
  ctx.fillStyle = palette.lavender;
  ctx.font = '700 42px "Chakra Petch", sans-serif';
  ctx.fillText(`GATE ${gate}`, 56, 86);
  ctx.fillStyle = "#FFFFFF";
  ctx.font = '700 84px "Chakra Petch", sans-serif';
  ctx.fillText(flightNumber, 56, 188, 434);
  ctx.fillStyle = "#22C55E";
  ctx.font = '600 34px "JetBrains Mono", monospace';
  ctx.textAlign = "right";
  ctx.fillText("BOARDING", 970, 104);
  ctx.fillStyle = "#94A3B8";
  ctx.font = '500 28px "Inter", sans-serif';
  ctx.fillText("FLIGHT 404 • INTL DEPARTURES", 970, 180, 426);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createFidsTexture(params: {
  flightNumber: string;
  roomCode: string;
  passengerCount: number;
  capacity: number;
  survivorCount: number;
  gate: string;
}): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#120b21";
  ctx.fillRect(0, 0, 1024, 512);
  ctx.strokeStyle = palette.primary;
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, 1004, 492);

  ctx.fillStyle = palette.lavender;
  ctx.font = '700 36px "Chakra Petch", sans-serif';
  ctx.fillText("DEPARTURES  •  FLIGHT INFORMATION", 44, 68);

  ctx.fillStyle = "#1E293B";
  ctx.fillRect(36, 94, 952, 4);

  const rows = [
    ["FLIGHT", params.flightNumber, "#FFFFFF"],
    ["GATE", params.gate, "#F59E0B"],
    ["BOARDED", `${params.passengerCount} / ${params.capacity}`, palette.lavender],
    ["SURVIVORS", `${params.survivorCount} SEATS`, "#22C55E"],
    ["ROOM CODE", params.roomCode, "#F8FAFC"],
  ];

  rows.forEach(([label, val, color], i) => {
    const y = 165 + i * 68;
    ctx.fillStyle = "#c0b6cf";
    ctx.font = '600 28px "JetBrains Mono", monospace';
    ctx.fillText(label, 52, y);
    ctx.fillStyle = color;
    ctx.font = '700 42px "JetBrains Mono", monospace';
    ctx.fillText(val, 400, y);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSeatNumberTexture(label: string, highlightColor?: string): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 64;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = highlightColor ?? "#1E293B";
  ctx.fillRect(0, 0, 128, 64);
  ctx.fillStyle = "#FFFFFF";
  ctx.font = '700 36px "JetBrains Mono", monospace';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, 64, 34);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

let tail: THREE.CanvasTexture | undefined;
export function finPaint() {
  if (tail) return tail;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const c = canvas.getContext("2d")!;
  const grad = c.createLinearGradient(0, 500, 500, 0);
  grad.addColorStop(0, "#853ff0");
  grad.addColorStop(0.6, "#39106f");
  grad.addColorStop(1, palette.deep);
  c.fillStyle = grad;
  c.fillRect(0, 0, 512, 512);
  // Two swept feathers over a lavender horizon.
  for (const [d, fill] of [
    ["M0 490 Q325 450 512 184 L512 251 Q240 504 0 510", palette.primary],
    ["M226 290 L450 108 L353 282 L338 212 Z", palette.pearl],
    ["M256 307 L331 238 L343 285 Z", palette.lavender],
  ]) {
    c.fillStyle = fill;
    c.fill(new Path2D(d));
  }
  c.fillStyle = palette.lavender;
  c.fillRect(0, 0, 512, 20);
  tail = new THREE.CanvasTexture(canvas);
  tail.anisotropy = 4;
  tail.colorSpace = THREE.SRGBColorSpace;
  return tail;
}
export function microFinish() {
  const w = 512,
    h = 256,
    data = new Uint8Array(w * h * 4),
    occlusion = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const x = i % w,
      y = Math.floor(i / w);
    const side = Math.abs(y - h * 0.5);
    const wing = Math.exp(-(((x - 254) / 46) ** 2 + ((side - 84) / 10) ** 2));
    const fin = Math.exp(-(((x - 61) / 39) ** 2 + (side / 6) ** 2));
    occlusion[i] = 255 - 110 * wing - 89 * fin;
    const seam = x % 22 === 1 ? 1 : x % 22 === 0 ? -1 : 0;
    const grain = Math.sin(i * i * 4.41) * 2;
    data.set([128 + seam * 10 + grain, 128 + grain, 254, 255], 4 * i);
  }
  const normal = new THREE.DataTexture(data, w, h);
  normal.magFilter = THREE.LinearFilter;
  normal.minFilter = THREE.LinearMipmapLinearFilter;
  normal.generateMipmaps = true;
  normal.needsUpdate = true;
  const ao = new THREE.DataTexture(occlusion, w, h, THREE.RedFormat);
  ao.magFilter = ao.minFilter = THREE.LinearFilter;
  ao.needsUpdate = true;
  return { normal, ao };
}
