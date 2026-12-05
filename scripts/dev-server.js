import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = resolve(fileURLToPath(new URL("..", import.meta.url)));
const contentTypes = { 
  ".css":"text/css; charset=utf-8",
  ".html":"text/html; charset=utf-8",
  ".js":"text/javascript; charset=utf-8"
};

async function serveStatic(request, response, pathname) {
  const isPublicPath = pathname === "/" || pathname === "/index.html" || pathname.startsWith("/css/") || pathname.startsWith("/js/");
  if (!isPublicPath) {
    response.writeHead(404);
    response.end("Not found");
    return;
  }
  const relativePath = pathname === "/" ? "index.html" : pathname.slice(1);
  const filePath = resolve(projectRoot, relativePath);
  if (!filePath.startsWith(`${projectRoot}${sep}`)) {
    response.writeHead(403);
    response.end("Forbidden");
    return;
  }
  try {
    const body = await readFile(filePath);
    response.writeHead(200, {
      "Content-Type":contentTypes[extname(filePath)] || "application/octet-stream",
      "X-Content-Type-Options":"nosniff"
    });
    response.end(body);
  } catch {
    response.writeHead(404);
    response.end("Not found");
  }
}

const port = Number(process.env.PORT || 5500);
const server = createServer(async (request, response) => {
  const pathname = new URL(request.url, `http://${request.headers.host || "localhost"}`).pathname;
  if (request.method !== "GET" && request.method !== "HEAD") {
    response.writeHead(405, { Allow:"GET, HEAD" });
    response.end();
    return;
  }
  await serveStatic(request, response, pathname);
});

server.listen(port, "127.0.0.1", () => {
  console.log(`DataWeave local server running at http://localhost:${port}`);
});
