import type { ReactNode } from "react";
import { useAuth } from "@clerk/react";
import { someoneSignedIn } from "@/lib/signed-in";

/** For visitors. When this browser remembers nobody, it is drawn at once instead of after Clerk has loaded. `wait` stands there while a member is being recognised. */
export function SignedOut({ children, wait = null }: { children: ReactNode; wait?: ReactNode }) {
  const { isLoaded, isSignedIn } = useAuth();
  if (!isLoaded && someoneSignedIn(document.cookie)) return wait;
  return isSignedIn ? null : <>{children}</>;
}
