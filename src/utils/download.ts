import type { TepDinhKem } from '../types';
import { loadFile } from './files';

/** Trả về false khi không có nội dung tệp (bản ghi mẫu, hoặc trình duyệt đã xóa dữ liệu). */
export async function downloadStored(f: Pick<TepDinhKem, 'id' | 'ten_file'>): Promise<boolean> {
  const blob = await loadFile(f.id).catch(() => undefined);
  if (!blob) return false;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = f.ten_file;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}
