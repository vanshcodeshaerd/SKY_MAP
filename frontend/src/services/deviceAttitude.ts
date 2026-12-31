/**
 * Turns phone motion into a steady camera direction.
 *
 * - The whole direction is handled as one rotation. Reading the raw angles one by one breaks when the
 *   phone is upright: there `alpha` and `gamma` swap freely, which used to tilt the horizon at random.
 * - The gyroscope drives the movement. The compass is noisy, so it only corrects the heading slowly.
 * - Smoothing is strong when the phone is held still and fades out as it turns.
 */
import { Quaternion, Vector3 } from '../lib/vec';

export interface DeviceAttitude {
  /** Degrees clockwise from north, of the back camera. */
  heading: number;
  /** Degrees above the horizon. */
  pitch: number;
  /** Tilt of the screen around the camera direction. */
  roll: number;
}

const DEG = Math.PI / 180;
const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);
const about = (axis: Vector3, deg: number) => new Quaternion().setFromAxisAngle(axis, deg * DEG);
export const turnBetween = (from: number, to: number) => ((((to - from) % 360) + 540) % 360) - 180;

/** W3C device angles (Z-X'-Y'') to a rotation from screen axes to East-North-Up. */
export function deviceRotation(alpha: number, beta: number, gamma: number, screenAngle = 0): Quaternion {
  return about(Z, alpha).multiply(about(X, beta)).multiply(about(Y, gamma)).multiply(about(Z, -screenAngle));
}

export function attitudeOf(q: Quaternion): DeviceAttitude {
  const f = new Vector3(0, 0, -1).applyQuaternion(q);
  const r = new Vector3(1, 0, 0).applyQuaternion(q);
  const h = Math.atan2(f.x, f.y);
  const p = Math.asin(Math.max(-1, Math.min(1, f.z)));
  // Same level right and up directions as projectEnuToScreen
  const level = r.x * Math.cos(h) - r.y * Math.sin(h);
  const lift = -r.x * Math.sin(p) * Math.sin(h) - r.y * Math.sin(p) * Math.cos(h) + r.z * Math.cos(p);
  return { heading: (h / DEG + 360) % 360, pitch: p / DEG, roll: Math.atan2(lift, level) / DEG };
}

/**
 * How steady the view is. `stillHz`: lower is steadier when the phone is held still.
 * `openHz`: how quickly it lets go for each degree per second of turning beyond `calmSpeed`,
 * which is the slow drift of a hand that is trying to hold still. `speedHz` smooths the speed itself.
 */
export const STEADINESS = { stillHz: 0.2, openHz: 0.2, calmSpeed: 2, speedHz: 0.8 };
/** Seconds for the compass to pull the heading back. */
const COMPASS_SECONDS = 6;
/** Too close to straight up or down for a heading to mean anything. */
const COMPASS_MAX_PITCH = 60;

const blend = (dt: number, hz: number) => 1 - Math.exp(-2 * Math.PI * hz * dt);

export class SteadyAttitude {
  constructor(private feel = STEADINESS) {}
  private goal: Quaternion | null = null;
  private shown = new Quaternion();
  private goalAt = 0;
  private shownAt = 0;
  private speed = new Vector3(); // signed degrees per second, so shaking cancels out and turning does not
  private offset: number | null = null;
  private compassAt = 0;

  /** A gyroscope sample. Times are in milliseconds. */
  motion(q: Quaternion, now: number) {
    if (this.goal) {
      const dt = Math.min(0.25, Math.max(0.001, (now - this.goalAt) / 1000));
      const step = q.clone().multiply(this.goal.clone().invert());
      if (step.w < 0) step.set(-step.x, -step.y, -step.z, -step.w);
      const sin = Math.hypot(step.x, step.y, step.z);
      const rate = sin < 1e-9 ? 0 : (2 * Math.atan2(sin, step.w)) / DEG / sin / dt;
      this.speed.lerp(new Vector3(step.x, step.y, step.z).multiplyScalar(rate), blend(dt, this.feel.speedHz));
    } else {
      this.shown.copy(q);
      this.shownAt = now;
    }
    this.goal = q.clone();
    this.goalAt = now;
  }

  /** Where the compass says the camera points, at the same moment as the last motion sample. */
  compass(heading: number, now: number) {
    if (!this.goal) return;
    const own = attitudeOf(this.goal);
    if (Math.abs(own.pitch) > COMPASS_MAX_PITCH) return;
    const wanted = turnBetween(own.heading, heading);
    if (this.offset === null) this.offset = wanted;
    else {
      const dt = Math.min(0.25, Math.max(0, (now - this.compassAt) / 1000));
      const error = turnBetween(this.offset, wanted);
      this.offset += error * (1 - Math.exp(-dt / (Math.abs(error) > 25 ? 0.8 : COMPASS_SECONDS)));
    }
    this.compassAt = now;
  }

  /** The steady direction for this moment. Call it on every drawn frame. */
  at(now: number): DeviceAttitude | null {
    if (!this.goal) return null;
    const dt = Math.min(0.25, Math.max(0, (now - this.shownAt) / 1000));
    if (dt > 0) {
      const { stillHz, openHz, calmSpeed } = this.feel;
      this.shown.slerp(this.goal, blend(dt, stillHz + openHz * Math.max(0, this.speed.length() - calmSpeed)));
      this.shownAt = now;
    }
    const a = attitudeOf(this.shown);
    return { ...a, heading: (a.heading + (this.offset ?? 0) + 720) % 360 };
  }
}

/** The one attitude shared by the sensor hook and the scanner's drawing loop. */
export const phoneAttitude = new SteadyAttitude();
