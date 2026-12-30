import type { HinhThucXacNhanMuon, HoSoGoc, PhieuMuonTra, SoLuongHoSo, TrangThaiHoSoGoc, ViTriLuuTru } from '../types';
import { diffDays } from './vietnamese';

export const TRANG_THAI_HO_SO: Record<TrangThaiHoSoGoc, { label: string; badge: string }> = {
  DANG_LUU_KHO: { label: 'Đang lưu kho', badge: 'badge-emerald' },
  DANG_CHO_MUON: { label: 'Đang cho mượn', badge: 'badge-blue' },
  QUA_HAN_TRA: { label: 'Quá hạn trả', badge: 'badge-rose' },
  DA_THANH_LY: { label: 'Đã thanh lý / bàn giao ra ngoài', badge: 'badge-slate' },
  BAO_MAT: { label: 'Báo mất / thất lạc', badge: 'badge-rose' },
};

export const TRANG_THAI_PHIEU: Record<PhieuMuonTra['trang_thai'], { label: string; badge: string }> = {
  CHO_BAN_GIAO: { label: 'Chờ Văn thư bàn giao', badge: 'badge-amber' },
  CHO_NHAN: { label: 'Chờ người mượn xác nhận nhận', badge: 'badge-amber' },
  DANG_MUON: { label: 'Đang mượn', badge: 'badge-blue' },
  DA_TRA: { label: 'Đã trả', badge: 'badge-emerald' },
  DA_HUY: { label: 'Đã hủy', badge: 'badge-slate' },
  BAO_MAT: { label: 'Báo mất khi đang mượn', badge: 'badge-rose' },
};

export type TrangThaiPhieuNhom = 'DANG_MUON' | 'TRA_MOT_PHAN' | 'HOAN_TAT' | 'QUA_HAN' | 'CHO_BAN_GIAO' | 'DA_HUY';

export const TRANG_THAI_PHIEU_NHOM: Record<TrangThaiPhieuNhom, { label: string; badge: string }> = {
  DANG_MUON: { label: 'Đang mượn', badge: 'badge-blue' },
  TRA_MOT_PHAN: { label: 'Trả một phần', badge: 'badge-amber' },
  HOAN_TAT: { label: 'Hoàn tất', badge: 'badge-emerald' },
  QUA_HAN: { label: 'Quá hạn', badge: 'badge-rose' },
  CHO_BAN_GIAO: { label: 'Chờ bàn giao', badge: 'badge-amber' },
  DA_HUY: { label: 'Đã hủy', badge: 'badge-slate' },
};

export const HINH_THUC_XAC_NHAN_LABELS: Record<HinhThucXacNhanMuon, string> = {
  KY_BAN_CUNG: 'Ký phiếu mượn bản cứng',
  TIN_NHAN_EMAIL: 'Xác nhận qua tin nhắn – email nội bộ',
  LANH_DAO_DUYET: 'Lãnh đạo đã duyệt',
};

export const MUC_DICH_MUON_MAU = [
  'Đối chiếu kiểm toán',
  'Làm hồ sơ pháp lý – đấu thầu',
  'Trình ký',
  'Khác',
] as const;

export interface PhieuMuonNhomItem {
  p: PhieuMuonTra;
  hs: HoSoGoc;
}

export interface PhieuMuonNhom {
  ma_phieu: string;
  items: PhieuMuonNhomItem[];
  nguoi_muon_id: string;
  nguoi_muon: string;
  bo_phan: string;
  nguoi_nhan_ho?: string;
  nguoi_giao_ten: string;
  nguoi_giao_bo_phan?: string;
  ngay_muon: string;
  han_tra_gan_nhat: string;
  han_tra_xa_nhat: string;
  muc_dich: string;
  hinh_thuc_xac_nhan?: HinhThucXacNhanMuon;
  co_ho_so_mat: boolean;
  so_luong: number;
  so_da_tra: number;
  so_qua_han: number;
  so_ngay_qua_han_max: number;
  trang_thai: TrangThaiPhieuNhom;
}

const PHIEU_MO: PhieuMuonTra['trang_thai'][] = ['CHO_BAN_GIAO', 'CHO_NHAN', 'DANG_MUON'];

/** Mỗi hồ sơ chỉ có tối đa một phiếu chưa kết thúc. */
export const phieuDangMo = (phieus: PhieuMuonTra[], hoSoId: string) =>
  phieus.find((p) => p.ho_so_id === hoSoId && PHIEU_MO.includes(p.trang_thai));

export function trangThaiHienTai(hs: HoSoGoc, phieu: PhieuMuonTra | undefined, homNay: string): TrangThaiHoSoGoc {
  if (hs.trang_thai === 'DANG_CHO_MUON' && phieu?.trang_thai === 'DANG_MUON' && phieu.han_tra < homNay) return 'QUA_HAN_TRA';
  return hs.trang_thai;
}

/** Người đang thực giữ hồ sơ: người nhận chuyển tiếp gần nhất ĐÃ xác nhận, nếu không là người mượn. */
export function nguoiDangGiu(p: PhieuMuonTra): { id: string; ten: string; bo_phan: string; tu_ngay: string | null } {
  const last = p.chuoi_chuyen_giao.filter((c) => c.trang_thai === 'DA_NHAN').at(-1);
  return last
    ? { id: last.sang_nguoi_id, ten: last.sang_nguoi, bo_phan: last.sang_bo_phan, tu_ngay: last.ngay_chuyen }
    : { id: p.nguoi_muon_id, ten: p.nguoi_muon, bo_phan: p.bo_phan, tu_ngay: p.ngay_lay };
}

export const chuyenTiepChoNhan = (p: PhieuMuonTra) => p.chuoi_chuyen_giao.find((c) => c.trang_thai === 'CHO_NHAN');

/** Số ngày còn lại đến hạn trả; âm là đã quá hạn. */
export const soNgayConLai = (p: PhieuMuonTra, homNay: string) => diffDays(p.han_tra, homNay);

export const hanTraText = (conLai: number) =>
  conLai < 0 ? `Quá hạn ${-conLai} ngày` : conLai === 0 ? 'Đến hạn hôm nay' : `Còn ${conLai} ngày`;

export const viTriText = (v: ViTriLuuTru) =>
  [v.co_so, v.phong_khu_vuc, v.tu_so, v.ngan_ke, v.ma_hop].filter(Boolean).join(' › ');

export const soLuongText = (s: SoLuongHoSo | null) =>
  s ? `${s.ban_chinh} bản chính, ${s.phu_luc} phụ lục, ${s.so_trang} trang` : '—';

export const khopSoLuong = (a: SoLuongHoSo, b: SoLuongHoSo) =>
  a.ban_chinh === b.ban_chinh && a.phu_luc === b.phu_luc && a.so_trang === b.so_trang;

/** Sinh mã phiếu mượn tự động theo năm (VD: PM-2026-003). */
export function sinhMaPhieuMuon(phieus: PhieuMuonTra[], ngayMuon: string): string {
  const nam = (ngayMuon || '').slice(0, 4) || String(new Date().getFullYear());
  const prefix = `PM-${nam}-`;
  const maxSeq = phieus.reduce((max, p) => {
    const ma = p.ma_phieu || '';
    if (!ma.startsWith(prefix)) return max;
    const n = Number(ma.slice(prefix.length));
    return Number.isFinite(n) ? Math.max(max, n) : max;
  }, 0);
  return `${prefix}${String(maxSeq + 1).padStart(3, '0')}`;
}

/** Danh sách hồ sơ đang quá hạn mà nhân sự đang giữ hoặc đứng tên mượn. */
export function hoSoQuaHanCuaNguoi(
  phieus: PhieuMuonTra[],
  hoSos: HoSoGoc[],
  userId: string,
  homNay: string
): { phieu: PhieuMuonTra; hoSo: HoSoGoc; soNgayQuaHan: number; dangGiu: boolean }[] {
  if (!userId) return [];
  const res: { phieu: PhieuMuonTra; hoSo: HoSoGoc; soNgayQuaHan: number; dangGiu: boolean }[] = [];
  for (const p of phieus) {
    if (p.trang_thai !== 'DANG_MUON' || p.han_tra >= homNay) continue;
    const giu = nguoiDangGiu(p);
    if (giu.id !== userId && p.nguoi_muon_id !== userId) continue;
    const hoSo = hoSos.find((h) => h.id === p.ho_so_id);
    if (!hoSo) continue;
    res.push({
      phieu: p,
      hoSo,
      soNgayQuaHan: Math.max(1, -soNgayConLai(p, homNay)),
      dangGiu: giu.id === userId,
    });
  }
  return res.sort((a, b) => b.soNgayQuaHan - a.soNgayQuaHan);
}

/** Gom các bản ghi PhieuMuonTra cùng mã phiếu thành danh sách Phiếu mượn (1 Phiếu - Nhiều Tài liệu). */
export function nhomPhieuMuon(
  items: PhieuMuonNhomItem[],
  homNay: string
): PhieuMuonNhom[] {
  const map = new Map<string, PhieuMuonNhomItem[]>();
  items.forEach((item, idx) => {
    const key = item.p.ma_phieu || `PM-${(item.p.ngay_lay || item.p.ngay_yeu_cau || '2026').slice(0, 4)}-${String(idx + 1).padStart(3, '0')}`;
    const arr = map.get(key);
    if (arr) arr.push(item);
    else map.set(key, [item]);
  });

  const groups: PhieuMuonNhom[] = [];
  map.forEach((list, ma_phieu) => {
    const first = list[0].p;
    const so_luong = list.length;
    const so_da_tra = list.filter(({ p }) => p.trang_thai === 'DA_TRA').length;
    const dangMuon = list.filter(({ p }) => p.trang_thai === 'DANG_MUON');
    const quaHanList = dangMuon.filter(({ p }) => p.han_tra < homNay);
    const so_qua_han = quaHanList.length;
    const so_ngay_qua_han_max = quaHanList.reduce(
      (max, { p }) => Math.max(max, Math.max(1, -soNgayConLai(p, homNay))),
      0
    );

    let trang_thai: TrangThaiPhieuNhom;
    if (so_qua_han > 0) {
      trang_thai = 'QUA_HAN';
    } else if (so_da_tra === so_luong && so_luong > 0) {
      trang_thai = 'HOAN_TAT';
    } else if (so_da_tra > 0 && dangMuon.length > 0) {
      trang_thai = 'TRA_MOT_PHAN';
    } else if (dangMuon.length > 0) {
      trang_thai = 'DANG_MUON';
    } else if (list.every(({ p }) => p.trang_thai === 'DA_HUY')) {
      trang_thai = 'DA_HUY';
    } else {
      trang_thai = 'CHO_BAN_GIAO';
    }

    const hans = (dangMuon.length > 0 ? dangMuon : list)
      .map(({ p }) => p.han_tra)
      .filter(Boolean)
      .sort();

    groups.push({
      ma_phieu,
      items: list,
      nguoi_muon_id: first.nguoi_muon_id,
      nguoi_muon: first.nguoi_muon,
      bo_phan: first.bo_phan,
      nguoi_nhan_ho: first.nguoi_nhan_ho,
      nguoi_giao_ten: first.nguoi_giao_ten,
      nguoi_giao_bo_phan: first.nguoi_giao_bo_phan,
      ngay_muon: first.ngay_lay || first.ngay_yeu_cau || '',
      han_tra_gan_nhat: hans[0] || first.han_tra || '',
      han_tra_xa_nhat: hans[hans.length - 1] || first.han_tra || '',
      muc_dich: first.muc_dich,
      hinh_thuc_xac_nhan: first.hinh_thuc_xac_nhan,
      co_ho_so_mat: list.some(({ hs }) => hs.la_mat),
      so_luong,
      so_da_tra,
      so_qua_han,
      so_ngay_qua_han_max,
      trang_thai,
    });
  });

  return groups.sort((a, b) => {
    if (a.ngay_muon !== b.ngay_muon) return b.ngay_muon.localeCompare(a.ngay_muon);
    return b.ma_phieu.localeCompare(a.ma_phieu);
  });
}
