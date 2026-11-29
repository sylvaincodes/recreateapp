/**
 * Convert byte data into an `ArrayBuffer` that can be used as a fetch body.
 *
 * `Uint8Array<ArrayBufferLike>` is not accepted by every TypeScript DOM
 * `BodyInit` definition. Copying into a fresh `ArrayBuffer` also keeps exact
 * bytes when the source is a subarray with a non-zero byte offset.
 */
export function toArrayBufferBody(bytes: Uint8Array): ArrayBuffer {
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  return buffer;
}
