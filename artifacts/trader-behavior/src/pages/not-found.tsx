import { Link } from "wouter";
import { LogoMark } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { say } from "@/lib/say";

/** For an address that does not exist. `open`: seen by a visitor, who has no dashboard. */
export default function NotFound({ open }: { open?: boolean }) {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center gap-4 text-center">
      <LogoMark size={72} />
      <h1 className="text-2xl font-bold">{say("Page not found")}</h1>
      <p className="text-balance text-muted-foreground">{say("The address may have a small typo, or this page has moved. Everything else is where you left it.")}</p>
      <Button asChild><Link href="/">{open ? say("Go to the home page") : say("Back to the dashboard")}</Link></Button>
    </div>
  );
}
