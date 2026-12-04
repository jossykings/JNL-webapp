import type { Metadata } from "next";
import { getActiveProducts } from "@/lib/dal/products";
import { getSiteSettings, getShopSettings } from "@/lib/dal/settings";
import { ShopHero } from "@/components/shop/shop-hero";
import { ShopGrid } from "@/components/shop/shop-grid";
import { ContactSection } from "@/components/marketing/contact-section";

export const metadata: Metadata = {
  title: "JNL SHOP | Joneli Industries Inc.",
};

export default async function ShopPage() {
  const [products, settings, shopSettings] = await Promise.all([
    getActiveProducts(),
    getSiteSettings(),
    getShopSettings(),
  ]);

  return (
    <>
      <ShopHero slides={shopSettings.carousel} />
      <ShopGrid
        products={products}
        lowStockThreshold={shopSettings.lowStockThreshold}
        whatsapp={shopSettings.whatsapp}
      />
      <ContactSection
        heading="JNL Shop contact"
        email={shopSettings.shopEmail}
        phone={shopSettings.shopPhone}
        addr={settings.addr}
        hours={settings.hours}
      />
    </>
  );
}