import http from "node:http";
import { spawn } from "node:child_process";

const PROXY_PORT = 4010;
const TARGET_API = process.env.CG_DEV_REMOTE_API || "https://careganga-backend-b06h.onrender.com";

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function setCors(res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "*");
  res.setHeader("Access-Control-Max-Age", "86400");
}

const server = http.createServer(async (req, res) => {
  setCors(res);
  if ((req.method || "").toUpperCase() === "OPTIONS") {
    res.statusCode = 204;
    res.end();
    return;
  }

  try {
    const reqUrl = req.url || "/";
    let targetUrl;
    if (reqUrl.startsWith("/__dev_upload?")) {
      const parsed = new URL(reqUrl, `http://localhost:${PROXY_PORT}`);
      const u = parsed.searchParams.get("url");
      if (!u || !u.startsWith("https://")) {
        res.statusCode = 400;
        res.end("Invalid upload URL");
        return;
      }
      targetUrl = u;
    } else {
      targetUrl = TARGET_API.replace(/\/$/, "") + reqUrl;
    }

    const headers = {};
    for (const [k, v] of Object.entries(req.headers)) {
      const lower = k.toLowerCase();
      if (["host", "origin", "referer", "connection", "content-length", "accept-encoding"].includes(lower)) continue;
      if (typeof v === "string") headers[k] = v;
      else if (Array.isArray(v)) headers[k] = v.join(", ");
    }

    const method = (req.method || "GET").toUpperCase();
    const body = method === "GET" || method === "HEAD" ? undefined : await readBody(req);
    const upstream = await fetch(targetUrl, {
      method,
      headers,
      body: body && body.length > 0 ? body : undefined,
      redirect: "manual",
    });

    res.statusCode = upstream.status;
    upstream.headers.forEach((value, key) => {
      const lower = key.toLowerCase();
      if (["content-encoding", "transfer-encoding", "content-length", "connection", "access-control-allow-origin"].includes(lower)) return;
      res.setHeader(key, value);
    });
    setCors(res);
    const buf = Buffer.from(await upstream.arrayBuffer());
    res.end(buf);
  } catch (err) {
    res.statusCode = 502;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ message: err instanceof Error ? err.message : "Proxy error" }));
  }
});

server.on("error", (err) => {
  if (err && err.code === "EADDRINUSE") {
    console.log(`[dev-proxy] Port ${PROXY_PORT} already active, reusing existing proxy.`);
  } else {
    console.error("[dev-proxy] Error:", err);
  }
});

server.listen(PROXY_PORT, () => {
  console.log(`[dev-proxy] Forwarding http://localhost:${PROXY_PORT} -> ${TARGET_API}`);
});

const args = process.argv.slice(2);
if (args.includes("--proxy-only")) {
  process.on("SIGINT", () => { server.close(); process.exit(0); });
  process.on("SIGTERM", () => { server.close(); process.exit(0); });
} else {
  const expo = spawn("npx", ["expo", "start", ...args], {
    stdio: "inherit",
    env: {
      ...process.env,
      EXPO_PUBLIC_API_URL: `http://localhost:${PROXY_PORT}`,
    },
  });

  const shutdown = (sig) => {
    server.close();
    expo.kill(sig);
    process.exit(0);
  };
  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
  expo.on("exit", (code) => {
    server.close();
    process.exit(code ?? 0);
  });
}

