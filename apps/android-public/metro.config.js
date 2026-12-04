const { getDefaultConfig } = require("expo/metro-config");
const fs = require("fs");
const path = require("path");

const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, "../..");

function resolveDevApiTarget() {
  if (process.env.EXPO_PUBLIC_API_URL) return process.env.EXPO_PUBLIC_API_URL;
  try {
    const envText = fs.readFileSync(path.join(projectRoot, ".env"), "utf8");
    const match = envText.match(/^EXPO_PUBLIC_API_URL=(.+)$/m);
    if (match && match[1]) return match[1].trim().replace(/^["']|["']$/g, "");
  } catch {}
  return "https://careganga-backend-b06h.onrender.com";
}

function readRawBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

async function proxyRequest(targetUrl, req, res) {
  try {
    const headers = {};
    for (const [k, v] of Object.entries(req.headers)) {
      const lower = k.toLowerCase();
      if (["host", "origin", "referer", "connection", "content-length", "accept-encoding"].includes(lower)) continue;
      if (typeof v === "string") headers[k] = v;
      else if (Array.isArray(v)) headers[k] = v.join(", ");
    }
    const method = (req.method || "GET").toUpperCase();
    const body = method === "GET" || method === "HEAD" ? undefined : await readRawBody(req);
    const upstream = await fetch(targetUrl, {
      method,
      headers,
      body: body && body.length > 0 ? body : undefined,
      redirect: "manual",
    });
    res.statusCode = upstream.status;
    upstream.headers.forEach((value, key) => {
      const lower = key.toLowerCase();
      if (["content-encoding", "transfer-encoding", "content-length", "connection"].includes(lower)) return;
      res.setHeader(key, value);
    });
    const buf = Buffer.from(await upstream.arrayBuffer());
    res.end(buf);
  } catch (err) {
    res.statusCode = 502;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ message: err instanceof Error ? err.message : "Dev proxy error" }));
  }
}

const config = getDefaultConfig(projectRoot);

// 1. Watch all files in monorepo
config.watchFolders = [workspaceRoot];

// 2. Resolve modules from both local and root node_modules
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, "node_modules"),
  path.resolve(workspaceRoot, "node_modules"),
];

// 3. Fallback shim for native modules when running in web preview
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (platform === "web" && moduleName === "expo-secure-store") {
    return {
      filePath: path.resolve(projectRoot, "src/shared/secure-store-web.ts"),
      type: "sourceFile",
    };
  }
  return context.resolveRequest(context, moduleName, platform);
};

// 4. Dev-only same-origin proxy for Web preview so browser CORS never blocks Render API or signed uploads
config.server = {
  ...config.server,
  enhanceMiddleware: (middleware) => {
    return (req, res, next) => {
      const url = req.url || "";
      if (url.startsWith("/api/")) {
        const target = resolveDevApiTarget().replace(/\/$/, "") + url;
        void proxyRequest(target, req, res);
        return;
      }
      if (url.startsWith("/__dev_upload?")) {
        try {
          const parsed = new URL(url, "http://localhost");
          const targetUrl = parsed.searchParams.get("url");
          if (!targetUrl || !targetUrl.startsWith("https://")) {
            res.statusCode = 400;
            res.end("Invalid upload target");
            return;
          }
          void proxyRequest(targetUrl, req, res);
          return;
        } catch {
          res.statusCode = 400;
          res.end("Invalid upload URL");
          return;
        }
      }
      return middleware(req, res, next);
    };
  },
};

module.exports = config;
