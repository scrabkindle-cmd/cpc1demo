export type VaiTro = 'NHAN_VIEN' | 'VAN_THU' | 'LANH_DAO' | 'ADMIN';

export type HuongVanBan = 'DI' | 'DEN';

// Trạng thái của một số (ngoài "Trống" nằm ở bảng so_trong): Đã cấp, Đã có scan, Đã hủy
export type TrangThaiVanBan = 'DA_CAP_SO' | 'DA_CO_SCAN' | 'DA_HUY';

export type TrangThaiSoTrong = 'TRONG' | 'DA_DUNG' | 'DA_KHOA';

export type TrangThaiSo = 'DANG_DUNG' | 'NGUNG_DUNG' | 'DA_KHOA';

export interface NguoiDung {
  id: string;
  ten_dang_nhap: string;
  mat_khau: string;
  ho_ten: string;
  vai_tro: VaiTro;
  phong_ban: string;
  email: string;
  dang_hoat_dong: boolean;
}

export interface LoaiVanBan {
  id: string;
  ten: string;
  ky_hieu: string;
  dang_dung: boolean;
}

export interface SoVanBan {
  id: string;
  ten: string;
  nam: number;
  huong: HuongVanBan;
  loai_id: string | null;
  mau_ky_hieu: string; // e.g. "{so}/{ky_hieu}-{ma_cong_ty}"
  so_hien_tai: number;
  so_luong_so_trong: number;
  ngay_bat_dau?: string; // YYYY-MM-DD, mặc định YYYY-01-01
  ngay_ket_thuc?: string; // YYYY-MM-DD, mặc định YYYY-12-31
  ngay_cap_gan_nhat: string | null; // YYYY-MM-DD
  ngay_da_chot?: string | null; // ngày gần nhất đã cách số trống cuối ngày (tránh cách 2 lần)
  trang_thai: TrangThaiSo;
  gioi_han_vai_tro?: VaiTro[]; // e.g. ['ADMIN', 'VAN_THU', 'LANH_DAO'] for HĐQT
}

export interface TepDinhKem {
  id: string;
  van_ban_id: string;
  ten_file: string;
  ten_goc: string;
  loai_mime: string;
  kich_thuoc: number; // bytes
  phien_ban: number;
  nguoi_tai: string; // user id
  nguoi_tai_ten: string;
  ngay_tai: string; // ISO datetime
  // Nội dung tệp nằm trong IndexedDB, khóa là id của tệp (xem utils/files.ts)
  noi_dung_xem_truoc?: string; // text/HTML preview for mock PDFs
}

export interface VanBan {
  id: string;
  so_vb_id: string; // '' if stored directly as internal document without a numbering book
  so: number;
  hau_to: string; // "" by default, or "a", "b"
  ky_hieu: string; // e.g. "456/2026/CV-CPC1HN" or sender's symbol for DEN
  loai_vb_ten: string;
  danh_muc?: string; // Văn bản đi, Văn bản đến, Hội đồng quản trị, Quy trình, Quy định, Hợp đồng...
  thu_muc_luu?: string; // e.g. "2026/VanBanDi/CongVanDi"
  ngay_vb: string; // YYYY-MM-DD
  ngay_den: string | null; // YYYY-MM-DD (only DEN)
  trich_yeu: string;
  nguoi_ky: string;
  noi_gui: string;
  noi_nhan: string[]; // multi-select or typed
  ghi_chu: string;
  ly_do: string;
  trang_thai: TrangThaiVanBan;
  la_mat: boolean;
  la_so_trong: boolean;
  nguoi_tao: string; // user id
  nguoi_tao_ten: string;
  ngay_tao: string; // ISO datetime
}

export interface SoTrong {
  id: string;
  so_vb_id: string;
  so: number;
  ngay_giu: string; // YYYY-MM-DD
  trang_thai: TrangThaiSoTrong;
  van_ban_id: string | null;
  ly_do?: string; // bắt buộc với số trống chủ động
  nguon?: 'MAC_DINH' | 'THU_CONG';
}

export interface NhatKy {
  id: string;
  nguoi_dung_id: string;
  nguoi_dung_ten: string;
  hanh_dong: string;
  doi_tuong_loai: 'VAN_BAN' | 'SO_VAN_BAN' | 'SO_TRONG' | 'LOAI_VB' | 'NGUOI_DUNG' | 'CAU_HINH' | 'HO_SO_GOC';
  doi_tuong_id: string;
  mo_ta: string;
  du_lieu_cu: Record<string, unknown> | null;
  du_lieu_moi: Record<string, unknown> | null;
  thoi_gian: string;
}

export interface ThongBao {
  id: string;
  nguoi_nhan_ids: string[]; // empty = all or matched by phong_ban
  phong_ban_nhan?: string[];
  tieu_de: string;
  noi_dung: string;
  van_ban_id?: string;
  da_doc_boi: string[];
  thoi_gian: string;
  loai: 'INFO' | 'WARNING';
  ho_so_id?: string;
}

export interface CauHinhHeThong {
  ma_cong_ty: string;
  ten_cong_ty: string;
  so_ngay_nhac_scan: number; // default 3
  so_ngay_nhac_tra: number; // cảnh báo gần hạn trả hồ sơ gốc trước N ngày
  ngay_he_thong: string; // hôm nay theo giờ Việt Nam, tự cập nhật khi gia_lap_ngay = false
  gia_lap_ngay: boolean; // true = đang giả lập ngày để thử nghiệm
  cho_phep_van_thu_them_loai_vb: boolean;
  cho_phep_van_thu_them_so_den: boolean;
}

// ===== THEO DÕI BẢN LƯU HỒ SƠ GỐC =====
// "Quá hạn trả" không lưu cứng mà tính từ hạn trả của phiếu đang mượn (utils/hoSo.ts)
export type TrangThaiLuuHoSo = 'DANG_LUU_KHO' | 'DANG_CHO_MUON' | 'DA_THANH_LY' | 'BAO_MAT';
export type TrangThaiHoSoGoc = TrangThaiLuuHoSo | 'QUA_HAN_TRA';

export interface ViTriLuuTru {
  co_so: string;
  phong_khu_vuc: string;
  tu_so: string;
  ngan_ke: string;
  ma_hop: string;
}

export interface SoLuongHoSo {
  ban_chinh: number;
  phu_luc: number;
  so_trang: number;
}

export interface BanMemHoSoGoc {
  id: string; // đồng thời là khóa tệp trong IndexedDB
  ten_file: string;
  ten_goc: string;
  loai_mime: string;
  phien_ban: string; // e.g. "v1.0", "Phụ lục 01"
  loai_ban: 'BAN_SCAN_GOC' | 'PHU_LUC' | 'CAP_NHAT';
  la_pdf_a: boolean;
  ngay_scan: string; // YYYY-MM-DD
  nguoi_doi_chieu: string;
  kich_thuoc: number;
  ghi_chu?: string;
}

export interface ChuyenTiepHoSo {
  id: string;
  tu_nguoi: string;
  sang_nguoi_id: string;
  sang_nguoi: string;
  sang_bo_phan: string;
  ngay_chuyen: string; // YYYY-MM-DD
  ghi_chu: string;
  trang_thai: 'CHO_NHAN' | 'DA_NHAN' | 'TU_CHOI';
}

export interface LanKiemTraTra {
  id: string;
  ngay: string; // YYYY-MM-DD
  so_luong: SoLuongHoSo;
  nguyen_ven: boolean;
  dat: boolean; // đủ số lượng và nguyên vẹn
  nguoi_kiem_tra: string;
  ghi_chu: string;
}

export type HinhThucXacNhanMuon = 'KY_BAN_CUNG' | 'TIN_NHAN_EMAIL' | 'LANH_DAO_DUYET';

export interface TepPhieuMuon {
  id: string;
  ten_file: string;
  loai_mime: string;
  kich_thuoc: number;
}

export interface LanGiaHan {
  id: string;
  ngay_gia_han: string; // YYYY-MM-DD
  han_cu: string; // YYYY-MM-DD
  han_moi: string; // YYYY-MM-DD
  ly_do: string;
  nguoi_thuc_hien: string;
}

export interface PhieuMuonTra {
  id: string;
  ma_phieu?: string; // VD: PM-2026-001 (các dòng cùng 1 phiếu mượn dùng chung mã phiếu)
  ho_so_id: string;
  nguoi_muon_id: string;
  nguoi_muon: string;
  bo_phan: string;
  nguoi_nhan_ho?: string;
  ngay_yeu_cau: string; // YYYY-MM-DD
  ngay_lay: string | null; // ngày người mượn xác nhận đã nhận
  han_tra: string; // YYYY-MM-DD
  muc_dich: string;
  so_luong_giao: SoLuongHoSo | null; // ghi khi bên giao xác nhận
  tinh_trang_giao: string;
  nguoi_giao_ten: string;
  nguoi_giao_bo_phan?: string;
  hinh_thuc_xac_nhan?: HinhThucXacNhanMuon;
  tep_dinh_kem?: TepPhieuMuon[];
  lan_gia_han?: LanGiaHan[];
  thoi_gian_xac_nhan_giao: string | null;
  thoi_gian_xac_nhan_nhan: string | null;
  chuoi_chuyen_giao: ChuyenTiepHoSo[];
  kiem_tra_tra: LanKiemTraTra[];
  trang_thai: 'CHO_BAN_GIAO' | 'CHO_NHAN' | 'DANG_MUON' | 'DA_TRA' | 'DA_HUY' | 'BAO_MAT';
  ngay_tra_thuc_te: string | null;
}

export interface HoSoGoc {
  id: string;
  ma_ho_so: string; // duy nhất, e.g. C001, C002 — cũng là nội dung mã QR
  so_ky_hieu_goc: string;
  ten_ho_so: string;
  loai_ho_so: string;
  doi_tac: string;
  ngay_ban_hanh: string; // YYYY-MM-DD
  ngay_hieu_luc: string; // YYYY-MM-DD
  gia_tri_luu_tru: string;
  thoi_han_luu_tru: string;
  so_luong: SoLuongHoSo;
  trang_thai: TrangThaiLuuHoSo;
  ly_do_trang_thai?: string; // thanh lý / bàn giao ra ngoài / báo mất
  la_mat: boolean;
  vi_tri: ViTriLuuTru;
  ban_mems: BanMemHoSoGoc[];
  ghi_chu: string;
  nguoi_tao: string;
  ngay_tao: string;
  van_ban_id?: string;
}

export type ActiveTab =
  | 'dashboard'
  | 'issue-outgoing'
  | 'issue-incoming'
  | 'documents'
  | 'original-records'
  | 'books'
  | 'blank-numbers'
  | 'admin';
