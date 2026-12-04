"use client";

import { useState } from "react";
import Image from "next/image";
import { showError } from "@/lib/toast";

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

export function CloudinaryImageUpload({
  value,
  onUploaded,
}: {
  value: string;
  onUploaded: (url: string) => void;
}) {
  const [isUploading, setIsUploading] = useState(false);

  async function handleChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      showError("Only image files can be uploaded");
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      showError("Image must be 5MB or smaller");
      return;
    }

    setIsUploading(true);
    const formData = new FormData();
    formData.append("file", file);
    const res = await fetch("/api/admin/uploads/image", { method: "POST", body: formData });
    const data = await res.json().catch(() => null);
    setIsUploading(false);
    if (!res.ok) {
      showError(data?.error ?? "Could not upload image");
      return;
    }
    onUploaded(data.url);
  }

  return (
    <div>
      <input
        type="file"
        accept="image/*"
        onChange={handleChange}
        disabled={isUploading}
        className="mt-1 block"
      />
      {isUploading && <p className="mt-1 text-sm text-jnl-muted">Uploading...</p>}
      {value && !isUploading && (
        <Image
          src={value}
          alt="Preview"
          width={96}
          height={96}
          className="mt-2 h-24 w-24 rounded-md object-cover"
        />
      )}
    </div>
  );
}
