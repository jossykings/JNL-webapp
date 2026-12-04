import type { Metadata } from "next";
import Link from "next/link";
import { getSiteSettings } from "@/lib/dal/settings";
import { Hero } from "@/components/marketing/hero";
import { AboutSection } from "@/components/marketing/about-section";

export const metadata: Metadata = {
  title: "About | Joneli Industries Inc.",
};

export default async function AboutPage() {
  const settings = await getSiteSettings();

  return (
    <>
      <Hero
        headline={settings.hero}
        tagline={settings.tag}
        size="small"
        backgroundImage={settings.heroImg || "/img/construction.jpg"}
        actions={
          <Link
            href="/contact"
            className="rounded-md bg-jnl-accent px-5 py-2.5 font-medium text-white"
          >
            Talk to us
          </Link>
        }
      />
      <AboutSection about={settings.about} />
    </>
  );
}