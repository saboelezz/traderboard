import type { ErrorRequestHandler, RequestHandler } from "express";
import { logger } from "./logger";

/** Rules the browser follows: no other site may show ours in a frame, and always use a secure connection. */
export const safeHeaders: RequestHandler = (req, res, next) => {
  res.set({
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "SAMEORIGIN",
    "Content-Security-Policy": "frame-ancestors 'self'",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  });
  if (req.headers["x-forwarded-proto"] === "https") res.set("Strict-Transport-Security", "max-age=31536000");
  next();
};

/** The last stop for anything that went wrong: a short answer for the site, the details only in the log. */
export const answerErrors: ErrorRequestHandler = (err, req, res, next) => {
  const given = Number(err?.status ?? err?.statusCode);
  const status = given >= 400 && given < 500 ? given : 500;
  if (status === 500) (req.log ?? logger).error({ err }, "Request failed");
  if (res.headersSent) { next(err); return; }
  res.status(status).json({ error: status === 413 ? "This file is too large" : status === 500 ? "Something went wrong. Please try again." : "This request could not be read" });
};
