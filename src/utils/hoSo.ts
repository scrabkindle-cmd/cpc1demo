import type { HoSoGoc, PhieuMuonTra, SoLuongHoSo, TrangThaiHoSoGoc, ViTriLuuTru } from '../types';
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
