import type { Metadata } from "next";
import { getSiteSettings } from "@/lib/dal/settings";
import { ContactSection } from "@/components/marketing/contact-section";

export const metadata: Metadata = {
  title: "Contact | Joneli Industries Inc.",
};

export default async function ContactPage() {
  const settings = await getSiteSettings();

  return (
    <ContactSection
      heading="Contact us"
      email={settings.email}
      phone={settings.phone}
      addr={settings.addr}
      hours={settings.hours}
    />
  );
}