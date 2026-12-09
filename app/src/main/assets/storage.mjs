import { normalizeSelection, schedule } from './model.mjs';

const DATABASE = 'word-pocket';

export function openStorage() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 2);
    request.onupgradeneeded = event => {
      const db = request.result;
      if (event.oldVersion < 1) {
        db.createObjectStore('packs', { keyPath: 'packId' });
        db.createObjectStore('progress', { keyPath: 'key' });
        db.createObjectStore('days', { keyPath: 'day' });
        db.createObjectStore('meta');
      }
      if (event.oldVersion < 2) {
        db.createObjectStore('notes', { keyPath: 'wordId' });
        db.createObjectStore('guesses', { keyPath: 'key' });
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('请关闭另一窗口中的旧版 NorthLex 再试。'));
  });
}

function transaction(db, stores, mode, start) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(stores, mode);
    let result;
    let failure;
    tx.oncomplete = () => resolve(result);
    tx.onabort = () => reject(failure ?? tx.error ?? new Error('本地数据保存失败。'));
    const finish = value => { result = value; };
    const guard = callback => event => {
      try { callback(event); } catch (error) {
        failure = error;
        tx.abort();
      }
    };
    guard(start)({ tx, finish, guard });
  });
}

export function loadStorage(db) {
  return transaction(db, ['packs', 'progress', 'days', 'meta', 'notes', 'guesses'], 'readonly', ({ tx, finish }) => {
    const packs = tx.objectStore('packs').getAll();
    const progress = tx.objectStore('progress').getAll();
    const days = tx.objectStore('days').getAll();
    const notes = tx.objectStore('notes').getAll();
    const guesses = tx.objectStore('guesses').getAll();
    const meta = tx.objectStore('meta');
    const selection = meta.get('selection');
    const session = meta.get('session');
    session.onsuccess = () => finish({
      packs: packs.result,
      progress: new Map(progress.result.map(record => [record.key, record])),
      days: new Set(days.result.map(record => record.day)),
      notes: new Map(notes.result.map(record => [record.wordId, record])),
      guesses: new Map(guesses.result.map(record => [record.key, record])),
      selection: normalizeSelection(selection.result),
      session: { turn: session.result?.turn ?? 0 }
    });
  });
}

export function saveNote(db, wordId, text) {
  return transaction(db, ['notes'], 'readwrite', ({ tx, finish }) => {
    const store = tx.objectStore('notes');
    const note = text ? { wordId, text, updatedAt: Date.now() } : null;
    if (note) store.put(note);
    else store.delete(wordId);
    finish(note);
  });
}

export function addGuess(db, key, text) {
  return transaction(db, ['guesses'], 'readwrite', ({ tx, finish, guard }) => {
    const store = tx.objectStore('guesses');
    const previous = store.get(key);
    previous.onsuccess = guard(() => {
      const updatedAt = Date.now();
      const entries = [...(previous.result?.entries ?? []), { text, createdAt: updatedAt }];
      const record = { key, entries, updatedAt };
      store.put(record);
      finish(record);
    });
  });
}

export function saveSelection(db, selection) {
  return transaction(db, ['meta'], 'readwrite', ({ tx }) => {
    tx.objectStore('meta').put(selection, 'selection');
  });
}

export function installBundledPacks(db, packs, defaultIds) {
  return transaction(db, ['packs', 'meta'], 'readwrite', ({ tx, guard }) => {
    const store = tx.objectStore('packs');
    for (const pack of packs) {
      const request = store.get(pack.packId);
      request.onsuccess = guard(() => {
        if (!request.result) store.add(pack);
      });
    }
    const meta = tx.objectStore('meta');
    const selection = meta.get('selection');
    selection.onsuccess = guard(() => {
      if (selection.result === undefined) {
        meta.put({ order: 'random', packs: defaultIds.map(packId => ({ packId, unit: '' })) }, 'selection');
      }
    });
  });
}

export function importPack(db, pack) {
  return transaction(db, ['packs', 'meta'], 'readwrite', ({ tx, finish, guard }) => {
    const store = tx.objectStore('packs');
    const meta = tx.objectStore('meta');
    const request = store.get(pack.packId);
    const previous = meta.get('selection');
    previous.onsuccess = guard(() => {
      const existing = request.result;
      if (existing?.revision > pack.revision) throw new Error('已导入更新的版本，请选择更新的词包文件。');
      const selection = normalizeSelection(previous.result);
      const checked = selection.packs.find(item => item.packId === pack.packId);
      if (!checked) selection.packs.push({ packId: pack.packId, unit: '' });
      else if (checked.unit && existing?.revision !== pack.revision && !pack.words.some(word => word.unit === checked.unit)) {
        checked.unit = '';
      }
      meta.put(selection, 'selection');
      if (existing?.revision === pack.revision) {
        finish({ pack: existing, selection, status: 'existing' });
        return;
      }
      store.put(pack);
      finish({ pack, selection, status: existing ? 'updated' : 'imported' });
    });
  });
}

export function markFavorite(db, card) {
  return transaction(db, ['progress'], 'readwrite', ({ tx, finish, guard }) => {
    const store = tx.objectStore('progress');
    const request = store.get(card.key);
    request.onsuccess = guard(() => {
      const record = request.result ?? { key: card.key, wordId: card.wordId };
      record.favorite = !record.favorite;
      store.put(record);
      finish(record);
    });
  });
}

export function saveRating(db, card, rating, day) {
  return transaction(db, ['progress', 'days', 'meta'], 'readwrite', ({ tx, finish, guard }) => {
    const progress = tx.objectStore('progress');
    const meta = tx.objectStore('meta');
    const previous = progress.get(card.key);
    const previousSession = meta.get('session');
    previousSession.onsuccess = guard(() => {
      const record = { ...previous.result, key: card.key, wordId: card.wordId,
        ...schedule(previous.result, rating, day, card.key) };
      const session = { turn: (previousSession.result?.turn ?? 0) + 1 };
      progress.put(record);
      tx.objectStore('days').put({ day });
      meta.put(session, 'session');
      finish({ record, session });
    });
  });
}
