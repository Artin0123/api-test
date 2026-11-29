import { Hono } from "hono";
import { json, text } from "./utils";
import { storageConfigError } from "./storage";
import { handleLogin, handleLogout } from "./auth";
import { handleGetSettings, handlePostSettings } from "./settings-handlers";
import { handleGetResults, handlePostResults } from "./results";
import {
  handleGetRunStatus,
  handlePostRunStatus,
  handleDeleteRunStatus,
} from "./run-status";
import { handleGetDeadKeys, handleDeleteDeadKey } from "./dead-keys";
import {
  handleGetProxyState,
  handleProxyTest,
  handleProxyTestCommit,
  handleProxyRecover,
  handleProxyDisable,
  handleProxyTestModel,
} from "./proxy-handlers";
import { handleGetProxyLogs } from "./proxy-logs";
import { handleProxy } from "./proxy";
import { proxyTestHooks } from "./proxy-state";

export const CSP = [
  "default-src 'self'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "object-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "connect-src 'self' https://discord.com https://discordapp.com",
].join("; ");

export const SECURITY_HEADERS = {
  "Content-Security-Policy": CSP,
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "same-origin",
  "Permissions-Policy":
    "accelerometer=(), camera=(), geolocation=(), gyroscope=(), " +
    "magnetometer=(), microphone=(), payment=(), usb=()",
};

export function withSecurityHeaders(response: Response): Response {
  const out = new Response(response.body, response);
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
    out.headers.set(name, value);
  }
  return out;
}

const app = new Hono<{ Bindings: any }>();

// Security headers wrapper for all outgoing responses
app.use("*", async (c, next) => {
  await next();
  c.res = withSecurityHeaders(c.res);
});

// Error handling
app.onError((err: any, _c) => {
  if (err && err.code === "CONFIG_ERROR") {
    return json({ error: err.message }, 500);
  }
  console.error(err);
  return json({ error: "Internal Server Error" }, 500);
});

// Storage config guard on /api/*
app.use("/api/*", async (c, next) => {
  const configError = storageConfigError(c.env);
  if (configError) {
    return json({ error: configError, code: "CONFIG_ERROR" }, 500);
  }
  await next();
});

// Auth endpoints
app.post("/api/login", (c) => handleLogin(c.req.raw, c.env));
app.post("/api/logout", () => handleLogout());

// Settings endpoints
app.get("/api/settings", (c) => handleGetSettings(c.req.raw, c.env));
app.post("/api/settings", (c) => handlePostSettings(c.req.raw, c.env));

// Results endpoints
app.get("/api/results", (c) =>
  handleGetResults(c.req.raw, c.env, new URL(c.req.url)),
);
app.post("/api/results", (c) => handlePostResults(c.req.raw, c.env));

// Run status endpoints
app.get("/api/run-status", (c) => handleGetRunStatus(c.req.raw, c.env));
app.post("/api/run-status", (c) => handlePostRunStatus(c.req.raw, c.env));
app.delete("/api/run-status", (c) => handleDeleteRunStatus(c.req.raw, c.env));

// Dead keys endpoints
app.get("/api/dead-keys", (c) => handleGetDeadKeys(c.req.raw, c.env));
app.delete("/api/dead-keys", (c) =>
  handleDeleteDeadKey(c.req.raw, c.env, new URL(c.req.url)),
);

// Proxy state & control endpoints
app.get("/api/proxy/state", (c) =>
  handleGetProxyState(c.req.raw, c.env, new URL(c.req.url), c.executionCtx),
);
app.post("/api/proxy/test", (c) =>
  handleProxyTest(c.req.raw, c.env, new URL(c.req.url), c.executionCtx),
);
app.post("/api/proxy/test-commit", (c) =>
  handleProxyTestCommit(c.req.raw, c.env, new URL(c.req.url), c.executionCtx),
);
app.post("/api/proxy/recover", (c) =>
  handleProxyRecover(c.req.raw, c.env, new URL(c.req.url), c.executionCtx),
);
app.post("/api/proxy/disable", (c) =>
  handleProxyDisable(c.req.raw, c.env, new URL(c.req.url), c.executionCtx),
);
app.post("/api/proxy/test-model", (c) =>
  handleProxyTestModel(c.req.raw, c.env, new URL(c.req.url), c.executionCtx),
);
app.get("/api/proxy/logs", (c) =>
  handleGetProxyLogs(c.req.raw, c.env, new URL(c.req.url), c.executionCtx),
);

// Proxy forwarding
app.all("/proxy/*", async (c) => {
  try {
    return await handleProxy(
      c.req.raw,
      c.env,
      new URL(c.req.url),
      c.executionCtx,
    );
  } catch (err: any) {
    if (err && err.code === "CONFIG_ERROR") {
      return json({ error: err.message }, 500);
    }
    console.error(err);
    return json({ error: "Internal Server Error" }, 500);
  }
});

// Static assets fallback and 404
app.notFound(async (c) => {
  const url = new URL(c.req.url);
  const isApi = url.pathname.startsWith("/api/");
  const isProxy = url.pathname.startsWith("/proxy/");

  if (!isApi && !isProxy && c.env?.ASSETS?.fetch) {
    return await c.env.ASSETS.fetch(c.req.raw);
  }
  return text("Not Found", 404);
});

export type AppType = typeof app;

export default {
  fetch(request: Request, env: any, ctx: any) {
    return app.fetch(request, env, ctx);
  },
  __test: proxyTestHooks(),
};
