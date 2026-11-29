import { describe, expect, it } from "vitest";
import { toArrayBufferBody } from "./upload-body.js";

describe("toArrayBufferBody", () => {
  it("copies exact bytes from a subarray into an ArrayBuffer", () => {
    const source = new Uint8Array([1, 2, 3, 4, 5]);
    const view = source.subarray(1, 4);

    const body = toArrayBufferBody(view);

    expect(body).toBeInstanceOf(ArrayBuffer);
    expect(Array.from(new Uint8Array(body))).toEqual([2, 3, 4]);
  });
});
