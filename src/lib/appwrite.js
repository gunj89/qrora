import { Client, Account, TablesDB, ID, Query, Permission, Role } from 'appwrite';

const endpoint = import.meta.env.VITE_APPWRITE_ENDPOINT || 'https://cloud.appwrite.io/v1';
const project = import.meta.env.VITE_APPWRITE_PROJECT_ID || '';

export const client = new Client().setEndpoint(endpoint).setProject(project);
export const account = new Account(client);
export const tablesDB = new TablesDB(client);

// Fixed ids, created by scripts/setup-appwrite.mjs
export const DB = 'qrora';
export const LINKS = 'links';
export const CLICKS = 'clicks';

export { ID, Query, Permission, Role };

// Base used for short links, e.g. https://qrora.link  (falls back to this site)
export const shortBase = () => (import.meta.env.VITE_SHORT_BASE || location.origin).replace(/\/+$/, '');
export const configured = () => Boolean(project);
