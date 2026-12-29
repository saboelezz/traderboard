import type { ReactNode } from "react";
import { useAuth } from "@clerk/react";
import { someoneSignedIn } from "@/lib/signed-in";

/** For visitors. When this browser remembers nobody, it is drawn at once instead of after Clerk has loaded. */
export function SignedOut({ children }: { children: ReactNode }) {
  const { isLoaded, isSignedIn } = useAuth();
  return (isLoaded ? isSignedIn : someoneSignedIn(document.cookie)) ? null : <>{children}</>;
}
