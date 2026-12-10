import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import path from 'node:path';

export const SEMANTIC_MODEL = 'Xenova/paraphrase-multilingual-MiniLM-L12-v2';
export const MODEL_REVISION = '2c4055b12046f11709e9df2c122e59ffbdc2f900';
export const MODEL_FILES = Object.freeze({
  'config.json': '05b570bff786faa5c4604152aa16f19f77ed6dfc31e47dd0f3dd987078693ac7',
  'tokenizer_config.json': '3f5961b9ac86288cccdb97f32fb848d6187c78e1603958c53f3ea1f296b7d8a2',
  'tokenizer.json': 'b60b6b43406a48bf3638526314f3d232d97058bc93472ff2de930d43686fa441',
  'onnx/model_quantized.onnx': '66fc00f5f29afcaff34092e1bdd20008ca3918265a82fb9695a551e510cc4ebc',
});

export async function verifyModelCache(cacheDir, { allowMissing = false } = {}) {
  for (const [filename, expected] of Object.entries(MODEL_FILES)) {
    const hash = createHash('sha256');
    try {
      for await (const bytes of createReadStream(path.join(cacheDir, SEMANTIC_MODEL, filename))) hash.update(bytes);
    } catch (error) {
      if (allowMissing && error.code === 'ENOENT') continue;
      throw error;
    }
    if (hash.digest('hex') !== expected) {
      throw new Error(`The cached multilingual model file ${filename} differs from the verified release. Restore the model cache or set up a clean cache and rebuild its semantic index.`);
    }
  }
}
