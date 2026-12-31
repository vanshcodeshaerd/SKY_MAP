/** Small ready-made planet pictures. Kept apart from planetTextures, which needs the 3D engine. */
export const getPlanetThumbnail = (bodyId: string): string => `/worlds/${bodyId.toLowerCase()}.webp`;
