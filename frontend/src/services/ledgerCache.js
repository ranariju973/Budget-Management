// IndexedDB holds ledger snapshots per account. Only the app shell goes in Cache Storage.
let opening;
function openLedger() {
  opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('finkart-ledger', 1);
    request.onupgradeneeded = () => request.result
      .createObjectStore('resources', { keyPath: ['owner', 'key'] })
      .createIndex('owner', 'owner');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return opening;
}

async function withStore(mode, run) {
  const db = await openLedger();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('resources', mode);
    const request = run(transaction.objectStore('resources'));
    transaction.oncomplete = () => resolve(request?.result);
    transaction.onerror = transaction.onabort = () => reject(transaction.error);
  });
}

export async function readSnapshot(owner, key) {
  return (await withStore('readonly', store => store.get([owner, key])))?.data;
}

export function writeSnapshot(owner, key, data) {
  return withStore('readwrite', store => store.put({ owner, key, data }));
}

export function clearLedgerSnapshots(owner) {
  if (!owner) return Promise.resolve();
  return withStore('readwrite', store => {
    const cursor = store.index('owner').openKeyCursor(IDBKeyRange.only(owner));
    cursor.onsuccess = () => {
      if (!cursor.result) return;
      store.delete(cursor.result.primaryKey);
      cursor.result.continue();
    };
  });
}
