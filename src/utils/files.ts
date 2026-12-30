/**
 * Lưu nội dung file scan trong IndexedDB.
 * localStorage chỉ chứa khoảng 5 MB nên không giữ được file scan; khi đầy, cả sổ số cũng không lưu được.
 */
const DB_NAME = 'cpc1hn_vanthu_files';
const STORE = 'files';

export const FILE_ACCEPT = 'image/*,.pdf,.jpg,.jpeg,.png,.webp,.heic,.heif,.docx,.xlsx';
const ALLOWED = ['pdf', 'jpg', 'jpeg', 'png', 'webp', 'gif', 'heic', 'heif', 'docx', 'xlsx'];
const MAX_BYTES = 50 * 1024 * 1024;

export function checkFile(file: File): string | null {
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  const isImageMime = file.type.startsWith('image/');
  if (!isImageMime && !ALLOWED.includes(ext)) {
    return `Tệp "${file.name}" không đúng định dạng (chỉ nhận ảnh, PDF, DOCX, XLSX).`;
  }
  if (file.size > MAX_BYTES) return `Tệp "${file.name}" vượt quá 50 MB.`;
  return null;
}

const MIME_TO_EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/heic': 'heic',
  'image/heif': 'heif',
};

export function normalizePastedFile(file: File, index = 0): File {
  const name = (file.name || '').trim();
  const isGeneric = !name || /^image\.[a-z0-9]+$/i.test(name) || !name.includes('.');
  if (!isGeneric) return file;

  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  const ext = MIME_TO_EXT[file.type.toLowerCase()] || (file.type.startsWith('image/') ? file.type.split('/')[1] : 'png') || 'png';
  const suffix = index > 0 ? `-${index + 1}` : '';
  return new File([file], `anh-dan-${stamp}${suffix}.${ext}`, {
    type: file.type || 'image/png',
    lastModified: Date.now(),
  });
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = work(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export const saveFile = (id: string, file: Blob) => run('readwrite', (s) => s.put(file, id));
export const loadFile = (id: string) => run<Blob | undefined>('readonly', (s) => s.get(id));
export const clearFiles = () => run('readwrite', (s) => s.clear());

/** PDF/A tự khai báo bằng thẻ pdfaid:part trong siêu dữ liệu XMP (không nén). */
export async function isPdfA(file: File): Promise<boolean> {
  if (!file.name.toLowerCase().endsWith('.pdf')) return false;
  const text = new TextDecoder('latin1').decode(await file.arrayBuffer());
  return text.includes('pdfaid:part');
}
