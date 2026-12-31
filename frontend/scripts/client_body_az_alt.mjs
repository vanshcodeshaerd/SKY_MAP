/**
 * CLI: compute az/alt for one body via astronomy-engine (matches frontend).
 * Usage: node client_body_az_alt.mjs <BodyName> <lat> <lon> <elev_m> <utc_ms>
 */
import { Horizon, Equator, Body, Observer, MakeTime } from 'astronomy-engine';

const bodyName = process.argv[2];
const lat = Number(process.argv[3]);
const lon = Number(process.argv[4]);
const elev = Number(process.argv[5]);
const ms = Number(process.argv[6]);

if (!bodyName || !Number.isFinite(lat) || !Number.isFinite(lon) || !Number.isFinite(ms)) {
  process.stderr.write('usage: client_body_az_alt.mjs BodyName lat lon elev_ms utc_ms\n');
  process.exit(2);
}

const eng = Body[bodyName];
if (!eng) {
  process.stderr.write(`unknown body ${bodyName}\n`);
  process.exit(2);
}

const t = MakeTime(new Date(ms));
const obs = new Observer(lat, lon, elev);
const eq = Equator(eng, t, obs, true, true);
const hor = Horizon(t, obs, eq.ra, eq.dec, 'normal');
console.log(JSON.stringify({ az: hor.azimuth, alt: hor.altitude }));