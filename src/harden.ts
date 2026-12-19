/**
 * Freezes Object.prototype in the app's own pages, top frame only, so no
 * script can pollute it (what Tauri's `freezePrototype` did). Tauri's switch
 * is off because on Windows it is injected into every frame, including the
 * clean frames where YouTube's code must run (the stream decipher, the proof
 * of origin, the embedded player), and YouTube's code breaks on a frozen
 * Object.prototype: every song then failed on Windows. Imported first by
 * every entry point, before any other module runs.
 */
Object.freeze(Object.prototype)
export {}
