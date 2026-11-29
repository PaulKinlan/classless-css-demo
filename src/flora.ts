const encoder = new TextEncoder();

const HTML_ESCAPE_MAP: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

/** Escapes special HTML characters in interpolated text/attribute values. */
export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (ch) => HTML_ESCAPE_MAP[ch]);
}

/** Wrapper for pre-escaped or static HTML chunks passed into templates. */
export class SafeHtml {
  constructor(public readonly html: string) {}
}

/** Marks a trusted HTML string so template interpolation will not escape it. */
export function raw(html: string): SafeHtml {
  return new SafeHtml(html);
}

type TypedArray =
  | Int8Array
  | Int16Array
  | Int32Array
  | Uint8Array
  | Uint8ClampedArray
  | Uint16Array
  | Uint32Array
  | Float32Array
  | Float64Array;

function isTypedArray(value: unknown): value is TypedArray {
  return ArrayBuffer.isView(value) && !(value instanceof DataView);
}

async function pipeInto(
  from: ReadableStream<unknown>,
  controller: ReadableStreamDefaultController<Uint8Array>,
): Promise<void> {
  const reader = from.getReader();
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        return;
      }
      if (value instanceof Uint8Array) {
        if (value.byteLength > 0) {
          controller.enqueue(value);
        }
      } else if (isTypedArray(value) && value.byteLength > 0) {
        controller.enqueue(
          new Uint8Array(value.buffer, value.byteOffset, value.byteLength),
        );
      }
    }
  } finally {
    reader.releaseLock();
  }
}

async function enqueueItem(
  val: unknown,
  controller: ReadableStreamDefaultController<Uint8Array>,
): Promise<void> {
  if (val == null || val === false) {
    return;
  }

  if (val instanceof ReadableStream) {
    await pipeInto(val, controller);
    return;
  }

  if (val instanceof Promise) {
    await enqueueItem(await val, controller);
    return;
  }

  if (Array.isArray(val)) {
    for (const item of val) {
      await enqueueItem(item, controller);
    }
    return;
  }

  if (val instanceof SafeHtml) {
    if (val.html.length > 0) {
      controller.enqueue(encoder.encode(val.html));
    }
    return;
  }

  if (val instanceof Uint8Array) {
    if (val.length > 0) {
      controller.enqueue(val);
    }
    return;
  }

  controller.enqueue(encoder.encode(escapeHtml(String(val))));
}

/**
 * Streaming HTML tagged template literal. Interpolated strings are HTML-escaped
 * by default unless wrapped in `raw()` or nested `template` streams.
 */
export default function template(
  strings: TemplateStringsArray,
  ...values: unknown[]
): ReadableStream<Uint8Array> {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      (async () => {
        for (let i = 0; i < values.length; i++) {
          if (strings[i].length > 0) {
            controller.enqueue(encoder.encode(strings[i]));
          }
          await enqueueItem(values[i], controller);
        }
        const trailing = strings[values.length];
        if (trailing.length > 0) {
          controller.enqueue(encoder.encode(trailing));
        }
        controller.close();
      })().catch((err) => {
        controller.error(err);
      });
    },
  });
}
