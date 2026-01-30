import { KokoroTTS } from "kokoro-js";
// @ts-ignore
import { env } from "@huggingface/transformers";

// Override fetch to intercept and correct paths
const originalFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  let url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  
  if (typeof url === 'string') {
      // Intercept Voice Fetch
      if (url.includes('voices') && url.endsWith('.bin')) {
        const voiceFile = url.split('/').pop();
        const localUrl = chrome.runtime.getURL(`model/voices/${voiceFile}`);
        console.log(`[Fetch Override] Voice: ${url} -> ${localUrl}`);
        return originalFetch(localUrl, init);
      }

      // Intercept Model Fetch (Fixing the /models/ prefix issue)
      // Transformers.js often defaults to /models/ prefix. We strip it to point to root /model/
      if (url.includes('/models/model/')) {
          const fileName = url.split('/models/model/')[1]; // e.g. "onnx/model_quantized.onnx"
          const localUrl = chrome.runtime.getURL(`model/${fileName}`);
          console.log(`[Fetch Override] Model: ${url} -> ${localUrl}`);
          return originalFetch(localUrl, init);
      }
  }
  
  return originalFetch(input, init);
};

// Configure Transformers.js
if (env.backends?.onnx?.wasm) {
    env.backends.onnx.wasm.wasmPaths = chrome.runtime.getURL("/");
    console.log("Set WASM paths to:", env.backends.onnx.wasm.wasmPaths);
}

env.allowLocalModels = true;
env.allowRemoteModels = false;
env.localModelPath = chrome.runtime.getURL("/"); 

// CRITICAL: Disable browser cache to avoid "Request scheme 'chrome-extension' is unsupported" error
env.useBrowserCache = false;

// Global TTS instance
let tts: KokoroTTS | null = null;
const MODEL_ID = "model"; 

async function loadModel() {
  if (!tts) {
    console.log(`Loading Kokoro model '${MODEL_ID}'...`);
    try {
      tts = await KokoroTTS.from_pretrained(MODEL_ID, {
        dtype: "q8",
        device: "wasm"
      });
      console.log("Kokoro model loaded successfully.");
    } catch (e) {
      console.error("Failed to load Kokoro model:", e);
      throw e;
    }
  }
  return tts;
}

chrome.runtime.onMessage.addListener(async (message) => {
  if (message.type === "SPEAK") {
    try {
      const model = await loadModel();
      console.log("Generating audio for:", message.text);
      
      const audio = await model.generate(message.text, {
        voice: "af_heart", 
        speed: 1.0
      });

      const audioUrl = URL.createObjectURL(audio.toBlob());
      const player = new Audio(audioUrl);
      
      player.onended = () => {
        URL.revokeObjectURL(audioUrl);
      };
      
      await player.play();
      console.log("Audio playing...");
      
    } catch (error) {
      console.error("TTS Error:", error);
    }
  }
});
