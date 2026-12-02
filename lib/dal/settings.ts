import { cache } from "react";
import { prisma } from "../prisma";

export type HeaderSettings = {
  name: string;
  logo: string;
};

export type SiteSettings = {
  name: string;
  hero: string;
  tag: string;
  heroImg: string;
  about: string;
  email: string;
  phone: string;
  addr: string;
  hours: string;
};

export type ShopCarouselSlide = { img: string; title: string; text: string };

export type ShopSettings = {
  carousel: ShopCarouselSlide[];
  lowStockThreshold: number;
  whatsapp: string;
  shopEmail: string;
  shopPhone: string;
};

export const getSettingsForHeader = cache(async (): Promise<HeaderSettings> => {
  const settings = await prisma.settings.findUnique({ where: { id: 1 } });
  return {
    name: settings?.name ?? "Joneli Industries Inc.",
    logo: settings?.logo || "/img/logo.jpg",
  };
});


export const getSiteSettings = cache(async (): Promise<SiteSettings> => {
  const settings = await prisma.settings.findUnique({ where: { id: 1 } });
  return {
    name: settings?.name ?? "Joneli Industries Inc.",
    hero: settings?.hero ?? "",
    tag: settings?.tag ?? "",
    heroImg: settings?.heroImg || "",
    about: settings?.about ?? "",
    email: settings?.email ?? "",
    phone: settings?.phone ?? "",
    addr: settings?.addr ?? "",
    hours: settings?.hours ?? "",
  };
});

export const getShopSettings = cache(async (): Promise<ShopSettings> => {
  const settings = await prisma.settings.findUnique({ where: { id: 1 } });
  return {
    carousel: (settings?.carousel as ShopCarouselSlide[] | null) ?? [],
    lowStockThreshold: settings?.lowStockThreshold ?? 5,
    whatsapp: settings?.whatsapp ?? "",
    shopEmail: settings?.shopEmail ?? "",
    shopPhone: settings?.shopPhone ?? "",
  };
});