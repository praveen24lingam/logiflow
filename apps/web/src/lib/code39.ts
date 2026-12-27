/* Code 39: each character is 9 elements (bar, space, bar ...). 1 = wide (3 units), 0 = narrow (1 unit). */
const CODE39_PATTERNS: Record<string, string> = {
  '0': '000110100',
  '1': '100100001',
  '2': '001100001',
  '3': '101100000',
  '4': '000110001',
  '5': '100110000',
  '6': '001110000',
  '7': '000100101',
  '8': '100100100',
  '9': '001100100',
  L: '001000011',
  F: '001011000',
  '*': '010010100',
};

export interface BarcodeRect {
  x: number;
  width: number;
}

export interface Code39Encoding {
  totalWidth: number;
  bars: BarcodeRect[];
}

export function encodeCode39(text: string): Code39Encoding {
  let x = 10; // 10 units of quiet zone
  const bars: BarcodeRect[] = [];

  for (const ch of `*${text.toUpperCase()}*`) {
    const pattern = CODE39_PATTERNS[ch];
    if (!pattern) {
      throw new Error(`Unsupported Code 39 character: ${ch}`);
    }
    for (let i = 0; i < pattern.length; i += 1) {
      const width = pattern[i] === '1' ? 3 : 1;
      if (i % 2 === 0) {
        bars.push({ x, width });
      }
      x += width;
    }
    x += 1; // inter-character gap
  }

  return {
    totalWidth: x + 9, // 10 units trailing quiet zone (1 gap already added)
    bars,
  };
}
