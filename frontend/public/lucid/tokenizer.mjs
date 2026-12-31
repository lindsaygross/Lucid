// BERT uncased WordPiece tokenizer, matching the Hugging Face `BertTokenizer`
// the model was fine-tuned with (clean text, split CJK, strip accents,
// lowercase, split on punctuation, greedy longest-match WordPiece).
// Verified id-for-id against the Python tokenizer by `npm run test:parity`.

const MAX_WORD_CHARS = 100;

function isWhitespace(ch) {
  return ch === " " || ch === "\t" || ch === "\n" || ch === "\r" || /\p{Zs}/u.test(ch);
}

function isControl(ch) {
  if (ch === "\t" || ch === "\n" || ch === "\r") return false;
  return /\p{C}/u.test(ch);
}

function isPunctuation(ch) {
  const cp = ch.codePointAt(0);
  if ((cp >= 33 && cp <= 47) || (cp >= 58 && cp <= 64) || (cp >= 91 && cp <= 96) || (cp >= 123 && cp <= 126)) {
    return true;
  }
  return /\p{P}/u.test(ch);
}

function isCjk(cp) {
  return (
    (cp >= 0x4e00 && cp <= 0x9fff) ||
    (cp >= 0x3400 && cp <= 0x4dbf) ||
    (cp >= 0x20000 && cp <= 0x2a6df) ||
    (cp >= 0x2a700 && cp <= 0x2b73f) ||
    (cp >= 0x2b740 && cp <= 0x2b81f) ||
    (cp >= 0x2b820 && cp <= 0x2ceaf) ||
    (cp >= 0xf900 && cp <= 0xfaff) ||
    (cp >= 0x2f800 && cp <= 0x2fa1f)
  );
}

/**
 * Split raw text into "basic" tokens (words and single punctuation marks),
 * each carrying the [start, end) character span it came from in `text`.
 */
export function basicTokenize(text) {
  const out = [];
  let cur = "";
  let curStart = -1;
  let curEnd = -1;
  const flush = () => {
    if (cur) out.push({ text: cur, start: curStart, end: curEnd });
    cur = "";
    curStart = -1;
  };
  let i = 0;
  for (const ch of text) {
    const start = i;
    i += ch.length;
    const cp = ch.codePointAt(0);
    if (cp === 0 || cp === 0xfffd || isControl(ch)) continue;
    if (isWhitespace(ch)) {
      flush();
      continue;
    }
    if (isCjk(cp)) {
      flush();
      out.push({ text: ch, start, end: i });
      continue;
    }
    // Strip accents, then lowercase (same order as the reference normalizer).
    const norm = ch.normalize("NFD").replace(/\p{Mn}/gu, "").toLowerCase();
    for (const c of norm) {
      if (isPunctuation(c)) {
        flush();
        out.push({ text: c, start, end: i });
      } else if (isWhitespace(c)) {
        flush();
      } else {
        if (!cur) curStart = start;
        cur += c;
        curEnd = i;
      }
    }
  }
  flush();
  return out;
}

export class WordPieceTokenizer {
  /** @param {string} vocabText contents of vocab.txt, one token per line */
  constructor(vocabText) {
    this.vocab = new Map();
    const lines = vocabText.split("\n");
    for (let i = 0; i < lines.length; i++) {
      const tok = lines[i].replace(/\r$/, "");
      if (tok) this.vocab.set(tok, i);
    }
    this.clsId = this.vocab.get("[CLS]");
    this.sepId = this.vocab.get("[SEP]");
    this.padId = this.vocab.get("[PAD]");
    this.unkId = this.vocab.get("[UNK]");
  }

  wordPiece(word) {
    const chars = Array.from(word);
    if (chars.length > MAX_WORD_CHARS) return [this.unkId];
    const ids = [];
    let start = 0;
    while (start < chars.length) {
      let end = chars.length;
      let found = -1;
      while (start < end) {
        const sub = (start > 0 ? "##" : "") + chars.slice(start, end).join("");
        const id = this.vocab.get(sub);
        if (id !== undefined) {
          found = id;
          break;
        }
        end -= 1;
      }
      if (found === -1) return [this.unkId];
      ids.push(found);
      start = end;
    }
    return ids;
  }

  /**
   * Encode text to model inputs, truncated to `maxLength` (incl. [CLS]/[SEP]).
   * `words` maps each surviving basic token to its position range in `ids`
   * and its character span in the original text.
   */
  encode(text, maxLength = 256) {
    const budget = maxLength - 2;
    const ids = [this.clsId];
    const words = [];
    for (const basic of basicTokenize(text)) {
      const pieces = this.wordPiece(basic.text);
      const room = budget - (ids.length - 1);
      if (room <= 0) break;
      const kept = pieces.slice(0, room);
      words.push({
        text: text.slice(basic.start, basic.end),
        start: basic.start,
        end: basic.end,
        tokenStart: ids.length,
        tokenEnd: ids.length + kept.length,
      });
      for (const id of kept) ids.push(id);
      if (kept.length < pieces.length) break;
    }
    ids.push(this.sepId);
    return { ids, words };
  }
}
