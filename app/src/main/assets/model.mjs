import { practiceByWord } from './practice.mjs';

const DAY_MS = 86400000;
const MAX_PACK_BYTES = 32 * 1024 * 1024;
const MISSED_INTERVAL_DAYS = 2;
const ratingNames = new Set(['again', 'hard', 'good', 'easy']);

export function localDay(time = new Date()) {
  return Math.floor(Date.UTC(time.getFullYear(), time.getMonth(), time.getDate()) / DAY_MS);
}

export function dateForDay(day) {
  return new Date(day * DAY_MS);
}

export function monthForDay(day) {
  const date = dateForDay(day);
  return date.getUTCFullYear() * 12 + date.getUTCMonth();
}

export function calendarMonth(month) {
  const year = Math.floor(month / 12);
  const monthIndex = month - year * 12;
  const firstDay = Date.UTC(year, monthIndex, 1) / DAY_MS;
  const endDay = Date.UTC(year, monthIndex + 1, 1) / DAY_MS;
  const leading = (dateForDay(firstDay).getUTCDay() + 6) % 7;
  return { firstDay, leading, days: Array.from({ length: endDay - firstDay }, (_, index) => firstDay + index) };
}

export function studiedWordsByDay(progress) {
  const firstByWord = new Map();
  for (const record of progress.values()) {
    if (!record.reviews) continue;
    const day = Number.isInteger(record.firstDay) ? record.firstDay : undefined;
    const first = firstByWord.get(record.wordId);
    if (first === undefined || (day !== undefined && day < first)) firstByWord.set(record.wordId, day);
  }
  const byDay = new Map();
  for (const day of firstByWord.values()) {
    if (day !== undefined) byDay.set(day, (byDay.get(day) ?? 0) + 1);
  }
  return { total: firstByWord.size, byDay };
}

export function cardKey(wordId, senseId) {
  return JSON.stringify([wordId, senseId]);
}

function object(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function hasText(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function validImportance(value) {
  return value === 1 || value === 2 || value === 3;
}

function check(condition, message) {
  if (!condition) throw new Error(message);
}

export function readPack(raw, size) {
  check(size <= MAX_PACK_BYTES, '词包超过 32 MB，请分成两个文件后再导入。');
  let pack;
  try {
    pack = JSON.parse(raw.replace(/^\uFEFF/, ''));
  } catch {
    throw new Error('这个文件不是有效的 JSON 词包。');
  }
  check(object(pack) && pack.schemaVersion === 1, '词包需要使用 v1 格式。');
  check(hasText(pack.packId) && hasText(pack.name), '词包需要填写固定 ID 和名称。');
  check(Number.isSafeInteger(pack.revision) && pack.revision > 0, '词包版本号必须是正整数。');
  check(pack.language === 'en' && pack.translationLanguage === 'zh-CN', '首版支持英汉词包。');
  check(Array.isArray(pack.words) && pack.words.length > 0, '词包里没有单词。');

  const wordIds = new Set();
  for (const [index, word] of pack.words.entries()) {
    const at = `第 ${index + 1} 个词`;
    check(object(word) && hasText(word.id) && hasText(word.word), `${at}缺少 ID 或英文拼写。`);
    check(word.id.trim() === word.id && !wordIds.has(word.id), `${at}的词 ID 重复或前后有空格。`);
    wordIds.add(word.id);
    check(word.unit == null || hasText(word.unit), `${word.word} 的单元格式不正确。`);
    check(word.importance == null || validImportance(word.importance),
      `${word.word} 的重要程度必须是 1、2 或 3，没有标记时可省略。`);
    check(Array.isArray(word.senses) && word.senses.length > 0, `${word.word} 缺少义项。`);
    const senseIds = new Set();
    for (const sense of word.senses) {
      check(object(sense) && hasText(sense.id) && hasText(sense.meaning), `${word.word} 的义项缺少 ID 或释义。`);
      check(sense.id.trim() === sense.id && !senseIds.has(sense.id), `${word.word} 的义项 ID 重复或前后有空格。`);
      senseIds.add(sense.id);
      check(sense.partOfSpeech == null || hasText(sense.partOfSpeech), `${word.word} 的词性格式不正确。`);
      check(sense.phrase == null || hasText(sense.phrase), `${word.word} 的搭配格式不正确。`);
      check(sense.phonetics == null || (object(sense.phonetics) && Object.values(sense.phonetics).every(hasText)),
        `${word.word} 的音标格式不正确。`);
      check(sense.examples == null || (Array.isArray(sense.examples) &&
        sense.examples.every(example => object(example) && hasText(example.text) && hasText(example.translation) &&
          (example.distractors == null || (Array.isArray(example.distractors) && example.distractors.every(hasText))))),
      `${word.word} 的双语例句格式不正确。`);
    }
  }
  return pack;
}

export function indexPacks(packs, annotations = new Map()) {
  const all = new Map();
  const byPack = new Map();
  for (const pack of packs) {
    const cards = [];
    for (const word of pack.words) {
      const practice = practiceByWord.get(word.id);
      const match = annotations.get(word.id);
      const annotation = match?.word.trim().toLowerCase() === word.word.trim().toLowerCase() ? match : undefined;
      const importance = validImportance(word.importance) ? word.importance : annotation?.importance;
      const senses = word.senses.map(sense => practice?.senseId === sense.id && !sense.examples?.length
        ? { ...sense, examples: [practice.example] } : sense);
      const examples = senses.flatMap(sense => sense.examples ?? []);
      const wordExamples = examples.length ? examples : annotation?.examples ?? [];
      for (const sense of senses) {
        const key = cardKey(word.id, sense.id);
        const card = {
          key, wordId: word.id, word: word.word, unit: word.unit, sense, packId: pack.packId, importance, wordExamples
        };
        cards.push(card);
        const previous = all.get(key);
        if (!previous || (!previous.sense.examples?.length && sense.examples?.length)) all.set(key, card);
      }
    }
    byPack.set(pack.packId, cards);
  }
  const byWord = new Map();
  for (const card of all.values()) {
    if (!byWord.has(card.wordId)) byWord.set(card.wordId, []);
    byWord.get(card.wordId).push(card);
  }
  return { all, byPack, byWord };
}

export function normalizeSelection(previous) {
  const order = previous?.order === 'sequence' ? 'sequence' : 'random';
  const packs = previous?.packs ?? (previous?.packId ? [{ packId: previous.packId, unit: previous.unit || '' }] : []);
  return { order, packs };
}

export function selectedCards(index, selection) {
  const selected = new Map();
  for (const { packId, unit } of selection.packs) {
    for (const card of index.byPack.get(packId) ?? []) {
      if (unit && card.unit !== unit) continue;
      const existing = selected.get(card.key);
      if (!existing || (!existing.sense.examples?.length && card.sense.examples?.length)) selected.set(card.key, card);
    }
  }
  return [...selected.values()];
}

export function schedule(previous, rating, day, key) {
  check(ratingNames.has(rating), '未知的学习反馈。');
  const lastInterval = previous?.interval ?? 0;
  const repeatedToday = previous?.lastDay === day;
  let interval;
  if (rating === 'again') {
    interval = MISSED_INTERVAL_DAYS;
  } else if (rating === 'hard') {
    interval = Math.max(MISSED_INTERVAL_DAYS, Math.min(3, Math.floor(lastInterval / 2)));
  } else if (repeatedToday) {
    interval = lastInterval;
  } else {
    const easy = rating === 'easy';
    interval = lastInterval ? Math.max(easy ? 7 : 3, Math.round(lastInterval * (easy ? 2.7 : 2.1))) : (easy ? 10 : 3);
    if (interval >= 5) {
      const hash = Array.from(key).reduce((value, char) => (Math.imul(value, 31) + char.codePointAt(0)) | 0, day);
      const spread = Math.max(1, Math.round(interval * 0.08));
      interval += ((hash >>> 0) % (2 * spread + 1)) - spread;
    }
  }
  interval = Math.min(interval, 3650);
  return {
    rating, interval, due: day + interval, lastDay: day,
    firstDay: previous?.firstDay ?? day,
    reviews: (previous?.reviews ?? 0) + 1,
    misses: (previous?.misses ?? 0) + Number(rating === 'again')
  };
}

function dueDay(record) {
  // Honor the new minimum for misses saved by versions with a one-day interval.
  if (record?.rating === 'again' && Number.isInteger(record.lastDay)) {
    return Math.max(record.due ?? 0, record.lastDay + MISSED_INTERVAL_DAYS);
  }
  return record?.due;
}

function waitingWords(progress, day) {
  const words = new Set();
  for (const record of progress.values()) {
    if (record.rating === 'again' && dueDay(record) > day) words.add(record.wordId);
  }
  return words;
}

export function dueCards(all, progress, day, turn, waiting = waitingWords(progress, day)) {
  return [...progress.values()]
    .filter(item => dueDay(item) <= day && all.has(item.key) && !waiting.has(item.wordId))
    .sort((a, b) => dueDay(a) - dueDay(b) || orderFor(a.key, day, turn) - orderFor(b.key, day, turn))
    .map(item => all.get(item.key));
}

function orderFor(text, day, turn) {
  let value = (day ^ (turn * 16777619)) | 0;
  for (const char of text) value = Math.imul(value ^ char.codePointAt(0), 16777619);
  return value >>> 0;
}

export function pickCard({ mode, index, selection, progress, session, day, skipped }) {
  const waiting = waitingWords(progress, day);
  if (mode === 'review') return dueCards(index.all, progress, day, session.turn, waiting)[0];
  const active = selectedCards(index, selection).filter(card => !waiting.has(card.wordId));
  if (mode === 'cloze') {
    const eligible = active.filter(card => (dueDay(progress.get(card.key)) ?? day) <= day && makeCloze(card, session.turn));
    return eligible.sort((a, b) => (dueDay(progress.get(a.key)) ?? day) - (dueDay(progress.get(b.key)) ?? day) ||
      (progress.get(a.key)?.reviews ?? 0) - (progress.get(b.key)?.reviews ?? 0) ||
      orderFor(a.key, day, session.turn) - orderFor(b.key, day, session.turn))[0];
  }
  const candidates = active.filter(card => !progress.get(card.key)?.reviews && !skipped.has(card.key));
  // The saved turn keeps the next draw stable when someone leaves and resumes the same day.
  const position = selection.order === 'sequence' || !candidates.length ? 0
    : orderFor('northlex:new', day, session.turn + skipped.size) % candidates.length;
  const fresh = candidates[position];
  if (mode === 'quick') return fresh;
  const [nextDue] = dueCards(index.all, progress, day, session.turn, waiting);
  if (nextDue && (!fresh || session.turn % 2 === 0)) return nextDue;
  return fresh;
}

export function normalizeAnswer(text) {
  return text.trim().toLowerCase().replace(/[‘’]/g, "'").replace(/\s+/g, ' ');
}

export function makeCloze(card, turn) {
  const examples = card.sense.examples ?? [];
  const targets = [...new Set([card.sense.phrase, card.word].filter(Boolean))];
  const items = [];
  for (const example of examples) {
    for (const target of targets) {
      const escaped = target.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const match = new RegExp(`(^|[^A-Za-z])(${escaped})(?![A-Za-z])`, 'i').exec(example.text);
      if (!match) continue;
      const start = match.index + match[1].length;
      items.push({ example, answer: match[2], before: example.text.slice(0, start),
        after: example.text.slice(start + match[2].length) });
      break;
    }
  }
  return items.length ? items[turn % items.length] : undefined;
}

const fallbackPhrases = ['look into', 'turn down', 'hold back', 'look after', 'set aside', 'call off'];
const fallbackWords = ['narrow', 'remove', 'collect', 'ordinary', 'notice', 'divide', 'report'];

export function clozeOptions(card, cloze, cards, random = Math.random) {
  const correct = normalizeAnswer(cloze.answer);
  const blankWords = correct.split(' ').length;
  const visibleWords = new Set(normalizeAnswer(cloze.before + ' ' + cloze.after).split(/[^a-z'-]+/));
  const byPriority = [[], [], [], [], []];
  const seen = new Set([correct]);
  const add = (text, priority) => {
    if (!text) return;
    const key = normalizeAnswer(text);
    if (!key || seen.has(key) || visibleWords.has(key)) return;
    seen.add(key);
    byPriority[priority].push(text);
  };
  for (const text of cloze.example.distractors ?? []) add(text, 0);
  if (byPriority[0].length < 3) {
    for (const candidate of cards) {
      if (candidate.wordId === card.wordId) continue;
      const text = blankWords > 1 ? candidate.sense.phrase ?? candidate.word : candidate.word;
      const sameLength = normalizeAnswer(text).split(' ').length === blankWords;
      const samePart = candidate.sense.partOfSpeech === card.sense.partOfSpeech;
      add(text, sameLength ? (samePart ? 1 : 2) : 4);
    }
    for (const text of (blankWords > 1 ? fallbackPhrases : fallbackWords)) add(text, 3);
  }
  const options = [cloze.answer];
  for (const pool of byPriority) {
    while (pool.length && options.length < 4) {
      const index = Math.floor(random() * pool.length);
      options.push(pool[index]);
      pool[index] = pool[pool.length - 1];
      pool.pop();
    }
    if (options.length === 4) break;
  }
  for (let index = options.length - 1; index > 0; index--) {
    const swap = Math.floor(random() * (index + 1));
    [options[index], options[swap]] = [options[swap], options[index]];
  }
  return options;
}
