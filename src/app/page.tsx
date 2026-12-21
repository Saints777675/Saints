import { HomeOrbitalHero } from "@/components/marketing/HomeOrbitalHero";
import { MarketingFrame } from "@/components/marketing/MarketingFrame";
import { brand } from "@/config/brand";
import { platformDescription } from "@/config/landing";
import { canIndex, siteOrigin } from "@/config/site";

export function generateMetadata() {
  const origin = siteOrigin();
  return {
    description: platformDescription,
    robots: { index: canIndex(), follow: canIndex() },
    alternates: origin ? { canonical: origin } : undefined,
    openGraph: {
      title: brand.name + " · " + brand.promise,
      description: platformDescription,
      ...(origin ? { url: origin } : {}),
    },
  };
}

export default function Home() {
  return (
    <MarketingFrame home>
      <HomeOrbitalHero />
    </MarketingFrame>
  );
}
