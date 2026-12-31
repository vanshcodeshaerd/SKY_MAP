/**
 * Only the maths part of three.js. The first page needs it to place planets, and importing it from
 * here keeps the full 3D engine out of the first download.
 */
export { Vector3 } from 'three/src/math/Vector3.js';
export { Quaternion } from 'three/src/math/Quaternion.js';
export { Euler } from 'three/src/math/Euler.js';
export * as MathUtils from 'three/src/math/MathUtils.js';
