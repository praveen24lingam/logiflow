import { describe, expect, it } from 'vitest';
import { encodeCode39 } from './code39';

describe('encodeCode39', () => {
  it('produces the expected width and bars for LF4827193605 matching mockup.html', () => {
    const encoded = encodeCode39('LF4827193605');
    // 14 chars (*LF4827193605*) * 16 units per char + 19 quiet zone = 243px at 1px/unit
    expect(encoded.totalWidth).toBe(243);
    // 5 bars per character * 14 characters = 70 bars
    expect(encoded.bars).toHaveLength(70);
    // Leading '*' pattern is 010010100 starting at x=10 -> bars: (10,1), (14,1), (16,3), (20,3), (24,1)
    expect(encoded.bars.slice(0, 5)).toEqual([
      { x: 10, width: 1 },
      { x: 14, width: 1 },
      { x: 16, width: 3 },
      { x: 20, width: 3 },
      { x: 24, width: 1 },
    ]);
  });
});
