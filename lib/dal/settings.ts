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