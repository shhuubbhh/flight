import * as THREE from "three";

/**
 * High-resolution procedural PBR CanvasTextures for Flight 404.
 * 100% original assets, instant load, crisp aviation livery, panel seams,
 * rivets, windows, terminal floors, gate signage, and soft volumetric cloud puffs.
 */

let cachedFuselageTex: THREE.CanvasTexture | null = null;
let cachedFuselageBump: THREE.CanvasTexture | null = null;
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

  // Pearl aviation white upper fuselage
  ctx.fillStyle = "#EDF2F7";
  ctx.fillRect(0, 0, w, h);

  // Note: LatheGeometry wraps V around circumference and U along length (or vice versa depending on mapping).
  // We map U = circumference [0..1] (0.25=port, 0.5=top, 0.75=starboard, 0/1=belly), V = length [0..1] (0=tail, 1=nose).
  // Let's paint horizontal belly & cheatline along U cleanly (we rotate UV or orient stripes along V).
  // To be unmistakable and rock-solid, our Lofted Fuselage uses U = longitudinal (0 tail → 1 nose), V = circumferential:
  // V = 0.0 / 1.0 belly, V = 0.25 port side, V = 0.50 crown (top), V = 0.75 starboard side.

  // Subtle vertical metallic skin shading
  const topGrad = ctx.createLinearGradient(0, 0, 0, h);
  topGrad.addColorStop(0.0, "#0A1931");
  topGrad.addColorStop(0.14, "#0F2544");
  topGrad.addColorStop(0.17, "#38BDF8");
  topGrad.addColorStop(0.2, "#F1F5F9");
  topGrad.addColorStop(0.5, "#FFFFFF");
  topGrad.addColorStop(0.8, "#F1F5F9");
  topGrad.addColorStop(0.83, "#38BDF8");
  topGrad.addColorStop(0.86, "#0F2544");
  topGrad.addColorStop(1.0, "#0A1931");
  ctx.fillStyle = topGrad;
  ctx.fillRect(0, 0, w, h);

  // Accent thin amber hairline above cheatline
  ctx.fillStyle = "#F59E0B";
  ctx.fillRect(180, h * 0.195, w - 360, 5);
  ctx.fillRect(180, h * 0.8, w - 360, 5);

  // Subtle aircraft fuselage panel seams
  ctx.strokeStyle = "rgba(15, 23, 42, 0.10)";
  ctx.lineWidth = 2;
  for (let x = 140; x < w - 120; x += 120) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = 128; y < h; y += 128) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Forward & Aft Cabin Doors (port + starboard)
  const drawDoor = (x: number, y: number) => {
    ctx.strokeStyle = "rgba(30, 41, 59, 0.65)";
    ctx.lineWidth = 4;
    ctx.strokeRect(x, y, 48, 86);
    ctx.fillStyle = "#1E293B";
    ctx.fillRect(x + 16, y + 18, 16, 22);
    ctx.fillStyle = "#EF4444";
    ctx.fillRect(x + 6, y + 48, 8, 14);
  };
  drawDoor(1660, h * 0.21);
  drawDoor(1660, h * 0.7);
  drawDoor(424, h * 0.21);
  drawDoor(424, h * 0.7);

  // Passenger window line (both sides)
  const drawWindows = (yCenter: number) => {
    for (let x = 500; x <= 1600; x += 40) {
      // Skip wing over-exit gap slight offset ok
      ctx.fillStyle = "#0F172A";
      ctx.beginPath();
      ctx.roundRect(x - 10, yCenter - 14, 20, 28, 7);
      ctx.fill();
      ctx.fillStyle = "rgba(186, 230, 253, 0.72)";
      ctx.beginPath();
      ctx.roundRect(x - 7, yCenter - 10, 14, 20, 5);
      ctx.fill();
    }
  };
  drawWindows(h * 0.27);
  drawWindows(h * 0.73);

  // "FLIGHT 404" crisp airline branding (starboard upright, port mirrored cleanly)
  ctx.save();
  ctx.translate(1150, h * 0.69);
  ctx.font = '700 44px "Chakra Petch", sans-serif';
  ctx.fillStyle = "#080F1E";
  ctx.fillText("FLIGHT", 0, 0);
  ctx.fillStyle = "#0284C7";
  ctx.fillText("404", 168, 0);
  ctx.restore();

  ctx.save();
  ctx.translate(1355, h * 0.31);
  ctx.rotate(Math.PI);
  ctx.font = '700 44px "Chakra Petch", sans-serif';
  ctx.fillStyle = "#080F1E";
  ctx.fillText("FLIGHT", 0, 0);
  ctx.fillStyle = "#0284C7";
  ctx.fillText("404", 168, 0);
  ctx.restore();

  // Registration mark
  ctx.font = '600 18px "JetBrains Mono", monospace';
  ctx.fillStyle = "#334155";
  ctx.fillText("N404-PY", 545, h * 0.76);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  cachedFuselageTex = tex;
  return tex;
}

export function getFuselageBumpTexture(): THREE.CanvasTexture {
  if (cachedFuselageBump) return cachedFuselageBump;
  const w = 1024;
  const h = 512;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#808080";
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "#525252";
  ctx.lineWidth = 2;
  for (let x = 70; x < w; x += 60) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  cachedFuselageBump = tex;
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
  ctx.fillStyle = "#CBD5E1";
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
  ctx.fillStyle = "#162133";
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
  tex.repeat.set(10, 6);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedFloorTex = tex;
  return tex;
}

export function createGateSignTexture(gate: string, flightNumber: string): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#080F1E";
  ctx.fillRect(0, 0, 1024, 256);
  ctx.fillStyle = "#F59E0B";
  ctx.fillRect(0, 0, 26, 256);
  ctx.fillStyle = "#38BDF8";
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
  ctx.fillStyle = "#050B16";
  ctx.fillRect(0, 0, 1024, 512);
  ctx.strokeStyle = "#38BDF8";
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, 1004, 492);

  ctx.fillStyle = "#38BDF8";
  ctx.font = '700 36px "Chakra Petch", sans-serif';
  ctx.fillText("DEPARTURES  •  FLIGHT INFORMATION", 44, 68);

  ctx.fillStyle = "#1E293B";
  ctx.fillRect(36, 94, 952, 4);

  const rows = [
    ["FLIGHT", params.flightNumber, "#FFFFFF"],
    ["GATE", params.gate, "#F59E0B"],
    ["BOARDED", `${params.passengerCount} / ${params.capacity}`, "#38BDF8"],
    ["SURVIVORS", `${params.survivorCount} SEATS`, "#22C55E"],
    ["ROOM CODE", params.roomCode, "#F8FAFC"],
  ];

  rows.forEach(([label, val, color], i) => {
    const y = 165 + i * 68;
    ctx.fillStyle = "#64748B";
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
