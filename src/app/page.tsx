import { HomeOrbitalHero } from "@/components/marketing/HomeOrbitalHero";
import { HomeStudioPreview } from "@/components/marketing/HomeStudioPreview";
import { HomeVersionsIntro } from "@/components/marketing/HomeVersionsIntro";
import { MarketingFrame } from "@/components/marketing/MarketingFrame";
import { brand } from "@/config/brand";
import { platformDescription } from "@/config/landing";
import { canIndex, isDemoMode, siteOrigin } from "@/config/site";

export const dynamic = "force-dynamic";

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
  const demoMode = isDemoMode();
  return (
    <MarketingFrame home demoMode={demoMode}>
      <HomeOrbitalHero demoMode={demoMode} />
      <HomeVersionsIntro />
      <HomeStudioPreview demoMode={demoMode} />
    </MarketingFrame>
  );
}
