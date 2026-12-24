import fontkit from "@pdf-lib/fontkit";
import type { Fontkit } from "pdf-lib/cjs/types/fontkit";

type GlyphWriter = {
  glyf: Uint8Array[];
  offset: number;
  _addGlyph(glyph: number): number;
};

/**
 * 쓴 글자만 담은 글꼴을 만드는 fontkit. 원래 fontkit은 글자 모양 데이터의 길이가 홀수일 때
 * 다음 글자의 위치를 반으로 나누며 잃어버려 한글이 빠진다. 글자마다 길이를 4의 배수로 맞춘다.
 */
export const safeFontkit: Fontkit = {
  create(bytes, postscriptName) {
    const font = fontkit.create(bytes, postscriptName);
    const createSubset = font.createSubset.bind(font);
    font.createSubset = () => {
      const subset = createSubset();
      const writer = subset as unknown as GlyphWriter;
      const addGlyph = writer._addGlyph;
      writer._addGlyph = function (glyph) {
        const index = addGlyph.call(this, glyph);
        const data = this.glyf[index];
        const extra = -data.length & 3;
        if (extra > 0) {
          // fontkit은 자기 Buffer로 만든 데이터만 받는다.
          const { alloc } = data.constructor as unknown as { alloc(size: number): Uint8Array };
          const padded = alloc(data.length + extra);
          padded.set(data);
          this.glyf[index] = padded;
          this.offset += extra;
        }
        return index;
      };
      return subset;
    };
    return font as unknown as ReturnType<Fontkit["create"]>;
  },
};
