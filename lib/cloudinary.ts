import { v2 as cloudinary } from "cloudinary";

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

let configured = false;

function ensureConfigured(): void {
  if (configured) return;
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error("Image upload is not configured");
  }
  cloudinary.config({ cloud_name: cloudName, api_key: apiKey, api_secret: apiSecret });
  configured = true;
}

export function validateImageFile(file: { type: string; size: number }): string | null {
  if (!file.type.startsWith("image/")) {
    return "Only image files can be uploaded";
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return "Image must be 5MB or smaller";
  }
  return null;
}

export async function uploadImageToCloudinary(buffer: Buffer): Promise<{ url: string }> {
  ensureConfigured();
  const dataUri = `data:application/octet-stream;base64,${buffer.toString("base64")}`;
  const result = await cloudinary.uploader.upload(dataUri, { folder: "jnl" });
  return { url: result.secure_url };
}