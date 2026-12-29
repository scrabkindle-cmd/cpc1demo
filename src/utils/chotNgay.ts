import type { CauHinhHeThong, HoSoGoc, NguoiDung, PhieuMuonTra, SoTrong, SoVanBan, ThongBao, VanBan } from '../types';
import { nguoiDangGiu, soNgayConLai } from './hoSo';
import { formatDateVN } from './vietnamese';

export const homNayThuc = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

export const isSunday = (iso: string): boolean => {
  if (!iso) return false;
  const d = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.getUTCDay() === 0;
};

export const addDaysISO = (iso: string, delta: number): string => {
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
};

/** Liệt kê tất cả các ngày nằm giữa `fromExclusive` và `toExclusive` trong cùng năm `nam`. */
export const listSkippedDays = (fromExclusive: string, toExclusive: string, nam: number): string[] => {
  if (!fromExclusive || !toExclusive || fromExclusive >= toExclusive) return [];
  const days: string[] = [];
  let cur = addDaysISO(fromExclusive, 1);
  let guard = 0;
  while (cur < toExclusive && guard < 400) {
    if (Number(cur.slice(0, 4)) === nam) {
      days.push(cur);
    }
    cur = addDaysISO(cur, 1);
    guard++;
  }
  return days;
};

/** Số lượng số giữ sẵn cho một ngày không phát sinh văn bản: Chủ nhật giữ 1 số để vẫn có số lấy (không cách 3 số trống), ngày thường cách `defaultCount` số trống. */
export const blankCountForSkippedDay = (iso: string, defaultCount: number): number => {
  if (defaultCount <= 0) return 0;
  return isSunday(iso) ? 1 : defaultCount;
};

/** Liệt kê tất cả các ngày Chủ nhật trong đoạn [fromInclusive, toInclusive]. */
export const listSundaysInRange = (fromInclusive: string, toInclusive: string): string[] => {
  if (!fromInclusive || !toInclusive || fromInclusive > toInclusive) return [];
  const days: string[] = [];
  let cur = fromInclusive;
  let guard = 0;
  while (cur <= toInclusive && guard < 400) {
    if (isSunday(cur)) days.push(cur);
    cur = addDaysISO(cur, 1);
    guard++;
  }
  return days;
};

interface DuLieuTheoNgay {
  config: CauHinhHeThong;
  users: NguoiDung[];
  soVbs: SoVanBan[];
  soTrongs: SoTrong[];
  hoSoGocs: HoSoGoc[];
  phieuMuonTras: PhieuMuonTra[];
  notifications: ThongBao[];
}

const tenSoNam = (ten: string, nam: number) =>
  /\b20\d{2}\b/.test(ten) ? ten.replace(/\b20\d{2}\b/, String(nam)) : `${ten} ${nam}`;

/** Các sổ của năm `nam` còn thiếu so với năm trước, đều bắt đầu lại từ 01 từ 01/01 đến 31/12. */
export function soNamMoiConThieu(soVbs: SoVanBan[], nam: number): SoVanBan[] {
  return soVbs
    .filter((s) => s.nam === nam - 1 && s.trang_thai !== 'NGUNG_DUNG')
    .map((s): SoVanBan => ({
      ...s,
      id: `${s.id.replace(/_20\d{2}$/, '')}_${nam}`,
      ten: tenSoNam(s.ten, nam),
      nam,
      so_hien_tai: 0,
      ngay_bat_dau: `${nam}-01-01`,
      ngay_ket_thuc: `${nam}-12-31`,
      ngay_cap_gan_nhat: null,
      ngay_da_chot: null,
      trang_thai: 'DANG_DUNG',
    }))
    .filter((moi) => !soVbs.some((s) => s.nam === nam && (s.id === moi.id || s.ten === moi.ten)));
}

/**
 * Các việc tự chạy khi sang ngày mới. Gọi lại nhiều lần trong ngày không làm thay đổi thêm.
 *  1. Cách N số trống (mặc định 3) cho ngày cuối cùng có lấy số của từng sổ đi.
 *  2. Sang năm mới: mở sổ của năm mới, đánh số lại từ 01.
 *  3. Nhắc gần hạn / quá hạn trả hồ sơ gốc.
 */
export function chotTheoNgay<T extends DuLieuTheoNgay>(state: T): T {
  const homNay = state.config.ngay_he_thong;
  const nam = Number(homNay.slice(0, 4));
  let { soVbs, soTrongs, notifications } = state;

  const blanks: SoTrong[] = [];
  const daChot = soVbs.map((s) => {
    const ngay = s.ngay_cap_gan_nhat;
    if (s.huong !== 'DI' || s.trang_thai !== 'DANG_DUNG' || !ngay || ngay >= homNay) return s;
    const soTrongCount = s.so_luong_so_trong;
    const existingDates = new Set(
      soTrongs.filter((st) => st.so_vb_id === s.id).map((st) => st.ngay_giu)
    );
    let cursor = s.so_hien_tai;
    const startChot = s.ngay_da_chot && s.ngay_da_chot > ngay ? s.ngay_da_chot : ngay;

    // 1. Chốt ngày lấy số gần nhất nếu chưa chốt (trừ Chủ nhật)
    if (soTrongCount > 0 && !isSunday(ngay) && !existingDates.has(ngay) && (!s.ngay_da_chot || s.ngay_da_chot < ngay)) {
      for (let i = 1; i <= soTrongCount; i++) {
        cursor += 1;
        blanks.push({
          id: `st_${s.id}_${cursor}`,
          so_vb_id: s.id,
          so: cursor,
          ngay_giu: ngay,
          trang_thai: 'TRONG',
          van_ban_id: null,
          nguon: 'MAC_DINH',
        });
      }
      existingDates.add(ngay);
    }

    // 2. Các ngày trước hôm nay không lấy số: ngày thường tự cách N số trống, riêng Chủ nhật chỉ giữ 1 số để vẫn có số lấy
    const skipped = listSkippedDays(startChot, homNay, s.nam);
    for (const d of skipped) {
      const cnt = blankCountForSkippedDay(d, soTrongCount);
      if (cnt > 0 && !existingDates.has(d)) {
        for (let i = 1; i <= cnt; i++) {
          cursor += 1;
          blanks.push({
            id: `st_${s.id}_${cursor}`,
            so_vb_id: s.id,
            so: cursor,
            ngay_giu: d,
            trang_thai: 'TRONG',
            van_ban_id: null,
            nguon: 'MAC_DINH',
          });
        }
        existingDates.add(d);
      }
    }

    const yesterday = addDaysISO(homNay, -1);
    const nextChot = yesterday > startChot ? yesterday : startChot;
    if (cursor === s.so_hien_tai && nextChot === s.ngay_da_chot) return s;
    return { ...s, so_hien_tai: cursor, ngay_da_chot: nextChot };
  });
  if (daChot.some((s, i) => s !== soVbs[i])) soVbs = daChot;
  if (blanks.length > 0) soTrongs = [...soTrongs, ...blanks];

  const soMoi = soNamMoiConThieu(soVbs, nam);
  if (soMoi.length > 0) soVbs = [...soVbs, ...soMoi];

  const nhac: ThongBao[] = [];
  for (const p of state.phieuMuonTras) {
    if (p.trang_thai !== 'DANG_MUON') continue;
    const conLai = soNgayConLai(p, homNay);
    if (conLai > state.config.so_ngay_nhac_tra) continue;
    const giu = nguoiDangGiu(p);
    const id = `tb_${p.id}_${conLai < 0 ? 'quahan' : 'ganhan'}_${giu.id}`;
    if (notifications.some((n) => n.id === id)) continue;
    const hs = state.hoSoGocs.find((h) => h.id === p.ho_so_id);
    if (!hs) continue;
    nhac.push({
      id,
      nguoi_nhan_ids: [...new Set([giu.id, p.nguoi_muon_id, ...state.users.filter((u) => u.vai_tro === 'VAN_THU').map((u) => u.id)])],
      tieu_de: conLai < 0 ? `Quá hạn trả hồ sơ gốc ${hs.ma_ho_so}` : `Gần hạn trả hồ sơ gốc ${hs.ma_ho_so}`,
      noi_dung: `${giu.ten} (${giu.bo_phan}) đang giữ, hạn trả ${formatDateVN(p.han_tra)}.`,
      ho_so_id: hs.id,
      da_doc_boi: [],
      thoi_gian: `${homNay}T08:00:00+07:00`,
      loai: 'WARNING',
    });
  }
  if (nhac.length > 0) notifications = [...nhac, ...notifications];

  if (soVbs === state.soVbs && soTrongs === state.soTrongs && notifications === state.notifications) return state;
  return { ...state, soVbs, soTrongs, notifications };
}

/** Số gốc để chèn số phụ a, b, c: số lớn nhất của sổ có ngày không sau `ngay`. */
export function soGocChoNgay(vanBans: VanBan[], soTrongs: SoTrong[], soVbId: string, ngay: string): number | null {
  const nums = [
    ...vanBans.filter((v) => v.so_vb_id === soVbId && v.hau_to === '' && v.ngay_vb <= ngay).map((v) => v.so),
    ...soTrongs.filter((s) => s.so_vb_id === soVbId && s.ngay_giu <= ngay).map((s) => s.so),
  ];
  return nums.length > 0 ? Math.max(...nums) : null;
}
