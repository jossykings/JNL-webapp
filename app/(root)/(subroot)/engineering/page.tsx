import type { Metadata } from "next";
import Link from "next/link";
import { getSiteSettings } from "@/lib/dal/settings";
import { getPublishedProjects } from "@/lib/dal/projects";
import { Hero } from "@/components/marketing/hero";
import { ServicesVisibilityProvider } from "@/components/marketing/services-visibility";
import { ExploreServicesButton } from "@/components/marketing/explore-services-button";
import { ServicesSection } from "@/components/marketing/services-section";
import { PortfolioSection } from "@/components/marketing/portfolio-section";
import { QuoteForm } from "@/components/marketing/quote-form";
import { ContactSection } from "@/components/marketing/contact-section";

export const metadata: Metadata = {
  title: "Project Engineering | Joneli Industries Inc.",
};

export default async function EngineeringPage() {
  const [settings, projects] = await Promise.all([getSiteSettings(), getPublishedProjects()]);

  return (
    <ServicesVisibilityProvider>
      <Hero
        headline={
          <>
            Project <em className="text-jnl-accent">Engineering</em>
          </>
        }
        tagline="From concept to commissioning, delivered safely, on time and on budget."
        size="small"
        backgroundImage={settings.heroImg || "/img/engineers.jpg"}
        actions={
          <>
            <ExploreServicesButton />
            <Link
              href="#quote"
              className="rounded-md border border-white px-5 py-2.5 font-medium"
            >
              Send a Quotation
            </Link>
          </>
        }
      />
      <ServicesSection />
      <PortfolioSection projects={projects} />
      <QuoteForm />
      <ContactSection
        heading="Talk to our engineers"
        email={settings.email}
        phone={settings.phone}
        addr={settings.addr}
        hours={settings.hours}
      />
    </ServicesVisibilityProvider>
  );
}