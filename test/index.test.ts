import { env, exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import template, { escapeHtml, raw } from "../src/flora";
import frameworks from "../src/frameworks";
import { handleRequest, resolveAssetPath } from "../src/index";

async function streamToText(stream: ReadableStream<Uint8Array>): Promise<string> {
  return await new Response(stream).text();
}

function get(path: string, init?: RequestInit): Promise<Response> {
  return handleRequest(new Request(`http://localhost${path}`, init), env);
}

describe("flora template", () => {
  it("escapes interpolated HTML by default and preserves raw/nested templates", async () => {
    expect(escapeHtml(`<script>alert("x&y")</script>`)).toBe(
      "&lt;script&gt;alert(&quot;x&amp;y&quot;)&lt;/script&gt;",
    );

    const output = await streamToText(
      template`<p data-v="${`"bad"`}">${`<img src=x onerror=alert(1)>`}${raw(
        "<strong>safe</strong>",
      )}${Promise.resolve(" & ")}${[template`<em>ok</em>`, false, null]}</p>`,
    );

    expect(output).toBe(
      '<p data-v="&quot;bad&quot;">&lt;img src=x onerror=alert(1)&gt;<strong>safe</strong> &amp; <em>ok</em></p>',
    );
  });
});

describe("frameworks metadata", () => {
  it("has trimmed URLs and unique routes", () => {
    const routes = new Set<string>();
    for (const [key, entry] of Object.entries(frameworks)) {
      expect(entry.name.length, `Missing name for ${key}`).toBeGreaterThan(0);
      expect(entry.cssUrl, `Whitespace in cssUrl for ${key}`).toBe(entry.cssUrl.trim());
      expect(entry.siteUrl, `Whitespace in siteUrl for ${key}`).toBe(entry.siteUrl.trim());
      expect(routes.has(entry.htmlUrl), `Duplicate htmlUrl: ${entry.htmlUrl}`).toBe(false);
      routes.add(entry.htmlUrl);
    }
  });

  it("every self-hosted stylesheet exists in static assets", async () => {
    for (const [key, entry] of Object.entries(frameworks)) {
      if (!entry.cssUrl.startsWith("/")) continue;
      const res = await get(entry.cssUrl);
      expect(res.status, `Missing local stylesheet for ${key}`).toBe(200);
      await res.body?.cancel();
    }
  });
});

describe("HTML routes", () => {
  it("GET / returns accessible HTML with security headers and no broken local assets", async () => {
    const res = await get("/");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("text/html; charset=utf-8");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("x-frame-options")).toBe("SAMEORIGIN");
    expect(res.headers.get("referrer-policy")).toBe("strict-origin-when-cross-origin");
    expect(res.headers.get("content-security-policy")).toContain("script-src 'none'");

    const html = await res.text();
    expect(html.startsWith("<!DOCTYPE html>")).toBe(true);
    expect(html).toContain('<html lang="en">');
    expect(html).not.toContain("user-scalable=no");
    expect(html).not.toContain("placekitten.com");
    expect(html).not.toContain("javascript:void(0)");
    expect(html).toContain('href="/styles/index.css"');
    expect(html).toContain('src="/images/placeholder.svg"');
    expect(html).toContain('aria-current="page"');
  });

  it("all configured framework routes render 200 with expected stylesheet", async () => {
    for (const [key, entry] of Object.entries(frameworks)) {
      const res = await get(entry.htmlUrl);
      expect(res.status, `Unexpected status for ${key}`).toBe(200);
      const html = await res.text();
      expect(html).toContain(`<link rel="stylesheet" href="${entry.cssUrl}">`);
      expect(html).toContain(entry.name);
    }
  });

  it("unknown and prototype-property framework routes return 404", async () => {
    for (const path of ["/nonexistent.html", "/toString.html", "/constructor.html", "/__proto__.html"]) {
      const res = await get(path);
      expect(res.status, `Expected 404 for ${path}`).toBe(404);
      await res.body?.cancel();
    }
  });

  it("HEAD returns headers without a body", async () => {
    const res = await get("/tufte.html", { method: "HEAD" });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-security-policy")).toContain("object-src 'none'");
    expect(await res.text()).toBe("");
  });

  it("non-GET/HEAD requests return 405 Method Not Allowed", async () => {
    const res = await get("/", { method: "POST" });
    expect(res.status).toBe(405);
    expect(res.headers.get("allow")).toBe("GET, HEAD");
    await res.body?.cancel();
  });
});

describe("static assets", () => {
  it("serve valid assets with nosniff", async () => {
    const cssRes = await get("/styles/tufte.css");
    expect(cssRes.status).toBe(200);
    expect(cssRes.headers.get("content-type") ?? "").toMatch(/^text\/css/);
    expect(cssRes.headers.get("x-content-type-options")).toBe("nosniff");
    await cssRes.body?.cancel();

    const imgRes = await get("/images/placeholder.svg");
    expect(imgRes.status).toBe(200);
    expect(imgRes.headers.get("content-type") ?? "").toMatch(/^image\/svg\+xml/);
    await imgRes.body?.cancel();
  });

  it("maps /favicon.ico to favicon.svg", async () => {
    const res = await exports.default.fetch("http://example.com/favicon.ico");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type") ?? "").toMatch(/^image\/svg\+xml/);
    expect(await res.text()).toContain("<svg");
  });

  it("returns 404 for missing assets and source files", async () => {
    for (const path of ["/missing.css", "/src/index.ts", "/wrangler.jsonc", "/package.json"]) {
      const res = await get(path);
      expect(res.status, `Expected 404 for ${path}`).toBe(404);
      await res.body?.cancel();
    }
  });

  it("blocks path traversal and null bytes", async () => {
    for (const attack of [
      "/../src/index.ts",
      "/%2e%2e/src/index.ts",
      "/styles/../../package.json",
      "/styles/%2e%2e%2f%2e%2e%2fpackage.json",
      "/styles/..%5c..%5cpackage.json",
      "/styles/%00.css",
      "/%E0%A4%A",
    ]) {
      const res = await get(attack);
      expect([400, 403, 404], `Expected blocked status for ${attack}`).toContain(res.status);
      const body = await res.text();
      expect(body).not.toContain("handleRequest");
    }
  });

  it("resolveAssetPath classifies paths", () => {
    expect(resolveAssetPath("/styles/a.css")).toBe("/styles/a.css");
    expect(resolveAssetPath("/favicon.ico")).toBe("/favicon.svg");
    expect((resolveAssetPath("/a/%2e%2e%2fb") as Response).status).toBe(403);
    expect((resolveAssetPath("/a%5cb") as Response).status).toBe(403);
    expect((resolveAssetPath("/a%00") as Response).status).toBe(400);
    expect((resolveAssetPath("/%E0%A4%A") as Response).status).toBe(400);
  });
});

describe("worker entrypoint (integration)", () => {
  it("serves pages and assets through the default export", async () => {
    const page = await exports.default.fetch("http://example.com/sakura.html");
    expect(page.status).toBe(200);
    expect(await page.text()).toContain("/styles/sakura.css");

    const asset = await exports.default.fetch("http://example.com/styles/sakura.css");
    expect(asset.status).toBe(200);
    expect(asset.headers.get("x-content-type-options")).toBe("nosniff");
    await asset.body?.cancel();
  });
});
