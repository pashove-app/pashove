import type { MediaKind } from "@/lib/r2/media";

export type UploadResult = { id: string; url?: string; name?: string };

/**
 * Erreur d'envoi porteuse d'un code stable, pour que l'interface distingue
 * un refus de signature (403), un CORS bloqué, un bucket absent ou une
 * configuration manquante.
 */
export class UploadError extends Error {
  readonly code: string;

  constructor(code: string) {
    super(code);
    this.name = "UploadError";
    this.code = code;
  }
}

async function errorCode(response: Response, prefix: string): Promise<UploadError> {
  const payload = (await response.json().catch(() => null)) as { error?: unknown } | null;
  const detail = typeof payload?.error === "string" ? payload.error : String(response.status);
  return new UploadError(`${prefix}_${detail}`);
}

/**
 * Certains navigateurs annoncent `application/octet-stream` pour un PDF ou un
 * ZIP. On retombe alors sur l'extension : c'est elle qui décide du type signé.
 */
const EXTENSION_TYPES: Record<string, string> = {
  pdf: "application/pdf",
  zip: "application/zip",
  epub: "application/epub+zip",
  mp3: "audio/mpeg",
  mp4: "video/mp4",
  webm: "video/webm",
  heic: "image/heic",
  heif: "image/heif",
};

const HEIC_TYPES = new Set([
  "image/heic",
  "image/heif",
  "image/heic-sequence",
  "image/heif-sequence",
]);

const MAX_IMAGE_EDGE = 2400;
const MAX_RAW_IMAGE_BYTES = 4 * 1024 * 1024;

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new UploadError("image_decode"));
    };
    image.src = url;
  });
}

function canvasBlob(
  canvas: HTMLCanvasElement,
  type: string,
  quality: number,
): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

/**
 * Prépare une photo avant l'envoi.
 *
 * Les iPhone livrent souvent du HEIC, que ni le navigateur de bureau ni R2
 * n'affichent : on le décode et on le réencode. Les photos trop grandes sont
 * réduites, les logos PNG gardent leur transparence.
 */
export async function normalizeImageFile(file: File): Promise<File> {
  if (!file.type.startsWith("image/") && !HEIC_TYPES.has(file.type)) return file;

  const heic = HEIC_TYPES.has(file.type) || file.type === "";

  let image: HTMLImageElement;
  try {
    image = await loadImage(file);
  } catch {
    if (heic) throw new UploadError("heic_unsupported");
    return file;
  }

  const largest = Math.max(image.naturalWidth, image.naturalHeight);
  const needsResize = largest > MAX_IMAGE_EDGE;
  const needsConvert = heic || file.size > MAX_RAW_IMAGE_BYTES;

  if (!needsResize && !needsConvert) {
    URL.revokeObjectURL(image.src);
    return file;
  }

  const scale = needsResize ? MAX_IMAGE_EDGE / largest : 1;
  const width = Math.max(1, Math.round(image.naturalWidth * scale));
  const height = Math.max(1, Math.round(image.naturalHeight * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) return file;

  // Un fond blanc évite un logo transparent rendu en JPEG noir.
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, width, height);
  context.imageSmoothingQuality = "high";
  context.drawImage(image, 0, 0, width, height);
  URL.revokeObjectURL(image.src);

  const keepAlpha = file.type === "image/png" || file.type === "image/webp";
  const outputType = heic ? "image/jpeg" : keepAlpha ? "image/webp" : "image/jpeg";
  const blob =
    (await canvasBlob(canvas, outputType, outputType === "image/jpeg" ? 0.86 : 0.92)) ??
    (await canvasBlob(canvas, "image/jpeg", 0.86));

  if (!blob) return file;

  const extension = blob.type === "image/webp" ? "webp" : "jpg";
  const baseName = file.name.replace(/\.[^.]+$/, "") || "image";
  return new File([blob], `${baseName}.${extension}`, {
    type: blob.type,
    lastModified: Date.now(),
  });
}

export function fileContentType(file: File): string {
  if (file.type && file.type !== "application/octet-stream") return file.type;
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  return EXTENSION_TYPES[extension] ?? file.type;
}

/**
 * Envoi direct vers R2 : préparation côté serveur, `PUT` depuis le navigateur,
 * puis vérification serveur de l'objet. Le fichier ne traverse jamais Next.
 */
export async function uploadWithPresign(
  file: File,
  kind: MediaKind,
  onProgress: (percent: number) => void,
): Promise<UploadResult> {
  const contentType = fileContentType(file);

  const presign = await fetch("/api/uploads/presign", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ kind, contentType, size: file.size }),
  });

  if (!presign.ok) throw await errorCode(presign, "presign");

  const { uploadUrl, key } = (await presign.json()) as {
    uploadUrl: string;
    key: string;
  };

  await putFile(uploadUrl, file, contentType, onProgress);

  // Les dimensions ne concernent que les images.
  const dimensions =
    kind === "digital_file" || kind === "pwa_video"
      ? null
      : await readDimensions(file);

  const complete = await fetch("/api/uploads/complete", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      key,
      width: dimensions?.width,
      height: dimensions?.height,
      fileName: file.name,
    }),
  });

  if (!complete.ok) throw await errorCode(complete, "complete");

  return (await complete.json()) as UploadResult;
}

/** `fetch` ne donne pas la progression ; `XMLHttpRequest` si. */
function putFile(
  url: string,
  file: File,
  contentType: string,
  onProgress: (percent: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("PUT", url);
    request.setRequestHeader("Content-Type", contentType);

    request.upload.onprogress = (event) => {
      if (!event.lengthComputable) return;
      onProgress(Math.round((event.loaded / event.total) * 100));
    };

    request.onload = () => {
      if (request.status >= 200 && request.status < 300) resolve();
      else reject(new UploadError(`put_${request.status}`));
    };
    request.onerror = () => reject(new UploadError("put_network"));
    request.onabort = () => reject(new UploadError("put_aborted"));

    request.send(file);
  });
}

async function readDimensions(
  file: File,
): Promise<{ width: number; height: number } | null> {
  try {
    const bitmap = await createImageBitmap(file);
    const dimensions = { width: bitmap.width, height: bitmap.height };
    bitmap.close();
    return dimensions;
  } catch {
    return null;
  }
}
