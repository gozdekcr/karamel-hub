import { z } from 'zod'

// Zod without its JIT (task 032). Zod 4 compiles a fast parser for object schemas with
// `new Function`, and first probes whether that is allowed. The CSP forbids eval
// (script-src 'self', no 'unsafe-eval'; securityHeaders.ts), so the probe was refused and
// reported as a CSP violation (Chrome DevTools → Issues), although Zod caught the error and
// fell back. With `jitless` Zod skips the probe and always uses its normal parser: the same
// results and error messages, slightly slower on large objects (not noticeable at our sizes).
//
// Zod decides when an object schema is created, so this module must run before any schema
// module: it is the first import of src/app/main.tsx.
z.config({ jitless: true })
