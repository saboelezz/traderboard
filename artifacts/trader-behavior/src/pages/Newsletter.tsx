import { useEffect, useState, type ReactNode } from "react";
import { useUser } from "@clerk/react";
import { Check, Mails } from "lucide-react";
import { useNoCounting } from "@/components/CountVisits";
import { Fill } from "@/components/Fill";
import { PageHead } from "@/components/Panel";
import Subscribe, { Address, Note, post } from "@/components/Subscribe";
import { Button } from "@/components/ui/button";
import { canWrite } from "@/lib/runtime-config";
import { say } from "@/lib/say";

const Page = ({ children }: { children: ReactNode }) => (
  <div className="mx-auto max-w-3xl space-y-6 pb-8">
    <PageHead icon={Mails} title={say("Newsletter")} question={say("What’s new in TraderBoard, and what studies say about trading habits. Now and then by email, and never trading signals.")} />
    {children}
  </div>
);

/**
 * The newsletter. Someone leaves an address, opens the link in our email, and comes back here with it (#yes=…): only then are they in.
 * The server writes both letters and keeps nothing (api-python/traderboard/newsletter.py); the list is in our mailbox.
 */
export default function Newsletter() {
  useNoCounting(); // an address is for us alone
  const { user } = useUser(), [link] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get("yes"));
  const [state, setState] = useState<"form" | "opening" | "in" | "old" | "unsure">(link && canWrite ? "opening" : "form"), [email, setEmail] = useState("");

  const open = async () => {
    setState("opening");
    const r = await post("/api/newsletter/yes", { link });
    if (!r?.ok && r?.status !== 400) { setState("unsure"); return; }
    window.history.replaceState(null, "", window.location.pathname); // once is enough
    if (r.ok) setEmail((await r.json()).email);
    setState(r.ok ? "in" : "old");
  };
  useEffect(() => {
    if (link && canWrite) void open();
    // The link may open in a tab that already shows this page: then only the part behind the "#" changes.
    const again = () => { if (window.location.hash.startsWith("#yes=")) window.location.reload(); };
    window.addEventListener("hashchange", again);
    return () => window.removeEventListener("hashchange", again);
  }, []);

  if (!canWrite) return <Page><p className="leading-relaxed">{say("You can’t subscribe here at the moment. Please come back later.")}</p></Page>;
  if (state === "opening") return <Page><p role="status">{say("One moment")}…</p></Page>;
  if (state === "unsure") return <Page><p role="alert">{say("That did not work. Please try again.")}</p><Button className="min-h-11 px-10" onClick={open}>{say("Try again")}</Button></Page>;
  if (state === "in") return <Page><Note icon={Check} title={say("You’re in. Thank you.")}><p><Fill text={say("Our news will come to {email}")} parts={{ email: <Address>{email}</Address> }} /></p></Note></Page>;
  return <Page><Subscribe mine={user?.primaryEmailAddress?.emailAddress} above={state === "old" && <p role="alert" className="text-destructive">{say("This link is too old or not complete. Please subscribe again.")}</p>} /></Page>;
}
