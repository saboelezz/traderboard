/**
 * Settings the server adds to the page (api-server/src/lib/site.ts), so one build runs on any host.
 * In development they come from Vite's VITE_ variables instead.
 */
interface RuntimeConfig { clerkPublishableKey?: string; clerkProxy?: boolean; contact?: boolean }

const served: RuntimeConfig = (window as Window & { __TB_CONFIG__?: RuntimeConfig }).__TB_CONFIG__ ?? {};

export const clerkPublishableKey: string = served.clerkPublishableKey || (import.meta.env.VITE_CLERK_PUBLISHABLE_KEY as string) || "";

/** Sign-in requests go through this site's own address when the server proxies them. */
export const clerkProxyUrl: string | undefined = served.clerkProxy
  ? `${window.location.origin}/api/__clerk`
  : (import.meta.env.VITE_CLERK_PROXY_URL as string | undefined) || undefined;

/** Whether the Contact page and the newsletter can send: the server has a mailbox (CONTACT_EMAIL, SMTP_USER and SMTP_PASSWORD). Its address never comes here. */
export const canWrite: boolean = served.contact ?? import.meta.env.DEV;
