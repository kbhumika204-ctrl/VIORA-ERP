import { deflateSync, inflateSync } from 'node:zlib';

export interface PdfImageAsset {
  buffer: Buffer;
  mimeType: string;
}

export interface ParsedPdfImage {
  width: number;
  height: number;
  colorSpace: 'DeviceRGB' | 'DeviceGray';
  bitsPerComponent: number;
  filter: 'DCTDecode' | 'FlateDecode';
  data: Buffer;
  alphaData?: Buffer;
}

export function escapePdfText(input: string): string {
  return String(input)
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function parseJpegForPdf(buf: Buffer): ParsedPdfImage | null {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) {
    return null;
  }
  let offset = 2;
  while (offset + 4 < buf.length) {
    if (buf[offset] !== 0xff) {
      offset++;
      continue;
    }
    const marker = buf[offset + 1];
    if (marker === 0xff || marker === 0x00) {
      offset++;
      continue;
    }
    if (marker === 0xd9 || marker === 0xda) {
      break;
    }
    const segLen = buf.readUInt16BE(offset + 2);
    if (segLen < 2 || offset + 2 + segLen > buf.length) {
      break;
    }
    if (
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf)
    ) {
      const precision = buf[offset + 4];
      const height = buf.readUInt16BE(offset + 5);
      const width = buf.readUInt16BE(offset + 7);
      const components = buf[offset + 9];
      if (width > 0 && height > 0 && (components === 1 || components === 3)) {
        return {
          width,
          height,
          colorSpace: components === 1 ? 'DeviceGray' : 'DeviceRGB',
          bitsPerComponent: precision,
          filter: 'DCTDecode',
          data: buf,
        };
      }
      return null;
    }
    offset += 2 + segLen;
  }
  return null;
}

function paethPredictor(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function parsePngForPdf(buf: Buffer): ParsedPdfImage | null {
  const pngSig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (buf.length < 33 || !pngSig.every((b, i) => buf[i] === b)) {
    return null;
  }

  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 8;
  let colorType = 2;
  let interlace = 0;
  const idatChunks: Buffer[] = [];
  let palette: Buffer | null = null;

  while (offset + 8 <= buf.length) {
    const length = buf.readUInt32BE(offset);
    const type = buf.subarray(offset + 4, offset + 8).toString('ascii');
    const dataStart = offset + 8;
    const dataEnd = dataStart + length;
    if (dataEnd + 4 > buf.length) break;

    if (type === 'IHDR' && length >= 13) {
      width = buf.readUInt32BE(dataStart);
      height = buf.readUInt32BE(dataStart + 4);
      bitDepth = buf[dataStart + 8];
      colorType = buf[dataStart + 9];
      interlace = buf[dataStart + 12];
    } else if (type === 'PLTE') {
      palette = buf.subarray(dataStart, dataEnd);
    } else if (type === 'IDAT') {
      idatChunks.push(buf.subarray(dataStart, dataEnd));
    } else if (type === 'IEND') {
      break;
    }
    offset = dataEnd + 4;
  }

  if (
    width <= 0 ||
    height <= 0 ||
    bitDepth !== 8 ||
    interlace !== 0 ||
    idatChunks.length === 0
  ) {
    return null;
  }

  const channels =
    colorType === 0
      ? 1
      : colorType === 2
        ? 3
        : colorType === 3
          ? 1
          : colorType === 4
            ? 2
            : colorType === 6
              ? 4
              : 0;
  if (channels === 0) return null;

  let inflated: Buffer;
  try {
    inflated = inflateSync(Buffer.concat(idatChunks));
  } catch {
    return null;
  }

  const stride = width * channels;
  if (inflated.length < height * (stride + 1)) {
    return null;
  }

  const raw = Buffer.alloc(height * stride);
  const bpp = channels;
  for (let row = 0; row < height; row++) {
    const filterType = inflated[row * (stride + 1)];
    const rowIn = row * (stride + 1) + 1;
    const rowOut = row * stride;
    for (let i = 0; i < stride; i++) {
      const x = inflated[rowIn + i];
      const a = i >= bpp ? raw[rowOut + i - bpp] : 0;
      const b = row > 0 ? raw[rowOut - stride + i] : 0;
      const c = row > 0 && i >= bpp ? raw[rowOut - stride + i - bpp] : 0;
      let val = x;
      if (filterType === 1) val = (x + a) & 0xff;
      else if (filterType === 2) val = (x + b) & 0xff;
      else if (filterType === 3) val = (x + ((a + b) >> 1)) & 0xff;
      else if (filterType === 4) val = (x + paethPredictor(a, b, c)) & 0xff;
      raw[rowOut + i] = val;
    }
  }

  const pixelCount = width * height;
  const rgb = Buffer.alloc(pixelCount * 3);
  const hasAlpha = colorType === 4 || colorType === 6;
  const alpha = hasAlpha ? Buffer.alloc(pixelCount) : undefined;

  for (let i = 0; i < pixelCount; i++) {
    if (colorType === 0) {
      const g = raw[i];
      rgb[i * 3] = g;
      rgb[i * 3 + 1] = g;
      rgb[i * 3 + 2] = g;
    } else if (colorType === 2) {
      rgb[i * 3] = raw[i * 3];
      rgb[i * 3 + 1] = raw[i * 3 + 1];
      rgb[i * 3 + 2] = raw[i * 3 + 2];
    } else if (colorType === 3 && palette) {
      const idx = raw[i] * 3;
      rgb[i * 3] = palette[idx] ?? 0;
      rgb[i * 3 + 1] = palette[idx + 1] ?? 0;
      rgb[i * 3 + 2] = palette[idx + 2] ?? 0;
    } else if (colorType === 4 && alpha) {
      const g = raw[i * 2];
      rgb[i * 3] = g;
      rgb[i * 3 + 1] = g;
      rgb[i * 3 + 2] = g;
      alpha[i] = raw[i * 2 + 1];
    } else if (colorType === 6 && alpha) {
      rgb[i * 3] = raw[i * 4];
      rgb[i * 3 + 1] = raw[i * 4 + 1];
      rgb[i * 3 + 2] = raw[i * 4 + 2];
      alpha[i] = raw[i * 4 + 3];
    }
  }

  return {
    width,
    height,
    colorSpace: 'DeviceRGB',
    bitsPerComponent: 8,
    filter: 'FlateDecode',
    data: deflateSync(rgb),
    alphaData: alpha ? deflateSync(alpha) : undefined,
  };
}

export function parseImageForPdf(
  asset?: PdfImageAsset | null,
): ParsedPdfImage | null {
  if (!asset?.buffer || asset.buffer.length === 0) return null;
  if (asset.mimeType === 'image/jpeg') {
    return parseJpegForPdf(asset.buffer);
  }
  if (asset.mimeType === 'image/png') {
    return parsePngForPdf(asset.buffer);
  }
  return null;
}

/**
 * Assembles a single-page PDF-1.4 document with Helvetica / Helvetica-Bold fonts
 * and optional embedded PNG/JPEG XObject images.
 */
export function assembleSinglePagePdfWithImages(options: {
  pageWidth: number;
  pageHeight: number;
  stream: Buffer;
  images: Array<{ name: string; image: ParsedPdfImage }>;
}): Buffer {
  const objects: Buffer[] = [];
  const xObjectEntries: string[] = [];
  let nextObjId = 7;

  const imageObjects: Buffer[] = [];
  for (const { name, image: img } of options.images) {
    const imgObjId = nextObjId++;
    let smaskRef = '';
    let smaskObjBuf: Buffer | null = null;
    if (img.alphaData) {
      const smaskId = nextObjId++;
      smaskRef = ` /SMask ${smaskId} 0 R`;
      smaskObjBuf = Buffer.concat([
        Buffer.from(
          `${smaskId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${img.width} /Height ${img.height} /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /FlateDecode /Length ${img.alphaData.length} >>\nstream\n`,
          'utf8',
        ),
        img.alphaData,
        Buffer.from('\nendstream\nendobj\n', 'utf8'),
      ]);
    }
    imageObjects.push(
      Buffer.concat([
        Buffer.from(
          `${imgObjId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${img.width} /Height ${img.height} /ColorSpace /${img.colorSpace} /BitsPerComponent ${img.bitsPerComponent} /Filter /${img.filter}${smaskRef} /Length ${img.data.length} >>\nstream\n`,
          'utf8',
        ),
        img.data,
        Buffer.from('\nendstream\nendobj\n', 'utf8'),
      ]),
    );
    if (smaskObjBuf) {
      imageObjects.push(smaskObjBuf);
    }
    xObjectEntries.push(`/${name} ${imgObjId} 0 R`);
  }

  const xObjectDict =
    xObjectEntries.length > 0
      ? ` /XObject << ${xObjectEntries.join(' ')} >>`
      : '';

  objects.push(
    Buffer.from('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n', 'utf8'),
    Buffer.from('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n', 'utf8'),
    Buffer.from(
      `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${options.pageWidth} ${options.pageHeight}] /Resources << /Font << /F1 4 0 R /F2 5 0 R >>${xObjectDict} >> /Contents 6 0 R >>\nendobj\n`,
      'utf8',
    ),
    Buffer.from(
      '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
      'utf8',
    ),
    Buffer.from(
      '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n',
      'utf8',
    ),
    Buffer.concat([
      Buffer.from(`6 0 obj\n<< /Length ${options.stream.length} >>\nstream\n`, 'utf8'),
      options.stream,
      Buffer.from('\nendstream\nendobj\n', 'utf8'),
    ]),
    ...imageObjects,
  );

  const chunks: Buffer[] = [Buffer.from('%PDF-1.4\n', 'utf8')];
  let bytePos = chunks[0].length;
  const offsets: number[] = [0];

  for (const obj of objects) {
    offsets.push(bytePos);
    chunks.push(obj);
    bytePos += obj.length;
  }

  const xrefOffset = bytePos;
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    xref += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  xref += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  chunks.push(Buffer.from(xref, 'utf8'));

  return Buffer.concat(chunks);
}
