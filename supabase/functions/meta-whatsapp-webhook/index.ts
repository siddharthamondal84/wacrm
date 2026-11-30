// Deno requires the extension; the Next.js TypeScript project does not enable it.
// @ts-expect-error Explicit .ts imports are supported by the Edge runtime.
import { handleRequest } from './handler.ts'

declare const Deno: {
  env: { get(name: string): string | undefined }
  serve(handler: (request: Request) => Response | Promise<Response>): void
}

Deno.serve((request) => handleRequest(request, (name) => Deno.env.get(name)))
