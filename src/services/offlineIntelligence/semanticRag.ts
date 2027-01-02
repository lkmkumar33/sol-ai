import AsyncStorage from '@react-native-async-storage/async-storage';
import * as RNFS from '@dr.pogodin/react-native-fs';
import type {InferenceSession} from 'onnxruntime-react-native';

const MODEL_KEY = '@solai/offline-intelligence/embedding-model-v1';
const TOKENIZER_KEY = '@solai/offline-intelligence/tokenizer-v1';
const VECTOR_KEY = '@solai/offline-intelligence/vectors-v1';
const MAX_TOKENS = 256;
type Tokenizer = {
  model?: {vocab?: Record<string, number>};
  vocab?: Record<string, number>;
  added_tokens?: Array<{content: string; id: number}>;
};
type VectorRecord = {
  id: string;
  chunkIndex: number;
  text: string;
  vector: number[];
  updatedAt: number;
};
let session: InferenceSession | null = null;
let tokenizer: Tokenizer | null = null;

// Loaded on first use: importing it sets up native code straight away.
const onnx = (): typeof import('onnxruntime-react-native') =>
  require('onnxruntime-react-native');

const loadConfig = async () => {
  const [modelPath, tokenizerJson] = await Promise.all([
    AsyncStorage.getItem(MODEL_KEY),
    AsyncStorage.getItem(TOKENIZER_KEY),
  ]);
  if (!modelPath || !tokenizerJson)
    throw new Error(
      'Install an ONNX sentence-embedding model and its tokenizer.json in Sol Intelligence settings first.',
    );
  if (!session)
    session = await onnx().InferenceSession.create(modelPath, {
      executionProviders: ['cpu'],
    });
  if (!tokenizer) tokenizer = JSON.parse(tokenizerJson) as Tokenizer;
  return {session, tokenizer};
};

const getVocab = (value: Tokenizer): Record<string, number> =>
  value.model?.vocab || value.vocab || {};
const wordPiece = (word: string, vocab: Record<string, number>): number[] => {
  if (vocab[word] !== undefined) return [vocab[word]];
  const chars = Array.from(word);
  const ids: number[] = [];
  let start = 0;
  while (start < chars.length) {
    let end = chars.length;
    let found: number | undefined;
    while (end > start) {
      const piece = (start ? '##' : '') + chars.slice(start, end).join('');
      if (vocab[piece] !== undefined) {
        found = vocab[piece];
        break;
      }
      end--;
    }
    if (found === undefined) return [vocab['[UNK]'] ?? 100];
    ids.push(found);
    start = end;
  }
  return ids;
};
const tokenize = (text: string, value: Tokenizer) => {
  const vocab = getVocab(value);
  const cls = vocab['[CLS]'] ?? vocab['<s>'] ?? 101;
  const sep = vocab['[SEP]'] ?? vocab['</s>'] ?? 102;
  const pad = vocab['[PAD]'] ?? 0;
  const words = text.toLowerCase().match(/[a-z0-9]+|[^\s\p{L}\p{N}]/gu) || [];
  const ids = [
    cls,
    ...words.flatMap(word => wordPiece(word, vocab)).slice(0, MAX_TOKENS - 2),
    sep,
  ];
  const mask = ids.map(() => 1);
  while (ids.length < MAX_TOKENS) {
    ids.push(pad);
    mask.push(0);
  }
  return {ids, mask};
};

export async function embedText(text: string): Promise<number[]> {
  const loaded = await loadConfig();
  const {ids, mask} = tokenize(text, loaded.tokenizer);
  const names = loaded.session.inputNames;
  const input: Record<string, any> = {};
  for (const name of names) {
    const lower = name.toLowerCase();
    const values = lower.includes('mask')
      ? mask
      : lower.includes('type')
        ? new Array(MAX_TOKENS).fill(0)
        : ids;
    input[name] = new (onnx().Tensor)(
      'int64',
      BigInt64Array.from(values.map(BigInt)),
      [1, MAX_TOKENS],
    );
  }
  const output = await loaded.session.run(input);
  const result = output[loaded.session.outputNames[0]];
  if (!result || !result.data || result.dims.length < 2)
    throw new Error(
      'Unsupported embedding model output. Expected token or sentence embeddings.',
    );
  const dims = result.dims;
  const raw = Array.from(result.data as Float32Array, Number);
  let vector: number[];
  if (dims.length === 2) vector = raw;
  else {
    const seq = dims[dims.length - 2];
    const width = dims[dims.length - 1];
    vector = new Array(width).fill(0);
    let count = 0;
    for (let i = 0; i < Math.min(seq, MAX_TOKENS); i++)
      if (mask[i]) {
        for (let j = 0; j < width; j++) vector[j] += raw[i * width + j];
        count++;
      }
    vector = vector.map(x => x / Math.max(1, count));
  }
  const norm = Math.sqrt(vector.reduce((sum, x) => sum + x * x, 0)) || 1;
  return vector.map(x => x / norm);
}

export async function saveEmbeddingModel(
  modelUri: string,
  tokenizerUri: string,
): Promise<void> {
  const modelPath = `${RNFS.DocumentDirectoryPath}/sol-embedding-model.onnx`;
  const tokenizerPath = `${RNFS.DocumentDirectoryPath}/sol-tokenizer.json`;
  await Promise.all([
    RNFS.copyFile(modelUri, modelPath),
    RNFS.copyFile(tokenizerUri, tokenizerPath),
  ]);
  const raw = await RNFS.readFile(tokenizerPath, 'utf8');
  const parsed = JSON.parse(raw) as Tokenizer;
  if (!Object.keys(getVocab(parsed)).length)
    throw new Error(
      'tokenizer.json does not contain a supported WordPiece vocabulary.',
    );
  await Promise.all([
    AsyncStorage.setItem(MODEL_KEY, modelPath),
    AsyncStorage.setItem(TOKENIZER_KEY, raw),
  ]);
  session = null;
  tokenizer = null;
  await embedText('Sol semantic retrieval setup test');
}

const splitIntoChunks = (
  text: string,
  maxChars = 900,
  overlap = 120,
): string[] => {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const chunks: string[] = [];
  let start = 0;
  while (start < clean.length) {
    let end = Math.min(clean.length, start + maxChars);
    if (end < clean.length) {
      const boundary = clean.lastIndexOf(' ', end);
      if (boundary > start + maxChars * 0.65) end = boundary;
    }
    chunks.push(clean.slice(start, end).trim());
    if (end >= clean.length) break;
    start = Math.max(start + 1, end - overlap);
  }
  return chunks;
};

export async function saveVector(id: string, text: string): Promise<void> {
  const chunks = splitIntoChunks(text);
  const embedded: VectorRecord[] = [];
  for (let chunkIndex = 0; chunkIndex < chunks.length; chunkIndex++) {
    embedded.push({
      id,
      chunkIndex,
      text: chunks[chunkIndex],
      vector: await embedText(chunks[chunkIndex]),
      updatedAt: Date.now(),
    });
  }
  const raw = await AsyncStorage.getItem(VECTOR_KEY);
  const records: VectorRecord[] = raw ? JSON.parse(raw) : [];
  await AsyncStorage.setItem(
    VECTOR_KEY,
    JSON.stringify([...records.filter(item => item.id !== id), ...embedded]),
  );
}
export async function removeVector(id: string): Promise<void> {
  const raw = await AsyncStorage.getItem(VECTOR_KEY);
  const records: VectorRecord[] = raw ? JSON.parse(raw) : [];
  await AsyncStorage.setItem(
    VECTOR_KEY,
    JSON.stringify(records.filter(item => item.id !== id)),
  );
}
export async function searchVectors(
  query: string,
  limit = 5,
): Promise<Array<{id: string; text: string; similarity: number}>> {
  const q = await embedText(query);
  const raw = await AsyncStorage.getItem(VECTOR_KEY);
  const records: VectorRecord[] = raw ? JSON.parse(raw) : [];
  const best = new Map<
    string,
    {id: string; text: string; similarity: number}
  >();
  for (const item of records) {
    const similarity = q.reduce(
      (sum, value, i) => sum + value * (item.vector[i] || 0),
      0,
    );
    const previous = best.get(item.id);
    if (!previous || similarity > previous.similarity)
      best.set(item.id, {id: item.id, text: item.text, similarity});
  }
  return [...best.values()]
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, limit);
}
export async function hasSemanticModel(): Promise<boolean> {
  return !!(await AsyncStorage.getItem(MODEL_KEY));
}
export async function clearVectors(): Promise<void> {
  await AsyncStorage.removeItem(VECTOR_KEY);
}
export async function getEmbeddingModelPath(): Promise<string | null> {
  return AsyncStorage.getItem(MODEL_KEY);
}

export async function reindexVectors(
  items: Array<{id: string; text: string}>,
): Promise<void> {
  await clearVectors();
  for (const item of items) await saveVector(item.id, item.text);
}
