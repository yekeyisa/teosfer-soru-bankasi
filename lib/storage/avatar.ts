"use client";

import { supabase } from "@/lib/supabaseClient";

export const AVATAR_BUCKET = "avatars";
export const AVATAR_INPUT_MAX_BYTES = 5 * 1024 * 1024;
export const AVATAR_OUTPUT_SIZE = 512;
export const AVATAR_ALLOWED_INPUT_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

type DecodedImage = {
  source: CanvasImageSource;
  width: number;
  height: number;
  cleanup: () => void;
};

export function validateAvatarFile(file: File) {
  if (!AVATAR_ALLOWED_INPUT_TYPES.has(file.type)) {
    throw new Error("Yalnızca JPG, PNG veya WebP fotoğraf yükleyebilirsin.");
  }

  if (file.size <= 0 || file.size > AVATAR_INPUT_MAX_BYTES) {
    throw new Error("Profil fotoğrafı en fazla 5 MB olabilir.");
  }
}

async function decodeWithImageElement(file: File): Promise<DecodedImage> {
  const objectUrl = URL.createObjectURL(file);
  const image = new Image();

  try {
    image.decoding = "async";
    image.src = objectUrl;

    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("Fotoğraf okunamadı."));
    });

    return {
      source: image,
      width: image.naturalWidth,
      height: image.naturalHeight,
      cleanup: () => URL.revokeObjectURL(objectUrl),
    };
  } catch (error) {
    URL.revokeObjectURL(objectUrl);
    throw error;
  }
}

async function decodeAvatar(file: File): Promise<DecodedImage> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file, {
        imageOrientation: "from-image",
      });

      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => bitmap.close(),
      };
    } catch {
      // Older browsers/WebViews may not support imageOrientation options.
      try {
        const bitmap = await createImageBitmap(file);

        return {
          source: bitmap,
          width: bitmap.width,
          height: bitmap.height,
          cleanup: () => bitmap.close(),
        };
      } catch {
        return decodeWithImageElement(file);
      }
    }
  }

  return decodeWithImageElement(file);
}

function canvasToWebp(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error("Profil fotoğrafı hazırlanamadı."));
          return;
        }

        resolve(blob);
      },
      "image/webp",
      0.85
    );
  });
}

export async function prepareAvatarWebp(file: File): Promise<Blob> {
  validateAvatarFile(file);

  const decoded = await decodeAvatar(file);

  try {
    if (
      !Number.isFinite(decoded.width) ||
      !Number.isFinite(decoded.height) ||
      decoded.width <= 0 ||
      decoded.height <= 0
    ) {
      throw new Error("Fotoğraf boyutları geçersiz.");
    }

    const side = Math.min(decoded.width, decoded.height);
    const sourceX = Math.floor((decoded.width - side) / 2);
    const sourceY = Math.floor((decoded.height - side) / 2);

    const canvas = document.createElement("canvas");
    canvas.width = AVATAR_OUTPUT_SIZE;
    canvas.height = AVATAR_OUTPUT_SIZE;

    const context = canvas.getContext("2d", { alpha: false });
    if (!context) {
      throw new Error("Profil fotoğrafı işlenemedi.");
    }

    context.drawImage(
      decoded.source,
      sourceX,
      sourceY,
      side,
      side,
      0,
      0,
      AVATAR_OUTPUT_SIZE,
      AVATAR_OUTPUT_SIZE
    );

    const blob = await canvasToWebp(canvas);

    if (blob.size <= 0 || blob.size > AVATAR_INPUT_MAX_BYTES) {
      throw new Error("İşlenen profil fotoğrafı boyutu geçersiz.");
    }

    return blob;
  } finally {
    decoded.cleanup();
  }
}

export async function uploadAvatarObject(userId: string, file: File) {
  const normalizedUserId = userId.trim();
  if (!normalizedUserId) {
    throw new Error("Profil fotoğrafı için kullanıcı bilgisi bulunamadı.");
  }

  const blob = await prepareAvatarWebp(file);
  const objectPath = `${normalizedUserId}/${crypto.randomUUID()}.webp`;

  const { error } = await supabase.storage
    .from(AVATAR_BUCKET)
    .upload(objectPath, blob, {
      cacheControl: "31536000",
      contentType: "image/webp",
      upsert: false,
    });

  if (error) {
    throw new Error(error.message || "Profil fotoğrafı yüklenemedi.");
  }

  return objectPath;
}

export async function cleanupAvatarObject(objectPath: string) {
  if (!objectPath) return;

  const { error } = await supabase.storage
    .from(AVATAR_BUCKET)
    .remove([objectPath]);

  if (error) {
    console.warn("Geçici avatar dosyası temizlenemedi:", error);
  }
}
