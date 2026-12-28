import { useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as T from "three";
import { type SceneProps } from "./FlightScene3D";
import { seatRow, seatColumn } from "../aircraft/CabinInterior";
import {
  showcase,
  cruiseLength,
  emergency,
  descent,
  distantStrike,
  strikes,
  contact,
  departure,
  ease,
  elapsed,
  flash,
  frame,
  clamp,
} from "./timeline";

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
  side: [1.5, 4.6, 22, 36],
  front: [0.64, 2.7, 25, 43],
  low: [1.04, -4.3, 23, 46],
  wing: [-1.94, 2.3, 18, 54],
  distant: [3.84, 10, 53, 38],
};
const showcaseRail = new T.CatmullRomCurve3(
  [
    [10.1, 5.2, 28],
    [12.3, 4.7, 25],
    [15.3, 4.46, 20.7],
    [17.3, 4.25, 20.9],
    [23.8, 4.2, 22],
    [32, 5.9, 25],
    [40.3, 6.45, 24],
    [46.5, 7.2, 23],
  ].map((p) => new T.Vector3(...p)),
  false,
  "catmullrom",
  0.45,
);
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
    ground = useRef<T.Group>(null);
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
      revision: undefined as number | undefined,
    }),
    [],
  );
  useFrame(({ camera, pointer, clock }, dt) => {
    const cam = camera as T.PerspectiveCamera;
    const raw = preview ? (preview.at?.(mode) ?? preview.time) : elapsed(phase, phaseStartedAt, Date.now());
    const t = mode === "hero" && !preview ? clock.elapsedTime : raw;
    const { aim, point, position, attitude, q, view } = scratch;
    const s = state;
    const take = mode === "takeoff",
      cruise = mode === "inflight",
      sos = mode === "mayday",
      dive = mode === "crash";
    const flying = take || cruise || sos || dive;
    const known = preview?.duration;
    const duration =
      known ??
      cruiseLength(
        props.lounge?.phaseStartedAt ?? 0,
        props.lounge?.flightStartedAt,
        dive ? emergency + (phase === "WINNER_RANDOMNESS_PENDING" ? descent : 0) : 0,
      );
    const air = take
      ? t - departure
      : cruise
        ? t
        : sos
          ? duration + t
          : dive
            ? duration + emergency + t
            : 0;
    const crisis = sos ? t : dive ? emergency + t : 0;
    const u = showcase(cruise ? t : sos || dive ? duration : 0, known);
    const p = take ? clamp(t / departure) : 0;
    const after = dive ? Math.max(0, t - contact) : 0;
    const age = dive ? Math.min(t, contact) : 0;
    const falling = age / contact;
    const k = still || soft ? 0.32 : 1;
    s.seconds = t;
    s.clock = flying ? air + departure : t;
    s.still = still;
    s.gentle = still || soft;
    s.noFlash = s.gentle || !!props.reducedFlashing;
    s.progress = p;
    s.roll = 198 * Math.max(0, p - 0.18) ** 2;
    s.airport = mode === "airport" ? 1 : take ? 1 - ease(0.77, 0.985, p) : 0;
    s.terrain = sos ? ease(0.18, 1.18, t) : dive ? 1 : 0;
    s.storm = 0.31 * ease(0.71, 1, u) + 0.69 * ease(0, 1.65, crisis);
    s.flash = s.noFlash
      ? 0
      : sos
        ? flash(t)
        : dive
          ? 0.36 * flash(t - distantStrike + strikes[0]) * Number(t < 3)
          : 0;
    s.impact = dive ? t - contact : -1;
    s.shake =
      disableShake || s.gentle
        ? 0
        : Math.sin(s.clock * 53.4) *
            (0.079 * s.flash + 0.022 * s.storm + 0.011 * ease(0.22, 0.55, p) * (1 - ease(0.66, 0.75, p))) +
          0.19 * Math.sin(after * 31) * Math.exp(-6 * after);
    s.travel = still
      ? 0
      : take
        ? s.roll * 0.25
        : flying
          ? 198 * 0.82 ** 2 * 0.25 + 8.118 * (air - after) + 3.5 * (1 - Math.exp(-after * 2.32))
          : t * 0.94;
    s.veil = still
      ? 0
      : flying
        ? 0.8 * ease(-2, 0, air) * (1 - ease(0, 2.1, air)) +
          0.39 * ease(0.25, 0.33, u) * (1 - ease(0.33, 0.42, u)) +
          0.64 * ease(2.8, 5.3, crisis) * (1 - ease(5.4, 8.5, crisis))
        : 0;
    const jetObj = jet.current;
    let fov = 45,
      viewX = 0,
      viewY = 0;
    const fit = Math.max(1, 1.67 / aspect);
    const a = still ? 0 : t;
    aim.set(0, 0, 0);
    position.set(0, 0, 0);
    attitude.set(0, 0, 0);
    let exterior = false;
    if (ground.current && !take) ground.current.visible = mode === "airport" && !!props.inspect;
    if (mode === "airport" && props.inspect) {
      const yaw = 1.26 + a * 0.19;
      position.set(23 * fit * Math.sin(yaw), 4.6, 23 * fit * Math.cos(yaw));
      aim.y = 0.32;
      fov = 39;
    } else if (mode === "hero") {
      attitude.set(-0.045, 0, -0.12 + 0.034 * Math.sin(a * 0.28));
      const radius = narrow ? Math.max(25, 24 / aspect) : Math.max(24, 51 / aspect);
      const angle = 1.18 + 0.084 * Math.sin(a * 0.11);
      position.set(
        radius * Math.sin(angle),
        radius * (0.21 + 0.018 * Math.sin(a * 0.19)),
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
    } else if (mode === "inflight" && (cameraMode === "firstPerson" || cameraMode === "cabin")) {
      if (cameraMode === "firstPerson") {
        position.set(seatColumn(seat), 1.48, seatRow(parseInt(seat), rows) - 0.16);
        aim.set(position.x * 0.69, 1.42, position.z - 2.8);
        fov = 76;
      } else {
        position.set(0, 1.79, rows * 0.725 + 0.72);
        aim.set(0.14 * Math.sin(a * 0.3), 1.16, -rows * 0.725);
        fov = 71;
      }
    } else if (mode === "inflight" && cameraMode === "window") {
      const side = seatColumn(seat) < 0 ? 1 : -1;
      position.set(side * 1.1, 0.68 + 0.03 * Math.sin(a * 1.6), 2.9);
      aim.set(side * 7, -0.36, -0.8);
      fov = 54;
    } else if (mode === "inflight" && cameraMode === "cockpit") {
      position.set(0, 0.5, 0);
      aim.set(0, -0.38, 6);
      fov = 57;
    } else if (flying) {
      exterior = true;
      if (ground.current) {
        ground.current.position.z = -s.roll;
        ground.current.visible = take && p < 0.995;
      }
      const motion = still ? 0 : air;
      const nose = ease(-4.5, -2.75, air);
      // The jet and camera share a moving reference frame on the runway.
      // Keep its altitude through climb-out and the entire return to sea level.
      const lift = 0.21 * nose + 13.79 * ease(-3.56, 1.66, air);
      const fly = ease(-2.25, 1.8, air) * (1 - ease(1, 4, crisis));
      path.getPointAt(clamp(motion / 46), point);
      const surge = ease(0, 1.1, crisis) * (1 - ease(0.3, 3.9, age)) * k;
      const divePitch = ease(0, 0.52, falling) * (1 - ease(0.62, 1, falling));
      const sink = props.crashEnvironment === "ocean" ? 6.8 : 0.68;
      const distance = 14 - surface - 1.42;
      const y =
        lift +
        point.y * fly -
        distance * falling ** 1.7 -
        sink * (1 - Math.exp((-after * distance * 1.7) / contact / sink));
      const z = 30 * falling ** 2 + 6 * (1 - Math.exp((-after * 10) / contact));
      const x = point.x * fly;
      attitude.set(
        -0.203 * nose * (1 - ease(-1.9, 2.8, air)) +
          (-0.032 + 0.015 * Math.sin(motion * 0.84) + 0.003 * Math.sin(motion * 3.16)) * fly +
          surge * (0.09 + 0.034 * Math.sin(motion * 5)) +
          k * (0.09 * ease(0, 3, age) + 0.51 * divePitch),
        point.z * 0.47 * fly + 0.05 * divePitch,
        -0.063 * ease(-2.5, 0, air) * (1 - ease(0, 2.6, air)) +
          point.z * fly +
          surge * (0.19 + 0.105 * Math.sin(motion * 4.61)) +
          0.46 * k * divePitch,
      );
      jetObj?.position.set(x, y, z);
      jetObj?.quaternion.setFromEuler(attitude);
      const floor = surface + 1.6;
      aim.set(
        x,
        floor + Math.log1p(Math.exp(Math.min(y - floor, 65))) + 0.33 + 1.7 * ease(0, 1.4, after),
        z + 0.12 * ((60 * falling) / contact) * Math.exp((-after * 10) / contact),
      );
      // A single continuous polar spline keeps all automatic shots outside the span.
      const rail = showcaseRail.getPoint(still ? 0.34 : u, point);
      const coast = still ? 0 : Math.max(0, air - (known ?? 15) - crisis);
      let angle = rail.x / 10 + 0.067 * coast,
        height = rail.y + 0.82,
        radius = rail.z;
      fov = 39 + 2 * Math.cos(u * 6.283);
      if (take && !still) {
        angle -= 0.56 * (1 - ease(0.06, 1, p));
        height -= 3.78 * (1 - ease(0.37, 1, p));
        radius -= 6 * (1 - ease(0.18, 1, p));
        fov += 3 * (1 - ease(0, 1, p));
      }
      const shift = ease(0, emergency + 1, crisis),
        pull = ease(0, 0.95, falling);
      if (!still) angle += 1.12 * shift - 0.97 * pull;
      height += 3.15 * shift + 4.81 * pull;
      radius += 4 * shift + 9 * pull + 3 * ease(0, 2.45, after);
      fov += 6 * shift - 2 * pull;
      aim.y += 1.28 * ease(0, 1.1, crisis) * (1 - ease(3.9, 6.1, crisis));
      if (cruise && shots[cameraMode]) {
        [angle, height, radius, fov] = shots[cameraMode];
      }
      position.set(radius * fit * Math.sin(angle), height * fit, radius * fit * Math.cos(angle)).add(aim);
      if (cruise && cameraMode === "engine") {
        position.set(4.6, -0.64, 5.9).applyEuler(attitude).add(jetObj!.position);
        aim.set(3.32, -1.12, 2.34).applyEuler(attitude).add(jetObj!.position);
        fov = 41;
      }
      if (cruise && preview?.focus) {
        const focus = preview.focus;
        attitude.set(0, 0, 0);
        jetObj?.quaternion.identity();
        const side = focus.includes("starboard") ? -1 : 1;
        if (focus.startsWith("tail")) {
          aim.set(x, y + 2.04, z - 8.38);
          position.set(side * 5.5 * fit, 0, 0.24).add(aim);
          fov = 37;
        } else if (focus === "engine") {
          aim.set(3.32, y - 1.12, 1.86);
          position.set(3.8 * fit, 0.31, 1.87).add(aim);
          fov = 35;
        } else {
          const az = side * 1.56 + (focus === "orbit" ? (a * Math.PI) / 9 : 0);
          aim.set(x, y + 0.22, z);
          position.set(24 * fit * Math.sin(az), 5.13 * fit, 24 * fit * Math.cos(az)).add(aim);
          fov = 31.8;
        }
      }
    }
    s.bank = attitude.z;
    if (mode === "hero") jetObj?.quaternion.setFromEuler(attitude);
    position.y += s.shake;
    const origin = jetObj?.position ?? aim;
    if (preview?.orbit && exterior) {
      position
        .sub(origin)
        .applyAxisAngle(T.Object3D.DEFAULT_UP, preview.angle)
        .multiplyScalar(preview.zoom);
      position.y += preview.height;
      if (!preview.focus?.startsWith("tail") && preview.focus !== "engine" && cameraMode !== "engine")
        position.setLength(Math.max(11.4, position.length()));
      position.add(origin);
      if (dive) position.y = Math.max(surface + 1.4, position.y);
      if (take) position.y = Math.max(-2.1, position.y);
    }
    if (mode === "hero" || mode === "airport") {
      jetObj?.position.set(0, 0, 0);
      if (mode === "airport") jetObj?.quaternion.identity();
    }
    const set = exterior ? "outside" : mode === "inflight" ? cameraMode : mode + Boolean(props.inspect);
    const seek = preview && (preview.paused || scratch.revision !== preview.revision);
    const instant = seek || scratch.last !== set || !exterior;
    const blend = instant ? 1 : 1 - Math.exp(-Math.min(dt, 0.25) * 6.7);
    scratch.revision = preview?.revision;
    scratch.last = set;
    if (exterior && !instant) {
      // Blend the actual camera in cylindrical coordinates, avoiding chords through the jet.
      const dx = cam.position.x - origin.x,
        dz = cam.position.z - origin.z;
      const az = Math.atan2(dx, dz);
      const delta = Math.atan2(position.x - origin.x, position.z - origin.z) - az;
      const theta = az + Math.atan2(Math.sin(delta), Math.cos(delta)) * blend;
      const targetRadius = Math.hypot(position.x - origin.x, position.z - origin.z);
      let distance = T.MathUtils.lerp(Math.hypot(dx, dz), targetRadius, blend);
      if (!preview?.focus && distance < 11 && Math.abs(theta - 0.66) > 0.24)
        distance = Math.max(distance, Math.min(11, Math.hypot(dx, dz) + dt * 18));
      cam.position.set(
        origin.x + distance * Math.sin(theta),
        T.MathUtils.lerp(cam.position.y, position.y, blend),
        origin.z + distance * Math.cos(theta),
      );
    } else cam.position.copy(position);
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
  return { jet, ground, state, surface };
}
