import { createFileRoute } from "@tanstack/react-router";
import { PageLayout } from "@/components/site/PageLayout";
import { Hero } from "@/components/site/Hero";
import { SearchBar } from "@/components/site/SearchBar";
import { QuickActions } from "@/components/site/QuickActions";
import { HowItWorksSection } from "@/components/site/HowItWorksSection";
import { WhyUs } from "@/components/site/WhyUs";
import { TrustSection } from "@/components/site/TrustSection";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Advanced Koryo · تصدير واستيراد السيارات من كوريا " },
      { name: "description", content: "تصدير واستيراد السيارات من كوريا إلى السعودية ودول الخليج والعالم." },
      { property: "og:title", content: "Advanced Koryo · Korean car import" },
      { property: "og:description", content: "Source, inspect, and ship Korean vehicles to KSA & the GCC." },
    ],
  }),
  component: Index,
});

function Index() {
  return (
    <PageLayout>
      <Hero />
      <SearchBar />
      <QuickActions />
      <HowItWorksSection />
      <WhyUs />
      <TrustSection />
    </PageLayout>
  );
}
