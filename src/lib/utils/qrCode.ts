/**
 * Zero-dependency ISO/IEC 18004 Byte-mode QR Code encoder (Versions 1..13, EC Level M).
 * Generates exact module matrices suitable for inline SVG rendering without third-party packages.
 */

const MODE_8BIT_BYTE = 4; // 0100
const EC_LEVEL_M = 0; // Error correction M (format bits 00)

// RS block specs for EC Level M across Versions 1..13: [count1, total1, data1, (count2, total2, data2)?]
const RS_BLOCK_TABLE_M: number[][] = [
  [1, 26, 16], // v1
  [1, 44, 28], // v2
  [1, 70, 44], // v3
  [2, 50, 32], // v4
  [2, 67, 43], // v5
  [4, 43, 27], // v6
  [4, 49, 31], // v7
  [2, 60, 38, 2, 61, 39], // v8
  [3, 58, 36, 2, 59, 37], // v9
  [4, 69, 43, 1, 70, 44], // v10
  [1, 80, 50, 4, 81, 51], // v11
  [6, 58, 36, 2, 59, 37], // v12
  [8, 59, 37, 1, 60, 38], // v13
];

const ALIGNMENT_PATTERNS: number[][] = [
  [],
  [6, 18],
  [6, 22],
  [6, 26],
  [6, 30],
  [6, 34],
  [6, 22, 38],
  [6, 24, 42],
  [6, 26, 46],
  [6, 28, 50],
  [6, 30, 54],
  [6, 32, 58],
  [6, 34, 62],
];

const EXP_TABLE = new Uint8Array(256);
const LOG_TABLE = new Uint8Array(256);
(() => {
  for (let i = 0; i < 8; i++) EXP_TABLE[i] = 1 << i;
  for (let i = 8; i < 256; i++) {
    EXP_TABLE[i] = EXP_TABLE[i - 4] ^ EXP_TABLE[i - 5] ^ EXP_TABLE[i - 6] ^ EXP_TABLE[i - 8];
  }
  for (let i = 0; i < 255; i++) {
    LOG_TABLE[EXP_TABLE[i]] = i;
  }
})();

function gexp(n: number): number {
  return EXP_TABLE[((n % 255) + 255) % 255];
}

function glog(n: number): number {
  if (n < 1) throw new Error(`Invalid GF(256) log input: ${n}`);
  return LOG_TABLE[n];
}

function makePoly(values: number[], shift: number): Uint8Array {
  let offset = 0;
  while (offset < values.length && values[offset] === 0) offset++;
  const out = new Uint8Array(values.length - offset + shift);
  for (let i = 0; i < values.length - offset; i++) out[i] = values[i + offset];
  return out;
}

function multiplyPoly(a: Uint8Array, b: Uint8Array): Uint8Array {
  const out = new Array<number>(a.length + b.length - 1).fill(0);
  for (let i = 0; i < a.length; i++) {
    for (let j = 0; j < b.length; j++) {
      out[i + j] ^= gexp(glog(a[i]) + glog(b[j]));
    }
  }
  return makePoly(out, 0);
}

function modPoly(dividend: Uint8Array, divisor: Uint8Array): Uint8Array {
  let cur = dividend;
  while (cur.length - divisor.length >= 0) {
    const ratio = glog(cur[0]) - glog(divisor[0]);
    const next = Array.from(cur);
    for (let i = 0; i < divisor.length; i++) {
      next[i] ^= gexp(glog(divisor[i]) + ratio);
    }
    cur = makePoly(next, 0);
  }
  return cur;
}

function ecPolynomial(ecLen: number): Uint8Array {
  let poly = makePoly([1], 0);
  for (let i = 0; i < ecLen; i++) {
    poly = multiplyPoly(poly, makePoly([1, gexp(i)], 0));
  }
  return poly;
}

function getRsBlocks(version: number): Array<{ totalCount: number; dataCount: number }> {
  const spec = RS_BLOCK_TABLE_M[version - 1];
  const blocks: Array<{ totalCount: number; dataCount: number }> = [];
  for (let i = 0; i < spec.length; i += 3) {
    const count = spec[i];
    const totalCount = spec[i + 1];
    const dataCount = spec[i + 2];
    for (let j = 0; j < count; j++) {
      blocks.push({ totalCount, dataCount });
    }
  }
  return blocks;
}

function lengthInBits(version: number): number {
  return version < 10 ? 8 : 16;
}

function bchDigit(data: number): number {
  let d = 0;
  let val = data;
  while (val !== 0) {
    d++;
    val >>>= 1;
  }
  return d;
}

const G15 = (1 << 10) | (1 << 8) | (1 << 5) | (1 << 4) | (1 << 2) | (1 << 1) | 1;
const G15_MASK = (1 << 14) | (1 << 12) | (1 << 10) | (1 << 4) | (1 << 1);
const G18 = (1 << 12) | (1 << 11) | (1 << 10) | (1 << 9) | (1 << 8) | (1 << 5) | (1 << 2) | 1;

function bchTypeInfo(data: number): number {
  let d = data << 10;
  const g15Digits = bchDigit(G15);
  while (bchDigit(d) - g15Digits >= 0) {
    d ^= G15 << (bchDigit(d) - g15Digits);
  }
  return ((data << 10) | d) ^ G15_MASK;
}

function bchTypeNumber(version: number): number {
  let d = version << 12;
  const g18Digits = bchDigit(G18);
  while (bchDigit(d) - g18Digits >= 0) {
    d ^= G18 << (bchDigit(d) - g18Digits);
  }
  return (version << 12) | d;
}

function maskBit(pattern: number, row: number, col: number): boolean {
  switch (pattern) {
    case 0:
      return (row + col) % 2 === 0;
    case 1:
      return row % 2 === 0;
    case 2:
      return col % 3 === 0;
    case 3:
      return (row + col) % 3 === 0;
    case 4:
      return (Math.floor(row / 2) + Math.floor(col / 3)) % 2 === 0;
    case 5:
      return ((row * col) % 2) + ((row * col) % 3) === 0;
    case 6:
      return (((row * col) % 2) + ((row * col) % 3)) % 2 === 0;
    case 7:
      return (((row * col) % 3) + ((row + col) % 2)) % 2 === 0;
    default:
      return false;
  }
}

function encodeCodewords(bytes: Uint8Array, version: number): number[] {
  const blocks = getRsBlocks(version);
  const totalDataCount = blocks.reduce((acc, b) => acc + b.dataCount, 0);

  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) {
      bits.push((val >> i) & 1);
    }
  };

  pushBits(MODE_8BIT_BYTE, 4);
  pushBits(bytes.length, lengthInBits(version));
  for (let i = 0; i < bytes.length; i++) {
    pushBits(bytes[i], 8);
  }

  const totalBitCount = totalDataCount * 8;
  if (bits.length + 4 <= totalBitCount) {
    pushBits(0, 4);
  }
  while (bits.length % 8 !== 0) {
    bits.push(0);
  }
  let padToggle = 0;
  while (bits.length < totalBitCount) {
    pushBits(padToggle++ % 2 === 0 ? 0xec : 0x11, 8);
  }

  const packedBytes = new Uint8Array(totalDataCount);
  for (let i = 0; i < totalDataCount; i++) {
    let b = 0;
    for (let bit = 0; bit < 8; bit++) {
      b = (b << 1) | bits[i * 8 + bit];
    }
    packedBytes[i] = b;
  }

  let offset = 0;
  let maxDc = 0;
  let maxEc = 0;
  const dcBlocks: Uint8Array[] = [];
  const ecBlocks: Uint8Array[] = [];

  for (const blk of blocks) {
    const dcCount = blk.dataCount;
    const ecCount = blk.totalCount - dcCount;
    maxDc = Math.max(maxDc, dcCount);
    maxEc = Math.max(maxEc, ecCount);

    const dc = packedBytes.slice(offset, offset + dcCount);
    offset += dcCount;
    dcBlocks.push(dc);

    const rsPoly = ecPolynomial(ecCount);
    const rawPoly = makePoly(Array.from(dc), rsPoly.length - 1);
    const remainder = modPoly(rawPoly, rsPoly);
    const ec = new Uint8Array(rsPoly.length - 1);
    for (let i = 0; i < ec.length; i++) {
      const modIndex = i + remainder.length - ec.length;
      ec[i] = modIndex >= 0 ? remainder[modIndex] : 0;
    }
    ecBlocks.push(ec);
  }

  const result: number[] = [];
  for (let i = 0; i < maxDc; i++) {
    for (const dc of dcBlocks) {
      if (i < dc.length) result.push(dc[i]);
    }
  }
  for (let i = 0; i < maxEc; i++) {
    for (const ec of ecBlocks) {
      if (i < ec.length) result.push(ec[i]);
    }
  }
  return result;
}

function buildMatrix(version: number, codewords: number[], maskPattern: number, testMode: boolean): boolean[][] {
  const size = version * 4 + 17;
  const modules: Array<Array<boolean | null>> = Array.from({ length: size }, () =>
    Array<boolean | null>(size).fill(null)
  );

  const placeFinder = (row: number, col: number) => {
    for (let r = -1; r <= 7; r++) {
      if (row + r < 0 || row + r >= size) continue;
      for (let c = -1; c <= 7; c++) {
        if (col + c < 0 || col + c >= size) continue;
        const dark =
          (0 <= r && r <= 6 && (c === 0 || c === 6)) ||
          (0 <= c && c <= 6 && (r === 0 || r === 6)) ||
          (2 <= r && r <= 4 && 2 <= c && c <= 4);
        modules[row + r][col + c] = dark;
      }
    }
  };

  placeFinder(0, 0);
  placeFinder(size - 7, 0);
  placeFinder(0, size - 7);

  // Alignment patterns
  const pos = ALIGNMENT_PATTERNS[version - 1];
  for (let i = 0; i < pos.length; i++) {
    for (let j = 0; j < pos.length; j++) {
      const row = pos[i];
      const col = pos[j];
      if (modules[row][col] !== null) continue;
      for (let r = -2; r <= 2; r++) {
        for (let c = -2; c <= 2; c++) {
          modules[row + r][col + c] = r === -2 || r === 2 || c === -2 || c === 2 || (r === 0 && c === 0);
        }
      }
    }
  }

  // Timing patterns
  for (let r = 8; r < size - 8; r++) {
    if (modules[r][6] === null) modules[r][6] = r % 2 === 0;
  }
  for (let c = 8; c < size - 8; c++) {
    if (modules[6][c] === null) modules[6][c] = c % 2 === 0;
  }

  // Format information
  const formatBits = bchTypeInfo((EC_LEVEL_M << 3) | maskPattern);
  for (let i = 0; i < 15; i++) {
    const mod = !testMode && ((formatBits >> i) & 1) === 1;
    if (i < 6) modules[i][8] = mod;
    else if (i < 8) modules[i + 1][8] = mod;
    else modules[size - 15 + i][8] = mod;

    if (i < 8) modules[8][size - i - 1] = mod;
    else if (i < 9) modules[8][15 - i] = mod;
    else modules[8][15 - i - 1] = mod;
  }
  modules[size - 8][8] = !testMode;

  // Version information for versions >= 7
  if (version >= 7) {
    const versionBits = bchTypeNumber(version);
    for (let i = 0; i < 18; i++) {
      const mod = !testMode && ((versionBits >> i) & 1) === 1;
      modules[Math.floor(i / 3)][(i % 3) + size - 8 - 3] = mod;
      modules[(i % 3) + size - 8 - 3][Math.floor(i / 3)] = mod;
    }
  }

  // Map data bits
  let inc = -1;
  let row = size - 1;
  let bitIdx = 7;
  let byteIdx = 0;

  for (let col = size - 1; col > 0; col -= 2) {
    if (col === 6) col--;
    while (true) {
      for (let c = 0; c < 2; c++) {
        if (modules[row][col - c] === null) {
          let dark = false;
          if (byteIdx < codewords.length) {
            dark = ((codewords[byteIdx] >> bitIdx) & 1) === 1;
          }
          if (maskBit(maskPattern, row, col - c)) {
            dark = !dark;
          }
          modules[row][col - c] = dark;
          bitIdx--;
          if (bitIdx === -1) {
            byteIdx++;
            bitIdx = 7;
          }
        }
      }
      row += inc;
      if (row < 0 || size <= row) {
        row -= inc;
        inc = -inc;
        break;
      }
    }
  }

  return modules.map((r) => r.map((cell) => Boolean(cell)));
}

function penaltyScore(matrix: boolean[][]): number {
  const n = matrix.length;
  let lost = 0;

  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      let same = 0;
      const dark = matrix[r][c];
      for (let dr = -1; dr <= 1; dr++) {
        if (r + dr < 0 || n <= r + dr) continue;
        for (let dc = -1; dc <= 1; dc++) {
          if (c + dc < 0 || n <= c + dc || (dr === 0 && dc === 0)) continue;
          if (dark === matrix[r + dr][c + dc]) same++;
        }
      }
      if (same > 5) lost += 3 + same - 5;
    }
  }

  for (let r = 0; r < n - 1; r++) {
    for (let c = 0; c < n - 1; c++) {
      let count = 0;
      if (matrix[r][c]) count++;
      if (matrix[r + 1][c]) count++;
      if (matrix[r][c + 1]) count++;
      if (matrix[r + 1][c + 1]) count++;
      if (count === 0 || count === 4) lost += 3;
    }
  }

  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n - 6; c++) {
      if (
        matrix[r][c] &&
        !matrix[r][c + 1] &&
        matrix[r][c + 2] &&
        matrix[r][c + 3] &&
        matrix[r][c + 4] &&
        !matrix[r][c + 5] &&
        matrix[r][c + 6]
      ) {
        lost += 40;
      }
    }
  }

  for (let c = 0; c < n; c++) {
    for (let r = 0; r < n - 6; r++) {
      if (
        matrix[r][c] &&
        !matrix[r + 1][c] &&
        matrix[r + 2][c] &&
        matrix[r + 3][c] &&
        matrix[r + 4][c] &&
        !matrix[r + 5][c] &&
        matrix[r + 6][c]
      ) {
        lost += 40;
      }
    }
  }

  let darkCount = 0;
  for (let c = 0; c < n; c++) {
    for (let r = 0; r < n; r++) {
      if (matrix[r][c]) darkCount++;
    }
  }
  const ratio = Math.abs((100 * darkCount) / n / n - 50) / 5;
  return lost + ratio * 10;
}

export function generateQrMatrix(value: string): boolean[][] {
  const bytes = new TextEncoder().encode(value || "https://girvasa.io/download");

  let version = 1;
  for (; version <= RS_BLOCK_TABLE_M.length; version++) {
    const blocks = getRsBlocks(version);
    const totalDataBytes = blocks.reduce((acc, b) => acc + b.dataCount, 0);
    const neededBits = 4 + lengthInBits(version) + bytes.length * 8;
    if (neededBits <= totalDataBytes * 8) break;
  }
  if (version > RS_BLOCK_TABLE_M.length) {
    throw new Error(`QR payload exceeds Version ${RS_BLOCK_TABLE_M.length} capacity`);
  }

  const codewords = encodeCodewords(bytes, version);
  let bestMask = 0;
  let minPenalty = Number.POSITIVE_INFINITY;
  for (let mask = 0; mask < 8; mask++) {
    const test = buildMatrix(version, codewords, mask, true);
    const score = penaltyScore(test);
    if (score < minPenalty) {
      minPenalty = score;
      bestMask = mask;
    }
  }
  return buildMatrix(version, codewords, bestMask, false);
}

export function buildQrSvgPath(matrix: boolean[][]): string {
  const parts: string[] = [];
  for (let r = 0; r < matrix.length; r++) {
    for (let c = 0; c < matrix[r].length; c++) {
      if (matrix[r][c]) {
        parts.push(`M${c},${r}h1v1h-1z`);
      }
    }
  }
  return parts.join("");
}

