/**
 * Local, deterministic text embeddings (feature hashing of words and bigrams into 256 dims).
 * Free, no API key, works offline and in tests; good enough for retrieval over course notes and tips.
 * Stored in Postgres as pgvector vector(256) and searched with cosine distance (<=>).
 */
export const EMBEDDING_DIM = 256;

const STOP = new Set(
  "a an the and or but if of to in on for with at by from is are was were be been it this that these those as i you we they he she my our your their me us do does did not no so can could should would will just about into than then there here what which who how when why".split(
    " ",
  ),
);

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 1 && !STOP.has(t))
    .map((t) => (t.length > 4 && t.endsWith("s") ? t.slice(0, -1) : t));
}

function fnv1a(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function embed(text: string): number[] {
  const v = new Array<number>(EMBEDDING_DIM).fill(0);
  const tokens = tokenize(text);
  const features = [...tokens, ...tokens.slice(1).map((t, i) => `${tokens[i]}_${t}`)];
  for (const f of features) {
    const h = fnv1a(f);
    v[h % EMBEDDING_DIM]! += (h & 0x80000000 ? -1 : 1) * (f.includes("_") ? 0.5 : 1);
  }
  const norm = Math.sqrt(v.reduce((s, x) => s + x * x, 0)) || 1;
  return v.map((x) => Math.round((x / norm) * 1e6) / 1e6);
}

export function cosine(a: number[], b: number[]): number {
  let dot = 0;
  for (let i = 0; i < a.length; i++) dot += a[i]! * (b[i] ?? 0);
  return dot;
}

export function toVectorLiteral(v: number[]): string {
  return `[${v.join(",")}]`;
}
