// Prints new keys for phone alerts. Put each line into Replit Secrets (never into the code).
// Run once: pnpm --filter @workspace/api-server alert-keys
import crypto from "node:crypto";

const ecdh = crypto.createECDH("prime256v1");
ecdh.generateKeys();
console.log(`VAPID_PUBLIC_KEY=${ecdh.getPublicKey().toString("base64url")}`);
console.log(`VAPID_PRIVATE_KEY=${ecdh.getPrivateKey().toString("base64url")}`);
console.log(`ALERTS_RUN_SECRET=${crypto.randomBytes(24).toString("base64url")}`);
console.log("VAPID_SUBJECT=mailto:<an address of yours that push services may contact>");
console.log("\nKeep the same VAPID keys once alerts are in use: new keys stop alerts on every phone until it is turned on again.");
