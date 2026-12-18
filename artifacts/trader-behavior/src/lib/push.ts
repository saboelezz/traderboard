/** Phone alerts in the browser: the background worker (public/sw.js) and this device's push address. */

const BASE = import.meta.env.BASE_URL;

export type Support = "ok" | "install-first" | "unsupported";

const isIos = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const isInstalled = () => matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

/** iPhones and iPads only allow alerts for sites added to the Home Screen. */
export function pushSupport(): Support {
  if (isIos() && !isInstalled()) return "install-first";
  return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window ? "ok" : "unsupported";
}

export const permission = (): NotificationPermission | "unsupported" => ("Notification" in window ? Notification.permission : "unsupported");

/** Registers the worker, so tapping an alert can open the right page. Does nothing where workers are missing. */
export function registerWorker() {
  if (!("serviceWorker" in navigator)) return Promise.resolve(null);
  return navigator.serviceWorker.register(`${BASE}sw.js`, { scope: BASE }).catch(() => null);
}

export async function currentSubscription(): Promise<PushSubscription | null> {
  if (!("serviceWorker" in navigator)) return null;
  const reg = await navigator.serviceWorker.getRegistration(BASE);
  return reg ? reg.pushManager.getSubscription() : null;
}

const toBytes = (b64url: string) => {
  const s = atob(b64url.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((b64url.length + 3) % 4));
  return Uint8Array.from(s, c => c.charCodeAt(0));
};
const toB64url = (buf: ArrayBuffer | null) =>
  buf ? btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") : "";

export type EnableResult = "on" | "denied" | "failed";

/** Asks for permission, subscribes this browser and tells the server. */
export async function enablePush(publicKey: string): Promise<EnableResult> {
  try {
    if ((await Notification.requestPermission()) !== "granted") return "denied";
    const reg = (await registerWorker()) ?? (await navigator.serviceWorker.ready);
    await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    // A subscription made for other server keys cannot be used.
    if (sub && toB64url(sub.options.applicationServerKey) !== publicKey) {
      await sub.unsubscribe();
      sub = null;
    }
    sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(publicKey) });
    const r = await fetch("/api/alerts/devices", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(sub.toJSON()) });
    return r.ok ? "on" : "failed";
  } catch {
    return "failed";
  }
}

export async function disablePush(): Promise<boolean> {
  const sub = await currentSubscription();
  if (!sub) return true;
  const r = await fetch("/api/alerts/devices", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) });
  await sub.unsubscribe().catch(() => false);
  return r.ok;
}
