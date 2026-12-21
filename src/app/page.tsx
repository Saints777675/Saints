import { HomeOrbitalHero } from "@/components/marketing/HomeOrbitalHero";
import { HomeOrbitalScenes } from "@/components/marketing/HomeOrbitalScenes";
import { HomePhoneShowcase } from "@/components/marketing/HomePhoneShowcase";
import { MarketingFrame } from "@/components/marketing/MarketingFrame";
import { brand } from "@/config/brand";
import { budgetPromise } from "@/config/landing";
import { canIndex, siteOrigin } from "@/config/site";

export function generateMetadata() {
  const origin = siteOrigin();
  return {
    robots: { index: canIndex(), follow: canIndex() },
    alternates: origin ? { canonical: origin } : undefined,
    openGraph: {
      title: brand.name + " · " + brand.promise,
      description: budgetPromise,
      ...(origin ? { url: origin } : {}),
    },
  };
}

export default function Home() {
  return (
    <MarketingFrame home>
      <HomeOrbitalHero />
      <HomePhoneShowcase variant="card" />
      <HomeOrbitalScenes />
    </MarketingFrame>
  );
}
