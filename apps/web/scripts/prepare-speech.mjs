import { copyFile, mkdir } from "node:fs/promises";
const out = new URL("../public/whisper/", import.meta.url);
await mkdir(out, { recursive: true });
for (const file of [
  "transformers.min.js",
  "ort-wasm-simd-threaded.jsep.mjs",
  "ort-wasm-simd-threaded.jsep.wasm",
]) {
  await copyFile(
    new URL(
      "../node_modules/@huggingface/transformers/dist/" + file,
      import.meta.url,
    ),
    new URL(file, out),
  );
}
