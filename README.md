# Classless CSS Demo

A lightweight Deno web server that lets you compare and preview classless CSS
stylesheets on the same semantic HTML specimen page.

## Requirements

- [Deno](https://deno.com/) 2.x (`deno 2.9.0` tested)

## Usage

Start the server locally (defaults to port `8000`, override with `PORT`):

```sh
deno task start
```

Start with file watching during development:

```sh
deno task dev
```

Then open <http://localhost:8000/> and switch between stylesheets via the
framework list (for example `/tufte.html`, `/sakura.html`, or `/marx.html`).

## Checks & Tests

```sh
deno task check
deno task lint
deno task test
```

## Adding a Framework

Add an entry in alphabetical order in
[`src/frameworks.ts`](./src/frameworks.ts), and place any self-hosted stylesheet
under [`static/styles/`](./static/styles/).
