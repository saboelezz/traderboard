import type { ReactNode } from "react";
import { useAuth } from "@clerk/react";
import { Loading } from "@/components/Loading";
import { Button } from "@/components/ui/button";
import { beenInside, usePlace } from "@/lib/place";
import { say } from "@/lib/say";

const Moment = ({ children }: { children: ReactNode }) => <main className="flex min-h-[100dvh] flex-col items-center justify-center gap-4 bg-background px-4 text-center text-foreground">{children}</main>;

/** Lets in whoever has a place, at once where this device has seen them inside before. Everyone else who signed up sees `waiting`. */
export function Door({ waiting, children }: { waiting: ReactNode; children: ReactNode }) {
  const { data, isError, refetch } = usePlace(), { userId } = useAuth();
  if (data ? data.in : beenInside(userId)) return <>{children}</>;
  if (data) return <>{waiting}</>;
  return isError ? <Moment><p>{say("That did not work. Please try again.")}</p><Button onClick={() => refetch()}>{say("Try again")}</Button></Moment> : <Loading full />;
}
