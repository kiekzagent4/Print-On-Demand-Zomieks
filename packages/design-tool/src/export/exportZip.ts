/* ------------------------------------------------------------------ *
 *  E10: Batch ZIP Export — bundle multiple design files into a ZIP     *
 *                                                                      *
 *  Minimal ZIP implementation (no external dependency).                *
 *  Supports: Store (no compression) for already-compressed PNGs.      *
 * ------------------------------------------------------------------ */

interface ZipEntry {
  name: string;
  data: Uint8Array;
}

/**
 * Create a ZIP file from named blobs.
 * Uses Store method (no compression) since PNGs are already compressed.
 */
export async function createZipFromBlobs(
  files: Array<{ name: string; blob: Blob }>
): Promise<Blob> {
  const entries: ZipEntry[] = [];
  for (const f of files) {
    const buf = await f.blob.arrayBuffer();
    entries.push({ name: f.name, data: new Uint8Array(buf) });
  }
  return buildZip(entries);
}

function buildZip(entries: ZipEntry[]): Blob {
  const parts: Uint8Array[] = [];
  const centralDir: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = new TextEncoder().encode(entry.name);
    const crc = crc32(entry.data);

    // Local file header (30 + name length)
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);  // local file header signature
    lv.setUint16(4, 20, true);           // version needed
    lv.setUint16(6, 0, true);            // flags
    lv.setUint16(8, 0, true);            // compression: store
    lv.setUint16(10, 0, true);           // mod time
    lv.setUint16(12, 0, true);           // mod date
    lv.setUint32(14, crc, true);         // CRC-32
    lv.setUint32(18, entry.data.length, true); // compressed size
    lv.setUint32(22, entry.data.length, true); // uncompressed size
    lv.setUint16(26, nameBytes.length, true);  // filename length
    lv.setUint16(28, 0, true);           // extra field length
    localHeader.set(nameBytes, 30);

    // Central directory entry (46 + name length)
    const cdEntry = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(cdEntry.buffer);
    cv.setUint32(0, 0x02014b50, true);   // central directory signature
    cv.setUint16(4, 20, true);            // version made by
    cv.setUint16(6, 20, true);            // version needed
    cv.setUint16(8, 0, true);             // flags
    cv.setUint16(10, 0, true);            // compression: store
    cv.setUint16(12, 0, true);            // mod time
    cv.setUint16(14, 0, true);            // mod date
    cv.setUint32(16, crc, true);          // CRC-32
    cv.setUint32(20, entry.data.length, true); // compressed size
    cv.setUint32(24, entry.data.length, true); // uncompressed size
    cv.setUint16(28, nameBytes.length, true);  // filename length
    cv.setUint16(30, 0, true);            // extra field length
    cv.setUint16(32, 0, true);            // comment length
    cv.setUint16(34, 0, true);            // disk number start
    cv.setUint16(36, 0, true);            // internal attributes
    cv.setUint32(38, 0, true);            // external attributes
    cv.setUint32(42, offset, true);       // offset of local header
    cdEntry.set(nameBytes, 46);

    parts.push(localHeader);
    parts.push(entry.data);
    centralDir.push(cdEntry);

    offset += localHeader.length + entry.data.length;
  }

  // Central directory
  const cdOffset = offset;
  let cdSize = 0;
  for (const cd of centralDir) {
    parts.push(cd);
    cdSize += cd.length;
  }

  // End of central directory (22 bytes)
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);      // EOCD signature
  ev.setUint16(4, 0, true);                // disk number
  ev.setUint16(6, 0, true);                // CD start disk
  ev.setUint16(8, entries.length, true);    // entries on this disk
  ev.setUint16(10, entries.length, true);   // total entries
  ev.setUint32(12, cdSize, true);           // CD size
  ev.setUint32(16, cdOffset, true);         // CD offset
  ev.setUint16(20, 0, true);               // comment length
  parts.push(eocd);

  return new Blob(parts as BlobPart[], { type: "application/zip" });
}

/** CRC-32 (IEEE) — needed for ZIP file format. */
function crc32(data: Uint8Array): number {
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < data.length; i++) {
    crc ^= data[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xEDB88320 : 0);
    }
  }
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

/** Trigger a browser download of the ZIP file. */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 100);
}
