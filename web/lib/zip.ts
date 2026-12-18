// Lector mínimo de .zip para el navegador: lee solo el índice y las entradas pedidas,
// sin cargar el archivo completo en memoria. Soporta "stored" y "deflate", y Zip64.

export type ZipEntry = { name: string; method: number; compressedSize: number; size: number; offset: number };

const u16 = (v: DataView, at: number) => v.getUint16(at, true);
const u32 = (v: DataView, at: number) => v.getUint32(at, true);
const u64 = (v: DataView, at: number) => Number(v.getBigUint64(at, true));
async function view(blob: Blob, start: number, end: number) {
  return new DataView(await blob.slice(start, end).arrayBuffer());
}

export async function listZip(blob: Blob): Promise<ZipEntry[]> {
  const tailStart = Math.max(0, blob.size - 65557);
  const tail = await view(blob, tailStart, blob.size);
  let eocd = -1;
  for (let i = tail.byteLength - 22; i >= 0; i--) if (u32(tail, i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('No parece un archivo .zip válido.');
  let count = u16(tail, eocd + 10); let size = u32(tail, eocd + 12); let offset = u32(tail, eocd + 16);
  if (offset === 0xffffffff || size === 0xffffffff || count === 0xffff) {
    const locator = eocd - 20;
    if (locator < 0 || u32(tail, locator) !== 0x07064b50) throw new Error('El .zip usa un formato que no se puede leer.');
    const at = u64(tail, locator + 8);
    const z64 = await view(blob, at, at + 56);
    if (u32(z64, 0) !== 0x06064b50) throw new Error('El .zip usa un formato que no se puede leer.');
    count = u64(z64, 32); size = u64(z64, 40); offset = u64(z64, 48);
  }
  const dir = await view(blob, offset, offset + size);
  const entries: ZipEntry[] = []; const decoder = new TextDecoder();
  let p = 0;
  for (let n = 0; n < count && p + 46 <= dir.byteLength; n++) {
    if (u32(dir, p) !== 0x02014b50) break;
    const nameLength = u16(dir, p + 28), extraLength = u16(dir, p + 30), commentLength = u16(dir, p + 32);
    const name = decoder.decode(new Uint8Array(dir.buffer, dir.byteOffset + p + 46, nameLength));
    let compressedSize = u32(dir, p + 20), entrySize = u32(dir, p + 24), local = u32(dir, p + 42);
    let e = p + 46 + nameLength; const extraEnd = e + extraLength;
    while (e + 4 <= extraEnd) {
      const id = u16(dir, e), length = u16(dir, e + 2); let q = e + 4;
      if (id === 0x0001) {
        if (entrySize === 0xffffffff) { entrySize = u64(dir, q); q += 8; }
        if (compressedSize === 0xffffffff) { compressedSize = u64(dir, q); q += 8; }
        if (local === 0xffffffff) { local = u64(dir, q); }
      }
      e += 4 + length;
    }
    entries.push({ name, method: u16(dir, p + 10), compressedSize, size: entrySize, offset: local });
    p = extraEnd + commentLength;
  }
  return entries;
}

export async function readZipText(blob: Blob, entry: ZipEntry, maxBytes = 400 * 1024 * 1024) {
  if (entry.size > maxBytes) throw new Error(`${entry.name} es demasiado grande para leerlo en el navegador.`);
  const header = await view(blob, entry.offset, entry.offset + 30);
  if (u32(header, 0) !== 0x04034b50) throw new Error('El .zip está dañado.');
  const start = entry.offset + 30 + u16(header, 26) + u16(header, 28);
  const data = blob.slice(start, start + entry.compressedSize);
  if (entry.method === 0) return data.text();
  if (entry.method !== 8) throw new Error(`${entry.name} usa una compresión no soportada.`);
  const stream = data.stream().pipeThrough(new DecompressionStream('deflate-raw')).pipeThrough(new TextDecoderStream());
  let text = '';
  const reader = stream.getReader();
  while (true) { const { done, value } = await reader.read(); if (done) break; text += value; }
  return text;
}
