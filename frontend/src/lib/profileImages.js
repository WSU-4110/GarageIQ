export const DEFAULT_VEHICLE_IMAGE =
  "https://images.unsplash.com/photo-1486006920555-c77dcf18193c?crop=entropy&cs=tinysrgb&fit=crop&fm=jpg&q=85&w=1600";

export const MAX_IMAGE_FILE_MB = 15;
export const MAX_IMAGE_FILE_BYTES =
  MAX_IMAGE_FILE_MB * 1_000_000;
export const MAX_STORED_DATA_URL_LENGTH = 350000;
export const SUPPORTED_IMAGE_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
];

export function getInitials(displayName) {
  const parts = String(displayName || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length) return "?";
  return parts
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");
}

export function getUserPhotoUrl(profile, user) {
  const candidate = profile?.photoUrl || user?.photoURL || "";
  return isValidImageUrl(candidate) ? candidate : "";
}

export function getVehiclePhotoUrl(vehicle) {
  const candidate = vehicle?.photoUrl || "";
  return isValidImageUrl(candidate) ? candidate : DEFAULT_VEHICLE_IMAGE;
}

export function hasCustomVehiclePhoto(vehicle) {
  return Boolean(vehicle?.photoUrl && isValidImageUrl(vehicle.photoUrl));
}

export function isValidImageUrl(value) {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("data:image/")) {
    return trimmed.length <= MAX_STORED_DATA_URL_LENGTH && /^data:image\/[a-z0-9.+-]+;base64,[a-z0-9+/=]+$/i.test(trimmed);
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function readImageDimensions(file) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Could not decode the selected image file."));
    };
    img.src = objectUrl;
  });
}

export function validateImageFile(file) {
  if (!file || !SUPPORTED_IMAGE_TYPES.includes(file.type)) {
    throw new Error("Please choose a valid image file (PNG, JPG, WebP, or GIF).");
  }

  if (!Number.isFinite(file.size) || file.size <= 0) {
    throw new Error("Image file is empty or invalid.");
  }

  if (file.size > MAX_IMAGE_FILE_BYTES) {
    throw new Error(`Image file must be ${MAX_IMAGE_FILE_MB} MB or smaller.`);
  }

  return true;
}

export async function compressImageFile(file, { maxSize = 640, quality = 0.82 } = {}) {
  validateImageFile(file);

  const img = await readImageDimensions(file);
  const scale = Math.min(1, maxSize / Math.max(img.width || 1, img.height || 1));
  const targetWidth = Math.max(1, Math.round(img.width * scale));
  const targetHeight = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Image processing is not supported in this browser.");
  }
  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  let currentQuality = quality;
  let dataUrl = canvas.toDataURL("image/jpeg", currentQuality);
  while (dataUrl.length > MAX_STORED_DATA_URL_LENGTH && currentQuality > 0.62) {
    currentQuality = Math.max(0.62, currentQuality - 0.05);
    dataUrl = canvas.toDataURL("image/jpeg", currentQuality);
  }
  if (dataUrl.length > MAX_STORED_DATA_URL_LENGTH) {
    throw new Error("Image is still too large after compression. Try a smaller photo.");
  }
  return dataUrl;
}
