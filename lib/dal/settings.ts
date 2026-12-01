import { cache } from "react";
import { prisma } from "../prisma";

export type HeaderSettings = {
  name: string;
  logo: string;
};

export const getSettingsForHeader = cache(async (): Promise<HeaderSettings> => {
  const settings = await prisma.settings.findUnique({ where: { id: 1 } });
  return {
    name: settings?.name ?? "Joneli Industries Inc.",
    logo: settings?.logo || "/img/logo.jpg",
  };
});
