/**
 * On-device photo preparation for a scan.
 *
 * - Longest side is capped at 1024 px and re-encoded as JPEG ~0.8. Drawing to
 *   a canvas drops EXIF (including GPS) as a side effect of re-encoding.
 * - SHA-256 is computed over the *compressed* bytes, so the server-side cache
 *   key matches whatever was actually uploaded.
 * - Nothing here touches the network; the photo only leaves the phone when the
 *   user taps Analyze.
 */

export const MAX_IMAGE_SIDE = 1024;
export const JPEG_QUALITY = 0.8;

export interface PreparedImage {
  /** Raw base64 without the data URL prefix — what the action takes. */
  base64: string;
  /** Local preview URL (data URL), never uploaded. */
  dataUrl: string;
  /** Hex SHA-256 of the compressed bytes. */
  hash: string;
  bytes: number;
  width: number;
  height: number;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
  }
  return btoa(binary);
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  if (!globalThis.crypto?.subtle) {
    throw new Error(
      "This browser cannot hash photos. Open Thali AI over https or localhost.",
    );
  }
  const digest = await crypto.subtle.digest("SHA-256", bytes as unknown as BufferSource);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

async function decodeImage(file: File): Promise<{
  width: number;
  height: number;
  draw: (ctx: CanvasRenderingContext2D, width: number, height: number) => void;
  release: () => void;
}> {
  if (typeof createImageBitmap === "function") {
    const bitmap = await createImageBitmap(file);
    return {
      width: bitmap.width,
      height: bitmap.height,
      draw: (ctx, width, height) => ctx.drawImage(bitmap, 0, 0, width, height),
      release: () => bitmap.close(),
    };
  }

  const url = URL.createObjectURL(file);
  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const element = new Image();
    element.onload = () => resolve(element);
    element.onerror = () => reject(new Error("That photo could not be opened."));
    element.src = url;
  });
  return {
    width: image.naturalWidth,
    height: image.naturalHeight,
    draw: (ctx, width, height) => ctx.drawImage(image, 0, 0, width, height),
    release: () => URL.revokeObjectURL(url),
  };
}

export async function prepareImage(file: File): Promise<PreparedImage> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Please choose a photo of your meal.");
  }

  const decoded = await decodeImage(file);
  const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(decoded.width, decoded.height));
  const width = Math.max(1, Math.round(decoded.width * scale));
  const height = Math.max(1, Math.round(decoded.height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) {
    decoded.release();
    throw new Error("This browser cannot prepare the photo. Try another device.");
  }
  decoded.draw(context, width, height);
  decoded.release();

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", JPEG_QUALITY),
  );
  if (!blob) throw new Error("That photo could not be compressed. Please retake it.");

  const buffer = new Uint8Array(await blob.arrayBuffer());
  const hash = await sha256Hex(buffer);

  return {
    base64: bytesToBase64(buffer),
    dataUrl: canvas.toDataURL("image/jpeg", JPEG_QUALITY),
    hash,
    bytes: buffer.byteLength,
    width,
    height,
  };
}
