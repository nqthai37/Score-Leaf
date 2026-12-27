import { env, pipeline } from "./whisper/transformers.min.js";
env.allowLocalModels = false;
env.backends.onnx.wasm.numThreads = 1;
env.backends.onnx.wasm.wasmPaths = new URL(
  "./whisper/",
  self.location.href,
).href;
let model;
self.onmessage = async ({ data }) => {
  try {
    model ??= await pipeline(
      "automatic-speech-recognition",
      "Xenova/whisper-tiny.en",
      {
        revision: "79fb389fc764e7c395bd330e9531d9d32ada7049",
        device: "wasm",
        dtype: "q8",
        progress_callback: (event) => {
          if (event.status === "progress" && event.file.endsWith(".onnx"))
            self.postMessage({
              status:
                "Loading speech model · " +
                (event.file.includes("decoder") ? "decoder" : "encoder") +
                " " +
                Math.floor(event.progress) +
                "%",
            });
        },
      },
    );
    self.postMessage({ status: "Transcribing on this device…" });
    const result = await model(data, {
      chunk_length_s: 25,
      stride_length_s: 4,
    });
    self.postMessage({ text: result.text.trim() });
  } catch {
    self.postMessage({ error: true });
  }
};
