import { useUser } from "@clerk/react";
import { Mails } from "lucide-react";
import { useNoCounting } from "@/components/CountVisits";
import { PageHead } from "@/components/Panel";
import Subscribe from "@/components/Subscribe";
import { canWrite } from "@/lib/runtime-config";
import { say } from "@/lib/say";

/** The newsletter. Someone leaves an address and is in. The server keeps nothing (api-python/traderboard/newsletter.py); the list is in our mailbox. */
export default function Newsletter() {
  useNoCounting(); // an address is for us alone
  const { user } = useUser();
  return (
    <div className="mx-auto max-w-3xl space-y-6 pb-8">
      <PageHead icon={Mails} title={say("Newsletter")} question={say("What’s new in TraderBoard, and what studies say about trading habits. Now and then by email, and never trading signals.")} />
      {canWrite ? <Subscribe mine={user?.primaryEmailAddress?.emailAddress} /> : <p className="leading-relaxed">{say("You can’t subscribe here at the moment. Please come back later.")}</p>}
    </div>
  );
}
