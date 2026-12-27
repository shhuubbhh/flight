import { useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as T from "three";
import { type SceneProps } from "./FlightScene3D";
import { seatRow, seatColumn } from "../aircraft/CabinInterior";
import { autoFlightShot, contact, departure, ease, elapsed, flash, frame, clamp } from "./timeline";

const path = new T.CatmullRomCurve3(
  [
    [0, 0, 0],
    [0.4, 0.67, 0.025],
    [1.58, 1.29, 0.083],
    [1.27, 1.38, -0.06],
    [-0.61, 0.57, -0.112],
    [-1.3, 0.92, 0.06],
    [0.28, 1.74, 0.085],
    [1.04, 0.88, -0.038],
    [0.18, 0.32, -0.071],
    [-0.8, 0.9, 0.018],
    [0, 0, 0],
  ].map((v) => new T.Vector3(...v)),
);
// Azimuth, elevation in scene units, radius and vertical field of view.
// Interpolate around the jet, so a blend never takes a chord through the cabin.
const shots: Record<string, number[]> = {
  wide: [2.48, 5.7, 32, 40],
  chase: [3.03, 4.22, 25, 46],
  side: [1.52, 1.5, 28, 38],
  front: [0.64, 2.7, 25, 43],
  low: [1.04, -4.3, 23, 46],
  wing: [-1.94, 2.3, 18, 54],
  distant: [3.84, 10, 53, 38],
};
export function useDirector(props: SceneProps) {
  const {
    mode,
    phase,
    phaseStartedAt,
    capacity,
    passengers,
    myPlayerId,
    preview,
    cameraMode,
    disableShake,
    reducedMotion: still,
    reducedCrashIntensity: soft,
  } = props;
  const jet = useRef<T.Group>(null),
    ground = useRef<T.Group>(null),
    cutaway = useRef<T.Group>(null),
    world = useRef<T.Group>(null);
  const windowRig = useRef<T.Group>(null);
  const state = useMemo(frame, []);
  const { size } = useThree();
  const seat = passengers.find((p) => p.id === myPlayerId)?.currentSeat ?? "1C";
  const rows = Math.ceil(capacity / 6);
  const aspect = size.width / size.height,
    narrow = aspect <= 1.2 || size.width <= 760;
  const surface = props.crashEnvironment === "island" ? -25 : -28;
  const scratch = useMemo(
    () => ({
      aim: new T.Vector3(),
      point: new T.Vector3(),
      position: new T.Vector3(),
      attitude: new T.Euler(),
      q: new T.Quaternion(),
      view: new T.Matrix4(),
      pan: 0,
      last: "",
      time: 0,
    }),
    [],
  );
  useFrame(({ camera, pointer, clock }, dt) => {
    const cam = camera as T.PerspectiveCamera;
    const raw = preview ? preview.time : elapsed(phase, phaseStartedAt, Date.now());
    const t = mode === "hero" && !preview ? clock.elapsedTime : raw;
    const { aim, point, position, attitude, q, view } = scratch;
    const s = state;
    s.seconds = t;
    s.still = still;
    s.gentle = still || soft;
    s.noFlash = s.gentle || !!props.reducedFlashing;
    s.progress = mode === "takeoff" ? clamp(t / departure) : 0;
    const p = s.progress;
    s.roll = 198 * Math.max(0, p - 0.18) ** 2;
    const tension = mode === "inflight" ? ease(12, 19, t) : 0;
    s.storm = mode === "crash" ? 1 : mode === "mayday" ? 0.18 + 0.82 * ease(0, 1.44, t) : tension * 0.26;
    s.flash = s.noFlash
      ? 0
      : mode === "mayday"
        ? flash(t)
        : mode === "crash"
          ? 0.39 * Math.exp(-((t - 2.16) ** 2) / 0.054)
          : 0;
    s.impact = mode === "crash" ? t - contact : -1;
    s.shake =
      disableShake || s.gentle
        ? 0
        : Math.sin(t * 53.4) *
          (0.099 * s.flash + 0.027 * s.storm + 0.012 * ease(0.22, 0.55, p) * (1 - ease(0.66, 0.75, p)));
    s.travel = still
      ? 0
      : mode === "takeoff"
        ? s.roll
        : mode === "hero" || mode === "airport"
          ? t * 0.94
          : mode === "crash"
            ? t * 19 + 5 * t * t
            : t * 8.3;
    s.veil = still
      ? 0
      : mode === "takeoff"
        ? 0.89 * ease(0.8, 0.99, p)
        : mode === "crash"
          ? 0.85 * (1 - ease(1.9, 4.34, t)) + 0.1
          : mode === "inflight"
            ? 0.88 * (1 - ease(0, 1.55, t)) + 0.43 * Math.pow(Math.max(0, Math.sin(t * 0.41 - 0.4)), 8)
            : 0;
    const insert = mode === "mayday" && !s.gentle && !s.noFlash && t > 1.87 && t < 2.74;
    if (cutaway.current) cutaway.current.visible = insert;
    if (world.current) world.current.visible = !insert;
    const auto = cameraMode === "auto" && !still && !preview?.orbit;
    const flightShot = auto ? autoFlightShot(t) : cameraMode;
    const jetObj = jet.current;
    if (windowRig.current) windowRig.current.visible = flightShot === "window";
    if (jetObj)
      jetObj.visible =
        mode !== "inflight" ||
        (flightShot !== "window" &&
          flightShot !== "firstPerson" &&
          flightShot !== "cabin" &&
          flightShot !== "cockpit");
    jetObj?.position.set(0, 0, 0);
    let fov = 45,
      viewX = 0,
      viewY = 0,
      shot = mode as string;
    const fit = Math.max(1, 1.32 / aspect);
    const a = still ? 0 : t;
    aim.set(0, 0, 0);
    position.set(0, 0, 0);
    attitude.set(0, 0, 0);
    if (mode === "hero") {
      attitude.set(-0.045, 0, -0.12 + 0.034 * Math.sin(a * 0.28));
      const radius = narrow ? Math.max(25, 24 / aspect) : Math.max(24, 51 / aspect);
      const angle = 0.71 + 0.084 * Math.sin(a * 0.11);
      position.set(
        radius * Math.sin(angle),
        radius * (0.126 + 0.018 * Math.sin(a * 0.19)),
        radius * Math.cos(angle),
      );
      viewX = narrow ? 0 : -0.188;
      viewY = narrow ? 0.198 : 0.005;
    } else if (mode === "airport") {
      scratch.pan = T.MathUtils.damp(scratch.pan, still ? 0 : pointer.x, 3, dt);
      const crowded = passengers.length > 18;
      position.set(
        0.79 * Math.sin(a * 0.15) + scratch.pan * 1.54,
        crowded ? 4.8 : 3.04,
        14 + Math.min(16, Math.max(0, 1.45 / aspect - 1) * 8),
      );
      aim.set(scratch.pan * 1.04, crowded ? 1.55 : 2.07, -4);
      viewY = 0.046;
      fov = aspect < 0.8 ? 54 : 48;
    } else if (mode === "cabin" || mode === "results") {
      const r = Math.max((rows * 1.45 + 2) * 1.55, 10 / aspect, 11);
      position.set(0, r, r * 0.27);
      aim.y = 0.7;
      viewY = -0.05;
      fov = 48;
    } else if (insert || (mode === "inflight" && (cameraMode === "firstPerson" || cameraMode === "cabin"))) {
      shot = insert ? "reaction" : cameraMode;
      if (!insert && cameraMode === "firstPerson") {
        position.set(seatColumn(seat), 1.48, seatRow(parseInt(seat), rows) - 0.16);
        aim.set(position.x * 0.69, 1.42, position.z - 2.8);
        fov = 76;
      } else {
        position.set(0, 1.79, rows * 0.725 + 0.72);
        aim.set(0.14 * Math.sin(a * 0.3), 1.16, -rows * 0.725);
        fov = 71;
      }
    } else if (mode === "inflight" && flightShot === "window") {
      shot = "window";
      const side = seatColumn(seat) < 0 ? 1 : -1;
      position.set(side * 1.1, 0.68 + 0.03 * Math.sin(a * 1.6), 2.9);
      aim.set(side * 7, -0.36, -0.8);
      fov = 54;
    } else if (mode === "inflight" && cameraMode === "cockpit") {
      position.set(0, 0.5, 0);
      aim.set(0, -0.38, 6);
      fov = 57;
    } else if (mode === "takeoff") {
      if (ground.current) ground.current.position.z = -s.roll;
      const nose = ease(0.556, 0.72, p),
        lift = Math.max(0, p - 0.632);
      const y = 0.21 * nose + lift * lift * 102;
      attitude.set(-0.203 * nose, 0, -0.087 * ease(0.74, 1, p));
      aim.y = y;
      jetObj?.position.set(0, y, 0);
      if (still) position.set(25 * fit, y + 3, -10 * fit);
      else if (p < 0.195) {
        shot = "apron";
        position.set((14 - 8 * p) * fit, 0.24 + p * 4, 23 * fit);
        fov = 46 - p * 16;
      } else if (p < 0.382) {
        shot = "engine";
        position.set(4.23 - p, -0.71, 2.9 + (2.33 - 2.1 * p) * fit);
        aim.set(3.32, -1.12, 2.66);
        fov = 38;
      } else if (p < 0.614) {
        shot = "roll";
        position.set(23 * fit, -1.51 + 1.85 * (p - 0.38), (13 - 54 * (p - 0.38)) * fit);
        aim.y = -0.5;
        fov = 47;
      } else {
        shot = "lift";
        const arc = 1.63 + 1.21 * ease(0.614, 1.1, p);
        position.set(25 * Math.sin(arc) * fit, y - 0.71 + 5 * ease(0.68, 1, p), 25 * Math.cos(arc) * fit);
        fov = 46 - 5 * ease(0.7, 1, p);
      }
    } else if (mode === "inflight") {
      path.getPoint((a % 64) / 64, point);
      point.z += tension * (0.06 + 0.024 * Math.sin(a * 3.3));
      aim.set(point.x, point.y, 0);
      jetObj?.position.copy(aim);
      attitude.set(-0.031 + 0.018 * Math.sin(a * 0.46) + 0.004 * Math.sin(a * 3.2), point.z * 0.48, point.z);
      if (cameraMode === "engine") {
        position
          .set(4.28, -0.69, 2.9 + 2.64 * fit)
          .applyEuler(attitude)
          .add(aim);
        point.set(3.32, -1.12, 2.65).applyEuler(attitude);
        aim.add(point);
        fov = 44;
      } else {
        // Cut into the passenger set and back out, orbit between exterior views.
        const v = shots[flightShot] ?? shots.wide;
        const w = !auto
          ? v
          : flightShot === "front"
            ? shots.side
            : flightShot === "wide"
              ? shots.chase
              : flightShot === "chase"
                ? shots.low
                : v;
        const k = !auto
            ? 0
            : flightShot === "front"
              ? ease(1.6, 4, a)
              : flightShot === "wide"
                ? ease(10, 12, a)
                : tension * 0.43,
          angle = T.MathUtils.lerp(v[0], w[0], k) + 0.11 * Math.sin(a * 0.37);
        const rad = T.MathUtils.lerp(v[2], w[2], k) * fit;
        position
          .set(
            rad * Math.sin(angle),
            T.MathUtils.lerp(v[1], w[1], k) + 0.44 * Math.sin(a * 0.52),
            rad * Math.cos(angle),
          )
          .add(aim);
        fov = T.MathUtils.lerp(v[3], w[3], k) + Math.sin(a * 0.6);
      }
    } else if (mode === "mayday") {
      const distress = s.gentle ? 0 : s.storm;
      attitude.set(
        0.094 * distress + 0.032 * Math.sin(a * 5) * distress,
        0,
        distress * (0.17 + 0.105 * Math.sin(t * 4.61)),
      );
      const second = t > 2.3 && !s.gentle;
      shot = second ? "strikeB" : "strikeA";
      position.set((second ? -18 : 17) * fit, second ? 4 : 1.34, (second ? -18 : 20) * fit);
      aim.y = 2.05;
      fov = 49 + distress * 2.1;
    } else {
      const u = clamp(t / contact),
        after = Math.max(0, s.impact),
        k = s.gentle ? 0.32 : 1;
      const water = props.crashEnvironment === "ocean";
      const y = surface + 1.36 + 51 * (1 - u ** 1.62) - (water ? 6.12 : 0.7) * (1 - Math.exp(-after * 1.28));
      const z = 30 - 56 * (1 - u) + 5.8 * (1 - Math.exp(-after * 1.93));
      const pitch = ease(0, 0.46, u) * (1 - ease(0.61, 1, u));
      attitude.set(
        k * (0.09 + 0.53 * pitch),
        0.05 * pitch,
        k * (0.13 + 0.43 * pitch) * (1 - ease(0.78, 1, u)),
      );
      aim.set(0, Math.max(y, surface + 1.5) + ease(0, 0.91, after) * 1.37, z);
      const widen = s.gentle ? 1 : ease(0.32, 0.89, u);
      const radius = (22 + 15 * widen - 3 * ease(0, 1.8, after)) * fit;
      const angle = 3.84 - 1.88 * widen;
      position.set(Math.sin(angle) * radius, aim.y + 6.52 + 3.24 * widen, Math.cos(angle) * radius + z);
      if (!disableShake && !s.gentle)
        position.y += 0.28 * Math.sin(t * 31) * Number(after > 0) * Math.exp(-6 * after);
      fov = 49 - 6 * widen;
      if (jetObj) jetObj.position.set(0, y, z);
    }
    if (jetObj) {
      jetObj.quaternion.setFromEuler(attitude);
    }
    s.bank = attitude.z;
    position.y += s.shake;
    if (preview?.orbit) {
      position
        .sub(aim)
        .applyAxisAngle(T.Object3D.DEFAULT_UP, preview.angle)
        .multiplyScalar(preview.zoom)
        .add(aim);
      position.y += preview.height;
    }
    shot += cameraMode;
    const blend =
      preview || still || scratch.last !== shot || Math.abs(t - scratch.time) > 0.4
        ? 1
        : 1 - Math.exp(-dt * 12);
    scratch.last = shot;
    scratch.time = t;
    cam.position.lerp(position, blend);
    view.lookAt(position, aim, cam.up);
    q.setFromRotationMatrix(view);
    cam.quaternion.slerp(q, blend);
    cam.fov = T.MathUtils.lerp(cam.fov, fov, blend);
    cam.setViewOffset(
      size.width,
      size.height,
      viewX * size.width,
      viewY * size.height,
      size.width,
      size.height,
    );
  }, -3);
  return { jet, ground, cutaway, world, windowRig, state, surface };
}
