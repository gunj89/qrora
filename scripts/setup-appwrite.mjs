// One-time setup: creates the "qrora" database with the "links" and "clicks" tables.
// Run:  npm run setup:appwrite   (needs a TEMPORARY API key in .env.local, see README)
import { Client, TablesDB, Permission, Role } from 'node-appwrite';

const { APPWRITE_ENDPOINT, APPWRITE_PROJECT_ID, APPWRITE_SETUP_KEY } = process.env;
if (!APPWRITE_ENDPOINT || !APPWRITE_PROJECT_ID || !APPWRITE_SETUP_KEY) {
  console.error('Missing APPWRITE_ENDPOINT, APPWRITE_PROJECT_ID or APPWRITE_SETUP_KEY in .env.local');
  process.exit(1);
}
const client = new Client().setEndpoint(APPWRITE_ENDPOINT).setProject(APPWRITE_PROJECT_ID).setKey(APPWRITE_SETUP_KEY);
const tables = new TablesDB(client);
const databaseId = 'qrora';

const sleep = ms => new Promise(r => setTimeout(r, ms));
async function once(label, fn) {
  try { await fn(); console.log('  created', label); }
  catch (e) {
    if (e.code === 409) console.log('  exists ', label);
    else { console.error('  FAILED ', label, '-', e.message); process.exit(1); }
  }
}
const str = (tableId, key, size, required = false) =>
  once(`${tableId}.${key}`, () => tables.createStringColumn({ databaseId, tableId, key, size, required }));

async function waitForColumns(tableId) {
  for (let i = 0; i < 40; i++) {
    const { columns } = await tables.listColumns({ databaseId, tableId });
    if (columns.every(c => c.status === 'available')) return;
    await sleep(1500);
  }
  throw new Error(`Columns of ${tableId} did not become available in time`);
}

console.log('Database');
await once('database qrora', () => tables.create({ databaseId, name: 'Qrora' }));

console.log('Table: links');
await once('table links', () => tables.createTable({
  databaseId, tableId: 'links', name: 'Links',
  permissions: [Permission.create(Role.users())],
  rowSecurity: true, // each row is readable/editable only by its owner
}));
await str('links', 'code', 16, true);
await str('links', 'url', 2048, true);
await str('links', 'title', 120);
await str('links', 'userId', 36, true);
await str('links', 'design', 400);
await once('links.active', () => tables.createBooleanColumn({ databaseId, tableId: 'links', key: 'active', required: false, xdefault: true }));
await waitForColumns('links');
await once('links index code_unique', () => tables.createIndex({ databaseId, tableId: 'links', key: 'code_unique', type: 'unique', columns: ['code'] }));
await once('links index user_idx', () => tables.createIndex({ databaseId, tableId: 'links', key: 'user_idx', type: 'key', columns: ['userId'] }));

console.log('Table: clicks');
await once('table clicks', () => tables.createTable({
  databaseId, tableId: 'clicks', name: 'Clicks',
  permissions: [], // only the server key can write; each row grants read to its owner
  rowSecurity: true,
}));
await str('clicks', 'linkId', 36, true);
await str('clicks', 'userId', 36, true);
await str('clicks', 'source', 8);
await str('clicks', 'country', 8);
await str('clicks', 'device', 16);
await str('clicks', 'os', 24);
await str('clicks', 'browser', 24);
await str('clicks', 'referrer', 128);
await str('clicks', 'visitor', 24);
await waitForColumns('clicks');
await once('clicks index link_idx', () => tables.createIndex({ databaseId, tableId: 'clicks', key: 'link_idx', type: 'key', columns: ['linkId'] }));

console.log('\nDone. You can delete the setup key now.');
