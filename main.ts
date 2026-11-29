import { extname, fromFileUrl, resolve, SEPARATOR } from "@std/path";
import { contentType } from "@std/media-types";
import template from "./src/flora.ts";
import type { Route } from "./src/types.ts";
import frameworks from "./src/frameworks.ts";

const PROJECT_ROOT = fromFileUrl(new URL("./", import.meta.url));

const HTML_SECURITY_HEADERS = {
  "content-type": "text/html; charset=utf-8",
  "x-content-type-options": "nosniff",
  "x-frame-options": "SAMEORIGIN",
  "referrer-policy": "strict-origin-when-cross-origin",
  "content-security-policy":
    "default-src 'self'; style-src 'self' https: 'unsafe-inline'; font-src 'self' https: data:; img-src 'self' data:; script-src 'none'; object-src 'none'; base-uri 'self'",
} as const;

/** Serves static assets strictly confined to a base directory. */
export class StaticFileHandler {
  readonly #baseDir: string;

  constructor(base: string) {
    this.#baseDir = resolve(PROJECT_ROOT, base);
  }

  async handler(request: Request): Promise<Response> {
    let decodedPathname: string;
    try {
      decodedPathname = decodeURIComponent(new URL(request.url).pathname);
    } catch {
      return new Response("Bad Request", { status: 400 });
    }

    if (decodedPathname.includes("\0")) {
      return new Response("Bad Request", { status: 400 });
    }

    // Serve favicon.svg when browsers probe /favicon.ico without triggering a 404.
    const relativePath = (decodedPathname === "" || decodedPathname === "/")
      ? "index.html"
      : decodedPathname === "/favicon.ico"
      ? "favicon.svg"
      : decodedPathname.replace(/^\/+/, "");

    const resolvedPath = resolve(this.#baseDir, relativePath);
    if (
      resolvedPath !== this.#baseDir &&
      !resolvedPath.startsWith(this.#baseDir + SEPARATOR)
    ) {
      return new Response("Forbidden", { status: 403 });
    }

    try {
      const stat = await Deno.stat(resolvedPath);
      if (!stat.isFile) {
        return new Response("Not found", { status: 404 });
      }
      const data = await Deno.readFile(resolvedPath);
      const ext = extname(resolvedPath);
      const mime = contentType(ext) ?? "application/octet-stream";
      return new Response(data, {
        status: 200,
        headers: {
          "content-type": mime,
          "x-content-type-options": "nosniff",
        },
      });
    } catch {
      return new Response("Not found", { status: 404 });
    }
  }

  get pattern(): URLPattern {
    return new URLPattern({ pathname: "*" });
  }
}

/** Renders the classless CSS specimen page for a valid framework key. */
export function render(currentFramework: string): Response {
  const active = frameworks[currentFramework];
  const stream = template`<!DOCTYPE html>
<html lang="en">

  <head>
	<meta charset="utf-8">
	<title>Compare Classless CSS frameworks — currently using "${active.name}"</title>
	<link rel="stylesheet" href="${active.cssUrl}">
	<link rel="icon" href="/favicon.svg" type="image/svg+xml">
	<meta name="author" content="Paul Kinlan">
	<meta name="viewport" content="width=device-width, initial-scale=1.0">
	<link rel="author" href="https://paul.kinlan.me/">
	<meta name="google-site-verification" content="4rYZNKo8v8hiEOKIwXZDVD8qRyfs5QCGwCtD1_6Vw5g">
  </head>

  <body>
	<header>
	  <p><a href="#main-content">Skip to specimen content</a></p>
	  <h1>Welcome to Classless CSS Demo using "<a href="${active.siteUrl}">${active.name}</a>"</h1>
	  <p>I was struggling to make a simple page I was building look decent.
		I knew there were stylesheets that just used 'semantic html' (like Tufte) and didn't require any special class names
		(i.e. <code>&lt;button class="btn-primary"&gt;a button&lt;/button&gt;</code>), however I was struggling to find them.
	  </p>

	  <p>So I asked <a href="https://twitter.com/Paul_Kinlan/status/1560769014787411969">Twitter</a>:</p>
	  <blockquote cite="https://twitter.com/Paul_Kinlan/status/1560769014787411969">I should know this, but I'm looking for a simple CSS stylesheet that would replace the default user agent
		and make it look half decent. Google-fu is failing me, all I can find is resets and full frameworks. :\
	  </blockquote>

	  <p>Once I found examples of 'class-less CSS', it was then a bit of a pain to find them and compare all the different
		examples. Hence this page.</p>

	  <p>This page is designed to collate all the CSS frameworks into one place and let you compare and contrast them.</p>

	  <p>Here is the list of class-less CSS frameworks that you can check out:</p>

	  <nav aria-label="Frameworks">
		<ul>
		  ${
    Object.entries(frameworks).map(([key, framework]) =>
      template`<li><a href="${framework.htmlUrl}"${
        key === currentFramework ? template` aria-current="page"` : ""
      }>${framework.name}</a> - <a href="${framework.siteUrl}">${framework.name} homepage</a></li>`
    )
  }
		</ul>
	  </nav>

	  <p>If you have a framework you would like to include, create a PR against <a
		  href="https://github.com/PaulKinlan/classless-css-demo/blob/main/src/frameworks.ts">frameworks.ts</a>.</p>

	  <p><a href="https://paul.kinlan.me/">Check out my other site.</a></p>
	</header>
	<hr>

	<main id="main-content" tabindex="-1">
	  <p>This page is rendered using <strong>${active.name}</strong>.</p>
	  <p>Some of the entries are taken from the layout from <a
		  href="https://vasanthv.com/stylize.css/demo.html">stylize</a>.
	  </p>

	  <h2>Typography:</h2>
	  <h1>This is a H1 heading</h1>
	  <h2>This is a H2 heading</h2>
	  <h3>This is a H3 heading</h3>
	  <h4>This is a H4 heading</h4>
	  <h5>This is a H5 heading</h5>
	  <h6>This is a H6 heading</h6>
	  <p>This is a paragraph of text. It's my paragraph. I like it a lot.</p>
	  <p><strong>This is a Strong / Bold text</strong></p>
	  <p><em>This is an Emphasized / Italic text</em></p>
	  <p>This is a <mark>Marked / Highlighted</mark> text</p>
	  <p><small>This is a Small text</small></p>
	  <p>This is a <del>Deleted</del> text</p>
	  <p>This is a <ins>Underlined / Inserted</ins> text</p>
	  <p>This is a <sub>Subscript</sub> text</p>
	  <p>This is a <sup>Superscript</sup> text</p>
	  <pre tabindex="0"><code>This is a preformatted text.</code></pre>
	  <blockquote>This is a Blockquote.</blockquote>
	  <aside>
		Use an <code>aside</code> to emphasize content related to the main content.
	  </aside>
	  <p><samp>This is a sample output.</samp></p>
	  <p>This is the <code>&lt;code&gt;</code> &amp; <kbd>kbd</kbd></p>

	  <h3>Links &amp; navigation:</h3>
	  <nav aria-label="Sample navigation">
		<a href="#main-content">Nav Link 1</a>
		<a href="#form-controls">Nav Link 2</a>
		<div class="right">
		  <a href="#tables-demo">Nav Link 3</a>
		</div>
	  </nav>
	  <p><a href="#main-content">Normal link</a></p>
	  <hr>

	  <h2>Lists:</h2>
	  <ul>
		<li>Unordered list item 1</li>
		<li>Unordered list item 2
		  <ul>
			<li>Unordered list item 3</li>
		  </ul>
		</li>
		<li>Unordered list item 4</li>
		<li>Unordered list item 5</li>
	  </ul>
	  <ol>
		<li>Ordered list item 1</li>
		<li>Ordered list item 2
		  <ol>
			<li>Ordered list item 3</li>
		  </ol>
		</li>
		<li>Ordered list item 4</li>
		<li>Ordered list item 5</li>
	  </ol>
	  <dl>
		<dt>Banana</dt>
		<dd>A yellow fruit that is easy to peel.</dd>
		<dd>Which also grows on a tree.</dd>
		<dt>Cashew</dt>
		<dd>A tan nut without a peel.</dd>
		<dt>Cherry</dt>
		<dd>A red fruit that is hard to peel.</dd>
	  </dl>
	  <hr>

	  <h2 id="form-controls">Form:</h2>
	  <form action="#form-controls" method="get">
		<fieldset>
		  <legend>This is a legend on fieldset</legend>
		  <p>
			<label for="demo-text">Label:</label>
			<input id="demo-text" name="demo-text" type="text" placeholder="Text field">
		  </p>
		  <p>
			<label for="demo-select">Select box:</label>
			<select id="demo-select" name="demo-select">
			  <optgroup label="Option group">
				<option>Option 1</option>
				<option>Option 2</option>
				<option>Option 3</option>
			  </optgroup>
			</select>
		  </p>
		  <p>
			<label for="demo-number">Numeric Field:</label>
			<input id="demo-number" name="demo-number" type="number" placeholder="Number" value="0">
		  </p>
		  <fieldset>
			<legend>Checkboxes</legend>
			<label for="demo-check-1">Option 1 <input id="demo-check-1" name="check1" type="checkbox" checked></label>
			<label for="demo-check-2">Option 2 <input id="demo-check-2" name="check2" type="checkbox"></label>
		  </fieldset>
		  <fieldset>
			<legend>Radio buttons</legend>
			<label for="demo-radio-yes">Yes <input id="demo-radio-yes" name="radio-choice" type="radio" value="yes" checked></label>
			<label for="demo-radio-no">No <input id="demo-radio-no" name="radio-choice" type="radio" value="no"></label>
		  </fieldset>
		  <p>
			<label for="demo-textarea">Textarea:</label>
			<textarea id="demo-textarea" name="demo-textarea" placeholder="Textarea" rows="3" cols="50"></textarea>
		  </p>
		  <p>
			<input type="submit" value="Submit button">
			<input type="reset" value="Reset button">
		  </p>
		</fieldset>
	  </form>
	  <p>
		<button type="button">Button</button>
		<a href="#form-controls" role="button">Anchor role=button</a>
		<input type="button" value="Input type=button">
		<button type="button" disabled>Disabled Button</button>
	  </p>
	  <p>
		<label for="demo-progress">Progress bar</label>
		<progress id="demo-progress" value="22" max="100">22%</progress>
	  </p>
	  <hr>

	  <h2 id="tables-demo">Table:</h2>
	  <table>
		<caption>Sample directory table</caption>
		<thead>
		  <tr>
			<th scope="col">#</th>
			<th scope="col">Name</th>
			<th scope="col">Username</th>
			<th scope="col">Location</th>
		  </tr>
		</thead>
		<tbody>
		  <tr>
			<th scope="row">1</th>
			<td>Vasanth</td>
			<td>@vsnthv</td>
			<td>Chennai, India</td>
		  </tr>
		  <tr>
			<th scope="row">2</th>
			<td>John</td>
			<td>@john</td>
			<td>USA</td>
		  </tr>
		  <tr>
			<th scope="row">3</th>
			<td>Chan</td>
			<td>@chan</td>
			<td>Hong Kong</td>
		  </tr>
		</tbody>
	  </table>
	  <p>Table with <code>border=1</code></p>
	  <table border="1">
		<caption>Sample bordered directory table</caption>
		<thead>
		  <tr>
			<th scope="col">#</th>
			<th scope="col">Name</th>
			<th scope="col">Username</th>
			<th scope="col">Location</th>
		  </tr>
		</thead>
		<tbody>
		  <tr>
			<th scope="row">1</th>
			<td>Vasanth</td>
			<td>@vsnthv</td>
			<td>Chennai, India</td>
		  </tr>
		  <tr>
			<th scope="row">2</th>
			<td>John</td>
			<td>@john</td>
			<td>USA</td>
		  </tr>
		  <tr>
			<th scope="row">3</th>
			<td>Chan</td>
			<td>@chan</td>
			<td>Hong Kong</td>
		  </tr>
		</tbody>
	  </table>
	  <hr>

	  <h2>Images</h2>
	  <figure>
		<img src="/images/placeholder.svg" width="900" height="500" style="max-width: 100%; height: auto;" alt="Geometric landscape placeholder graphic, 900 pixels wide by 500 pixels tall">
		<figcaption>A photo placeholder text</figcaption>
	  </figure>
	</main>
  </body>

</html>`;

  return new Response(stream, {
    status: 200,
    headers: HTML_SECURITY_HEADERS,
  });
}

const staticFiles = new StaticFileHandler("static");

const routes: Array<Route> = [
  [
    new URLPattern({ pathname: "/" }),
    () => render(""),
  ],
  [
    new URLPattern({ pathname: "/:framework.html" }),
    (_request, patternResult) => {
      const framework = patternResult.pathname.groups.framework;
      if (!framework || !Object.hasOwn(frameworks, framework)) {
        return new Response("Not found", { status: 404 });
      }
      return render(framework);
    },
  ],
  [
    staticFiles.pattern,
    staticFiles.handler.bind(staticFiles),
  ],
];

/** Top-level HTTP request router for classless-css-demo. */
export async function handleRequest(req: Request): Promise<Response> {
  if (req.method !== "GET" && req.method !== "HEAD") {
    return new Response("Method Not Allowed", {
      status: 405,
      headers: { allow: "GET, HEAD" },
    });
  }

  for (const [pattern, handler] of routes) {
    const patternResult = pattern.exec(req.url);
    if (patternResult != null) {
      const res = await handler(req, patternResult);
      if (req.method === "HEAD") {
        await res.body?.cancel();
        return new Response(null, { status: res.status, headers: res.headers });
      }
      return res;
    }
  }

  return new Response("Not found", { status: 404 });
}

if (import.meta.main) {
  const port = Number(Deno.env.get("PORT") ?? 8000);
  Deno.serve({ port }, handleRequest);
}
