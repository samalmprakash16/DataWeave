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

async function seedDemoDatasets(userId) {
  const existing = await getAllForUser(userId);
  if (existing.length) return existing;
  const dates = ["2025-01-08","2025-02-12","2025-03-10","2025-04-15","2025-05-14","2025-06-18","2025-07-11","2025-08-16","2025-09-12","2025-10-18","2025-11-15","2025-12-12"];
  const regions = ["West","East","North","South"];
  const channels = ["Organic","Direct","Referral","Partner"];
  const rows = dates.map((date, index) => ({
    Date: date,
    Region: regions[index % regions.length],
    Channel: channels[index % channels.length],
    Revenue: 38000 + index * 4200 + (index % 3) * 5200,
    Orders: 170 + index * 19,
    Customers: 310 + index * 27,
    Satisfaction: 78 + (index % 5) * 3
  }));
  const dataset = {
    id: `demo_${userId}`,
    userId,
    name: "Regional Sales Intelligence",
    category: "Structured",
    originalName: "regional_sales_demo.csv",
    type: "text/csv",
    size: JSON.stringify(rows).length,
    createdAt: new Date().toISOString(),
    rows,
    columns: Object.keys(rows[0])
  };
  await saveDataset(dataset);
  return [dataset];
}

window.DataWeave = window.DataWeave || {};
window.DataWeave.storage = { getAllForUser, saveDataset, updateDataset, deleteDataset, deleteForUsers, seedDemoDatasets };
