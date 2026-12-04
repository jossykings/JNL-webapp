"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { PRODUCT_ICONS } from "@/lib/validations/admin-products";

export type AdminProduct = {
  id: string;
  sku: string;
  name: string;
  category: string;
  priceCents: number;
  icon: string;
  description: string;
  stock: number;
  weightKg: number;
  active: boolean;
  image: string;
};

const MAX_DIMENSION = 800;

function resizeImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new window.Image();
    const reader = new FileReader();
    reader.onload = () => {
      img.onload = () => {
        const scale = Math.min(1, MAX_DIMENSION / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d");
        if (!ctx) return reject(new Error("Canvas unavailable"));
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.82));
      };
      img.onerror = reject;
      img.src = reader.result as string;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export function ProductForm({
  product,
  onSaved,
  onCancel,
}: {
  product: AdminProduct | null;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const router = useRouter();
  const [sku, setSku] = useState(product?.sku ?? "");
  const [name, setName] = useState(product?.name ?? "");
  const [category, setCategory] = useState(product?.category ?? "");
  const [priceCents, setPriceCents] = useState(product ? product.priceCents / 100 : 0);
  const [icon, setIcon] = useState(product?.icon ?? "package");
  const [description, setDescription] = useState(product?.description ?? "");
  const [stock, setStock] = useState(product?.stock ?? 0);
  const [weightKg, setWeightKg] = useState(product?.weightKg ?? 1);
  const [active, setActive] = useState(product?.active ?? true);
  const [image, setImage] = useState(product?.image ?? "");
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  async function handleImageChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    const dataUrl = await resizeImageToDataUrl(file);
    if (dataUrl.length > 2_000_000) {
      setError("Image is too large even after resizing. Try a smaller source image.");
      return;
    }
    setImage(dataUrl);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setIsSaving(true);
    setError(null);

    const payload = {
      sku,
      name,
      category,
      priceCents: Math.round(priceCents * 100),
      icon,
      description,
      stock,
      weightKg,
      active,
      image,
    };

    const res = await fetch(product ? `/api/admin/products/${product.id}` : "/api/admin/products", {
      method: product ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => null);
    setIsSaving(false);
    if (!res.ok) {
      setError(data?.error ?? "Could not save this product");
      return;
    }
    router.refresh();
    onSaved();
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 rounded-lg border border-jnl-line p-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm">
          Name
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
          />
        </label>
        <label className="block text-sm">
          SKU
          <input
            value={sku}
            onChange={(e) => setSku(e.target.value)}
            required
            className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
          />
        </label>
        <label className="block text-sm">
          Category
          <input
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            placeholder="General"
            className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
          />
        </label>
        <label className="block text-sm">
          Price ($)
          <input
            type="number"
            min={0}
            step="0.01"
            value={priceCents}
            onChange={(e) => setPriceCents(Number(e.target.value))}
            className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
          />
        </label>
        <label className="block text-sm">
          Stock
          <input
            type="number"
            min={0}
            value={stock}
            onChange={(e) => setStock(Number(e.target.value))}
            className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
          />
        </label>
        <label className="block text-sm">
          Weight (kg)
          <input
            type="number"
            min={0}
            step="0.1"
            value={weightKg}
            onChange={(e) => setWeightKg(Number(e.target.value))}
            className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
          />
        </label>
        <label className="block text-sm">
          Icon
          <select
            value={icon}
            onChange={(e) => setIcon(e.target.value)}
            className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
          >
            {PRODUCT_ICONS.map((i) => (
              <option key={i} value={i}>
                {i}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
          Active (visible in the shop)
        </label>
      </div>
      <label className="block text-sm">
        Description
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={500}
          rows={3}
          className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
        />
      </label>
      <label className="block text-sm">
        Image
        <input type="file" accept="image/*" onChange={handleImageChange} className="mt-1 block" />
      </label>
      {image && (
        <Image
          src={image}
          alt="Preview"
          width={96}
          height={96}
          className="h-24 w-24 rounded-md object-cover"
        />
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex gap-3">
        <Button type="submit" disabled={isSaving}>
          {isSaving ? "Saving..." : "Save product"}
        </Button>
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}