import { describe, expect, it } from 'vitest';
import { Quaternion, Vector3 } from '../lib/vec';
import { SteadyAttitude, attitudeOf, deviceRotation, turnBetween } from '../services/deviceAttitude';
import { projectEnuToScreen } from '../services/coordinateTransforms';

const Zup = new Vector3(0, 0, 1);
/** A phone held upright, camera at this heading and pitch, tilted sideways by `roll`. */
const held = (heading: number, pitch: number, roll = 0) =>
  new Quaternion().setFromAxisAngle(Zup, (-heading * Math.PI) / 180)
    .multiply(deviceRotation(0, 90 + pitch, 0))
    .multiply(new Quaternion().setFromAxisAngle(Zup, (roll * Math.PI) / 180));
let seed = 7;
const noise = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
const spread = (a: number[]) => Math.max(...a) - Math.min(...a);

describe('steady phone attitude', () => {
  it('matches the drawing: a point on the screen axes lands on the screen axes', () => {
    for (const [a, b, g] of [[10, 90, 0], [200, 89.9, 35], [75, 120, -20], [300, 40, 60], [15, 170, 5]]) {
      const q = deviceRotation(a, b, g);
      const { heading, pitch, roll } = attitudeOf(q);
      const p = projectEnuToScreen(new Vector3(0.2, 0, -1).normalize().applyQuaternion(q), heading, pitch, roll, 400, 400, 60);
      expect(p.v).toBeCloseTo(200, 3);
      expect(p.u).toBeCloseTo(200 + 0.2 * (200 / Math.tan(Math.PI / 6)), 3);
    }
  });

  it('keeps the horizon level when an upright phone swaps alpha and gamma', () => {
    for (const g of [-60, -20, 0, 25, 70]) expect(Math.abs(attitudeOf(deviceRotation(100 - g, 90, g)).roll)).toBeLessThan(0.01);
  });

  it('keeps the camera direction when the screen rotates to landscape', () => {
    const up = attitudeOf(deviceRotation(40, 95, 3)), side = attitudeOf(deviceRotation(40, 95, 3, 90));
    expect(side.heading).toBeCloseTo(up.heading, 5);
    expect(Math.abs(turnBetween(up.roll, side.roll))).toBeCloseTo(90, 5);
  });

  it('calms hand shake to under a sixth', () => {
    const s = new SteadyAttitude(), raw: number[] = [], out: number[] = [], roll: number[] = [];
    for (let i = 0; i < 600; i++) {
      const t = i / 60, pitch = 0.4 * Math.sin(2 * Math.PI * 8 * t) + 0.25 * noise();
      s.motion(held(120, pitch, 0.4 * Math.sin(2 * Math.PI * 7 * t) + 0.25 * noise()), t * 1000);
      const a = s.at(t * 1000)!;
      if (t > 2) { raw.push(pitch); out.push(a.pitch); roll.push(a.roll); }
    }
    console.log(`shake ${spread(raw).toFixed(2)} deg -> pitch ${spread(out).toFixed(2)}, roll ${spread(roll).toFixed(2)}`);
    expect(spread(out)).toBeLessThan(spread(raw) / 6);
    expect(spread(roll)).toBeLessThan(spread(raw) / 6);
  });

  it('ignores compass jumps but still finds north', () => {
    const s = new SteadyAttitude(), out: number[] = [];
    for (let i = 0; i < 1800; i++) {
      const t = i * (1000 / 60);
      s.motion(held(20, 5), t); // the gyroscope does not know where north is
      s.compass(200 + 8 * noise(), t);
      if (i > 900) out.push(s.at(t)!.heading);
    }
    console.log(`compass jumps 16 deg -> heading ${spread(out).toFixed(2)}`);
    expect(spread(out)).toBeLessThan(1.5);
    expect(Math.abs(out[out.length - 1] - 200)).toBeLessThan(1.5);
  });

  it('follows a real turn closely and stops without swinging past', () => {
    const s = new SteadyAttitude();
    let lag = 0, over = 0;
    for (let i = 0; i < 240; i++) {
      const t = i / 60, true_ = 100 + 60 * Math.min(1, Math.max(0, t - 1));
      s.motion(held(true_, 10), t * 1000);
      const h = s.at(t * 1000)!.heading;
      lag = Math.max(lag, true_ - h); over = Math.max(over, h - 160);
      if (i === 150) expect(Math.abs(h - 160)).toBeLessThan(0.3);
    }
    console.log(`60 deg/s turn: worst lag ${lag.toFixed(2)} deg`);
    expect(lag).toBeLessThan(5);
    expect(over).toBeLessThan(0.1);
  });
});
