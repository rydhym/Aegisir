import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { annotationTaskSetSchema } from "./annotation.js";

const projectRoot = resolve(import.meta.dirname, "..");
const appRoot = join(projectRoot, "apps", "annotation");
const packetRoot = join(projectRoot, "research", "annotations", "blinded", "source01-fake-auth-002");
const taskPath = join(packetRoot, "annotation-tasks.json");
const taskHashPath = join(packetRoot, "task-set.sha256");
const [taskContent, recordedTaskHash] = await Promise.all([readFile(taskPath), readFile(taskHashPath, "utf8")]);
const taskSetSha256 = createHash("sha256").update(taskContent).digest("hex");
if (taskSetSha256 !== recordedTaskHash.trim()) throw new Error("Frozen annotation packet hash mismatch");
annotationTaskSetSchema.parse(JSON.parse(taskContent.toString("utf8")));

const routes = new Map<string, { path?: string; content?: Buffer; type: string }>([
  ["/", { path: join(appRoot, "index.html"), type: "text/html; charset=utf-8" }],
  ["/app.js", { path: join(appRoot, "app.js"), type: "text/javascript; charset=utf-8" }],
  ["/styles.css", { path: join(appRoot, "styles.css"), type: "text/css; charset=utf-8" }],
  ["/annotation-guide.md", { path: join(projectRoot, "docs", "annotation-guide.md"), type: "text/markdown; charset=utf-8" }],
  ["/api/tasks", { content: taskContent, type: "application/json; charset=utf-8" }]
]);
const port = 4178;
const canonicalHost = `127.0.0.1:${port}`;
const securityHeaders = {
  "Cache-Control": "no-store",
  "Content-Security-Policy": "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Cross-Origin-Resource-Policy": "same-origin",
  "Cross-Origin-Opener-Policy": "same-origin",
  "X-Frame-Options": "DENY",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()"
} as const;

const server = createServer(async (request, response) => {
  const remoteAddress = request.socket.remoteAddress ?? "";
  if (request.headers.host !== canonicalHost || !["127.0.0.1", "::ffff:127.0.0.1", "::1"].includes(remoteAddress)) {
    respond(421, "Misdirected request"); return;
  }
  if (request.method !== "GET" && request.method !== "HEAD") {
    respond(405, "Method not allowed", { Allow: "GET, HEAD" }); return;
  }
  let pathname: string;
  try { pathname = new URL(request.url ?? "/", "http://127.0.0.1").pathname; }
  catch { respond(400, "Malformed request URL"); return; }
  const route = routes.get(pathname);
  if (!route) { respond(404, "Not found"); return; }
  try {
    const content = route.content ?? await readFile(route.path as string);
    const extra = pathname === "/api/tasks" ? { "X-AegisIR-Task-SHA256": taskSetSha256 } : {};
    response.writeHead(200, { ...securityHeaders, ...extra, "Content-Type": route.type });
    response.end(request.method === "HEAD" ? undefined : content);
  } catch {
    respond(500, "Required annotation artifact is unavailable");
  }

  function respond(status: number, body: string, extra: Record<string, string> = {}) {
    response.writeHead(status, { ...securityHeaders, ...extra, "Content-Type": "text/plain; charset=utf-8" });
    response.end(request.method === "HEAD" ? undefined : body);
  }
});
server.on("error", (error: NodeJS.ErrnoException) => {
  const message = error.code === "EADDRINUSE" ? `Annotation port ${port} is already in use.` : `Annotation server failed: ${error.message}`;
  process.stderr.write(`${message}\n`);
  process.exitCode = 1;
});
server.listen(port, "127.0.0.1", () => process.stdout.write(`Annotation UI: http://127.0.0.1:${port}\n`));
