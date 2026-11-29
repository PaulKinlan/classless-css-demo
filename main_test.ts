import {
  assert,
  assertEquals,
  assertMatch,
  assertStringIncludes,
} from "@std/assert";
import template, { escapeHtml, raw } from "./src/flora.ts";
import frameworks from "./src/frameworks.ts";
import { handleRequest } from "./main.ts";

async function streamToText(
  stream: ReadableStream<Uint8Array>,
): Promise<string> {
  return await new Response(stream).text();
}

Deno.test("flora escapes interpolated HTML by default and preserves raw/nested templates", async () => {
  assertEquals(
    escapeHtml(`<script>alert("x&y")</script>`),
    "&lt;script&gt;alert(&quot;x&amp;y&quot;)&lt;/script&gt;",
  );

  const output = await streamToText(
    template`<p data-v="${`"bad"`}">${`<img src=x onerror=alert(1)>`}${
      raw("<strong>safe</strong>")
    }${Promise.resolve(" & ")}${[template`<em>ok</em>`, false, null]}</p>`,
  );

  assertEquals(
    output,
    '<p data-v="&quot;bad&quot;">&lt;img src=x onerror=alert(1)&gt;<strong>safe</strong> &amp; <em>ok</em></p>',
  );
});

Deno.test("frameworks metadata has trimmed URLs and unique routes", () => {
  const routes = new Set<string>();
  for (const [key, entry] of Object.entries(frameworks)) {
    assert(entry.name.length > 0, `Missing name for ${key}`);
    assertEquals(
      entry.cssUrl,
      entry.cssUrl.trim(),
      `Whitespace in cssUrl for ${key}`,
    );
    assertEquals(
      entry.siteUrl,
      entry.siteUrl.trim(),
      `Whitespace in siteUrl for ${key}`,
    );
    assert(!routes.has(entry.htmlUrl), `Duplicate htmlUrl: ${entry.htmlUrl}`);
    routes.add(entry.htmlUrl);
  }
});

Deno.test("GET / returns accessible HTML with security headers and no broken local assets", async () => {
  const res = await handleRequest(new Request("http://localhost/"));
  assertEquals(res.status, 200);
  assertEquals(res.headers.get("content-type"), "text/html; charset=utf-8");
  assertEquals(res.headers.get("x-content-type-options"), "nosniff");
  assert(
    res.headers.get("content-security-policy")?.includes("script-src 'none'"),
  );

  const html = await res.text();
  assert(html.startsWith("<!DOCTYPE html>"));
  assertStringIncludes(html, '<html lang="en">');
  assert(!html.includes("user-scalable=no"));
  assert(!html.includes("placekitten.com"));
  assert(!html.includes("javascript:void(0)"));
  assertStringIncludes(html, 'href="/styles/index.css"');
  assertStringIncludes(html, 'src="/images/placeholder.svg"');
  assertStringIncludes(html, 'aria-current="page"');
});

Deno.test("all configured framework routes render 200 with expected stylesheet", async () => {
  for (const [key, entry] of Object.entries(frameworks)) {
    const res = await handleRequest(
      new Request(`http://localhost${entry.htmlUrl}`),
    );
    assertEquals(res.status, 200, `Unexpected status for ${key}`);
    const html = await res.text();
    assertStringIncludes(
      html,
      `<link rel="stylesheet" href="${entry.cssUrl}">`,
    );
    assertStringIncludes(html, entry.name);
  }
});

Deno.test("unknown and prototype-property framework routes return 404", async () => {
  for (
    const path of ["/nonexistent.html", "/toString.html", "/constructor.html"]
  ) {
    const res = await handleRequest(new Request(`http://localhost${path}`));
    assertEquals(res.status, 404, `Expected 404 for ${path}`);
    await res.body?.cancel();
  }
});

Deno.test("static files serve valid assets and block path traversal", async () => {
  const cssRes = await handleRequest(
    new Request("http://localhost/styles/tufte.css"),
  );
  assertEquals(cssRes.status, 200);
  assertMatch(cssRes.headers.get("content-type") ?? "", /^text\/css/);
  await cssRes.body?.cancel();

  const indexCssRes = await handleRequest(
    new Request("http://localhost/styles/index.css"),
  );
  assertEquals(indexCssRes.status, 200);
  await indexCssRes.body?.cancel();

  const imgRes = await handleRequest(
    new Request("http://localhost/images/placeholder.svg"),
  );
  assertEquals(imgRes.status, 200);
  assertMatch(imgRes.headers.get("content-type") ?? "", /^image\/svg\+xml/);
  await imgRes.body?.cancel();

  const favRes = await handleRequest(
    new Request("http://localhost/favicon.ico"),
  );
  assertEquals(favRes.status, 200);
  await favRes.body?.cancel();

  for (
    const attack of [
      "/../main.ts",
      "/%2e%2e/main.ts",
      "/styles/../../deno.json",
      "/styles/%00.css",
    ]
  ) {
    const res = await handleRequest(new Request(`http://localhost${attack}`));
    assert(
      res.status === 400 || res.status === 403 || res.status === 404,
      `Expected blocked status for ${attack}, got ${res.status}`,
    );
    const body = await res.text();
    assert(!body.includes("Deno.serve"), `Leaked source for ${attack}`);
  }
});

Deno.test("non-GET/HEAD requests return 405 Method Not Allowed", async () => {
  const res = await handleRequest(
    new Request("http://localhost/", { method: "POST" }),
  );
  assertEquals(res.status, 405);
  assertEquals(res.headers.get("allow"), "GET, HEAD");
  await res.body?.cancel();
});
