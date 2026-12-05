import { COMMUNITY_IMAGE_SIDE, COMMUNITY_MAX_IMAGE_BYTES } from "./community";

export interface PreparedPhoto {
  /** Base64 of the compressed JPEG, ready to send. */
  data: string;
  w: number;
  h: number;
  /** Local preview while it uploads. */
  preview: string;
}

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("bad_image"));
    };
    img.src = url;
  });
}

function toBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
}

/** Shrinks a photo in the browser (longest side 1280 px, JPEG) so it sends fast on mobile data. */
export async function preparePhoto(file: File): Promise<PreparedPhoto> {
  if (!file.type.startsWith("image/")) throw new Error("not_image");
  const img = await loadImage(file);
  const scale = Math.min(1, COMMUNITY_IMAGE_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no_canvas");
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);
  let blob: Blob | null = null;
  for (const q of [0.82, 0.68, 0.5]) {
    blob = await toBlob(canvas, q);
    if (blob && blob.size <= COMMUNITY_MAX_IMAGE_BYTES) break;
  }
  if (!blob || blob.size > COMMUNITY_MAX_IMAGE_BYTES) throw new Error("too_big");
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return { data: btoa(bin), w, h, preview: canvas.toDataURL("image/jpeg", 0.5) };
}
