import { FirstMoves } from "@/components/FirstMoves";
import { Foot, Heading, Lead, Start, StartOrLook, useFront, wrap } from "@/components/Front";
import { Hero } from "@/components/Hero";
import { HeroTop } from "@/components/HeroTop";
import { PlaceBoard } from "@/components/PlaceBoard";
import { PlanCards } from "@/components/PlanCards";
import { Services } from "@/components/Services";
import { LINES } from "@/lib/lines";
import { say } from "@/lib/say";
import { cn } from "@/lib/utils";

/** The first page a visitor sees. Short on purpose: play with the figures, see what TraderBoard does, meet five first moves and the plans, and join the list. Everything else is on WhatYouGet.tsx. */
export default function Landing() {
  useFront(`TraderBoard Beta: ${say("Stop losing to your emotions")}`);
  // Someone who followed a shared banner reads its line first.
  const shared = LINES.find(l => l.id === new URLSearchParams(location.search).get("line"));
  return (
    <div className="min-h-screen overflow-x-clip bg-white text-brand">
      <HeroTop />
      <Hero shared={shared} actions={<>
        <StartOrLook className="mt-7" />
        <p className="mt-4 text-sm text-white/90">{say("By invitation, and free during the beta. No card, no trading signals.")}</p>
      </>} />
      <main className="pb-0!">
        <Services />
        <FirstMoves />
        <section id="plans" className={cn(wrap, "py-20 sm:py-28")}>
          <Heading>{say("Choose by how you trade")}</Heading>
          <Lead className="text-neutral-700">{say("Everything is free during the beta, and no card is needed. These prices start later, and only if you choose a plan.")}</Lead>
          <PlanCards className="plans-row mt-12" />
          <Start className="mt-8" />
          <p className="mt-5 text-xs leading-relaxed text-neutral-600">{say("News from official sources, such as the European Central Bank, is also free on their own websites.")}</p>
        </section>
        <PlaceBoard />
      </main>
      <Foot />
    </div>
  );
}
