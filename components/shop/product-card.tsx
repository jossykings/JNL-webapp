import Image from "next/image";
import { ProductIcon } from "./product-icon";
import { AddToCartButton } from "./add-to-cart-button";
import type { ActiveProduct } from "@/lib/dal/products";

export function ProductCard({
  product,
  lowStockThreshold,
  whatsapp,
}: {
  product: ActiveProduct;
  lowStockThreshold: number;
  whatsapp: string;
}) {
  const stockLabel =
    product.stock === 0
      ? "Out of stock"
      : product.stock <= lowStockThreshold
        ? `Only ${product.stock} left`
        : `${product.stock} in stock`;
  const stockClass =
    product.stock === 0
      ? "text-destructive"
      : product.stock <= lowStockThreshold
        ? "text-amber-600"
        : "text-jnl-accent";

  const priceDollars = product.priceCents / 100;
  const priceDisplay =
    priceDollars % 1 === 0
      ? priceDollars.toLocaleString("en-CA")
      : priceDollars.toLocaleString("en-CA", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  return (
    <div className="flex flex-col rounded-lg border border-jnl-line p-4">
      <div className="relative mb-3 flex h-40 w-full items-center justify-center overflow-hidden rounded-md bg-jnl-bg">
        {product.image ? (
          <Image src={product.image} alt={product.name} fill className="object-cover" />
        ) : (
          <ProductIcon icon={product.icon} className="h-12 w-12 text-jnl-muted" />
        )}
      </div>
      <p className="text-xs font-medium uppercase tracking-wide text-jnl-muted">
        {product.category}
      </p>
      <h3 className="mt-1 font-semibold">{product.name}</h3>
      <p className="mt-1 text-sm text-jnl-muted">{product.description}</p>
      <div className="mt-3 flex items-center justify-between">
        <span className="font-semibold">
          {priceDisplay} <small className="text-jnl-muted">CAD</small>
        </span>
        <span className={`text-sm ${stockClass}`}>{stockLabel}</span>
      </div>
      {product.sku && <p className="mt-1 text-xs text-jnl-muted">SKU {product.sku}</p>}
      <AddToCartButton productId={product.id} stock={product.stock} />
      {whatsapp && (
        <a
          href={`https://wa.me/${whatsapp}?text=${encodeURIComponent(
            `Hi, I want to order: ${product.name}`
          )}`}
          className="mt-2 text-center text-sm text-jnl-accent-2"
          target="_blank"
          rel="noopener noreferrer"
        >
          WhatsApp
        </a>
      )}
    </div>
  );
}