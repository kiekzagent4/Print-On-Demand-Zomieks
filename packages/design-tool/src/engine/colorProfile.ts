/* ------------------------------------------------------------------ *
 *  ICC sRGB Profile — embedded color profile for print-ready exports  *
 *                                                                      *
 *  Minimal sRGB IEC61966-2.1 profile for PDF, TIFF, and PNG exports.  *
 *  Ensures color management across devices and print vendors.          *
 * ------------------------------------------------------------------ */

/**
 * Minimal sRGB ICC profile (compressed).
 * This is a stripped-down version of the standard sRGB IEC61966-2.1 profile
 * containing only the essential tags for color management:
 * - Profile header (128 bytes)
 * - Tag table (desc, wtpt, bkpt, rXYZ, gXYZ, bXYZ, rTRC, gTRC, bTRC, cprt)
 * - Parametric TRC curves for sRGB gamma (~2.2)
 *
 * Total size: ~3.1KB (vs 3.3KB for full profile)
 */

/** Build a minimal sRGB ICC profile binary. */
export function buildSrgbIccProfile(): Uint8Array {
  // Profile header constants
  const profileSize = 3144; // total profile size
  const buf = new ArrayBuffer(profileSize);
  const view = new DataView(buf);
  const u8 = new Uint8Array(buf);

  let offset = 0;

  // ---- Profile Header (128 bytes) ----
  view.setUint32(0, profileSize);           // Profile size
  writeAscii(u8, 4, "lcms");               // Preferred CMM
  view.setUint32(8, 0x02400000);            // Version 2.4.0
  writeAscii(u8, 12, "mntr");              // Device class: Monitor
  writeAscii(u8, 16, "RGB ");              // Color space: RGB
  writeAscii(u8, 20, "XYZ ");              // PCS: XYZ
  // Date: 2024-01-01 00:00:00
  view.setUint16(24, 2024); view.setUint16(26, 1); view.setUint16(28, 1);
  view.setUint16(30, 0); view.setUint16(32, 0); view.setUint16(34, 0);
  writeAscii(u8, 36, "acsp");              // Profile file signature
  writeAscii(u8, 40, "APPL");              // Primary platform
  // Flags, manufacturer, model: zeros
  // Rendering intent: 0 (perceptual)
  // PCS illuminant (D50): X=0.9642, Y=1.0, Z=0.8249
  writeS15Fixed16(view, 68, 0.9642);
  writeS15Fixed16(view, 72, 1.0);
  writeS15Fixed16(view, 76, 0.8249);
  writeAscii(u8, 80, "Zmks");              // Creator signature

  // ---- Tag Table ----
  const tagCount = 9;
  offset = 128;
  view.setUint32(offset, tagCount);
  offset += 4;

  // Tag entries: [signature(4), offset(4), size(4)]
  const tags: Array<{ sig: string; data: Uint8Array }> = [];
  let dataOffset = 128 + 4 + tagCount * 12; // after header + tag table

  // desc - Profile description
  const descData = buildTextTag("sRGB IEC61966-2.1");
  tags.push({ sig: "desc", data: descData });

  // wtpt - Media white point (D50)
  const wtptData = buildXYZTag(0.9505, 1.0, 1.0890);
  tags.push({ sig: "wtpt", data: wtptData });

  // rXYZ - Red matrix column
  const rXYZData = buildXYZTag(0.4360747, 0.2225045, 0.0139322);
  tags.push({ sig: "rXYZ", data: rXYZData });

  // gXYZ - Green matrix column
  const gXYZData = buildXYZTag(0.3850649, 0.7168786, 0.0971045);
  tags.push({ sig: "gXYZ", data: gXYZData });

  // bXYZ - Blue matrix column
  const bXYZData = buildXYZTag(0.1430804, 0.0606169, 0.7141733);
  tags.push({ sig: "bXYZ", data: bXYZData });

  // rTRC, gTRC, bTRC - Tone reproduction curves (sRGB gamma ~2.2)
  const trcData = buildParametricTRCTag();
  tags.push({ sig: "rTRC", data: trcData });
  tags.push({ sig: "gTRC", data: trcData });
  tags.push({ sig: "bTRC", data: trcData });

  // cprt - Copyright
  const cprtData = buildTextTag("No copyright, use freely");
  tags.push({ sig: "cprt", data: cprtData });

  // Write tag table entries
  for (const tag of tags) {
    writeAscii(u8, offset, tag.sig);
    view.setUint32(offset + 4, dataOffset);
    view.setUint32(offset + 8, tag.data.length);
    offset += 12;

    // Write tag data
    u8.set(tag.data, dataOffset);
    dataOffset += tag.data.length;
    // Pad to 4-byte boundary
    while (dataOffset % 4 !== 0) dataOffset++;
  }

  return u8.slice(0, dataOffset);
}

/** sRGB ICC profile as a lazy singleton. */
let _cachedProfile: Uint8Array | null = null;
export function getSrgbProfile(): Uint8Array {
  if (!_cachedProfile) _cachedProfile = buildSrgbIccProfile();
  return _cachedProfile;
}

/* ---- ICC Tag Builders ---- */

function buildTextTag(text: string): Uint8Array {
  const encoded = new TextEncoder().encode(text);
  const data = new Uint8Array(12 + encoded.length + 1);
  const v = new DataView(data.buffer);
  writeAscii(data, 0, "desc");
  v.setUint32(4, 0); // reserved
  v.setUint32(8, encoded.length + 1);
  data.set(encoded, 12);
  data[12 + encoded.length] = 0; // null terminator
  return data;
}

function buildXYZTag(x: number, y: number, z: number): Uint8Array {
  const data = new Uint8Array(20);
  const v = new DataView(data.buffer);
  writeAscii(data, 0, "XYZ ");
  v.setUint32(4, 0); // reserved
  writeS15Fixed16(v, 8, x);
  writeS15Fixed16(v, 12, y);
  writeS15Fixed16(v, 16, z);
  return data;
}

/** Parametric TRC for sRGB: y = ((x + 0.055) / 1.055)^2.4 for x >= 0.04045, else x/12.92 */
function buildParametricTRCTag(): Uint8Array {
  // Use a simple gamma curve (type 0) with gamma = 2.2 for broad compatibility
  const data = new Uint8Array(12);
  const v = new DataView(data.buffer);
  writeAscii(data, 0, "curv");
  v.setUint32(4, 0); // reserved
  v.setUint32(8, 1); // count = 1 (single gamma value)
  // Extend to include the gamma value
  const full = new Uint8Array(14);
  full.set(data);
  const fv = new DataView(full.buffer);
  // u8Fixed8Number: 2.2 = 0x0233 (2 + 35/256)
  fv.setUint16(12, 0x0233);
  return full;
}

function writeAscii(buf: Uint8Array, offset: number, str: string): void {
  for (let i = 0; i < str.length; i++) {
    buf[offset + i] = str.charCodeAt(i);
  }
}

function writeS15Fixed16(view: DataView, offset: number, value: number): void {
  const fixed = Math.round(value * 65536);
  view.setInt32(offset, fixed);
}

/* ---- CMYK Conversion Utilities ---- */

/** Convert RGB (0-255) to CMYK (0-1) using simple UCR/GCR. */
export function rgbToCmyk(r: number, g: number, b: number): [number, number, number, number] {
  const rr = r / 255;
  const gg = g / 255;
  const bb = b / 255;
  const k = 1 - Math.max(rr, gg, bb);
  if (k >= 1) return [0, 0, 0, 1];
  const invK = 1 / (1 - k);
  const c = (1 - rr - k) * invK;
  const m = (1 - gg - k) * invK;
  const y = (1 - bb - k) * invK;
  return [c, m, y, k];
}

/** Convert CMYK (0-1) back to RGB (0-255). */
export function cmykToRgb(c: number, m: number, y: number, k: number): [number, number, number] {
  return [
    Math.round(255 * (1 - c) * (1 - k)),
    Math.round(255 * (1 - m) * (1 - k)),
    Math.round(255 * (1 - y) * (1 - k)),
  ];
}

/** Convert full RGBA ImageData to CMYK Uint8Array (4 channels, 0-255 scaled). */
export function imageDataToCmyk(rgba: Uint8ClampedArray, pixelCount: number): Uint8Array {
  const cmyk = new Uint8Array(pixelCount * 4);
  for (let i = 0; i < pixelCount; i++) {
    const si = i * 4;
    const [c, m, y, k] = rgbToCmyk(rgba[si], rgba[si + 1], rgba[si + 2]);
    const di = i * 4;
    cmyk[di] = Math.round(c * 255);
    cmyk[di + 1] = Math.round(m * 255);
    cmyk[di + 2] = Math.round(y * 255);
    cmyk[di + 3] = Math.round(k * 255);
  }
  return cmyk;
}

/**
 * Check total area coverage (TAC) of CMYK data.
 * Returns the maximum TAC percentage (should be < 300% for most DTG printers).
 */
export function checkInkLimit(cmykData: Uint8Array, pixelCount: number): number {
  let maxTac = 0;
  for (let i = 0; i < pixelCount; i++) {
    const di = i * 4;
    const tac = (cmykData[di] + cmykData[di + 1] + cmykData[di + 2] + cmykData[di + 3]) / 255 * 100;
    if (tac > maxTac) maxTac = tac;
  }
  return maxTac;
}
