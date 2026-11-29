import frameworks from "./frameworks";
import { render } from "./render";

const FRAMEWORK_ROUTE = /^\/([^/]+)\.html$/;

function textResponse(
  body: string,
  status: number,
  headers: Record<string, string> = {},
): Response {
  return new Response(body, {
    status,
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "x-content-type-options": "nosniff",
      ...headers,
    },
  });
}

/**
 * Validates a request pathname before it is handed to the static asset
 * binding. Returns the safe, normalised asset path or an error response.
 */
export function resolveAssetPath(pathname: string): string | Response {
  let decoded: string;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return textResponse("Bad Request", 400);
  }

  if (decoded.includes("\0")) {
    return textResponse("Bad Request", 400);
  }

  // Reject any traversal attempt (including encoded `%2e%2e` and `%2f`
  // sequences that only become dangerous after decoding) and backslashes.
  if (decoded.includes("\\") || decoded.split("/").some((s) => s === "..")) {
    return textResponse("Forbidden", 403);
  }

  // Serve favicon.svg when browsers probe /favicon.ico without a 404.
  if (decoded === "/favicon.ico") {
    return "/favicon.svg";
  }

  return pathname;
}

async function serveAsset(
  request: Request,
  env: Env,
  assetPath: string,
): Promise<Response> {
  const url = new URL(request.url);
  url.pathname = assetPath;
  url.search = "";
  const assetResponse = await env.ASSETS.fetch(
    new Request(url, { method: request.method, headers: request.headers }),
  );

  if (assetResponse.status === 404) {
    await assetResponse.body?.cancel();
    return textResponse("Not found", 404);
  }

  const response = new Response(assetResponse.body, assetResponse);
  response.headers.set("x-content-type-options", "nosniff");
  return response;
}

/** Top-level HTTP request router for classless-css-demo. */
export async function handleRequest(
  request: Request,
  env: Env,
): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return textResponse("Method Not Allowed", 405, { allow: "GET, HEAD" });
  }

  const { pathname } = new URL(request.url);

  let response: Response;
  if (pathname === "/") {
    response = render("");
  } else {
    const match = FRAMEWORK_ROUTE.exec(pathname);
    if (match) {
      const framework = match[1];
      if (!Object.hasOwn(frameworks, framework)) {
        return textResponse("Not found", 404);
      }
      response = render(framework);
    } else {
      const assetPath = resolveAssetPath(pathname);
      if (assetPath instanceof Response) {
        return assetPath;
      }
      return serveAsset(request, env, assetPath);
    }
  }

  if (request.method === "HEAD") {
    await response.body?.cancel();
    return new Response(null, {
      status: response.status,
      headers: response.headers,
    });
  }
  return response;
}

export default {
  fetch(request, env): Promise<Response> {
    return handleRequest(request, env);
  },
} satisfies ExportedHandler<Env>;
