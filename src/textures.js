import * as THREE from 'three';

// small seeded random so every build looks the same
function rng(seed) {
  let s = (seed * 9301 + 49297) >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

/**
 * One 8x8 block of windows, drawn twice: a colour map (wall + glass) and an emissive map
 * (only the lit windows). The emissive map is what makes the city glow at night.
 */
export function windowMaps({ wall, glass, seed = 1, litChance = 0.35, cells = 8 }) {
  const size = 256;
  const cell = size / cells;
  const colour = document.createElement('canvas');
  const glow = document.createElement('canvas');
  colour.width = colour.height = glow.width = glow.height = size;
  const g = colour.getContext('2d');
  const e = glow.getContext('2d');
  g.fillStyle = wall; g.fillRect(0, 0, size, size);
  e.fillStyle = '#000'; e.fillRect(0, 0, size, size);
  const r = rng(seed);
  for (let y = 0; y < cells; y++) {
    for (let x = 0; x < cells; x++) {
      const px = x * cell + cell * 0.2, py = y * cell + cell * 0.2;
      const w = cell * 0.6, h = cell * 0.55;
      g.fillStyle = glass; g.fillRect(px, py, w, h);
      if (r() < litChance) {
        e.fillStyle = r() < 0.75 ? '#ffb070' : '#ffe6c4';
        e.fillRect(px, py, w, h);
      }
    }
  }
  const map = new THREE.CanvasTexture(colour);
  const emissive = new THREE.CanvasTexture(glow);
  map.colorSpace = THREE.SRGBColorSpace;
  emissive.colorSpace = THREE.SRGBColorSpace;
  [map, emissive].forEach((t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
  });
  return { map, emissive };
}
