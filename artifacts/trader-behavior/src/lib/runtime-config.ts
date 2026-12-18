/**
 * Settings the server adds to the page (api-server/src/lib/site.ts), so one build runs on any host.
 * In development they come from Vite's VITE_ variables instead.
 */
interface RuntimeConfig { clerkPublishableKey?: string; clerkProxy?: boolean; contactEmail?: string }

const served: RuntimeConfig = (window as Window & { __TB_CONFIG__?: RuntimeConfig }).__TB_CONFIG__ ?? {};

export const clerkPublishableKey: string = served.clerkPublishableKey || (import.meta.env.VITE_CLERK_PUBLISHABLE_KEY as string) || "";

/** Sign-in requests go through this site's own address when the server proxies them. */
export const clerkProxyUrl: string | undefined = served.clerkProxy
  ? `${window.location.origin}/api/__clerk`
  : (import.meta.env.VITE_CLERK_PROXY_URL as string | undefined) || undefined;

/** Where customers write about their data. Empty until CONTACT_EMAIL is set on the server. */
export const contactEmail: string = served.contactEmail || "";
