const DB_NAME = "DataWeaveDB";
const STORE = "datasets";

function openDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) {
        request.result.createObjectStore(STORE, { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function getAllForUser(userId) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE, "readonly").objectStore(STORE).getAll();
    request.onsuccess = () => resolve(request.result.filter(item => item.userId === userId));
    request.onerror = () => reject(request.error);
  });
}

async function saveDataset(dataset) {
  const db = await openDB();
  if (!dataset.id) dataset.id = `dw_${Date.now()}_${Math.random().toString(36).slice(2)}`;
  if (!dataset.createdAt) dataset.createdAt = new Date().toISOString();
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE, "readwrite").objectStore(STORE).put(dataset);
    request.onsuccess = () => resolve(dataset);
    request.onerror = () => reject(request.error);
  });
}

async function updateDataset(id, changes) {
  const datasets = await getAllForUser(changes.userId);
  const dataset = datasets.find(item => item.id === id);
  if (!dataset) throw new Error("Dataset not found.");
  Object.assign(dataset, changes);
  return saveDataset(dataset);
}

async function deleteDataset(id) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE, "readwrite").objectStore(STORE).delete(id);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

async function deleteForUsers(userIds) {
  const selectedIds = new Set(userIds);
  if (!selectedIds.size) return;
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE, "readwrite");
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error || new Error("Could not remove account datasets."));
    transaction.onabort = () => reject(transaction.error || new Error("Account dataset removal was cancelled."));
    const request = transaction.objectStore(STORE).openCursor();
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      if (selectedIds.has(cursor.value.userId)) cursor.delete();
      cursor.continue();
    };
  });
}

window.DataWeave = window.DataWeave || {};
window.DataWeave.storage = { getAllForUser, saveDataset, updateDataset, deleteDataset, deleteForUsers };
