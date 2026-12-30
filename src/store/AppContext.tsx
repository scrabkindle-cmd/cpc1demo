import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import {
  DANH_MUC_VAN_BAN,
  INITIAL_ATTACHMENTS,
  INITIAL_CONFIG,
  INITIAL_HO_SO_GOC,
  INITIAL_LOAI_VB,
  INITIAL_LOGS,
  INITIAL_NOTIFICATIONS,
  INITIAL_PHIEU_MUON_TRA,
  INITIAL_SO_TRONG,
  INITIAL_SO_VB,
  INITIAL_USERS,
  INITIAL_VAN_BAN,
  LOAI_HO_SO_GOC,
} from '../data/mockData';
import type {
  BanMemHoSoGoc,
  CauHinhHeThong,
  HinhThucXacNhanMuon,
  HoSoGoc,
  LoaiVanBan,
  NguoiDung,
  NhatKy,
  PhieuMuonTra,
  SoTrong,
  SoVanBan,
  TepDinhKem,
  TepPhieuMuon,
  ThongBao,
  VanBan,
  SoLuongHoSo,
  TrangThaiLuuHoSo,
  ViTriLuuTru,
} from '../types';
import {
  buildAutoFileName,
  formatDateVN,
  formatKyHieu,
  generateId,
  padNumber,
  toPascal,
} from '../utils/vietnamese';
import { blankCountForSkippedDay, chotTheoNgay, homNayThuc, isSunday, listSkippedDays, soGocChoNgay, soNamMoiConThieu } from '../utils/chotNgay';
import { checkFile, clearFiles, isPdfA, saveFile } from '../utils/files';
import { chuyenTiepChoNhan, HINH_THUC_XAC_NHAN_LABELS, khopSoLuong, nguoiDangGiu, phieuDangMo, sinhMaPhieuMuon, soLuongText } from '../utils/hoSo';

// v6: gộp Thông báo vào sổ Công văn đi (5 số trống/ngày), bỏ sổ Thông báo riêng
const STORAGE_KEY = 'cpc1hn_vanthu_state_v6';
const MAX_MANUAL_BLANKS = 5;

interface AppState {
  currentUserId: string | null;
  config: CauHinhHeThong;
  users: NguoiDung[];
  loaiVbs: LoaiVanBan[];
  soVbs: SoVanBan[];
  vanBans: VanBan[];
  soTrongs: SoTrong[];
  danhMucTuTao: string[];
  loaiHoSoTuTao: string[];
  loaiHoSoAn: string[];
  attachments: TepDinhKem[];
  hoSoGocs: HoSoGoc[];
  phieuMuonTras: PhieuMuonTra[];
  logs: NhatKy[];
  notifications: ThongBao[];
}

interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'warning' | 'info';
  text: string;
}

export interface IssueOutgoingInput {
  so_vb_id: string;
  so?: number; // số được chọn chủ động từ dãy số liên tục (nếu > so_hien_tai + 1 sẽ tự đưa các số nhỏ hơn vào số trống)
  ngay_vb: string;
  trich_yeu: string;
  nguoi_ky: string;
  noi_nhan: string[];
  ghi_chu: string;
  la_mat: boolean;
  ky_hieu?: string; // ký hiệu người dùng sửa tay (để trống thì dùng ký hiệu tự điền)
  loai_vb_ten?: string; // loại văn bản chọn trên phiếu
}

export interface CreateInternalDocInput {
  danh_muc: string;
  loai_vb_ten: string;
  so: number;
  ky_hieu: string;
  ngay_vb: string;
  trich_yeu: string;
  nguoi_ky: string;
  noi_gui: string;
  noi_nhan: string[];
  ghi_chu: string;
  la_mat: boolean;
  files?: File[];
}

export interface CreateHoSoGocInput {
  so_ky_hieu_goc: string;
  ten_ho_so: string;
  loai_ho_so: string;
  doi_tac: string;
  ngay_ban_hanh: string;
  ngay_hieu_luc: string;
  gia_tri_luu_tru: string;
  thoi_han_luu_tru: string;
  so_luong: SoLuongHoSo;
  vi_tri: ViTriLuuTru;
  la_mat: boolean;
  ghi_chu: string;
  nguoi_doi_chieu: string;
  van_ban_id?: string;
  files: File[];
}

export interface CreatePhieuMuonInput {
  ho_so_id: string;
  nguoi_muon_id: string;
  han_tra: string;
  muc_dich: string;
}

export interface CreatePhieuMuonNhieuItem {
  ho_so_id: string;
  han_tra: string;
  tinh_trang_giao: string;
}

export interface CreatePhieuMuonNhieuInput {
  nguoi_muon_id: string;
  nguoi_nhan_ho?: string;
  ngay_muon: string;
  muc_dich: string;
  hinh_thuc_xac_nhan: HinhThucXacNhanMuon;
  items: CreatePhieuMuonNhieuItem[];
  files?: File[];
}

export interface ReturnHoSoInput {
  phieu_id: string;
  so_luong: SoLuongHoSo;
  nguyen_ven: boolean;
  ghi_chu: string;
}

export interface BanMemMeta {
  phien_ban: string;
  loai_ban: BanMemHoSoGoc['loai_ban'];
  nguoi_doi_chieu: string;
  ghi_chu: string;
}

type KetQua = { ok: boolean; error?: string };

export interface IssueBlankInput extends IssueOutgoingInput {
  so_trong_id: string;
}

export interface IssueSubNumberInput extends IssueOutgoingInput {
  ly_do: string;
}

export interface IssueIncomingInput {
  so_vb_id: string;
  ky_hieu: string;
  loai_vb_ten: string;
  ngay_vb: string;
  ngay_den?: string;
  noi_gui: string;
  trich_yeu: string;
  nguoi_ky: string;
  noi_nhan: string[];
  ghi_chu: string;
  la_mat: boolean;
  files?: File[];
}

interface AppContextValue extends AppState {
  currentUser: NguoiDung | null;
  toasts: ToastMessage[];
  addToast: (text: string, type?: ToastMessage['type']) => void;
  dismissToast: (id: string) => void;
  // Auth
  login: (username: string, password: string) => { ok: boolean; error?: string };
  quickLogin: (userId: string) => void;
  logout: () => void;
  // Permissions
  canViewBook: (so: SoVanBan) => boolean;
  canViewDoc: (vb: VanBan) => boolean;
  canEditDoc: (vb: VanBan) => boolean;
  canCancelDoc: () => boolean;
  canUseBlankNumbers: () => boolean;
  canManageBlanks: () => boolean;
  canRegisterIncoming: () => boolean;
  canExport: () => boolean;
  canAddDocType: () => boolean;
  canAddIncomingBook: () => boolean;
  canManageBooks: () => boolean;
  isAdmin: () => boolean;
  // Helpers
  getProjectedNumber: (soVbId: string, ngayVb?: string) => number | null;
  getNextSubSuffix: (soVbId: string, soGoc: number) => string;
  getFreeBlanksForDate: (soVbId: string, ngayVb: string) => SoTrong[];
  getSubBase: (soVbId: string, ngay: string) => number | null;
  getAdjacentDateBounds: (
    soVbId: string,
    so: number,
    hauTo?: string,
    excludeId?: string
  ) => { minDate: string | null; maxDate: string | null };
  // Core operations
  issueOutgoingDoc: (input: IssueOutgoingInput) => { ok: boolean; doc?: VanBan; error?: string };
  issueBlankNumber: (input: IssueBlankInput) => { ok: boolean; doc?: VanBan; error?: string };
  issueSubNumber: (input: IssueSubNumberInput) => { ok: boolean; doc?: VanBan; error?: string };
  addManualBlanks: (soVbId: string, count: number, lyDo: string) => { ok: boolean; count?: number; error?: string };
  updateBlankDate: (soTrongId: string, newDate: string) => { ok: boolean; error?: string };
  issueIncomingDoc: (input: IssueIncomingInput) => Promise<{ ok: boolean; doc?: VanBan; error?: string }>;
  createInternalDoc: (input: CreateInternalDocInput) => Promise<{ ok: boolean; doc?: VanBan; error?: string }>;
  addDanhMuc: (ten: string) => { ok: boolean; ten?: string; error?: string };
  addLoaiHoSo: (ten: string) => { ok: boolean; ten?: string; error?: string };
  deleteLoaiHoSo: (ten: string) => { ok: boolean; error?: string };
  // Hồ sơ gốc operations
  createHoSoGoc: (input: CreateHoSoGocInput) => Promise<{ ok: boolean; hoSo?: HoSoGoc; error?: string }>;
  uploadHoSoBanMem: (hoSoId: string, file: File, meta: BanMemMeta) => Promise<KetQua>;
  capNhatViTri: (hoSoId: string, viTri: ViTriLuuTru) => KetQua;
  doiTrangThaiHoSo: (hoSoId: string, trangThai: Exclude<TrangThaiLuuHoSo, 'DANG_CHO_MUON'>, lyDo: string) => KetQua;
  createPhieuMuon: (input: CreatePhieuMuonInput) => KetQua;
  createPhieuMuonNhieu: (input: CreatePhieuMuonNhieuInput) => Promise<{ ok: boolean; ma_phieu?: string; error?: string }>;
  traNhanhHoSo: (phieuId: string, nguyenVen: boolean, ghiChu: string) => KetQua;
  giaHanPhieuMuon: (phieuIds: string[], hanMoi: string, lyDo: string) => KetQua;
  huyPhieuMuon: (phieuId: string) => KetQua;
  xacNhanGiao: (phieuId: string, soLuong: SoLuongHoSo, tinhTrang: string) => KetQua;
  xacNhanNhan: (phieuId: string) => KetQua;
  chuyenTiepHoSo: (phieuId: string, sangNguoiId: string, ghiChu: string) => KetQua;
  traLoiChuyenTiep: (phieuId: string, dongY: boolean) => KetQua;
  returnHoSo: (input: ReturnHoSoInput) => KetQua;
  canManageHoSoGoc: () => boolean;
  canViewHoSo: (hs: HoSoGoc) => boolean;
  updateDocument: (docId: string, updates: Partial<Pick<VanBan, 'ngay_vb' | 'ngay_den' | 'trich_yeu' | 'nguoi_ky' | 'noi_gui' | 'noi_nhan' | 'ghi_chu' | 'loai_vb_ten' | 'la_mat'>>) => { ok: boolean; error?: string };
  cancelDocument: (docId: string, lyDo: string) => { ok: boolean; error?: string };
  uploadAttachments: (doc: VanBan, files: File[]) => Promise<{ ok: boolean; count: number; error?: string }>;
  markNotificationRead: (notifId: string) => void;
  markAllNotificationsRead: () => void;
  // Admin operations
  saveBook: (book: Partial<SoVanBan> & { ten: string; nam: number; huong: 'DI' | 'DEN' }) => void;
  deleteBook: (bookId: string) => { ok: boolean; error?: string };
  toggleBookStatus: (bookId: string, status: SoVanBan['trang_thai']) => void;
  setBookStartNumber: (bookId: string, startNum: number) => void;
  createNewYearBooks: (year: number) => number;
  saveDocType: (loai: Partial<LoaiVanBan> & { ten: string; ky_hieu: string }) => void;
  deleteDocType: (id: string) => { ok: boolean; error?: string };
  toggleDocType: (id: string) => void;
  saveUser: (user: Partial<NguoiDung> & { ten_dang_nhap: string; ho_ten: string; vai_tro: NguoiDung['vai_tro'] }) => void;
  toggleUserActive: (id: string) => void;
  updateConfig: (cfg: Partial<CauHinhHeThong>) => void;
  importLegacyDocs: (soVbId: string, rows: { so: number; ky_hieu: string; ngay_vb: string; trich_yeu: string; nguoi_ky: string; noi_gui: string; noi_nhan: string; ghi_chu: string }[]) => { imported: number; skipped: number };
  resetDemoData: () => void;
}

const theoNgayThuc = (s: AppState): AppState => {
  const homNay = homNayThuc();
  return chotTheoNgay(
    s.config.gia_lap_ngay || s.config.ngay_he_thong === homNay
      ? s
      : { ...s, config: { ...s.config, ngay_he_thong: homNay } }
  );
};

function getDefaultState(): AppState {
  return {
    currentUserId: 'u_vanthu',
    config: INITIAL_CONFIG,
    users: INITIAL_USERS,
    loaiVbs: INITIAL_LOAI_VB,
    soVbs: INITIAL_SO_VB,
    vanBans: INITIAL_VAN_BAN,
    soTrongs: INITIAL_SO_TRONG,
    danhMucTuTao: [],
    loaiHoSoTuTao: [],
    loaiHoSoAn: [],
    attachments: INITIAL_ATTACHMENTS,
    hoSoGocs: INITIAL_HO_SO_GOC,
    phieuMuonTras: INITIAL_PHIEU_MUON_TRA,
    logs: INITIAL_LOGS,
    notifications: INITIAL_NOTIFICATIONS,
  };
}

function parseState(raw: string | null): AppState {
  if (!raw) return getDefaultState();
  try {
    const parsed = JSON.parse(raw) as Partial<AppState>;
    const base = getDefaultState();
    const rawBooks = Array.isArray(parsed.soVbs) ? parsed.soVbs : base.soVbs;
    const normalizedBooks = rawBooks
      .map((s) => ({
        ...s,
        ngay_bat_dau: s.ngay_bat_dau || `${s.nam}-01-01`,
        ngay_ket_thuc: s.ngay_ket_thuc || `${s.nam}-12-31`,
        so_luong_so_trong:
          !s.ngay_bat_dau && s.id === 'so_hdqt_2026' && s.so_luong_so_trong === 3
            ? 1
            : s.so_luong_so_trong,
      }))
      .sort((a, b) => b.nam - a.nam);
    const rawHoSos = Array.isArray(parsed.hoSoGocs) ? parsed.hoSoGocs : base.hoSoGocs;
    const normalizedExistingHoSos = rawHoSos.map((h) => {
      const m = h.ma_ho_so.match(/^HSG-\d{4}-(\d+)$/i);
      return { ...(m ? { ...h, ma_ho_so: `C${String(Number(m[1])).padStart(3, '0')}` } : h), la_mat: false };
    });
    const existingHoSoIds = new Set(normalizedExistingHoSos.map((h) => h.id));
    const missingSeedHoSos = base.hoSoGocs.filter((h) => !existingHoSoIds.has(h.id));
    const normalizedHoSos = [...normalizedExistingHoSos, ...missingSeedHoSos];

    const rawPhieus = Array.isArray(parsed.phieuMuonTras) ? parsed.phieuMuonTras : base.phieuMuonTras;
    const normalizedExistingPhieus = rawPhieus.map((p, idx) => {
      if (p.ma_phieu) return p;
      const nam = (p.ngay_lay || p.ngay_yeu_cau || '2026').slice(0, 4);
      return { ...p, ma_phieu: `PM-${nam}-${String(idx + 1).padStart(3, '0')}` };
    });
    const existingPhieuIds = new Set(normalizedExistingPhieus.map((p) => p.id));
    const existingMaPhieus = new Set(normalizedExistingPhieus.map((p) => p.ma_phieu).filter(Boolean));
    const maRemap = new Map<string, string>();
    const missingSeedPhieus =
      missingSeedHoSos.length > 0
        ? base.phieuMuonTras
            .filter((p) => !existingPhieuIds.has(p.id))
            .map((p) => {
              const ma = p.ma_phieu || '';
              if (!ma || !existingMaPhieus.has(ma)) return p;
              let nextMa = maRemap.get(ma);
              if (!nextMa) {
                nextMa = sinhMaPhieuMuon(
                  [...normalizedExistingPhieus, ...Array.from(existingMaPhieus).map((m) => ({ ma_phieu: m } as PhieuMuonTra))],
                  p.ngay_lay || p.ngay_yeu_cau || '2026-12-30'
                );
                maRemap.set(ma, nextMa);
                existingMaPhieus.add(nextMa);
              }
              return { ...p, ma_phieu: nextMa };
            })
        : [];
    const normalizedPhieus = [...normalizedExistingPhieus, ...missingSeedPhieus];
    return {
      ...base,
      ...parsed,
      soVbs: normalizedBooks,
      hoSoGocs: normalizedHoSos,
      phieuMuonTras: normalizedPhieus,
      danhMucTuTao: Array.isArray(parsed.danhMucTuTao) ? parsed.danhMucTuTao : [],
      loaiHoSoTuTao: Array.isArray(parsed.loaiHoSoTuTao) ? parsed.loaiHoSoTuTao : [],
      loaiHoSoAn: Array.isArray(parsed.loaiHoSoAn) ? parsed.loaiHoSoAn : [],
      config: { ...base.config, ...parsed.config },
    };
  } catch {
    return getDefaultState();
  }
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<AppState>(() => theoNgayThuc(parseState(localStorage.getItem(STORAGE_KEY))));
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  // Trạng thái mới nhất cho các thao tác phải chờ ghi file xong mới cấp số
  const latest = useRef(state);

  function addToast(text: string, type: ToastMessage['type'] = 'info') {
    const id = generateId('toast');
    setToasts((prev) => [...prev, { id, type, text }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 4200);
  }

  // Thời điểm ghi nhận: giờ thật, ngày theo ngày hệ thống (kể cả khi giả lập)
  const nowIso = () => {
    if (!state.config.gia_lap_ngay) return new Date().toISOString();
    const gio = new Date().toLocaleTimeString('en-GB', { timeZone: 'Asia/Ho_Chi_Minh' });
    return new Date(`${state.config.ngay_he_thong}T${gio}+07:00`).toISOString();
  };

  const taoLog = (
    hanh_dong: string,
    doi_tuong_loai: NhatKy['doi_tuong_loai'],
    doi_tuong_id: string,
    mo_ta: string,
    du_lieu_moi: NhatKy['du_lieu_moi'] = null
  ): NhatKy => ({
    id: generateId('log'),
    nguoi_dung_id: currentUser!.id,
    nguoi_dung_ten: currentUser!.ho_ten,
    hanh_dong,
    doi_tuong_loai,
    doi_tuong_id,
    mo_ta,
    du_lieu_cu: null,
    du_lieu_moi,
    thoi_gian: nowIso(),
  });

  useEffect(() => {
    latest.current = state;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      setTimeout(() => addToast('Trình duyệt không lưu được dữ liệu. Các số vừa cấp có thể mất khi tải lại trang.', 'error'));
    }
  }, [state]);

  useEffect(() => {
    // Sang ngày mới khi đang mở trang: tự đổi ngày và cách số trống
    const timer = setInterval(() => setState(theoNgayThuc), 30_000);
    // Mở nhiều tab: nhận số vừa cấp ở tab khác để không cấp trùng
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY && e.newValue) setState(theoNgayThuc(parseState(e.newValue)));
    };
    window.addEventListener('storage', onStorage);
    return () => {
      clearInterval(timer);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const currentUser = state.users.find((u) => u.id === state.currentUserId) || null;

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const login = (username: string, password: string) => {
    const u = state.users.find(
      (x) =>
        x.ten_dang_nhap.toLowerCase() === username.trim().toLowerCase() &&
        x.mat_khau === password
    );
    if (!u) return { ok: false, error: 'Tên đăng nhập hoặc mật khẩu không đúng.' };
    if (!u.dang_hoat_dong) return { ok: false, error: 'Tài khoản đã bị khóa.' };
    setState((prev) => ({ ...prev, currentUserId: u.id }));
    addToast(`Xin chào ${u.ho_ten} (${u.phong_ban})`, 'success');
    return { ok: true };
  };

  const quickLogin = (userId: string) => {
    const u = state.users.find((x) => x.id === userId);
    if (!u) return;
    setState((prev) => ({ ...prev, currentUserId: u.id }));
    addToast(`Đã chuyển sang vai trò: ${u.ho_ten}`, 'info');
  };

  const logout = () => {
    setState((prev) => ({ ...prev, currentUserId: null }));
  };

  // RBAC Helpers
  const canViewBook = (so: SoVanBan): boolean => {
    if (!currentUser) return false;
    if (currentUser.vai_tro === 'ADMIN') return true;
    if (so.gioi_han_vai_tro && so.gioi_han_vai_tro.length > 0) {
      return so.gioi_han_vai_tro.includes(currentUser.vai_tro);
    }
    return true;
  };

  const canViewDoc = (vb: VanBan): boolean => {
    if (!currentUser) return false;
    const book = state.soVbs.find((s) => s.id === vb.so_vb_id);
    if (book && !canViewBook(book)) return false;
    if (vb.danh_muc === 'Hội đồng quản trị' && currentUser.vai_tro === 'NHAN_VIEN' && vb.nguoi_tao !== currentUser.id) {
      return false;
    }
    if (vb.la_mat && currentUser.vai_tro === 'NHAN_VIEN' && vb.nguoi_tao !== currentUser.id) {
      return false;
    }
    return true;
  };

  const canEditDoc = (vb: VanBan): boolean => {
    if (!currentUser) return false;
    if (vb.trang_thai === 'DA_HUY') return false;
    if (currentUser.vai_tro === 'ADMIN' || currentUser.vai_tro === 'VAN_THU') return true;
    if (currentUser.vai_tro === 'NHAN_VIEN' && vb.nguoi_tao === currentUser.id) return true;
    return false;
  };

  // Theo tài liệu: Văn thư toàn quyền sổ đi/đến, hủy số, số trống, số phụ. Admin chỉ quản trị.
  const canCancelDoc = () => currentUser?.vai_tro === 'VAN_THU';

  // Người dùng (cán bộ, nhân viên) và Văn thư được lấy số, kể cả dùng số trống của ngày và tự cách số trống thủ công
  const canUseBlankNumbers = () =>
    currentUser?.vai_tro === 'VAN_THU' || currentUser?.vai_tro === 'NHAN_VIEN';

  // Cách thêm số trống thủ công (người tạo tự cách được), chèn số phụ a, b, c
  const canManageBlanks = () =>
    currentUser?.vai_tro === 'VAN_THU' || currentUser?.vai_tro === 'NHAN_VIEN';

  const canRegisterIncoming = () =>
    currentUser?.vai_tro === 'VAN_THU' || currentUser?.vai_tro === 'ADMIN';

  const canManageHoSoGoc = () =>
    currentUser?.vai_tro === 'VAN_THU' || currentUser?.vai_tro === 'ADMIN';

  const canViewHoSo = (hs: HoSoGoc) =>
    !!currentUser &&
    (!hs.la_mat ||
      currentUser.vai_tro !== 'NHAN_VIEN' ||
      // Người mượn hoặc người được chuyển tiếp phải thấy hồ sơ để xác nhận đã nhận
      [phieuDangMo(state.phieuMuonTras, hs.id)].some(
        (p) => p && [p.nguoi_muon_id, nguoiDangGiu(p).id, chuyenTiepChoNhan(p)?.sang_nguoi_id].includes(currentUser.id)
      ));

  const canExport = () =>
    currentUser?.vai_tro === 'ADMIN' ||
    currentUser?.vai_tro === 'VAN_THU' ||
    currentUser?.vai_tro === 'LANH_DAO' ||
    currentUser?.vai_tro === 'NHAN_VIEN';

  const canAddDocType = () =>
    currentUser?.vai_tro === 'ADMIN' ||
    (currentUser?.vai_tro === 'VAN_THU' && state.config.cho_phep_van_thu_them_loai_vb);

  const canAddIncomingBook = () =>
    currentUser?.vai_tro === 'ADMIN' ||
    (currentUser?.vai_tro === 'VAN_THU' && state.config.cho_phep_van_thu_them_so_den);

  const canManageBooks = () =>
    currentUser?.vai_tro === 'ADMIN' || currentUser?.vai_tro === 'VAN_THU';

  const isAdmin = () => currentUser?.vai_tro === 'ADMIN';

  // Ngày lớn nhất đã có hoạt động (cấp số, số trống hoặc đã chốt) trong sổ
  const getLastBookDate = (book: SoVanBan): string | null => {
    let latest: string | null = book.ngay_cap_gan_nhat;
    if (book.ngay_da_chot && (!latest || book.ngay_da_chot > latest)) latest = book.ngay_da_chot;
    state.vanBans.forEach((v) => {
      if (v.so_vb_id === book.id && v.ngay_vb && (!latest || v.ngay_vb > latest)) latest = v.ngay_vb;
    });
    state.soTrongs.forEach((st) => {
      if (st.so_vb_id === book.id && st.ngay_giu && (!latest || st.ngay_giu > latest)) latest = st.ngay_giu;
    });
    return latest;
  };

  // Các ngày bị bỏ qua trước `targetDate` cần tự động cấp số trống (ngày thường 3 số, riêng Chủ nhật chỉ giữ 1 số để vẫn có số lấy)
  const getSkippedBlankDaysBefore = (book: SoVanBan, targetDate: string): { date: string; count: number }[] => {
    const lastDate = getLastBookDate(book);
    if (!lastDate || targetDate <= lastDate || book.so_luong_so_trong <= 0) return [];
    const existingDates = new Set<string>();
    state.vanBans.forEach((v) => {
      if (v.so_vb_id === book.id) existingDates.add(v.ngay_vb);
    });
    state.soTrongs.forEach((st) => {
      if (st.so_vb_id === book.id) existingDates.add(st.ngay_giu);
    });
    return listSkippedDays(lastDate, targetDate, book.nam)
      .filter((d) => !existingDates.has(d))
      .map((date) => ({ date, count: blankCountForSkippedDay(date, book.so_luong_so_trong) }))
      .filter((x) => x.count > 0);
  };

  // Số kế tiếp chỉ để hiển thị, chưa giữ chỗ: mở form rồi thoát thì không mất số.
  // Tính cả các số trống sẽ tự động cách cho các ngày bị bỏ qua trước `ngayVb` (Chủ nhật giữ 1 số, ngày thường giữ N số).
  const getProjectedNumber = (soVbId: string, ngayVb?: string) => {
    const book = state.soVbs.find((s) => s.id === soVbId);
    if (!book) return null;
    const skippedTotal = ngayVb
      ? getSkippedBlankDaysBefore(book, ngayVb).reduce((sum, x) => sum + x.count, 0)
      : 0;
    return book.so_hien_tai + skippedTotal + 1;
  };

  // Số trống còn lại của đúng ngày văn bản (PDF 3.1: "Chọn đúng số trống của ngày văn bản")
  const getFreeBlanksForDate = (soVbId: string, ngayVb: string) =>
    state.soTrongs
      .filter((st) => st.so_vb_id === soVbId && st.trang_thai === 'TRONG' && st.ngay_giu === ngayVb)
      .sort((a, b) => a.so - b.so);

  const getSubBase = (soVbId: string, ngay: string) => soGocChoNgay(state.vanBans, state.soTrongs, soVbId, ngay);

  // Khoảng ngày hợp lệ cho số (so, hauTo) trong sổ: chỉ được nằm giữa ngày của số liền kề trước và số liền kề sau
  const getAdjacentDateBounds = (
    soVbId: string,
    so: number,
    hauTo = '',
    excludeId?: string
  ): { minDate: string | null; maxDate: string | null } => {
    const book = state.soVbs.find((s) => s.id === soVbId);
    const cmp = (aSo: number, aHauTo: string, bSo: number, bHauTo: string) =>
      aSo !== bSo ? aSo - bSo : aHauTo.localeCompare(bHauTo);

    const entries: { so: number; hauTo: string; date: string }[] = [];
    state.vanBans.forEach((v) => {
      if (v.so_vb_id === soVbId && v.so > 0 && v.id !== excludeId) {
        entries.push({ so: v.so, hauTo: v.hau_to, date: v.ngay_vb });
      }
    });
    state.soTrongs.forEach((st) => {
      if (st.so_vb_id === soVbId && st.trang_thai === 'TRONG' && st.id !== excludeId) {
        entries.push({ so: st.so, hauTo: '', date: st.ngay_giu });
      }
    });

    let prev: { so: number; hauTo: string; date: string } | null = null;
    let next: { so: number; hauTo: string; date: string } | null = null;
    for (const e of entries) {
      const c = cmp(e.so, e.hauTo, so, hauTo);
      if (c < 0 && (!prev || cmp(e.so, e.hauTo, prev.so, prev.hauTo) > 0)) prev = e;
      if (c > 0 && (!next || cmp(e.so, e.hauTo, next.so, next.hauTo) < 0)) next = e;
    }

    const yearStart = book ? book.ngay_bat_dau || `${book.nam}-01-01` : null;
    const yearEnd = book ? book.ngay_ket_thuc || `${book.nam}-12-31` : state.config.ngay_he_thong;

    const minDate = prev ? prev.date : yearStart;
    const maxDate = next ? next.date : yearEnd;
    return { minDate, maxDate };
  };

  const validateAdjacentDate = (
    soVbId: string,
    so: number,
    hauTo: string,
    newDate: string,
    excludeId?: string
  ): string | null => {
    if (!newDate) return 'Ngày văn bản không hợp lệ.';
    const book = state.soVbs.find((s) => s.id === soVbId);
    if (book && Number(newDate.slice(0, 4)) !== book.nam) {
      return `Ngày văn bản phải thuộc năm ${book.nam}.`;
    }
    const { minDate, maxDate } = getAdjacentDateBounds(soVbId, so, hauTo, excludeId);
    if (minDate && newDate < minDate) {
      return `Ngày văn bản không được trước ngày số liền kề trước (${formatDateVN(minDate)}).`;
    }
    if (maxDate && newDate > maxDate) {
      return `Ngày văn bản không được sau ngày số liền kề sau (${formatDateVN(maxDate)}).`;
    }
    return null;
  };

  const getNextSubSuffix = (soVbId: string, soGoc: number): string => {
    const existing = state.vanBans
      .filter((v) => v.so_vb_id === soVbId && v.so === soGoc && v.hau_to)
      .map((v) => v.hau_to.toLowerCase());
    const alphabet = 'abcdefghijklmnopqrstuvwxyz';
    for (const ch of alphabet) {
      if (!existing.includes(ch)) return ch;
    }
    return `x${existing.length + 1}`;
  };

  const isDuplicateNumber = (soVbId: string, so: number, hauTo: string) =>
    state.vanBans.some((v) => v.so_vb_id === soVbId && v.so === so && v.hau_to === hauTo);

  const kyHieuTuDong = (book: SoVanBan, so: number, hauTo: string, loaiTen?: string) => {
    const loai =
      state.loaiVbs.find((l) => l.ten === loaiTen) || state.loaiVbs.find((l) => l.id === book.loai_id);
    return formatKyHieu(book.mau_ky_hieu, so, hauTo, loai?.ky_hieu || 'VB', state.config.ma_cong_ty, book.nam);
  };

  // Ký hiệu cho sửa tay nên phải kiểm tra trùng trong cùng sổ
  const loiTrungKyHieu = (book: SoVanBan, kyHieu: string): string | null =>
    state.vanBans.some((v) => v.so_vb_id === book.id && v.ky_hieu.toLowerCase() === kyHieu.toLowerCase())
      ? `Ký hiệu ${kyHieu} đã có trong sổ "${book.ten}".`
      : null;

  const buildOutgoingDoc = (
    book: SoVanBan,
    so: number,
    hauTo: string,
    input: IssueOutgoingInput,
    kyHieuAuto: string,
    laSoTrong: boolean,
    lyDo: string
  ): VanBan => {
    const loai = state.loaiVbs.find((l) => l.id === book.loai_id);
    const loaiTen = input.loai_vb_ten?.trim() || loai?.ten || book.ten;
    const isHdqt = book.loai_id === 'loai_hdqt';
    const danhMuc = isHdqt ? 'Hội đồng quản trị' : 'Văn bản đi';
    return {
      id: generateId('vb'),
      so_vb_id: book.id,
      so,
      hau_to: hauTo,
      ky_hieu: input.ky_hieu?.trim() || kyHieuAuto,
      loai_vb_ten: loaiTen,
      danh_muc: danhMuc,
      thu_muc_luu: `${book.nam}/${isHdqt ? 'HoiDongQuanTri' : 'VanBanDi'}/${toPascal(loaiTen) || 'Khac'}`,
      ngay_vb: input.ngay_vb,
      ngay_den: null,
      trich_yeu: input.trich_yeu.trim(),
      nguoi_ky: input.nguoi_ky.trim(),
      noi_gui: '',
      noi_nhan: input.noi_nhan,
      ghi_chu: input.ghi_chu.trim(),
      ly_do: lyDo,
      trang_thai: 'DA_CAP_SO',
      la_mat: input.la_mat,
      la_so_trong: laSoTrong,
      nguoi_tao: currentUser!.id,
      nguoi_tao_ten: currentUser!.ho_ten,
      ngay_tao: nowIso(),
    };
  };

  const validateOutgoingInput = (input: IssueOutgoingInput): string | null => {
    if (!currentUser) return 'Chưa đăng nhập.';
    if (currentUser.vai_tro === 'LANH_DAO' || currentUser.vai_tro === 'ADMIN') {
      return 'Vai trò của bạn không có quyền lấy số văn bản đi.';
    }
    if (!input.ngay_vb) return 'Ngày văn bản không hợp lệ.';
    if (!input.trich_yeu.trim()) return 'Vui lòng nhập trích yếu nội dung.';
    if (input.trich_yeu.trim().length > 500) return 'Trích yếu nội dung tối đa 500 ký tự.';
    if (!input.nguoi_ky.trim()) return 'Vui lòng chọn người ký.';
    return null;
  };

  const getOutgoingBook = (soVbId: string, ngayVb: string) => {
    const book = state.soVbs.find((s) => s.id === soVbId && s.huong === 'DI');
    if (!book || book.trang_thai !== 'DANG_DUNG') return { error: 'Sổ văn bản không tồn tại hoặc đã ngừng dùng/khóa.' } as const;
    if (!canViewBook(book)) return { error: 'Bạn không có quyền truy cập sổ này.' } as const;
    // Số VB có dạng [Số/Năm ban hành] nên ngày văn bản phải nằm trong khoảng ngày bắt đầu – kết thúc của sổ
    const startDate = book.ngay_bat_dau || `${book.nam}-01-01`;
    const endDate = book.ngay_ket_thuc || `${book.nam}-12-31`;
    if (ngayVb < startDate || ngayVb > endDate) {
      return {
        error: `Ngày văn bản phải nằm trong khoảng ${formatDateVN(startDate)} – ${formatDateVN(endDate)} của sổ "${book.ten}".`,
      } as const;
    }
    return { book } as const;
  };

  // Lấy số văn bản đi: tự động cách 3 số trống cho các ngày trước đó chưa lấy số (trừ Chủ nhật)
  // và tự động thêm 3 số trống khi lấy số lần đầu của một ngày mới (trừ Chủ nhật)
  const issueOutgoingDoc = (input: IssueOutgoingInput) => {
    const invalid = validateOutgoingInput(input);
    if (invalid) return { ok: false, error: invalid };
    const found = getOutgoingBook(input.so_vb_id, input.ngay_vb);
    if ('error' in found) return { ok: false, error: found.error };
    const book = found.book;

    const autoBlanks: SoTrong[] = [];
    let cursor = book.so_hien_tai;
    const soTrongCount = book.so_luong_so_trong;

    // 1. Tự động cấp số trống cho từng ngày trước `input.ngay_vb` chưa có số (ngày thường 3 số, Chủ nhật giữ 1 số)
    const skippedDays = getSkippedBlankDaysBefore(book, input.ngay_vb);
    for (const { date: d, count } of skippedDays) {
      for (let i = 1; i <= count; i++) {
        cursor += 1;
        autoBlanks.push({
          id: generateId('st'),
          so_vb_id: book.id,
          so: cursor,
          ngay_giu: d,
          trang_thai: 'TRONG',
          nguon: 'MAC_DINH',
          van_ban_id: null,
        });
      }
    }

    const so = input.so !== undefined ? input.so : cursor + 1;
    if (!Number.isInteger(so) || so <= cursor) {
      return { ok: false, error: `Số ${padNumber(so)} đã qua hoặc không hợp lệ.` };
    }
    const adjErr = validateAdjacentDate(book.id, so, '', input.ngay_vb);
    if (adjErr) return { ok: false, error: adjErr };

    if (isDuplicateNumber(book.id, so, '')) {
      return { ok: false, error: `Số ${padNumber(so)} đã tồn tại trong sổ, vui lòng thử lại.` };
    }
    const kyHieuAuto = kyHieuTuDong(book, so, '', input.loai_vb_ten);
    const trung = loiTrungKyHieu(book, input.ky_hieu?.trim() || kyHieuAuto);
    if (trung) return { ok: false, error: trung };
    const newDoc = buildOutgoingDoc(book, so, '', input, kyHieuAuto, false, '');

    // Nếu chọn số nhảy cóc, các số nhỏ hơn chưa dùng đưa vào số trống của ngày hiện tại
    for (let k = cursor + 1; k < so; k++) {
      const exists =
        state.vanBans.some((v) => v.so_vb_id === book.id && v.so === k && !v.hau_to) ||
        state.soTrongs.some((st) => st.so_vb_id === book.id && st.so === k);
      if (!exists) {
        autoBlanks.push({
          id: generateId('st'),
          so_vb_id: book.id,
          so: k,
          ngay_giu: input.ngay_vb,
          trang_thai: 'TRONG',
          nguon: 'THU_CONG',
          ly_do: `Số trống tự động khi chọn số ${padNumber(so)}/${book.nam}`,
          van_ban_id: null,
        });
      }
    }
    cursor = Math.max(cursor, so);

    // 2. Khi lấy số lần đầu của một ngày mới (không phải Chủ nhật), tự động thêm 3 số trống cho ngày đó
    const hasActivityOnTargetDate =
      state.vanBans.some((v) => v.so_vb_id === book.id && v.ngay_vb === input.ngay_vb) ||
      state.soTrongs.some((st) => st.so_vb_id === book.id && st.ngay_giu === input.ngay_vb);
    if (!hasActivityOnTargetDate && !isSunday(input.ngay_vb) && soTrongCount > 0) {
      for (let i = 1; i <= soTrongCount; i++) {
        cursor += 1;
        autoBlanks.push({
          id: generateId('st'),
          so_vb_id: book.id,
          so: cursor,
          ngay_giu: input.ngay_vb,
          trang_thai: 'TRONG',
          nguon: 'MAC_DINH',
          van_ban_id: null,
        });
      }
    }

    const newLog: NhatKy = {
      id: generateId('log'),
      nguoi_dung_id: currentUser!.id,
      nguoi_dung_ten: currentUser!.ho_ten,
      hanh_dong: 'CAP_SO_DI',
      doi_tuong_loai: 'VAN_BAN',
      doi_tuong_id: newDoc.id,
      mo_ta:
        autoBlanks.length > 0
          ? `Cấp số văn bản đi ${newDoc.ky_hieu} (tự động tạo ${autoBlanks.length} số trống)`
          : `Cấp số văn bản đi ${newDoc.ky_hieu}`,
      du_lieu_cu: null,
      du_lieu_moi: {
        so: newDoc.so,
        ky_hieu: newDoc.ky_hieu,
        trang_thai: 'DA_CAP_SO',
        so_trong_tu_dong: autoBlanks.length,
      },
      thoi_gian: nowIso(),
    };

    const nextLatestDate =
      !book.ngay_cap_gan_nhat || input.ngay_vb > book.ngay_cap_gan_nhat
        ? input.ngay_vb
        : book.ngay_cap_gan_nhat;
    const nextChotDate =
      !book.ngay_da_chot || input.ngay_vb > book.ngay_da_chot
        ? input.ngay_vb
        : book.ngay_da_chot;

    setState((prev) => ({
      ...prev,
      soVbs: prev.soVbs.map((s) =>
        s.id === book.id
          ? { ...s, so_hien_tai: Math.max(s.so_hien_tai, cursor), ngay_cap_gan_nhat: nextLatestDate, ngay_da_chot: nextChotDate }
          : s
      ),
      soTrongs: autoBlanks.length > 0 ? [...prev.soTrongs, ...autoBlanks] : prev.soTrongs,
      vanBans: [newDoc, ...prev.vanBans],
      logs: [newLog, ...prev.logs],
    }));

    return { ok: true, doc: newDoc };
  };

  // Dùng số trống: chọn đúng số trống của ngày văn bản, hoàn thành thông tin như lấy số thường
  const issueBlankNumber = (input: IssueBlankInput) => {
    const invalid = validateOutgoingInput(input);
    if (invalid) return { ok: false, error: invalid };
    const blank = state.soTrongs.find(
      (st) => st.id === input.so_trong_id && st.trang_thai === 'TRONG'
    );
    if (!blank) return { ok: false, error: 'Số trống không tồn tại hoặc đã được sử dụng.' };
    const found = getOutgoingBook(blank.so_vb_id, input.ngay_vb);
    if ('error' in found) return { ok: false, error: found.error };
    const book = found.book;
    // Số trống chỉ được dùng đúng ngày của nó, không kéo số của ngày cũ sang ngày mới (sẽ làm lệch thứ tự số/ngày)
    if (blank.ngay_giu !== input.ngay_vb) {
      return {
        ok: false,
        error: `Số trống ${padNumber(blank.so)} thuộc ngày ${formatDateVN(blank.ngay_giu)}, chỉ được dùng cho ngày văn bản này. Ngày ${formatDateVN(input.ngay_vb)} sẽ tự lấy số kế tiếp.`,
      };
    }
    const adjErr = validateAdjacentDate(book.id, blank.so, '', input.ngay_vb, blank.id);
    if (adjErr) return { ok: false, error: adjErr };
    if (isDuplicateNumber(book.id, blank.so, '')) {
      return { ok: false, error: `Số ${padNumber(blank.so)} đã được gắn với văn bản khác.` };
    }

    const kyHieuAuto = kyHieuTuDong(book, blank.so, '', input.loai_vb_ten);
    const trung = loiTrungKyHieu(book, input.ky_hieu?.trim() || kyHieuAuto);
    if (trung) return { ok: false, error: trung };
    const newDoc = buildOutgoingDoc(book, blank.so, '', input, kyHieuAuto, true, blank.ly_do || '');

    const newLog: NhatKy = {
      id: generateId('log'),
      nguoi_dung_id: currentUser!.id,
      nguoi_dung_ten: currentUser!.ho_ten,
      hanh_dong: 'LAY_SO_TRONG',
      doi_tuong_loai: 'VAN_BAN',
      doi_tuong_id: newDoc.id,
      mo_ta: `Dùng số trống ${newDoc.ky_hieu} (ngày ${blank.ngay_giu})`,
      du_lieu_cu: { trang_thai_so_trong: 'TRONG' },
      du_lieu_moi: { trang_thai_so_trong: 'DA_DUNG', ky_hieu: newDoc.ky_hieu },
      thoi_gian: nowIso(),
    };

    // Dùng số trống không làm thay đổi bộ đếm so_hien_tai của sổ
    setState((prev) => ({
      ...prev,
      soTrongs: prev.soTrongs.map((st) =>
        st.id === blank.id
          ? { ...st, ngay_giu: input.ngay_vb, trang_thai: 'DA_DUNG', van_ban_id: newDoc.id }
          : st
      ),
      vanBans: [newDoc, ...prev.vanBans],
      logs: [newLog, ...prev.logs],
    }));

    return { ok: true, doc: newDoc };
  };

  // Số trống chủ động: người tạo cách thêm thủ công (tối đa 5 số mỗi lần, bắt buộc lý do)
  const addManualBlanks = (soVbId: string, count: number, lyDo: string) => {
    if (!currentUser || !canManageBlanks()) {
      return { ok: false, error: 'Vai trò của bạn không được cách số trống.' };
    }
    if (!lyDo.trim()) return { ok: false, error: 'Bắt buộc nhập lý do.' };
    if (!Number.isInteger(count) || count < 1 || count > MAX_MANUAL_BLANKS) {
      return { ok: false, error: `Số lượng phải từ 1 đến ${MAX_MANUAL_BLANKS}.` };
    }
    const found = getOutgoingBook(soVbId, state.config.ngay_he_thong);
    if ('error' in found) return { ok: false, error: found.error };
    const book = found.book;
    // Số trống thêm tay phải nằm sau số cuối của sổ nên ngày không được nhỏ hơn ngày của số cuối
    const homNay = [state.config.ngay_he_thong, getLastBookDate(book) || ''].sort().pop() as string;

    const counter = book.so_hien_tai;
    const manual: SoTrong[] = [];
    for (let i = 1; i <= count; i++) {
      manual.push({
        id: `st_${book.id}_${counter + i}`,
        so_vb_id: book.id,
        so: counter + i,
        ngay_giu: homNay,
        trang_thai: 'TRONG',
        van_ban_id: null,
        ly_do: lyDo.trim(),
        nguon: 'THU_CONG',
      });
    }
    const newLog: NhatKy = {
      id: generateId('log'),
      nguoi_dung_id: currentUser.id,
      nguoi_dung_ten: currentUser.ho_ten,
      hanh_dong: 'CACH_SO_TRONG',
      doi_tuong_loai: 'SO_TRONG',
      doi_tuong_id: book.id,
      mo_ta: `Cách thêm ${count} số trống (${padNumber(counter + 1)}–${padNumber(counter + count)}) trong sổ "${book.ten}" — Lý do: ${lyDo.trim()}`,
      du_lieu_cu: { so_hien_tai: book.so_hien_tai },
      du_lieu_moi: { so_hien_tai: counter + count, so_luong: count, ly_do: lyDo.trim() },
      thoi_gian: nowIso(),
    };
    setState((prev) => ({
      ...prev,
      soVbs: prev.soVbs.map((s) =>
        s.id === book.id ? { ...s, so_hien_tai: counter + count, ngay_cap_gan_nhat: homNay } : s
      ),
      soTrongs: [...prev.soTrongs, ...manual],
      logs: [newLog, ...prev.logs],
    }));
    return { ok: true, count };
  };

  // Ngày đã qua hết số trống (hoặc ngày đó chưa lấy số nào): chèn a, b, c sau số gần nhất trước đó
  const issueSubNumber = (input: IssueSubNumberInput) => {
    if (!currentUser || !canManageBlanks()) {
      return { ok: false, error: 'Vai trò của bạn không được chèn số phụ (a, b, c).' };
    }
    if (!input.ly_do.trim()) return { ok: false, error: 'Bắt buộc nhập lý do chèn số phụ.' };
    const invalid = validateOutgoingInput(input);
    if (invalid) return { ok: false, error: invalid };
    if (input.ngay_vb >= state.config.ngay_he_thong) {
      return { ok: false, error: 'Hôm nay vẫn còn số kế tiếp, không cần chèn số phụ.' };
    }
    const found = getOutgoingBook(input.so_vb_id, input.ngay_vb);
    if ('error' in found) return { ok: false, error: found.error };
    const book = found.book;
    if (getFreeBlanksForDate(book.id, input.ngay_vb).length > 0) {
      return { ok: false, error: 'Ngày này vẫn còn số trống — hãy dùng số trống trước khi chèn số phụ.' };
    }
    const soGoc = getSubBase(book.id, input.ngay_vb);
    if (soGoc === null) {
      return { ok: false, error: 'Sổ chưa có số nào từ ngày này trở về trước để chèn số phụ.' };
    }
    const hauTo = getNextSubSuffix(book.id, soGoc);
    if (isDuplicateNumber(book.id, soGoc, hauTo)) {
      return { ok: false, error: 'Số phụ đã tồn tại.' };
    }
    const kyHieuAuto = kyHieuTuDong(book, soGoc, hauTo, input.loai_vb_ten);
    const trung = loiTrungKyHieu(book, input.ky_hieu?.trim() || kyHieuAuto);
    if (trung) return { ok: false, error: trung };
    const newDoc = buildOutgoingDoc(book, soGoc, hauTo, input, kyHieuAuto, false, input.ly_do.trim());
    const newLog: NhatKy = {
      id: generateId('log'),
      nguoi_dung_id: currentUser.id,
      nguoi_dung_ten: currentUser.ho_ten,
      hanh_dong: 'CAP_SO_PHU',
      doi_tuong_loai: 'VAN_BAN',
      doi_tuong_id: newDoc.id,
      mo_ta: `Chèn số phụ ${padNumber(soGoc, hauTo)} (${newDoc.ky_hieu}) — Lý do: ${input.ly_do.trim()}`,
      du_lieu_cu: null,
      du_lieu_moi: { so: soGoc, hau_to: hauTo, ky_hieu: newDoc.ky_hieu, ly_do: input.ly_do.trim() },
      thoi_gian: nowIso(),
    };
    setState((prev) => ({
      ...prev,
      vanBans: [newDoc, ...prev.vanBans],
      logs: [newLog, ...prev.logs],
    }));
    return { ok: true, doc: newDoc };
  };

  /** Kiểm tra và ghi toàn bộ file vào IndexedDB trước, để không có số nào trỏ tới file chưa lưu được. */
  const luuTep = async (
    files: File[],
    doc: Pick<VanBan, 'id' | 'ngay_vb' | 'ky_hieu' | 'trich_yeu'>,
    phienBanTruoc = 0
  ): Promise<{ atts: TepDinhKem[]; error?: string }> => {
    const loi = files.map(checkFile).find(Boolean);
    if (loi) return { atts: [], error: loi };
    const atts = files.map((file, i): TepDinhKem => ({
      id: generateId('att'),
      van_ban_id: doc.id,
      ten_file: buildAutoFileName(doc.ngay_vb, doc.ky_hieu, doc.trich_yeu, file.name),
      ten_goc: file.name,
      loai_mime: file.type || 'application/octet-stream',
      kich_thuoc: file.size,
      phien_ban: phienBanTruoc + i + 1,
      nguoi_tai: currentUser!.id,
      nguoi_tai_ten: currentUser!.ho_ten,
      ngay_tai: nowIso(),
    }));
    try {
      for (let i = 0; i < files.length; i++) await saveFile(atts[i].id, files[i]);
    } catch {
      return { atts: [], error: 'Trình duyệt không lưu được file scan (hết dung lượng hoặc đang ở chế độ ẩn danh).' };
    }
    return { atts };
  };

  // Register Incoming Document
  const issueIncomingDoc = async (input: IssueIncomingInput) => {
    if (!currentUser || !canRegisterIncoming()) {
      return { ok: false, error: 'Chỉ Văn thư hoặc Admin được vào sổ văn bản đến.' };
    }
    const book = state.soVbs.find((s) => s.id === input.so_vb_id && s.huong === 'DEN');
    if (!book || book.trang_thai !== 'DANG_DUNG') {
      return { ok: false, error: 'Sổ văn bản đến không hợp lệ.' };
    }
    const homNay = state.config.ngay_he_thong;
    const ngayDen = input.ngay_den || homNay;
    if (!ngayDen || ngayDen > homNay) {
      return { ok: false, error: 'Ngày đến không hợp lệ hoặc vượt quá ngày hôm nay.' };
    }
    if (Number(ngayDen.slice(0, 4)) !== book.nam) {
      return { ok: false, error: `Sổ "${book.ten}" chỉ nhận văn bản đến trong năm ${book.nam}.` };
    }
    if (!input.ngay_vb || input.ngay_vb > ngayDen) {
      return { ok: false, error: 'Ngày văn bản gốc không hợp lệ hoặc sau ngày đến.' };
    }
    if (!input.ky_hieu.trim() || !input.noi_gui.trim() || !input.trich_yeu.trim()) {
      return { ok: false, error: 'Vui lòng nhập đủ số ký hiệu, nơi gửi và trích yếu.' };
    }
    const docId = generateId('vb');
    const { atts: newAtts, error: loiTep } = await luuTep(input.files ?? [], { ...input, id: docId });
    if (loiTep) return { ok: false, error: loiTep };
    // Đọc lại bộ đếm sau khi ghi file xong
    const nextSo = (latest.current.soVbs.find((s) => s.id === book.id) ?? book).so_hien_tai + 1;

    const newDoc: VanBan = {
      id: docId,
      so_vb_id: book.id,
      so: nextSo,
      hau_to: '',
      ky_hieu: input.ky_hieu.trim(),
      loai_vb_ten: input.loai_vb_ten,
      danh_muc: 'Văn bản đến',
      thu_muc_luu: `${book.nam}/VanBanDen/${toPascal(input.loai_vb_ten) || 'Khac'}`,
      ngay_vb: input.ngay_vb,
      ngay_den: ngayDen,
      trich_yeu: input.trich_yeu.trim(),
      nguoi_ky: input.nguoi_ky.trim(),
      noi_gui: input.noi_gui.trim(),
      noi_nhan: input.noi_nhan,
      ghi_chu: input.ghi_chu.trim(),
      ly_do: '',
      trang_thai: newAtts.length > 0 ? 'DA_CO_SCAN' : 'DA_CAP_SO',
      la_mat: input.la_mat,
      la_so_trong: false,
      nguoi_tao: currentUser.id,
      nguoi_tao_ten: currentUser.ho_ten,
      ngay_tao: nowIso(),
    };

    const recipientUsers = state.users
      .filter((u) => input.noi_nhan.includes(u.phong_ban) || input.noi_nhan.includes(u.ho_ten) || u.vai_tro === 'LANH_DAO')
      .map((u) => u.id);

    const newNotif: ThongBao = {
      id: generateId('tb'),
      nguoi_nhan_ids: recipientUsers,
      phong_ban_nhan: input.noi_nhan,
      tieu_de: `Văn bản đến mới — Số đến ${nextSo}`,
      noi_dung: `${input.ky_hieu} từ ${input.noi_gui}: "${input.trich_yeu.slice(0, 90)}"`,
      van_ban_id: newDoc.id,
      da_doc_boi: [],
      thoi_gian: nowIso(),
      loai: 'INFO',
    };

    const newLog: NhatKy = {
      id: generateId('log'),
      nguoi_dung_id: currentUser.id,
      nguoi_dung_ten: currentUser.ho_ten,
      hanh_dong: 'VAO_SO_DEN',
      doi_tuong_loai: 'VAN_BAN',
      doi_tuong_id: newDoc.id,
      mo_ta: `Vào sổ văn bản đến Số ${nextSo} (${input.ky_hieu} — ${input.noi_gui})`,
      du_lieu_cu: null,
      du_lieu_moi: { so: nextSo, ky_hieu: input.ky_hieu, noi_gui: input.noi_gui, noi_nhan: input.noi_nhan },
      thoi_gian: nowIso(),
    };

    setState((prev) => ({
      ...prev,
      soVbs: prev.soVbs.map((s) =>
        s.id === book.id
          ? {
              ...s,
              so_hien_tai: nextSo,
              ngay_cap_gan_nhat: !s.ngay_cap_gan_nhat || ngayDen > s.ngay_cap_gan_nhat ? ngayDen : s.ngay_cap_gan_nhat,
            }
          : s
      ),
      vanBans: [newDoc, ...prev.vanBans],
      attachments: [...newAtts, ...prev.attachments],
      notifications: [newNotif, ...prev.notifications],
      logs: [newLog, ...prev.logs],
    }));

    return { ok: true, doc: newDoc };
  };

  // Thêm mới Danh mục / Mục hồ sơ cho văn bản nội bộ
  const addDanhMuc = (ten: string) => {
    const clean = ten.trim();
    if (!clean) return { ok: false, error: 'Vui lòng nhập tên danh mục / mục hồ sơ.' };
    const all = [...DANH_MUC_VAN_BAN, ...state.danhMucTuTao];
    const existed = all.find((c) => c.toLowerCase() === clean.toLowerCase());
    if (existed) return { ok: false, error: `Danh mục "${existed}" đã tồn tại.` };
    setState((prev) => ({
      ...prev,
      danhMucTuTao: [...prev.danhMucTuTao, clean],
    }));
    addToast(`Đã thêm danh mục "${clean}".`, 'success');
    return { ok: true, ten: clean };
  };

  // Thêm mới Loại hồ sơ gốc
  const addLoaiHoSo = (ten: string) => {
    const clean = ten.trim();
    if (!clean) return { ok: false, error: 'Vui lòng nhập tên loại hồ sơ.' };
    const active = [
      ...LOAI_HO_SO_GOC.filter((c) => !state.loaiHoSoAn.includes(c)),
      ...state.loaiHoSoTuTao,
    ];
    const existed = active.find((c) => c.toLowerCase() === clean.toLowerCase());
    if (existed) return { ok: false, error: `Loại hồ sơ "${existed}" đã tồn tại.` };
    const hiddenBuiltin = LOAI_HO_SO_GOC.find((c) => c.toLowerCase() === clean.toLowerCase());
    setState((prev) => ({
      ...prev,
      loaiHoSoAn: hiddenBuiltin ? prev.loaiHoSoAn.filter((c) => c !== hiddenBuiltin) : prev.loaiHoSoAn,
      loaiHoSoTuTao: hiddenBuiltin ? prev.loaiHoSoTuTao : [...prev.loaiHoSoTuTao, clean],
    }));
    const finalName = hiddenBuiltin || clean;
    addToast(`Đã thêm loại hồ sơ "${finalName}".`, 'success');
    return { ok: true, ten: finalName };
  };

  // Xóa Loại hồ sơ gốc khỏi danh sách chọn
  const deleteLoaiHoSo = (ten: string) => {
    const active = [
      ...LOAI_HO_SO_GOC.filter((c) => !state.loaiHoSoAn.includes(c)),
      ...state.loaiHoSoTuTao,
    ];
    if (active.length <= 1) {
      return { ok: false, error: 'Cần giữ lại ít nhất 1 loại hồ sơ.' };
    }
    const isBuiltin = LOAI_HO_SO_GOC.includes(ten);
    setState((prev) => ({
      ...prev,
      loaiHoSoTuTao: prev.loaiHoSoTuTao.filter((c) => c !== ten),
      loaiHoSoAn: isBuiltin && !prev.loaiHoSoAn.includes(ten) ? [...prev.loaiHoSoAn, ten] : prev.loaiHoSoAn,
    }));
    addToast(`Đã xóa loại hồ sơ "${ten}".`, 'success');
    return { ok: true };
  };

  // Lưu văn bản nội bộ (Quy trình, Quy định, Hợp đồng, HĐQT, Giấy chứng nhận...)
  const createInternalDoc = async (input: CreateInternalDocInput) => {
    if (!currentUser) return { ok: false, error: 'Chưa đăng nhập.' };
    if (!input.ky_hieu.trim() || !input.trich_yeu.trim()) {
      return { ok: false, error: 'Vui lòng nhập số ký hiệu và trích yếu nội dung.' };
    }
    if (!input.ngay_vb) return { ok: false, error: 'Ngày văn bản không hợp lệ.' };
    const trung = state.vanBans.find(
      (v) => v.trang_thai !== 'DA_HUY' && v.danh_muc !== 'Văn bản đến' && v.ky_hieu.toLowerCase() === input.ky_hieu.trim().toLowerCase()
    );
    if (trung) return { ok: false, error: `Số ký hiệu ${trung.ky_hieu} đã được lưu: "${trung.trich_yeu}".` };
    const docId = generateId('vb_nb');
    const { atts: newAtts, error: loiTep } = await luuTep(input.files ?? [], { ...input, id: docId, ky_hieu: input.ky_hieu.trim() });
    if (loiTep) return { ok: false, error: loiTep };
    const year = input.ngay_vb.slice(0, 4);
    const newDoc: VanBan = {
      id: docId,
      so_vb_id: '',
      so: input.so || 0,
      hau_to: '',
      ky_hieu: input.ky_hieu.trim(),
      loai_vb_ten: input.loai_vb_ten,
      danh_muc: input.danh_muc,
      thu_muc_luu: `${year}/${toPascal(input.danh_muc) || 'Khac'}/${toPascal(input.loai_vb_ten) || 'Khac'}`,
      ngay_vb: input.ngay_vb,
      ngay_den: null,
      trich_yeu: input.trich_yeu.trim(),
      nguoi_ky: input.nguoi_ky.trim(),
      noi_gui: input.noi_gui.trim(),
      noi_nhan: input.noi_nhan,
      ghi_chu: input.ghi_chu.trim(),
      ly_do: '',
      trang_thai: newAtts.length > 0 ? 'DA_CO_SCAN' : 'DA_CAP_SO',
      la_mat: input.la_mat,
      la_so_trong: false,
      nguoi_tao: currentUser.id,
      nguoi_tao_ten: currentUser.ho_ten,
      ngay_tao: nowIso(),
    };
    const newLog: NhatKy = {
      id: generateId('log'),
      nguoi_dung_id: currentUser.id,
      nguoi_dung_ten: currentUser.ho_ten,
      hanh_dong: 'LUU_VB_NOI_BO',
      doi_tuong_loai: 'VAN_BAN',
      doi_tuong_id: newDoc.id,
      mo_ta: `Lưu văn bản nội bộ ${newDoc.ky_hieu} vào thư mục ${newDoc.thu_muc_luu}`,
      du_lieu_cu: null,
      du_lieu_moi: { danh_muc: newDoc.danh_muc, ky_hieu: newDoc.ky_hieu },
      thoi_gian: nowIso(),
    };
    setState((prev) => ({
      ...prev,
      vanBans: [newDoc, ...prev.vanBans],
      attachments: [...newAtts, ...prev.attachments],
      logs: [newLog, ...prev.logs],
    }));
    addToast(`Đã lưu văn bản nội bộ ${newDoc.ky_hieu}.`, 'success');
    return { ok: true, doc: newDoc };
  };

  // ===== THEO DÕI BẢN LƯU HỒ SƠ GỐC =====
  const loi = (error: string): KetQua => ({ ok: false, error });
  const soLuongHopLe = (s: SoLuongHoSo) =>
    [s.ban_chinh, s.phu_luc, s.so_trang].every((n) => Number.isInteger(n) && n >= 0) && s.ban_chinh + s.phu_luc > 0;

  const luuBanMem = async (hs: Pick<HoSoGoc, 'ngay_ban_hanh' | 'so_ky_hieu_goc' | 'ten_ho_so'>, file: File, meta: BanMemMeta) => {
    const bm: BanMemHoSoGoc = {
      id: generateId('bm'),
      ten_file: buildAutoFileName(
        hs.ngay_ban_hanh || state.config.ngay_he_thong,
        hs.so_ky_hieu_goc,
        `${hs.ten_ho_so.slice(0, 40)} ${meta.loai_ban === 'BAN_SCAN_GOC' ? 'Ban scan ho so goc' : meta.phien_ban}`,
        file.name
      ),
      ten_goc: file.name,
      loai_mime: file.type || 'application/octet-stream',
      phien_ban: meta.phien_ban.trim(),
      loai_ban: meta.loai_ban,
      la_pdf_a: await isPdfA(file),
      ngay_scan: state.config.ngay_he_thong,
      nguoi_doi_chieu: meta.nguoi_doi_chieu.trim(),
      kich_thuoc: file.size,
      ghi_chu: meta.ghi_chu.trim(),
    };
    await saveFile(bm.id, file);
    return bm;
  };

  const createHoSoGoc = async (input: CreateHoSoGocInput) => {
    if (!currentUser || !canManageHoSoGoc()) return loi('Chỉ Văn thư hoặc Admin được nhập kho hồ sơ gốc.');
    if (!input.so_ky_hieu_goc.trim() || !input.loai_ho_so.trim() || !input.ten_ho_so.trim()) {
      return loi('Vui lòng nhập số hiệu / ký hiệu văn bản gốc, loại hồ sơ và tên hồ sơ.');
    }
    if (!input.ngay_ban_hanh) return loi('Vui lòng nhập ngày ban hành.');
    if (!input.thoi_han_luu_tru.trim()) return loi('Vui lòng chọn thời hạn lưu trữ.');
    if (!input.vi_tri.co_so.trim()) return loi('Vui lòng nhập cơ sở / chi nhánh lưu trữ.');
    if (input.ngay_hieu_luc && input.ngay_hieu_luc < input.ngay_ban_hanh) {
      return loi('Ngày hiệu lực không được trước ngày ban hành.');
    }
    const loiTep = input.files.map(checkFile).find(Boolean);
    if (loiTep) return loi(loiTep);

    const safeNum = (n: number) => (Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0);
    const soLuongSafe: SoLuongHoSo = {
      ban_chinh: safeNum(input.so_luong.ban_chinh),
      phu_luc: safeNum(input.so_luong.phu_luc),
      so_trang: safeNum(input.so_luong.so_trang),
    };

    const banMems: BanMemHoSoGoc[] = [];
    try {
      for (const [i, file] of input.files.entries()) {
        banMems.push(
          await luuBanMem(input, file, {
            phien_ban: i === 0 ? 'v1.0' : `Phụ lục ${padNumber(i)}`,
            loai_ban: i === 0 ? 'BAN_SCAN_GOC' : 'PHU_LUC',
            nguoi_doi_chieu: input.nguoi_doi_chieu,
            ghi_chu: '',
          })
        );
      }
    } catch {
      return loi('Trình duyệt không lưu được file scan.');
    }

    const maxSeq = latest.current.hoSoGocs.reduce((m, h) => {
      const match = h.ma_ho_so.match(/(\d+)\s*$/);
      return Math.max(m, match ? Number(match[1]) : 0);
    }, 0);
    const hoSo: HoSoGoc = {
      id: generateId('hsg'),
      ma_ho_so: `C${String(maxSeq + 1).padStart(3, '0')}`,
      so_ky_hieu_goc: input.so_ky_hieu_goc.trim(),
      ten_ho_so: input.ten_ho_so.trim(),
      loai_ho_so: input.loai_ho_so,
      doi_tac: input.doi_tac.trim(),
      ngay_ban_hanh: input.ngay_ban_hanh,
      ngay_hieu_luc: input.ngay_hieu_luc,
      gia_tri_luu_tru: input.gia_tri_luu_tru.trim(),
      thoi_han_luu_tru: input.thoi_han_luu_tru.trim(),
      so_luong: soLuongSafe,
      trang_thai: 'DANG_LUU_KHO',
      la_mat: input.la_mat,
      vi_tri: input.vi_tri,
      ban_mems: banMems,
      ghi_chu: input.ghi_chu.trim(),
      nguoi_tao: currentUser.ho_ten,
      ngay_tao: nowIso(),
      van_ban_id: input.van_ban_id,
    };
    const log = taoLog('NHAP_HO_SO_GOC', 'HO_SO_GOC', hoSo.id, `Nhập kho hồ sơ gốc ${hoSo.ma_ho_so} (${hoSo.so_ky_hieu_goc}) — ${soLuongText(hoSo.so_luong)}`);
    setState((prev) => ({ ...prev, hoSoGocs: [hoSo, ...prev.hoSoGocs], logs: [log, ...prev.logs] }));
    addToast(`Đã nhập kho hồ sơ gốc ${hoSo.ma_ho_so}.`, 'success');
    return { ok: true, hoSo };
  };

  const suaHoSo = (id: string, patch: (h: HoSoGoc) => Partial<HoSoGoc>, log: NhatKy) =>
    setState((prev) => ({
      ...prev,
      hoSoGocs: prev.hoSoGocs.map((h) => (h.id === id ? { ...h, ...patch(h) } : h)),
      logs: [log, ...prev.logs],
    }));

  /** Cập nhật phiếu, hồ sơ và nhật ký trong cùng một lần để trạng thái không lệch nhau. */
  const suaPhieu = (phieu: PhieuMuonTra, patch: Partial<PhieuMuonTra>, log: NhatKy, trangThaiHoSo?: TrangThaiLuuHoSo) =>
    setState((prev) => ({
      ...prev,
      phieuMuonTras: prev.phieuMuonTras.map((p) => (p.id === phieu.id ? { ...p, ...patch } : p)),
      hoSoGocs: trangThaiHoSo
        ? prev.hoSoGocs.map((h) => (h.id === phieu.ho_so_id ? { ...h, trang_thai: trangThaiHoSo } : h))
        : prev.hoSoGocs,
      logs: [log, ...prev.logs],
    }));

  const uploadHoSoBanMem = async (hoSoId: string, file: File, meta: BanMemMeta) => {
    const hs = state.hoSoGocs.find((h) => h.id === hoSoId);
    if (!hs || !canManageHoSoGoc()) return loi('Chỉ Văn thư hoặc Admin được bổ sung bản mềm.');
    if (!meta.phien_ban.trim() || !meta.nguoi_doi_chieu.trim()) return loi('Vui lòng nhập phiên bản và người đối chiếu.');
    const loiTep = checkFile(file);
    if (loiTep) return loi(loiTep);
    let bm: BanMemHoSoGoc;
    try {
      bm = await luuBanMem(hs, file, meta);
    } catch {
      return loi('Trình duyệt không lưu được file scan.');
    }
    suaHoSo(hs.id, (h) => ({ ban_mems: [bm, ...h.ban_mems] }), taoLog('BO_SUNG_BAN_MEM', 'HO_SO_GOC', hs.id, `Bổ sung bản mềm "${bm.phien_ban}" cho ${hs.ma_ho_so}, đối chiếu: ${bm.nguoi_doi_chieu}`));
    addToast(`Đã bổ sung bản mềm "${bm.phien_ban}".`, 'success');
    return { ok: true };
  };

  const capNhatViTri = (hoSoId: string, viTri: ViTriLuuTru) => {
    const hs = state.hoSoGocs.find((h) => h.id === hoSoId);
    if (!hs || !canManageHoSoGoc()) return loi('Chỉ Văn thư hoặc Admin được đổi vị trí lưu.');
    if (Object.values(viTri).some((v) => !v.trim())) return loi('Vui lòng nhập đủ vị trí lưu trữ.');
    suaHoSo(hs.id, () => ({ vi_tri: viTri }), taoLog('DOI_VI_TRI', 'HO_SO_GOC', hs.id, `Đổi vị trí lưu ${hs.ma_ho_so}: ${viTri.tu_so}, ${viTri.ngan_ke}, ${viTri.ma_hop}`));
    return { ok: true };
  };

  const doiTrangThaiHoSo = (hoSoId: string, trangThai: Exclude<TrangThaiLuuHoSo, 'DANG_CHO_MUON'>, lyDo: string) => {
    const hs = state.hoSoGocs.find((h) => h.id === hoSoId);
    if (!hs || !canManageHoSoGoc()) return loi('Chỉ Văn thư hoặc Admin được đổi trạng thái hồ sơ.');
    if (!lyDo.trim()) return loi('Bắt buộc ghi rõ lý do hoặc đơn vị nhận.');
    const phieu = phieuDangMo(state.phieuMuonTras, hs.id);
    if (trangThai === 'DA_THANH_LY' && (phieu || hs.trang_thai !== 'DANG_LUU_KHO')) {
      return loi('Chỉ thanh lý / bàn giao ra ngoài khi hồ sơ đang lưu kho và không có phiếu mượn đang mở.');
    }
    if (trangThai === 'DANG_LUU_KHO' && hs.trang_thai !== 'BAO_MAT') return loi('Hồ sơ đang mượn phải làm thủ tục trả.');
    const log = taoLog('DOI_TRANG_THAI_HSG', 'HO_SO_GOC', hs.id, `${hs.ma_ho_so}: ${{ DANG_LUU_KHO: 'Tìm thấy, nhập lại kho', DA_THANH_LY: 'Thanh lý / bàn giao ra ngoài', BAO_MAT: 'Báo mất / thất lạc' }[trangThai]} — ${lyDo.trim()}`);
    setState((prev) => ({
      ...prev,
      hoSoGocs: prev.hoSoGocs.map((h) =>
        h.id === hs.id ? { ...h, trang_thai: trangThai, ly_do_trang_thai: trangThai === 'DANG_LUU_KHO' ? '' : lyDo.trim() } : h
      ),
      phieuMuonTras: phieu
        ? prev.phieuMuonTras.map((p) => (p.id === phieu.id ? { ...p, trang_thai: p.trang_thai === 'DANG_MUON' ? 'BAO_MAT' : 'DA_HUY' } : p))
        : prev.phieuMuonTras,
      logs: [log, ...prev.logs],
    }));
    return { ok: true };
  };

  const createPhieuMuon = (input: CreatePhieuMuonInput) => {
    if (!currentUser) return loi('Chưa đăng nhập.');
    const hs = state.hoSoGocs.find((h) => h.id === input.ho_so_id);
    if (!hs || !canViewHoSo(hs)) return loi('Không tìm thấy hồ sơ gốc.');
    if (phieuDangMo(state.phieuMuonTras, hs.id)) return loi('Hồ sơ đang có phiếu mượn chưa kết thúc.');
    if (hs.trang_thai !== 'DANG_LUU_KHO') return loi('Hồ sơ không ở trạng thái Đang lưu kho.');
    const nguoiMuon = state.users.find((u) => u.id === (canManageHoSoGoc() ? input.nguoi_muon_id : currentUser.id) && u.dang_hoat_dong);
    if (!nguoiMuon) return loi('Vui lòng chọn người mượn.');
    if (!input.muc_dich.trim()) return loi('Vui lòng nhập mục đích mượn.');
    if (!input.han_tra || input.han_tra < state.config.ngay_he_thong) return loi('Hạn trả phải từ hôm nay trở đi.');
    const phieu: PhieuMuonTra = {
      id: generateId('pm'),
      ho_so_id: hs.id,
      nguoi_muon_id: nguoiMuon.id,
      nguoi_muon: nguoiMuon.ho_ten,
      bo_phan: nguoiMuon.phong_ban,
      ngay_yeu_cau: state.config.ngay_he_thong,
      ngay_lay: null,
      han_tra: input.han_tra,
      muc_dich: input.muc_dich.trim(),
      so_luong_giao: null,
      tinh_trang_giao: '',
      nguoi_giao_ten: '',
      thoi_gian_xac_nhan_giao: null,
      thoi_gian_xac_nhan_nhan: null,
      chuoi_chuyen_giao: [],
      kiem_tra_tra: [],
      trang_thai: 'CHO_BAN_GIAO',
      ngay_tra_thuc_te: null,
    };
    const log = taoLog('TAO_PHIEU_MUON_HSG', 'HO_SO_GOC', hs.id, `Yêu cầu mượn ${hs.ma_ho_so} cho ${phieu.nguoi_muon} (${phieu.bo_phan}), hạn trả ${formatDateVN(phieu.han_tra)}`);
    setState((prev) => ({ ...prev, phieuMuonTras: [phieu, ...prev.phieuMuonTras], logs: [log, ...prev.logs] }));
    addToast('Đã tạo phiếu mượn, chờ Văn thư bàn giao.', 'success');
    return { ok: true };
  };

  const timPhieu = (id: string, ...trangThai: PhieuMuonTra['trang_thai'][]) =>
    state.phieuMuonTras.find((p) => p.id === id && trangThai.includes(p.trang_thai));

  const huyPhieuMuon = (phieuId: string) => {
    const p = timPhieu(phieuId, 'CHO_BAN_GIAO', 'CHO_NHAN');
    if (!p) return loi('Chỉ hủy được phiếu chưa hoàn tất bàn giao.');
    if (!canManageHoSoGoc() && p.nguoi_muon_id !== currentUser?.id) return loi('Bạn không có quyền hủy phiếu này.');
    suaPhieu(p, { trang_thai: 'DA_HUY' }, taoLog('HUY_PHIEU_MUON', 'HO_SO_GOC', p.ho_so_id, `Hủy phiếu mượn của ${p.nguoi_muon}`));
    return { ok: true };
  };

  // Bàn giao 2 chiều: (1) Văn thư giao, ghi số lượng và tình trạng; (2) chính người mượn xác nhận đã nhận
  const xacNhanGiao = (phieuId: string, soLuong: SoLuongHoSo, tinhTrang: string) => {
    if (!currentUser || !canManageHoSoGoc()) return loi('Chỉ Văn thư hoặc Admin được bàn giao hồ sơ.');
    const p = timPhieu(phieuId, 'CHO_BAN_GIAO');
    if (!p) return loi('Phiếu không ở trạng thái chờ bàn giao.');
    if (!soLuongHopLe(soLuong) || !tinhTrang.trim()) return loi('Vui lòng ghi đúng số lượng và tình trạng khi giao.');
    suaPhieu(
      p,
      { trang_thai: 'CHO_NHAN', so_luong_giao: soLuong, tinh_trang_giao: tinhTrang.trim(), nguoi_giao_ten: currentUser.ho_ten, thoi_gian_xac_nhan_giao: nowIso() },
      taoLog('BAN_GIAO_HSG', 'HO_SO_GOC', p.ho_so_id, `Bên giao xác nhận: ${soLuongText(soLuong)} — ${tinhTrang.trim()}`)
    );
    addToast(`Đã xác nhận giao. Chờ ${p.nguoi_muon} xác nhận nhận.`, 'success');
    return { ok: true };
  };

  const xacNhanNhan = (phieuId: string) => {
    const p = timPhieu(phieuId, 'CHO_NHAN');
    if (!p) return loi('Phiếu chưa được Văn thư bàn giao.');
    if (p.nguoi_muon_id !== currentUser?.id) return loi(`Chỉ ${p.nguoi_muon} mới xác nhận nhận được.`);
    suaPhieu(
      p,
      { trang_thai: 'DANG_MUON', ngay_lay: state.config.ngay_he_thong, thoi_gian_xac_nhan_nhan: nowIso() },
      taoLog('NHAN_HSG', 'HO_SO_GOC', p.ho_so_id, `${p.nguoi_muon} xác nhận đã nhận đủ ${soLuongText(p.so_luong_giao)}`),
      'DANG_CHO_MUON'
    );
    addToast('Đã xác nhận nhận hồ sơ. Bàn giao 2 chiều hoàn tất.', 'success');
    return { ok: true };
  };

  const chuyenTiepHoSo = (phieuId: string, sangNguoiId: string, ghiChu: string) => {
    const p = timPhieu(phieuId, 'DANG_MUON');
    if (!p) return loi('Hồ sơ không ở trạng thái đang mượn.');
    const giu = nguoiDangGiu(p);
    if (!canManageHoSoGoc() && giu.id !== currentUser?.id) return loi('Chỉ người đang giữ hồ sơ hoặc Văn thư được chuyển tiếp.');
    if (chuyenTiepChoNhan(p)) return loi('Đang có một lần chuyển tiếp chờ xác nhận.');
    const sang = state.users.find((u) => u.id === sangNguoiId && u.dang_hoat_dong);
    if (!sang || sang.id === giu.id) return loi('Vui lòng chọn người nhận khác người đang giữ.');
    suaPhieu(
      p,
      {
        chuoi_chuyen_giao: [
          ...p.chuoi_chuyen_giao,
          {
            id: generateId('ct'),
            tu_nguoi: `${giu.ten} (${giu.bo_phan})`,
            sang_nguoi_id: sang.id,
            sang_nguoi: sang.ho_ten,
            sang_bo_phan: sang.phong_ban,
            ngay_chuyen: state.config.ngay_he_thong,
            ghi_chu: ghiChu.trim(),
            trang_thai: 'CHO_NHAN',
          },
        ],
      },
      taoLog('CHUYEN_TIEP_HSG', 'HO_SO_GOC', p.ho_so_id, `${giu.ten} chuyển tiếp cho ${sang.ho_ten} (${sang.phong_ban}), chờ xác nhận`)
    );
    addToast(`Chờ ${sang.ho_ten} xác nhận. Trước đó ${giu.ten} vẫn chịu trách nhiệm.`, 'info');
    return { ok: true };
  };

  const traLoiChuyenTiep = (phieuId: string, dongY: boolean) => {
    const p = timPhieu(phieuId, 'DANG_MUON');
    const ct = p && chuyenTiepChoNhan(p);
    if (!p || !ct) return loi('Không có lần chuyển tiếp nào chờ xác nhận.');
    const laNguoiNhan = ct.sang_nguoi_id === currentUser?.id;
    if (!laNguoiNhan && (dongY || (!canManageHoSoGoc() && nguoiDangGiu(p).id !== currentUser?.id))) {
      return loi(`Chỉ ${ct.sang_nguoi} mới xác nhận được.`);
    }
    suaPhieu(
      p,
      {
        chuoi_chuyen_giao: p.chuoi_chuyen_giao.map((c) =>
          c.id === ct.id ? { ...c, trang_thai: dongY ? 'DA_NHAN' : 'TU_CHOI', ngay_chuyen: state.config.ngay_he_thong } : c
        ),
      },
      taoLog('CHUYEN_TIEP_HSG', 'HO_SO_GOC', p.ho_so_id, dongY ? `${ct.sang_nguoi} xác nhận đã nhận chuyển tiếp` : `Hủy chuyển tiếp cho ${ct.sang_nguoi}`)
    );
    return { ok: true };
  };

  // Chỉ đưa về "Đang lưu kho" khi đủ số lượng như lúc giao và nguyên vẹn; nếu không, ghi biên bản và người mượn vẫn chịu trách nhiệm
  const returnHoSo = (input: ReturnHoSoInput) => {
    if (!currentUser || !canManageHoSoGoc()) return loi('Chỉ Văn thư hoặc Admin được kiểm tra hoàn trả.');
    const p = timPhieu(input.phieu_id, 'DANG_MUON');
    if (!p || !p.so_luong_giao) return loi('Không tìm thấy phiếu đang mượn.');
    if ([input.so_luong.ban_chinh, input.so_luong.phu_luc, input.so_luong.so_trang].some((n) => !Number.isInteger(n) || n < 0)) {
      return loi('Vui lòng nhập đủ số lượng đếm được khi trả.');
    }
    const dat = input.nguyen_ven && khopSoLuong(p.so_luong_giao, input.so_luong);
    if (!dat && !input.ghi_chu.trim()) return loi('Hồ sơ thiếu hoặc không nguyên vẹn: bắt buộc ghi rõ nội dung sai lệch.');
    const homNay = state.config.ngay_he_thong;
    const lan = { id: generateId('kt'), ngay: homNay, so_luong: input.so_luong, nguyen_ven: input.nguyen_ven, dat, nguoi_kiem_tra: currentUser.ho_ten, ghi_chu: input.ghi_chu.trim() };
    const kiem_tra_tra = [...p.kiem_tra_tra, lan];
    if (dat) {
      suaPhieu(
        p,
        {
          kiem_tra_tra,
          trang_thai: 'DA_TRA',
          ngay_tra_thuc_te: homNay,
          chuoi_chuyen_giao: p.chuoi_chuyen_giao.map((c) => (c.trang_thai === 'CHO_NHAN' ? { ...c, trang_thai: 'TU_CHOI' } : c)),
        },
        taoLog('TRA_HO_SO_GOC', 'HO_SO_GOC', p.ho_so_id, `Hoàn trả đủ, nguyên vẹn: ${soLuongText(input.so_luong)}`),
        'DANG_LUU_KHO'
      );
      addToast('Đủ số lượng, nguyên vẹn. Hồ sơ đã về kho.', 'success');
    } else {
      suaPhieu(p, { kiem_tra_tra }, taoLog('TRA_HO_SO_GOC', 'HO_SO_GOC', p.ho_so_id, `Kiểm tra trả KHÔNG ĐẠT: nhận ${soLuongText(input.so_luong)} / giao ${soLuongText(p.so_luong_giao)} — ${input.ghi_chu.trim()}`));
      addToast('Đã ghi biên bản sai lệch. Hồ sơ chưa được đưa về kho.', 'warning');
    }
    return { ok: true };
  };

  // Lập 1 phiếu mượn cho nhiều hồ sơ gốc và xuất bản cứng ngay (Văn thư thao tác thay vì nhân viên đăng nhập)
  const createPhieuMuonNhieu = async (input: CreatePhieuMuonNhieuInput) => {
    if (!currentUser || !canManageHoSoGoc()) return loi('Chỉ Văn thư hoặc Admin được lập và xuất phiếu mượn.');
    if (!input.items || input.items.length === 0) return loi('Vui lòng chọn ít nhất 1 hồ sơ gốc.');
    const nguoiMuon = state.users.find((u) => u.id === input.nguoi_muon_id && u.dang_hoat_dong);
    if (!nguoiMuon) return loi('Vui lòng chọn người mượn.');
    if (!input.ngay_muon) return loi('Vui lòng chọn ngày mượn.');
    if (!input.muc_dich.trim()) return loi('Vui lòng chọn hoặc nhập mục đích mượn.');

    const seen = new Set<string>();
    const resolved: { hs: HoSoGoc; han_tra: string; tinh_trang_giao: string }[] = [];
    for (const item of input.items) {
      if (seen.has(item.ho_so_id)) continue;
      seen.add(item.ho_so_id);
      const hs = state.hoSoGocs.find((h) => h.id === item.ho_so_id);
      if (!hs || !canViewHoSo(hs)) return loi('Không tìm thấy một hồ sơ trong danh sách.');
      if (hs.trang_thai !== 'DANG_LUU_KHO' || phieuDangMo(state.phieuMuonTras, hs.id)) {
        return loi(`Hồ sơ ${hs.ma_ho_so} hiện không ở trạng thái Đang lưu kho.`);
      }
      if (!item.han_tra || item.han_tra < input.ngay_muon) {
        return loi(`Hạn trả của hồ sơ ${hs.ma_ho_so} phải từ ngày mượn trở đi.`);
      }
      resolved.push({
        hs,
        han_tra: item.han_tra,
        tinh_trang_giao: item.tinh_trang_giao.trim() || 'Bản gốc, đủ trang',
      });
    }

    const files = input.files ?? [];
    for (const f of files) {
      const err = checkFile(f);
      if (err) return loi(err);
    }

    const tepDinhKem: TepPhieuMuon[] = [];
    try {
      for (const f of files) {
        const id = generateId('tpm');
        await saveFile(id, f);
        tepDinhKem.push({ id, ten_file: f.name, loai_mime: f.type || 'application/octet-stream', kich_thuoc: f.size });
      }
    } catch {
      return loi('Trình duyệt không lưu được file/ảnh đính kèm.');
    }

    const maPhieu = sinhMaPhieuMuon(latest.current.phieuMuonTras, input.ngay_muon);
    const now = nowIso();
    const newPhieus: PhieuMuonTra[] = resolved.map(({ hs, han_tra, tinh_trang_giao }) => ({
      id: generateId('pm'),
      ma_phieu: maPhieu,
      ho_so_id: hs.id,
      nguoi_muon_id: nguoiMuon.id,
      nguoi_muon: nguoiMuon.ho_ten,
      bo_phan: nguoiMuon.phong_ban,
      nguoi_nhan_ho: input.nguoi_nhan_ho?.trim() || undefined,
      ngay_yeu_cau: input.ngay_muon,
      ngay_lay: input.ngay_muon,
      han_tra,
      muc_dich: input.muc_dich.trim(),
      so_luong_giao: hs.so_luong,
      tinh_trang_giao,
      nguoi_giao_ten: currentUser.ho_ten,
      nguoi_giao_bo_phan: currentUser.phong_ban,
      hinh_thuc_xac_nhan: input.hinh_thuc_xac_nhan,
      tep_dinh_kem: tepDinhKem.length > 0 ? tepDinhKem : undefined,
      lan_gia_han: [],
      thoi_gian_xac_nhan_giao: now,
      thoi_gian_xac_nhan_nhan: now,
      chuoi_chuyen_giao: [],
      kiem_tra_tra: [],
      trang_thai: 'DANG_MUON',
      ngay_tra_thuc_te: null,
    }));

    const borrowedIds = new Set(resolved.map((r) => r.hs.id));
    const newLogs: NhatKy[] = resolved.map(({ hs, han_tra }) =>
      taoLog(
        'XUAT_PHIEU_MUON_HSG',
        'HO_SO_GOC',
        hs.id,
        `Xuất phiếu mượn ${maPhieu} (${hs.ma_ho_so}) cho ${nguoiMuon.ho_ten} (${nguoiMuon.phong_ban})${input.nguoi_nhan_ho?.trim() ? `, nhận hộ: ${input.nguoi_nhan_ho.trim()}` : ''}, hạn trả ${formatDateVN(han_tra)} — ${HINH_THUC_XAC_NHAN_LABELS[input.hinh_thuc_xac_nhan]}`
      )
    );

    setState((prev) => ({
      ...prev,
      phieuMuonTras: [...newPhieus, ...prev.phieuMuonTras],
      hoSoGocs: prev.hoSoGocs.map((h) => (borrowedIds.has(h.id) ? { ...h, trang_thai: 'DANG_CHO_MUON' } : h)),
      logs: [...newLogs, ...prev.logs],
    }));

    addToast(`Đã lưu & xuất phiếu mượn ${maPhieu} (${resolved.length} hồ sơ).`, 'success');
    return { ok: true, ma_phieu: maPhieu };
  };

  // Tích trả nhanh từng tài liệu lẻ trong phiếu mượn
  const traNhanhHoSo = (phieuId: string, nguyenVen: boolean, ghiChu: string) => {
    if (!currentUser || !canManageHoSoGoc()) return loi('Chỉ Văn thư hoặc Admin được xác nhận trả hồ sơ.');
    const p = timPhieu(phieuId, 'DANG_MUON');
    if (!p) return loi('Không tìm thấy tài liệu đang mượn.');
    const hs = state.hoSoGocs.find((h) => h.id === p.ho_so_id);
    if (!hs) return loi('Không tìm thấy hồ sơ gốc.');
    if (!nguyenVen && !ghiChu.trim()) return loi('Tình trạng không nguyên vẹn: vui lòng ghi rõ nội dung sai lệch.');
    const homNay = state.config.ngay_he_thong;
    const soLuong = p.so_luong_giao ?? hs.so_luong;
    const lan = {
      id: generateId('kt'),
      ngay: homNay,
      so_luong: soLuong,
      nguyen_ven: nguyenVen,
      dat: nguyenVen,
      nguoi_kiem_tra: currentUser.ho_ten,
      ghi_chu: ghiChu.trim() || (nguyenVen ? 'Đủ bản gốc, nguyên vẹn' : ''),
    };
    const kiem_tra_tra = [...p.kiem_tra_tra, lan];
    if (nguyenVen) {
      suaPhieu(
        p,
        {
          kiem_tra_tra,
          trang_thai: 'DA_TRA',
          ngay_tra_thuc_te: homNay,
          chuoi_chuyen_giao: p.chuoi_chuyen_giao.map((c) => (c.trang_thai === 'CHO_NHAN' ? { ...c, trang_thai: 'TU_CHOI' } : c)),
        },
        taoLog('TRA_HO_SO_GOC', 'HO_SO_GOC', hs.id, `Đã trả ${hs.ma_ho_so} (phiếu ${p.ma_phieu || p.id}), kiểm tra nguyên vẹn — đưa về Đang lưu kho`),
        'DANG_LUU_KHO'
      );
      addToast(`Đã trả ${hs.ma_ho_so}. Hồ sơ đã về trạng thái Đang lưu kho.`, 'success');
    } else {
      suaPhieu(
        p,
        { kiem_tra_tra },
        taoLog('TRA_HO_SO_GOC', 'HO_SO_GOC', hs.id, `Kiểm tra trả ${hs.ma_ho_so} KHÔNG ĐẠT — ${ghiChu.trim()}`)
      );
      addToast(`Đã ghi nhận sai lệch cho ${hs.ma_ho_so}. Hồ sơ chưa đưa về kho.`, 'warning');
    }
    return { ok: true };
  };

  // Gia hạn hạn trả cho 1 hoặc nhiều tài liệu đang mượn trong phiếu
  const giaHanPhieuMuon = (phieuIds: string[], hanMoi: string, lyDo: string) => {
    if (!currentUser || !canManageHoSoGoc()) return loi('Chỉ Văn thư hoặc Admin được gia hạn phiếu mượn.');
    if (!hanMoi) return loi('Vui lòng chọn hạn trả mới.');
    if (hanMoi < state.config.ngay_he_thong) return loi('Hạn trả mới phải từ hôm nay trở đi.');
    if (!lyDo.trim()) return loi('Vui lòng nhập lý do gia hạn.');
    const targetIds = new Set(phieuIds);
    const targets = state.phieuMuonTras.filter((p) => targetIds.has(p.id) && p.trang_thai === 'DANG_MUON');
    if (targets.length === 0) return loi('Không có tài liệu đang mượn để gia hạn.');

    const homNay = state.config.ngay_he_thong;
    const newLogs: NhatKy[] = targets.map((p) => {
      const hs = state.hoSoGocs.find((h) => h.id === p.ho_so_id);
      return taoLog(
        'GIA_HAN_PHIEU_MUON',
        'HO_SO_GOC',
        p.ho_so_id,
        `Gia hạn ${hs?.ma_ho_so || p.ho_so_id} (phiếu ${p.ma_phieu || p.id}): ${formatDateVN(p.han_tra)} → ${formatDateVN(hanMoi)} — ${lyDo.trim()}`
      );
    });

    setState((prev) => ({
      ...prev,
      phieuMuonTras: prev.phieuMuonTras.map((p) => {
        if (!targetIds.has(p.id) || p.trang_thai !== 'DANG_MUON') return p;
        return {
          ...p,
          han_tra: hanMoi,
          lan_gia_han: [
            ...(p.lan_gia_han ?? []),
            {
              id: generateId('gh'),
              ngay_gia_han: homNay,
              han_cu: p.han_tra,
              han_moi: hanMoi,
              ly_do: lyDo.trim(),
              nguoi_thuc_hien: currentUser.ho_ten,
            },
          ],
        };
      }),
      logs: [...newLogs, ...prev.logs],
    }));

    addToast(`Đã gia hạn ${targets.length} hồ sơ đến ${formatDateVN(hanMoi)}.`, 'success');
    return { ok: true };
  };


  // Sửa ngày của số trống theo ngày liền kề trước/sau
  const updateBlankDate = (soTrongId: string, newDate: string) => {
    if (!currentUser || (!canManageBlanks() && !canUseBlankNumbers())) {
      return { ok: false, error: 'Bạn không có quyền sửa ngày số trống.' };
    }
    const blank = state.soTrongs.find((st) => st.id === soTrongId && st.trang_thai === 'TRONG');
    if (!blank) return { ok: false, error: 'Không tìm thấy số trống.' };
    if (blank.ngay_giu === newDate) return { ok: true };
    const adjErr = validateAdjacentDate(blank.so_vb_id, blank.so, '', newDate, blank.id);
    if (adjErr) return { ok: false, error: adjErr };

    const newLog: NhatKy = {
      id: generateId('log'),
      nguoi_dung_id: currentUser.id,
      nguoi_dung_ten: currentUser.ho_ten,
      hanh_dong: 'SUA_VAN_BAN',
      doi_tuong_loai: 'SO_TRONG',
      doi_tuong_id: blank.id,
      mo_ta: `Sửa ngày số trống ${padNumber(blank.so)}: ${formatDateVN(blank.ngay_giu)} → ${formatDateVN(newDate)}`,
      du_lieu_cu: { ngay_giu: blank.ngay_giu },
      du_lieu_moi: { ngay_giu: newDate },
      thoi_gian: nowIso(),
    };

    setState((prev) => ({
      ...prev,
      soTrongs: prev.soTrongs.map((st) => (st.id === soTrongId ? { ...st, ngay_giu: newDate } : st)),
      logs: [newLog, ...prev.logs],
    }));
    addToast(`Đã cập nhật ngày số trống ${padNumber(blank.so)} thành ${formatDateVN(newDate)}.`, 'success');
    return { ok: true };
  };

  // Edit metadata (never edits so)
  const updateDocument = (
    docId: string,
    updates: Partial<
      Pick<
        VanBan,
        'ngay_vb' | 'ngay_den' | 'trich_yeu' | 'nguoi_ky' | 'noi_gui' | 'noi_nhan' | 'ghi_chu' | 'loai_vb_ten' | 'la_mat'
      >
    >
  ) => {
    if (!currentUser) return { ok: false, error: 'Chưa đăng nhập.' };
    const doc = state.vanBans.find((v) => v.id === docId);
    if (!doc) return { ok: false, error: 'Không tìm thấy văn bản.' };
    if (!canEditDoc(doc)) return { ok: false, error: 'Bạn không có quyền sửa văn bản này.' };

    if (updates.ngay_vb !== undefined && updates.ngay_vb !== doc.ngay_vb) {
      const book = state.soVbs.find((s) => s.id === doc.so_vb_id);
      if (book?.huong === 'DI' && doc.so > 0) {
        return { ok: false, error: 'Số đã cấp không được chỉnh sửa ngày văn bản.' };
      }
    }

    const oldData: Record<string, unknown> = {};
    const newData: Record<string, unknown> = {};
    (Object.keys(updates) as (keyof typeof updates)[]).forEach((k) => {
      if (JSON.stringify(doc[k]) !== JSON.stringify(updates[k])) {
        oldData[k] = doc[k];
        newData[k] = updates[k];
      }
    });

    if (Object.keys(newData).length === 0) return { ok: true };

    const newLog: NhatKy = {
      id: generateId('log'),
      nguoi_dung_id: currentUser.id,
      nguoi_dung_ten: currentUser.ho_ten,
      hanh_dong: 'SUA_VAN_BAN',
      doi_tuong_loai: 'VAN_BAN',
      doi_tuong_id: doc.id,
      mo_ta: `Cập nhật thông tin văn bản ${doc.ky_hieu}`,
      du_lieu_cu: oldData,
      du_lieu_moi: newData,
      thoi_gian: nowIso(),
    };

    setState((prev) => ({
      ...prev,
      vanBans: prev.vanBans.map((v) => (v.id === docId ? { ...v, ...updates } : v)),
      logs: [newLog, ...prev.logs],
    }));
    addToast('Đã lưu thay đổi thông tin văn bản.', 'success');
    return { ok: true };
  };

  // Cancel document (Văn thư / Admin only, mandatory reason, never deletes or reissues)
  const cancelDocument = (docId: string, lyDo: string) => {
    if (!currentUser || !canCancelDoc()) {
      return { ok: false, error: 'Chỉ Văn thư hoặc Admin mới có quyền hủy số.' };
    }
    if (!lyDo.trim()) return { ok: false, error: 'Bắt buộc nhập lý do hủy số.' };
    const doc = state.vanBans.find((v) => v.id === docId);
    if (!doc) return { ok: false, error: 'Không tìm thấy văn bản.' };

    const newLog: NhatKy = {
      id: generateId('log'),
      nguoi_dung_id: currentUser.id,
      nguoi_dung_ten: currentUser.ho_ten,
      hanh_dong: 'HUY_SO',
      doi_tuong_loai: 'VAN_BAN',
      doi_tuong_id: doc.id,
      mo_ta: `Hủy số văn bản ${doc.ky_hieu} — Lý do: ${lyDo.trim()}`,
      du_lieu_cu: { trang_thai: doc.trang_thai },
      du_lieu_moi: { trang_thai: 'DA_HUY', ly_do: lyDo.trim() },
      thoi_gian: nowIso(),
    };

    setState((prev) => ({
      ...prev,
      vanBans: prev.vanBans.map((v) =>
        v.id === docId ? { ...v, trang_thai: 'DA_HUY', ly_do: lyDo.trim() } : v
      ),
      logs: [newLog, ...prev.logs],
    }));
    addToast(`Đã hủy số ${doc.ky_hieu}. Số này sẽ không bị cấp lại tự động.`, 'warning');
    return { ok: true };
  };

  // Upload attachments (keeps version history, auto-renames, DA_CAP_SO -> DA_CO_SCAN)
  // Nhận cả văn bản (không chỉ id) vì có thể gọi ngay sau khi vừa cấp số
  const uploadAttachments = async (doc: VanBan, files: File[]) => {
    if (!currentUser) return { ok: false, count: 0, error: 'Chưa đăng nhập.' };
    const docId = doc.id;
    if (!canEditDoc(doc)) return { ok: false, count: 0, error: 'Bạn không có quyền tải file cho văn bản này.' };
    const maxVersion = state.attachments
      .filter((a) => a.van_ban_id === docId)
      .reduce((m, a) => Math.max(m, a.phien_ban), 0);
    const { atts: added, error: loiTep } = await luuTep(files, doc, maxVersion);
    if (loiTep) return { ok: false, count: 0, error: loiTep };

    const shouldComplete = doc.trang_thai === 'DA_CAP_SO';
    const newLog: NhatKy = {
      id: generateId('log'),
      nguoi_dung_id: currentUser.id,
      nguoi_dung_ten: currentUser.ho_ten,
      hanh_dong: 'TAI_FILE',
      doi_tuong_loai: 'VAN_BAN',
      doi_tuong_id: doc.id,
      mo_ta: `Tải lên ${added.length} tệp đính kèm (${added.map((a) => `${a.ten_file} v${a.phien_ban}`).join(', ')})`,
      du_lieu_cu: { trang_thai: doc.trang_thai },
      du_lieu_moi: {
        trang_thai: shouldComplete ? 'DA_CO_SCAN' : doc.trang_thai,
        files: added.map((a) => a.ten_file),
      },
      thoi_gian: nowIso(),
    };

    setState((prev) => ({
      ...prev,
      attachments: [...added, ...prev.attachments],
      vanBans: shouldComplete
        ? prev.vanBans.map((v) => (v.id === docId ? { ...v, trang_thai: 'DA_CO_SCAN' } : v))
        : prev.vanBans,
      logs: [newLog, ...prev.logs],
    }));

    addToast(
      shouldComplete
        ? 'Đã tải bản scan lên. Văn bản chuyển sang trạng thái Đã có scan.'
        : `Đã tải lên ${added.length} tệp đính kèm (giữ nguyên các phiên bản cũ).`,
      'success'
    );
    return { ok: true, count: added.length };
  };

  const markNotificationRead = (notifId: string) => {
    if (!currentUser) return;
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) =>
        n.id === notifId && !n.da_doc_boi.includes(currentUser.id)
          ? { ...n, da_doc_boi: [...n.da_doc_boi, currentUser.id] }
          : n
      ),
    }));
  };

  const markAllNotificationsRead = () => {
    if (!currentUser) return;
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) =>
        n.da_doc_boi.includes(currentUser.id)
          ? n
          : { ...n, da_doc_boi: [...n.da_doc_boi, currentUser.id] }
      ),
    }));
  };

  // Admin & Văn thư (khi được phân quyền) Operations
  const saveBook = (bookInput: Partial<SoVanBan> & { ten: string; nam: number; huong: 'DI' | 'DEN' }) => {
    if (!currentUser) return;
    const allowed =
      canManageBooks() ||
      (bookInput.huong === 'DEN' && canAddIncomingBook());
    if (!allowed) return;
    const startDate = bookInput.ngay_bat_dau || `${bookInput.nam}-01-01`;
    const endDate = bookInput.ngay_ket_thuc || `${bookInput.nam}-12-31`;
    const sortBooks = (list: SoVanBan[]) => [...list].sort((a, b) => b.nam - a.nam);
    if (bookInput.id) {
      setState((prev) => ({
        ...prev,
        soVbs: sortBooks(
          prev.soVbs.map((s) =>
            s.id === bookInput.id
              ? { ...s, ...bookInput, ngay_bat_dau: startDate, ngay_ket_thuc: endDate }
              : s
          )
        ),
        logs: [
          {
            id: generateId('log'),
            nguoi_dung_id: currentUser.id,
            nguoi_dung_ten: currentUser.ho_ten,
            hanh_dong: 'SUA_SO',
            doi_tuong_loai: 'SO_VAN_BAN',
            doi_tuong_id: bookInput.id!,
            mo_ta: `Cập nhật sổ văn bản "${bookInput.ten}"`,
            du_lieu_cu: null,
            du_lieu_moi: bookInput as Record<string, unknown>,
            thoi_gian: nowIso(),
          },
          ...prev.logs,
        ],
      }));
      addToast(`Đã cập nhật sổ "${bookInput.ten}".`, 'success');
    } else {
      const defaultBlanks =
        bookInput.huong === 'DEN'
          ? 0
          : bookInput.loai_id === 'loai_hdqt'
            ? 1
            : bookInput.loai_id === 'loai_cv'
              ? 5
              : 3;
      const created: SoVanBan = {
        id: generateId('so'),
        ten: bookInput.ten,
        nam: bookInput.nam,
        huong: bookInput.huong,
        loai_id: bookInput.loai_id ?? null,
        mau_ky_hieu:
          bookInput.mau_ky_hieu ||
          (bookInput.huong === 'DEN' ? 'Số đến: {so}' : '{so}/{nam}/{ky_hieu}-{ma_cong_ty}'),
        so_hien_tai: bookInput.so_hien_tai ?? 0,
        so_luong_so_trong: bookInput.so_luong_so_trong ?? defaultBlanks,
        ngay_bat_dau: startDate,
        ngay_ket_thuc: endDate,
        ngay_cap_gan_nhat: null,
        trang_thai: 'DANG_DUNG',
        gioi_han_vai_tro: bookInput.gioi_han_vai_tro,
      };
      setState((prev) => ({
        ...prev,
        soVbs: sortBooks([created, ...prev.soVbs]),
        logs: [
          {
            id: generateId('log'),
            nguoi_dung_id: currentUser.id,
            nguoi_dung_ten: currentUser.ho_ten,
            hanh_dong: 'TAO_SO',
            doi_tuong_loai: 'SO_VAN_BAN',
            doi_tuong_id: created.id,
            mo_ta: `Tạo mới sổ văn bản "${created.ten}" (${formatDateVN(startDate)} – ${formatDateVN(endDate)}, bắt đầu từ số 01)`,
            du_lieu_cu: null,
            du_lieu_moi: created as unknown as Record<string, unknown>,
            thoi_gian: nowIso(),
          },
          ...prev.logs,
        ],
      }));
      addToast(`Đã tạo sổ "${created.ten}" (bắt đầu từ số 01).`, 'success');
    }
  };

  const deleteBook = (bookId: string) => {
    if (!currentUser || !canManageBooks()) {
      return { ok: false, error: 'Bạn không có quyền xóa sổ văn bản.' };
    }
    const book = state.soVbs.find((s) => s.id === bookId);
    if (!book) return { ok: false, error: 'Không tìm thấy sổ văn bản.' };
    const hasNumbers =
      book.so_hien_tai > 0 ||
      state.vanBans.some((v) => v.so_vb_id === bookId) ||
      state.soTrongs.some((st) => st.so_vb_id === bookId);
    if (hasNumbers) {
      return { ok: false, error: `Sổ "${book.ten}" đã phát sinh số, không thể xóa.` };
    }
    setState((prev) => ({
      ...prev,
      soVbs: prev.soVbs.filter((s) => s.id !== bookId),
      logs: [
        {
          id: generateId('log'),
          nguoi_dung_id: currentUser.id,
          nguoi_dung_ten: currentUser.ho_ten,
          hanh_dong: 'XOA_SO',
          doi_tuong_loai: 'SO_VAN_BAN',
          doi_tuong_id: book.id,
          mo_ta: `Xóa sổ văn bản chưa sử dụng "${book.ten}"`,
          du_lieu_cu: book as unknown as Record<string, unknown>,
          du_lieu_moi: null,
          thoi_gian: nowIso(),
        },
        ...prev.logs,
      ],
    }));
    addToast(`Đã xóa sổ "${book.ten}".`, 'success');
    return { ok: true };
  };

  const toggleBookStatus = (bookId: string, status: SoVanBan['trang_thai']) => {
    if (!currentUser || !canManageBooks()) return;
    setState((prev) => ({
      ...prev,
      soVbs: prev.soVbs.map((s) => (s.id === bookId ? { ...s, trang_thai: status } : s)),
      soTrongs:
        status === 'DA_KHOA'
          ? prev.soTrongs.map((st) =>
              st.so_vb_id === bookId && st.trang_thai === 'TRONG'
                ? { ...st, trang_thai: 'DA_KHOA' }
                : st
            )
          : prev.soTrongs,
    }));
    addToast(
      status === 'DA_KHOA'
        ? 'Đã khóa sổ cuối năm và chốt danh sách số trống chưa dùng.'
        : 'Đã cập nhật trạng thái sổ.',
      'info'
    );
  };

  const setBookStartNumber = (bookId: string, startNum: number) => {
    if (!currentUser || !canManageBooks()) return;
    const book = state.soVbs.find((s) => s.id === bookId);
    if (!book) return;
    const lonNhat = Math.max(
      0,
      ...state.vanBans.filter((v) => v.so_vb_id === bookId).map((v) => v.so),
      ...state.soTrongs.filter((t) => t.so_vb_id === bookId).map((t) => t.so)
    );
    if (!Number.isInteger(startNum) || startNum <= lonNhat) {
      addToast(`Số bắt đầu phải lớn hơn ${padNumber(lonNhat)} (số lớn nhất đã có trong sổ).`, 'error');
      return;
    }
    setState((prev) => ({
      ...prev,
      soVbs: prev.soVbs.map((s) =>
        s.id === bookId ? { ...s, so_hien_tai: Math.max(0, startNum - 1) } : s
      ),
      logs: [
        {
          id: generateId('log'),
          nguoi_dung_id: currentUser.id,
          nguoi_dung_ten: currentUser.ho_ten,
          hanh_dong: 'DAT_SO_BAT_DAU',
          doi_tuong_loai: 'SO_VAN_BAN',
          doi_tuong_id: bookId,
          mo_ta: `Đặt số bắt đầu tiếp theo cho sổ "${book.ten}" là ${startNum}`,
          du_lieu_cu: { so_hien_tai: book.so_hien_tai },
          du_lieu_moi: { so_hien_tai: Math.max(0, startNum - 1) },
          thoi_gian: nowIso(),
        },
        ...prev.logs,
      ],
    }));
    addToast(`Số tiếp theo của sổ "${book.ten}" sẽ bắt đầu từ ${padNumber(startNum)}.`, 'success');
  };

  const createNewYearBooks = (year: number) => {
    if (!currentUser || !canManageBooks()) return 0;
    const created = soNamMoiConThieu(state.soVbs, year);
    if (created.length === 0) {
      addToast(`Năm ${year} đã đủ sổ, hoặc chưa có sổ năm ${year - 1} để làm mẫu.`, 'warning');
      return 0;
    }
    setState((prev) => ({
      ...prev,
      soVbs: [...created, ...prev.soVbs].sort((a, b) => b.nam - a.nam),
      logs: [
        {
          id: generateId('log'),
          nguoi_dung_id: currentUser.id,
          nguoi_dung_ten: currentUser.ho_ten,
          hanh_dong: 'TAO_SO_NAM_MOI',
          doi_tuong_loai: 'SO_VAN_BAN',
          doi_tuong_id: String(year),
          mo_ta: `Khởi tạo ${created.length} sổ văn bản cho năm ${year} (bắt đầu từ 01)`,
          du_lieu_cu: null,
          du_lieu_moi: { nam: year, so_luong: created.length },
          thoi_gian: nowIso(),
        },
        ...prev.logs,
      ],
    }));
    addToast(`Đã tạo ${created.length} sổ mới cho năm ${year} (bắt đầu từ số 01).`, 'success');
    return created.length;
  };

  const saveDocType = (loai: Partial<LoaiVanBan> & { ten: string; ky_hieu: string }) => {
    if (!currentUser || !canAddDocType()) return;
    if (loai.id) {
      setState((prev) => ({
        ...prev,
        loaiVbs: prev.loaiVbs.map((l) => (l.id === loai.id ? { ...l, ...loai } : l)),
      }));
      addToast('Đã cập nhật loại văn bản.', 'success');
    } else {
      setState((prev) => ({
        ...prev,
        loaiVbs: [
          ...prev.loaiVbs,
          { id: generateId('loai'), ten: loai.ten, ky_hieu: loai.ky_hieu, dang_dung: true },
        ],
      }));
      addToast(`Đã thêm loại văn bản "${loai.ten}".`, 'success');
    }
  };

  const deleteDocType = (id: string): { ok: boolean; error?: string } => {
    if (!currentUser || !canAddDocType()) {
      const error = 'Bạn không có quyền xóa loại văn bản.';
      addToast(error, 'error');
      return { ok: false, error };
    }
    const target = state.loaiVbs.find((l) => l.id === id);
    if (!target) {
      return { ok: false, error: 'Không tìm thấy loại văn bản.' };
    }
    const remainingOutgoing = state.loaiVbs.filter(
      (l) => l.id !== id && l.dang_dung && l.ky_hieu !== 'ĐẾN'
    );
    if (target.ky_hieu !== 'ĐẾN' && remainingOutgoing.length === 0) {
      const error = 'Cần giữ lại ít nhất 1 loại văn bản đi.';
      addToast(error, 'error');
      return { ok: false, error };
    }
    setState((prev) => ({
      ...prev,
      loaiVbs: prev.loaiVbs.filter((l) => l.id !== id),
    }));
    addToast(`Đã xóa loại văn bản "${target.ten}".`, 'success');
    return { ok: true };
  };

  const toggleDocType = (id: string) => {
    if (!currentUser || !isAdmin()) return;
    setState((prev) => ({
      ...prev,
      loaiVbs: prev.loaiVbs.map((l) => (l.id === id ? { ...l, dang_dung: !l.dang_dung } : l)),
    }));
  };

  const saveUser = (
    u: Partial<NguoiDung> & { ten_dang_nhap: string; ho_ten: string; vai_tro: NguoiDung['vai_tro'] }
  ) => {
    if (!currentUser || !isAdmin()) return;
    if (u.id) {
      setState((prev) => ({
        ...prev,
        users: prev.users.map((x) => (x.id === u.id ? { ...x, ...u } : x)),
      }));
      addToast(`Đã cập nhật người dùng ${u.ho_ten}.`, 'success');
    } else {
      const created: NguoiDung = {
        id: generateId('u'),
        ten_dang_nhap: u.ten_dang_nhap,
        mat_khau: u.mat_khau || '123456',
        ho_ten: u.ho_ten,
        vai_tro: u.vai_tro,
        phong_ban: u.phong_ban || 'Phòng TCHC',
        email: u.email || `${u.ten_dang_nhap}@cpc1hn.com.vn`,
        dang_hoat_dong: true,
      };
      setState((prev) => ({ ...prev, users: [...prev.users, created] }));
      addToast(`Đã thêm người dùng ${created.ho_ten}.`, 'success');
    }
  };

  const toggleUserActive = (id: string) => {
    if (!currentUser || !isAdmin()) return;
    setState((prev) => ({
      ...prev,
      users: prev.users.map((u) =>
        u.id === id ? { ...u, dang_hoat_dong: !u.dang_hoat_dong } : u
      ),
    }));
  };

  const updateConfig = (cfg: Partial<CauHinhHeThong>) => {
    if (!currentUser || !isAdmin()) return;
    setState((prev) => theoNgayThuc({
      ...prev,
      config: { ...prev.config, ...cfg },
      logs: [
        {
          id: generateId('log'),
          nguoi_dung_id: currentUser.id,
          nguoi_dung_ten: currentUser.ho_ten,
          hanh_dong: 'CAP_NHAT_CAU_HINH',
          doi_tuong_loai: 'CAU_HINH',
          doi_tuong_id: 'system',
          mo_ta: 'Cập nhật cấu hình hệ thống văn thư',
          du_lieu_cu: prev.config as unknown as Record<string, unknown>,
          du_lieu_moi: { ...prev.config, ...cfg } as unknown as Record<string, unknown>,
          thoi_gian: nowIso(),
        },
        ...prev.logs,
      ],
    }));
    addToast('Đã lưu cấu hình hệ thống.', 'success');
  };

  const importLegacyDocs = (
    soVbId: string,
    rows: {
      so: number;
      ky_hieu: string;
      ngay_vb: string;
      trich_yeu: string;
      nguoi_ky: string;
      noi_gui: string;
      noi_nhan: string;
      ghi_chu: string;
    }[]
  ) => {
    if (!currentUser || !isAdmin()) return { imported: 0, skipped: rows.length };
    const book = state.soVbs.find((s) => s.id === soVbId);
    if (!book) return { imported: 0, skipped: rows.length };
    const loai = state.loaiVbs.find((l) => l.id === book.loai_id);

    let imported = 0;
    let skipped = 0;
    let maxSo = book.so_hien_tai;
    const newDocs: VanBan[] = [];

    for (const r of rows) {
      if (!r.so || !r.trich_yeu) {
        skipped++;
        continue;
      }
      const dup = [...state.vanBans, ...newDocs].some(
        (v) => v.so_vb_id === soVbId && v.so === r.so && v.hau_to === ''
      );
      if (dup) {
        skipped++;
        continue;
      }
      imported++;
      if (r.so > maxSo) maxSo = r.so;
      newDocs.push({
        id: generateId('vb_imp'),
        so_vb_id: soVbId,
        so: r.so,
        hau_to: '',
        ky_hieu:
          r.ky_hieu ||
          formatKyHieu(book.mau_ky_hieu, r.so, '', loai?.ky_hieu || 'VB', state.config.ma_cong_ty, book.nam),
        loai_vb_ten: loai?.ten || book.ten,
        ngay_vb: r.ngay_vb || state.config.ngay_he_thong,
        ngay_den: book.huong === 'DEN' ? r.ngay_vb || state.config.ngay_he_thong : null,
        trich_yeu: r.trich_yeu,
        nguoi_ky: r.nguoi_ky || '—',
        noi_gui: r.noi_gui || '',
        noi_nhan: r.noi_nhan ? r.noi_nhan.split(';').map((x) => x.trim()).filter(Boolean) : [],
        ghi_chu: r.ghi_chu || 'Nhập từ sổ Excel cũ',
        ly_do: '',
        trang_thai: 'DA_CAP_SO',
        la_mat: false,
        la_so_trong: false,
        nguoi_tao: currentUser.id,
        nguoi_tao_ten: currentUser.ho_ten,
        ngay_tao: nowIso(),
      });
    }

    setState((prev) => ({
      ...prev,
      // Nhập số trống nào thì số đó coi như đã dùng
      soTrongs: prev.soTrongs.map((t) => {
        const d = t.so_vb_id === soVbId && t.trang_thai === 'TRONG' ? newDocs.find((v) => v.so === t.so) : undefined;
        return d ? { ...t, trang_thai: 'DA_DUNG' as const, van_ban_id: d.id } : t;
      }),
      soVbs: prev.soVbs.map((s) => (s.id === soVbId ? { ...s, so_hien_tai: maxSo } : s)),
      vanBans: [...newDocs, ...prev.vanBans],
      logs: [
        {
          id: generateId('log'),
          nguoi_dung_id: currentUser.id,
          nguoi_dung_ten: currentUser.ho_ten,
          hanh_dong: 'NHAP_EXCEL',
          doi_tuong_loai: 'SO_VAN_BAN',
          doi_tuong_id: soVbId,
          mo_ta: `Nhập ${imported} văn bản từ sổ cũ vào "${book.ten}" (bỏ qua ${skipped} dòng trùng/lỗi)`,
          du_lieu_cu: null,
          du_lieu_moi: { imported, skipped, maxSo },
          thoi_gian: nowIso(),
        },
        ...prev.logs,
      ],
    }));

    addToast(`Đã nhập ${imported} văn bản (bỏ qua ${skipped} dòng).`, 'success');
    return { imported, skipped };
  };

  const resetDemoData = () => {
    void clearFiles().catch(() => undefined);
    setState(theoNgayThuc(getDefaultState()));
    addToast('Đã khôi phục toàn bộ dữ liệu mẫu ban đầu.', 'info');
  };

  return (
    <AppContext.Provider
      value={{
        ...state,
        currentUser,
        toasts,
        addToast,
        dismissToast,
        login,
        quickLogin,
        logout,
        canViewBook,
        canViewDoc,
        canEditDoc,
        canCancelDoc,
        canUseBlankNumbers,
        canManageBlanks,
        canRegisterIncoming,
        canExport,
        canAddDocType,
        canAddIncomingBook,
        canManageBooks,
        isAdmin,
        getProjectedNumber,
        getNextSubSuffix,
        getFreeBlanksForDate,
        getSubBase,
        getAdjacentDateBounds,
        issueOutgoingDoc,
        issueBlankNumber,
        issueSubNumber,
        addManualBlanks,
        updateBlankDate,
        issueIncomingDoc,
        createInternalDoc,
        addDanhMuc,
        addLoaiHoSo,
        deleteLoaiHoSo,
        createHoSoGoc,
        uploadHoSoBanMem,
        capNhatViTri,
        doiTrangThaiHoSo,
        createPhieuMuon,
        createPhieuMuonNhieu,
        traNhanhHoSo,
        giaHanPhieuMuon,
        huyPhieuMuon,
        xacNhanGiao,
        xacNhanNhan,
        chuyenTiepHoSo,
        traLoiChuyenTiep,
        returnHoSo,
        canManageHoSoGoc,
        canViewHoSo,
        updateDocument,
        cancelDocument,
        uploadAttachments,
        markNotificationRead,
        markAllNotificationsRead,
        saveBook,
        deleteBook,
        toggleBookStatus,
        setBookStartNumber,
        createNewYearBooks,
        saveDocType,
        deleteDocType,
        toggleDocType,
        saveUser,
        toggleUserActive,
        updateConfig,
        importLegacyDocs,
        resetDemoData,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
