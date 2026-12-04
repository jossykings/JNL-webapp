import type { Metadata } from "next";
import Link from "next/link";
import { getSiteSettings } from "@/lib/dal/settings";
import { Hero } from "@/components/marketing/hero";
import { StatsStrip } from "@/components/marketing/stats-strip";
import { AboutSection } from "@/components/marketing/about-section";
import { DivisionsSection } from "@/components/marketing/divisions-section";
import { CtaBanner } from "@/components/marketing/cta-banner";
import { ContactSection } from "@/components/marketing/contact-section";

export const metadata: Metadata = {
  title: "Joneli Industries Inc. | Engineering, Distribution & Procurement",
  description:
    "Project engineering, distribution and procurement. Shop industrial supply online with tracked Canadian delivery.",
};

export default async function Home() {
  const settings = await getSiteSettings();

  return (
    <>
      <Hero
        headline={settings.hero}
        tagline={settings.tag}
        size="large"
        backgroundImage={settings.heroImg || "/img/tech.jpg"}
        actions={
          <>
            <Link
              href="/engineering"
              className="rounded-md bg-jnl-accent px-5 py-2.5 font-medium text-white"
            >
              Project Engineering
            </Link>
            <Link
              href="/shop"
              className="rounded-md border border-white px-5 py-2.5 font-medium"
            >
              Visit the Shop
            </Link>
          </>
        }
      />
      <StatsStrip />
      <AboutSection about={settings.about} />
      <DivisionsSection />
      <CtaBanner />
      <ContactSection
        heading="Contact us"
        email={settings.email}
        phone={settings.phone}
        addr={settings.addr}
        hours={settings.hours}
      />
    </>
  );
}