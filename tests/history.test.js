import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HISTORY_KEY,
  MAX_HISTORY_ITEMS,
  loadHistory,
  addEntry,
  removeEntry,
  restoreEntry,
  clearHistory,
} from '../history.js';

function createFakeStorage(initial = {}) {
  const store = new Map(Object.entries(initial));
  return {
    getItem(key) {
      return store.has(key) ? store.get(key) : null;
    },
    setItem(key, value) {
      store.set(key, String(value));
    },
  };
}

function makeEntry(overrides = {}) {
  return {
    id: 'id-1',
    createdAt: 1000,
    seq1: 'GATTACA',
    seq2: 'GATACA',
    algorithm: 'global',
    match: 1,
    mismatch: -1,
    gap: -2,
    score: 4,
    identity: '85.7',
    length: 7,
    ...overrides,
  };
}

test('history: add and load entries newest first', () => {
  const storage = createFakeStorage();
  assert.deepEqual(loadHistory(storage), []);

  addEntry(storage, makeEntry({ id: 'a', seq1: 'AAA', seq2: 'AAT', createdAt: 100 }));
  addEntry(storage, makeEntry({ id: 'b', seq1: 'CCC', seq2: 'CCG', createdAt: 200 }));

  const loaded = loadHistory(storage);
  assert.equal(loaded.length, 2);
  assert.equal(loaded[0].id, 'b');
  assert.equal(loaded[1].id, 'a');
});

test('history: dedupe moves matching analysis to the top and updates time', () => {
  const storage = createFakeStorage();
  addEntry(storage, makeEntry({ id: 'first', seq1: 'GAT', seq2: 'GCT', createdAt: 100 }));
  addEntry(storage, makeEntry({ id: 'second', seq1: 'AAA', seq2: 'ATA', createdAt: 200 }));
  addEntry(storage, makeEntry({ id: 'first-again', seq1: 'GAT', seq2: 'GCT', createdAt: 300 }));

  const loaded = loadHistory(storage);
  assert.equal(loaded.length, 2);
  assert.equal(loaded[0].seq1, 'GAT');
  assert.equal(loaded[0].createdAt, 300);
  assert.equal(loaded[1].id, 'second');
});

test('history: caps list at 20 items dropping oldest', () => {
  const storage = createFakeStorage();
  for (let i = 1; i <= 25; i++) {
    addEntry(storage, makeEntry({ id: `e-${i}`, seq1: `A${i}`, seq2: `T${i}`, createdAt: i }));
  }

  const loaded = loadHistory(storage);
  assert.equal(loaded.length, MAX_HISTORY_ITEMS);
  assert.equal(loaded[0].id, 'e-25');
  assert.equal(loaded[loaded.length - 1].id, 'e-6');
});

test('history: removeEntry and restoreEntry at old index', () => {
  const storage = createFakeStorage();
  addEntry(storage, makeEntry({ id: 'one', seq1: 'A', seq2: 'A', createdAt: 1 }));
  addEntry(storage, makeEntry({ id: 'two', seq1: 'C', seq2: 'C', createdAt: 2 }));
  addEntry(storage, makeEntry({ id: 'three', seq1: 'G', seq2: 'G', createdAt: 3 }));

  const removed = loadHistory(storage)[1]; // 'two'
  removeEntry(storage, 'two');
  assert.deepEqual(
    loadHistory(storage).map((x) => x.id),
    ['three', 'one']
  );

  restoreEntry(storage, removed, 1);
  assert.deepEqual(
    loadHistory(storage).map((x) => x.id),
    ['three', 'two', 'one']
  );
});

test('history: corrupted JSON or unknown version returns empty list', () => {
  const corrupt = createFakeStorage({ [HISTORY_KEY]: '{not valid json' });
  assert.deepEqual(loadHistory(corrupt), []);

  const wrongVersion = createFakeStorage({
    [HISTORY_KEY]: JSON.stringify({ version: 99, items: [makeEntry()] }),
  });
  assert.deepEqual(loadHistory(wrongVersion), []);
});

test('history: clearHistory empties list', () => {
  const storage = createFakeStorage();
  addEntry(storage, makeEntry({ id: 'x', seq1: 'AC', seq2: 'AT' }));
  clearHistory(storage);
  assert.deepEqual(loadHistory(storage), []);
});

test('history: falls back to in-memory list when storage throws', () => {
  const brokenStorage = {
    getItem() {
      throw new Error('blocked');
    },
    setItem() {
      throw new Error('quota full');
    },
  };

  addEntry(brokenStorage, makeEntry({ id: 'mem-1', seq1: 'ATG', seq2: 'ACG' }));
  const loaded = loadHistory(brokenStorage);
  assert.equal(loaded.length, 1);
  assert.equal(loaded[0].id, 'mem-1');
});
