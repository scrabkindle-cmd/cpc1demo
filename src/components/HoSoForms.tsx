import React, { useEffect, useRef, useState } from 'react';
import { DANH_MUC_LUU_TRU, LOAI_HO_SO_GOC } from '../data/mockData';
import { useApp } from '../store/AppContext';
import type { BanMemHoSoGoc, HoSoGoc, PhieuMuonTra, SoLuongHoSo, VanBan, ViTriLuuTru } from '../types';
import { khopSoLuong, nguoiDangGiu, soLuongText } from '../utils/hoSo';
import { FilePicker } from './FilePicker';
import { IconPlus, IconX } from './Icons';

export type HoSoAction =
  | { kind: 'nhap'; tuVanBan?: VanBan }
  | { kind: 'muon'; hoSo: HoSoGoc }
  | { kind: 'giao'; hoSo: HoSoGoc; phieu: PhieuMuonTra }
  | { kind: 'chuyen'; hoSo: HoSoGoc; phieu: PhieuMuonTra }
  | { kind: 'tra'; hoSo: HoSoGoc; phieu: PhieuMuonTra }
  | { kind: 'vi-tri'; hoSo: HoSoGoc }
  | { kind: 'ban-mem'; hoSo: HoSoGoc }
  | { kind: 'thanh-ly' | 'bao-mat' | 'tim-thay'; hoSo: HoSoGoc };

type Result = { ok: boolean; error?: string };

const Field: React.FC<{ label: string; req?: boolean; full?: boolean; hint?: string; children: React.ReactNode }> = ({ label, req, full, hint, children }) => (
  <label className={`form-group ${full ? 'full' : ''}`}>
    <span className="form-label"><span>{label}{req && <span className="req">*</span>}</span></span>
    {children}
    {hint && <span className="form-hint">{hint}</span>}
  </label>
);

const FormModal: React.FC<{
  title: string;
  submitText: string;
  danger?: boolean;
  onClose: () => void;
  onSubmit: () => Result | Promise<Result>;
  children: React.ReactNode;
}> = ({ title, submitText, danger, onClose, onSubmit, children }) => {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <div className="overlay" style={{ zIndex: 60 }}>
      <form
        className="modal"
        style={{ maxWidth: 760 }}
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          setBusy(true);
          const r = await onSubmit();
          setBusy(false);
          if (r.ok) onClose();
          else setError(r.error || 'Không lưu được.');
        }}
      >
        <div className="modal-header"><strong>{title}</strong></div>
        <div className="modal-body">
          {children}
          {error && <div className="alert alert-danger" style={{ marginTop: 14 }}>{error}</div>}
        </div>
        <div className="modal-footer">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Đóng</button>
          <button type="submit" className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`} disabled={busy}>{busy ? 'Đang lưu…' : submitText}</button>
        </div>
      </form>
    </div>
  );
};

type SoNhap = Record<keyof SoLuongHoSo, string>;
const SO_TRONG: SoNhap = { ban_chinh: '', phu_luc: '', so_trang: '' };
const thanhSo = (n: SoNhap): SoLuongHoSo => {
  const so = (x: string) => (x.trim() === '' ? NaN : Number(x));
  return { ban_chinh: so(n.ban_chinh), phu_luc: so(n.phu_luc), so_trang: so(n.so_trang) };
};

const SoLuongInput: React.FC<{ value: SoNhap; onChange: (v: SoNhap) => void; required?: boolean }> = ({ value, onChange, required = true }) => (
  <div className="form-grid full" style={{ gridColumn: '1 / -1', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
    {([['ban_chinh', 'Số bản chính'], ['phu_luc', 'Số phụ lục'], ['so_trang', 'Tổng số trang']] as const).map(([k, label]) => (
      <Field key={k} label={label} req={required}>
        <input className="input tabular" type="number" min={0} step={1} required={required} value={value[k]} onChange={(e) => onChange({ ...value, [k]: e.target.value })} />
      </Field>
    ))}
  </div>
);

const ViTriInput: React.FC<{ value: ViTriLuuTru; onChange: (v: ViTriLuuTru) => void; required?: boolean | (keyof ViTriLuuTru)[] }> = ({ value, onChange, required = true }) => (
  <>
    {([
      ['co_so', 'Cơ sở / chi nhánh', 'Trụ sở chính Hà Nội'],
      ['phong_khu_vuc', 'Phòng / khu vực', 'Phòng Văn thư, tầng 2'],
      ['tu_so', 'Tủ số', 'Tủ A01'],
      ['ngan_ke', 'Ngăn / kệ', 'Ngăn 2, kệ 1'],
      ['ma_hop', 'Mã hộp / file cứng', 'HOP-HD-2026-04'],
    ] as const).map(([k, label, ph]) => {
      const isReq = Array.isArray(required) ? required.includes(k) : required;
      return (
        <Field key={k} label={label} req={isReq}>
          <input className="input" required={isReq} placeholder={`VD: ${ph}`} value={value[k]} onChange={(e) => onChange({ ...value, [k]: e.target.value })} />
        </Field>
      );
    })}
  </>
);

const NhapForm: React.FC<{ tuVanBan?: VanBan; onClose: () => void }> = ({ tuVanBan: vb, onClose }) => {
  const { createHoSoGoc, addLoaiHoSo, deleteLoaiHoSo, addToast, currentUser, hoSoGocs, loaiHoSoTuTao, loaiHoSoAn } = useApp();
  const dsLoaiHoSo = [...new Set([...LOAI_HO_SO_GOC.filter((c) => !loaiHoSoAn.includes(c)), ...loaiHoSoTuTao])];

  // Tính mã hồ sơ dự kiến (C001, C002, C003...)
  const maxSeq = hoSoGocs.reduce((m, h) => {
    const match = h.ma_ho_so.match(/(\d+)\s*$/);
    return Math.max(m, match ? Number(match[1]) : 0);
  }, 0);
  const maHoSoDuKien = `C${String(maxSeq + 1).padStart(3, '0')}`;

  const [f, setF] = useState({
    so_ky_hieu_goc: vb?.ky_hieu ?? '',
    ten_ho_so: vb?.trich_yeu ?? '',
    loai_ho_so: dsLoaiHoSo.find((l) => l === vb?.loai_vb_ten) ?? dsLoaiHoSo[0] ?? '',
    doi_tac: vb?.noi_gui ?? '',
    ngay_ban_hanh: vb?.ngay_vb ?? '',
    ngay_hieu_luc: '',
    gia_tri_luu_tru: '',
    thoi_han_luu_tru: DANH_MUC_LUU_TRU[1],
    ghi_chu: '',
    nguoi_doi_chieu: currentUser?.ho_ten ?? '',
  });
  const [loaiOpen, setLoaiOpen] = useState(false);
  const [confirmDeleteLoai, setConfirmDeleteLoai] = useState<string | null>(null);
  const loaiDropdownRef = useRef<HTMLDivElement>(null);
  const [addingLoai, setAddingLoai] = useState(false);
  const [newLoaiName, setNewLoaiName] = useState('');
  const [soLuong, setSoLuong] = useState<SoNhap>(SO_TRONG);
  const [viTri, setViTri] = useState<ViTriLuuTru>({ co_so: 'Trụ sở chính Hà Nội', phong_khu_vuc: '', tu_so: '', ngan_ke: '', ma_hop: '' });
  const [files, setFiles] = useState<File[]>([]);
  const bind = (k: keyof typeof f) => ({
    value: f[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value }),
  });

  useEffect(() => {
    if (!loaiOpen) return;
    const onDown = (e: MouseEvent) => {
      if (loaiDropdownRef.current && !loaiDropdownRef.current.contains(e.target as Node)) {
        setLoaiOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [loaiOpen]);

  const handleSaveNewLoai = () => {
    const r = addLoaiHoSo(newLoaiName);
    if (!r.ok) addToast(r.error || 'Không thể thêm loại hồ sơ.', 'error');
    else if (r.ten) {
      setF((prev) => ({ ...prev, loai_ho_so: r.ten! }));
      setNewLoaiName('');
      setAddingLoai(false);
    }
  };

  const handleConfirmDeleteLoai = () => {
    if (!confirmDeleteLoai) return;
    const target = confirmDeleteLoai;
    const r = deleteLoaiHoSo(target);
    setConfirmDeleteLoai(null);
    if (!r.ok) {
      addToast(r.error || 'Không thể xóa loại hồ sơ.', 'error');
      return;
    }
    if (f.loai_ho_so === target) {
      const remaining = dsLoaiHoSo.filter((l) => l !== target);
      setF((prev) => ({ ...prev, loai_ho_so: remaining[0] ?? '' }));
    }
  };

  return (
    <>
    <FormModal
      title="Nhập kho hồ sơ gốc"
      submitText="Nhập kho và cấp mã"
      onClose={onClose}
      onSubmit={() => createHoSoGoc({ ...f, la_mat: vb?.la_mat ?? false, so_luong: thanhSo(soLuong), vi_tri: viTri, files, van_ban_id: vb?.id })}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '10px 14px',
          marginBottom: 14,
          borderRadius: 10,
          background: '#eff6ff',
          border: '1px solid #bfdbfe',
        }}
      >
        <span style={{ fontSize: 12.5, fontWeight: 600, color: '#1e40af' }}>
          Mã hồ sơ dự kiến (tự động cấp)
        </span>
        <strong className="tabular" style={{ fontSize: 16, color: '#1d4ed8' }}>
          {maHoSoDuKien}
        </strong>
      </div>

      <div className="form-grid">
        <Field label="Số hiệu / ký hiệu văn bản gốc" req><input className="input" required {...bind('so_ky_hieu_goc')} /></Field>
        <div className="form-group" ref={loaiDropdownRef} style={{ position: 'relative' }}>
          <div className="form-label" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span>Loại hồ sơ <span className="req">*</span></span>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              style={{ padding: '1px 6px', fontSize: 11.5 }}
              onClick={() => { setAddingLoai((v) => !v); setNewLoaiName(''); setLoaiOpen(false); }}
            >
              <IconPlus size={12} /> Thêm loại
            </button>
          </div>
          <button
            type="button"
            className="select"
            style={{
              textAlign: 'left',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              cursor: 'pointer',
              width: '100%',
            }}
            onClick={() => setLoaiOpen((v) => !v)}
          >
            <span>{f.loai_ho_so || '— Chọn loại hồ sơ —'}</span>
          </button>
          {loaiOpen && (
            <div
              style={{
                position: 'absolute',
                top: '100%',
                left: 0,
                right: 0,
                marginTop: 4,
                background: '#ffffff',
                border: '1px solid var(--border)',
                borderRadius: 8,
                boxShadow: '0 8px 24px rgba(15, 23, 42, 0.14)',
                zIndex: 70,
                maxHeight: 240,
                overflowY: 'auto',
                padding: 4,
              }}
            >
              {dsLoaiHoSo.map((l) => {
                const isSelected = f.loai_ho_so === l;
                return (
                  <div
                    key={l}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 6,
                      padding: '6px 8px',
                      borderRadius: 6,
                      cursor: 'pointer',
                      background: isSelected ? '#eff6ff' : 'transparent',
                      color: isSelected ? '#1d4ed8' : 'var(--text-primary)',
                      fontWeight: isSelected ? 600 : 400,
                      fontSize: 13.5,
                    }}
                    onClick={() => {
                      setF((prev) => ({ ...prev, loai_ho_so: l }));
                      setLoaiOpen(false);
                    }}
                  >
                    <span style={{ flex: 1 }}>{l}</span>
                    <button
                      type="button"
                      title={`Xóa loại hồ sơ "${l}"`}
                      aria-label={`Xóa loại hồ sơ ${l}`}
                      style={{
                        border: 'none',
                        background: 'transparent',
                        padding: 2,
                        color: '#cbd5e1',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                        flexShrink: 0,
                        transition: 'color 0.15s ease',
                      }}
                      onMouseEnter={(e) => { e.currentTarget.style.color = '#94a3b8'; }}
                      onMouseLeave={(e) => { e.currentTarget.style.color = '#cbd5e1'; }}
                      onClick={(e) => {
                        e.stopPropagation();
                        setConfirmDeleteLoai(l);
                      }}
                    >
                      <IconX size={13} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
          {addingLoai && (
            <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
              <input
                className="input"
                style={{ height: 32, fontSize: 12.5 }}
                value={newLoaiName}
                onChange={(e) => setNewLoaiName(e.target.value)}
                placeholder="Nhập tên loại hồ sơ mới..."
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleSaveNewLoai();
                  }
                }}
              />
              <button type="button" className="btn btn-primary btn-sm" onClick={handleSaveNewLoai}>Lưu</button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setAddingLoai(false); setNewLoaiName(''); }}>Hủy</button>
            </div>
          )}
        </div>
        <Field label="Tên hồ sơ / trích yếu" req full><textarea className="textarea" required {...bind('ten_ho_so')} /></Field>
        <Field label="Ngày ban hành" req><input type="date" className="input" required {...bind('ngay_ban_hanh')} /></Field>
        <Field label="Ngày hiệu lực"><input type="date" className="input" {...bind('ngay_hieu_luc')} /></Field>
        <Field label="Thời hạn lưu trữ" req><select className="select" required {...bind('thoi_han_luu_tru')}>{DANH_MUC_LUU_TRU.map((l) => <option key={l}>{l}</option>)}</select></Field>
        <SoLuongInput value={soLuong} onChange={setSoLuong} required={false} />
      </div>
      <div className="section-title">Vị trí lưu trữ chuẩn</div>
      <div className="form-grid"><ViTriInput value={viTri} onChange={setViTri} required={['co_so']} /></div>
      <div className="section-title">Bản mềm (bản scan từ hồ sơ gốc)</div>
      <FilePicker files={files} onChange={setFiles} title="Chọn hoặc kéo thả bản scan PDF" hint="File đầu tiên là bản scan hồ sơ gốc, các file sau là phụ lục. Nên dùng PDF/A, hệ thống tự nhận diện." />
      {files.length > 0 && (
        <div style={{ marginTop: 12 }}><Field label="Người đối chiếu bản mềm với bản cứng"><input className="input" {...bind('nguoi_doi_chieu')} /></Field></div>
      )}
      <div style={{ marginTop: 14 }}>
        <Field label="Ghi chú" full>
          <textarea className="textarea" rows={2} placeholder="Nhập ghi chú (nếu có)..." {...bind('ghi_chu')} />
        </Field>
      </div>
    </FormModal>

    {confirmDeleteLoai && (
      <div className="overlay" style={{ zIndex: 80 }} onClick={() => setConfirmDeleteLoai(null)}>
        <div className="modal" style={{ maxWidth: 420 }} onClick={(e) => e.stopPropagation()}>
          <div className="modal-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <strong>Xác nhận xóa</strong>
            <button type="button" className="icon-btn" onClick={() => setConfirmDeleteLoai(null)}>
              <IconX size={16} />
            </button>
          </div>
          <div className="modal-body">
            <p style={{ margin: 0, fontSize: 14 }}>
              Bạn có chắc chắn muốn xóa loại hồ sơ <strong>"{confirmDeleteLoai}"</strong> khỏi danh sách không?
            </p>
          </div>
          <div className="modal-footer">
            <button type="button" className="btn btn-ghost" onClick={() => setConfirmDeleteLoai(null)}>
              Hủy
            </button>
            <button type="button" className="btn btn-danger" onClick={handleConfirmDeleteLoai}>
              Xác nhận xóa
            </button>
          </div>
        </div>
      </div>
    )}
    </>
  );
};

const NguoiSelect: React.FC<{ value: string; onChange: (v: string) => void; tru?: string }> = ({ value, onChange, tru }) => {
  const { users } = useApp();
  return (
    <select className="select" required value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">Chọn người</option>
      {users.filter((u) => u.dang_hoat_dong && u.id !== tru).map((u) => <option key={u.id} value={u.id}>{u.ho_ten} ({u.phong_ban})</option>)}
    </select>
  );
};

const MuonForm: React.FC<{ hoSo: HoSoGoc; onClose: () => void }> = ({ hoSo, onClose }) => {
  const { createPhieuMuon, canManageHoSoGoc, currentUser, config } = useApp();
  const [nguoi, setNguoi] = useState(canManageHoSoGoc() ? '' : currentUser!.id);
  const [han, setHan] = useState('');
  const [mucDich, setMucDich] = useState('');
  return (
    <FormModal title={`Phiếu yêu cầu mượn ${hoSo.ma_ho_so}`} submitText="Gửi yêu cầu mượn" onClose={onClose}
      onSubmit={() => createPhieuMuon({ ho_so_id: hoSo.id, nguoi_muon_id: nguoi, han_tra: han, muc_dich: mucDich })}>
      <p style={{ marginTop: 0 }}>{hoSo.ten_ho_so}</p>
      <div className="form-grid">
        <Field label="Người mượn" req>
          {canManageHoSoGoc() ? <NguoiSelect value={nguoi} onChange={setNguoi} /> : <input className="input" disabled value={`${currentUser!.ho_ten} (${currentUser!.phong_ban})`} />}
        </Field>
        <Field label="Hạn trả" req><input type="date" className="input" required min={config.ngay_he_thong} value={han} onChange={(e) => setHan(e.target.value)} /></Field>
        <Field label="Mục đích mượn" req full><textarea className="textarea" required value={mucDich} onChange={(e) => setMucDich(e.target.value)} /></Field>
      </div>
    </FormModal>
  );
};

const GiaoForm: React.FC<{ hoSo: HoSoGoc; phieu: PhieuMuonTra; onClose: () => void }> = ({ hoSo, phieu, onClose }) => {
  const { xacNhanGiao } = useApp();
  const s = hoSo.so_luong;
  const [soLuong, setSoLuong] = useState<SoNhap>({ ban_chinh: String(s.ban_chinh), phu_luc: String(s.phu_luc), so_trang: String(s.so_trang) });
  const [tinhTrang, setTinhTrang] = useState('');
  return (
    <FormModal title={`Bàn giao ${hoSo.ma_ho_so} cho ${phieu.nguoi_muon}`} submitText="Xác nhận đã giao" onClose={onClose}
      onSubmit={() => xacNhanGiao(phieu.id, thanhSo(soLuong), tinhTrang)}>
      <p style={{ marginTop: 0 }}>Ghi đúng số lượng thực giao. Khi trả, hệ thống so với số này. Sau bước này {phieu.nguoi_muon} phải tự xác nhận đã nhận.</p>
      <div className="form-grid">
        <SoLuongInput value={soLuong} onChange={setSoLuong} />
        <Field label="Tình trạng khi giao" req full><input className="input" required placeholder="VD: Nguyên vẹn, đủ dấu giáp lai" value={tinhTrang} onChange={(e) => setTinhTrang(e.target.value)} /></Field>
      </div>
    </FormModal>
  );
};

const ChuyenForm: React.FC<{ hoSo: HoSoGoc; phieu: PhieuMuonTra; onClose: () => void }> = ({ hoSo, phieu, onClose }) => {
  const { chuyenTiepHoSo } = useApp();
  const giu = nguoiDangGiu(phieu);
  const [nguoi, setNguoi] = useState('');
  const [ghiChu, setGhiChu] = useState('');
  return (
    <FormModal title={`Chuyển tiếp ${hoSo.ma_ho_so}`} submitText="Gửi yêu cầu chuyển tiếp" onClose={onClose} onSubmit={() => chuyenTiepHoSo(phieu.id, nguoi, ghiChu)}>
      <p style={{ marginTop: 0 }}><strong>{giu.ten}</strong> vẫn chịu trách nhiệm cho đến khi người nhận xác nhận.</p>
      <div className="form-grid">
        <Field label="Chuyển cho" req><NguoiSelect value={nguoi} onChange={setNguoi} tru={giu.id} /></Field>
        <Field label="Ghi chú"><input className="input" value={ghiChu} onChange={(e) => setGhiChu(e.target.value)} /></Field>
      </div>
    </FormModal>
  );
};

const TraForm: React.FC<{ hoSo: HoSoGoc; phieu: PhieuMuonTra; onClose: () => void }> = ({ hoSo, phieu, onClose }) => {
  const { returnHoSo } = useApp();
  const [soLuong, setSoLuong] = useState<SoNhap>(SO_TRONG);
  const [nguyenVen, setNguyenVen] = useState<'' | 'co' | 'khong'>('');
  const [ghiChu, setGhiChu] = useState('');
  const daNhap = Object.values(soLuong).every((v) => v.trim() !== '') && nguyenVen !== '';
  const du = phieu.so_luong_giao !== null && khopSoLuong(phieu.so_luong_giao, thanhSo(soLuong));
  const dat = du && nguyenVen === 'co';
  return (
    <FormModal title={`Kiểm tra trả ${hoSo.ma_ho_so}`} submitText={daNhap && !dat ? 'Ghi biên bản sai lệch' : 'Xác nhận trả, đưa về kho'} danger={daNhap && !dat} onClose={onClose}
      onSubmit={() => returnHoSo({ phieu_id: phieu.id, so_luong: thanhSo(soLuong), nguyen_ven: nguyenVen === 'co', ghi_chu: ghiChu })}>
      <p style={{ marginTop: 0 }}>
        Lúc giao: <strong>{soLuongText(phieu.so_luong_giao)}</strong>. Tình trạng: {phieu.tinh_trang_giao}.<br />Nhập số lượng đếm được khi nhận lại.
      </p>
      <div className="form-grid">
        <SoLuongInput value={soLuong} onChange={setSoLuong} />
        <Field label="Tình trạng khi trả" req>
          <select className="select" required value={nguyenVen} onChange={(e) => setNguyenVen(e.target.value as typeof nguyenVen)}>
            <option value="">Chọn sau khi kiểm tra</option>
            <option value="co">Nguyên vẹn</option>
            <option value="khong">Hư hỏng, rách, sai khác</option>
          </select>
        </Field>
        <Field label="Ghi chú / nội dung sai lệch" req={daNhap && !dat}><input className="input" value={ghiChu} onChange={(e) => setGhiChu(e.target.value)} /></Field>
      </div>
      {daNhap && (
        <div className={`alert ${dat ? 'alert-success' : 'alert-danger'}`} style={{ marginTop: 14 }}>
          {dat ? 'Đủ số lượng và nguyên vẹn. Hồ sơ sẽ về trạng thái Đang lưu kho.' : `${du ? 'Hồ sơ không nguyên vẹn' : 'Số lượng không khớp lúc giao'}. Hồ sơ chưa được đưa về kho, người mượn vẫn chịu trách nhiệm.`}
        </div>
      )}
    </FormModal>
  );
};

const ViTriForm: React.FC<{ hoSo: HoSoGoc; onClose: () => void }> = ({ hoSo, onClose }) => {
  const { capNhatViTri } = useApp();
  const [v, setV] = useState(hoSo.vi_tri);
  return (
    <FormModal title={`Đổi vị trí lưu ${hoSo.ma_ho_so}`} submitText="Lưu vị trí" onClose={onClose} onSubmit={() => capNhatViTri(hoSo.id, v)}>
      <div className="form-grid"><ViTriInput value={v} onChange={setV} /></div>
    </FormModal>
  );
};

const BanMemForm: React.FC<{ hoSo: HoSoGoc; onClose: () => void }> = ({ hoSo, onClose }) => {
  const { uploadHoSoBanMem, currentUser } = useApp();
  const [files, setFiles] = useState<File[]>([]);
  const [loai, setLoai] = useState<BanMemHoSoGoc['loai_ban']>(hoSo.ban_mems.length ? 'CAP_NHAT' : 'BAN_SCAN_GOC');
  const [phienBan, setPhienBan] = useState(hoSo.ban_mems.length ? '' : 'v1.0');
  const [nguoi, setNguoi] = useState(currentUser?.ho_ten ?? '');
  const [ghiChu, setGhiChu] = useState('');
  return (
    <FormModal title={`Bổ sung bản mềm cho ${hoSo.ma_ho_so}`} submitText="Lưu bản mềm" onClose={onClose}
      onSubmit={() => files[0] ? uploadHoSoBanMem(hoSo.id, files[0], { loai_ban: loai, phien_ban: phienBan, nguoi_doi_chieu: nguoi, ghi_chu: ghiChu }) : { ok: false, error: 'Vui lòng chọn file.' }}>
      <FilePicker files={files} onChange={(f) => setFiles(f.slice(-1))} title="Chọn hoặc kéo thả một file" />
      <div className="form-grid" style={{ marginTop: 14 }}>
        <Field label="Loại bản" req>
          <select className="select" value={loai} onChange={(e) => setLoai(e.target.value as typeof loai)}>
            {Object.entries(LOAI_BAN).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </Field>
        <Field label="Phiên bản / tên phụ lục" req><input className="input" required placeholder="VD: v2.0, Phụ lục 01" value={phienBan} onChange={(e) => setPhienBan(e.target.value)} /></Field>
        <Field label="Người đối chiếu với bản cứng" req><input className="input" required value={nguoi} onChange={(e) => setNguoi(e.target.value)} /></Field>
        <Field label="Ghi chú"><input className="input" value={ghiChu} onChange={(e) => setGhiChu(e.target.value)} /></Field>
      </div>
    </FormModal>
  );
};

const TRANG_THAI_FORM = {
  'thanh-ly': { title: 'Thanh lý hoặc bàn giao ra ngoài', to: 'DA_THANH_LY', label: 'Lý do, đơn vị nhận, số biên bản' },
  'bao-mat': { title: 'Báo mất / thất lạc', to: 'BAO_MAT', label: 'Hoàn cảnh, thời điểm phát hiện' },
  'tim-thay': { title: 'Tìm thấy, nhập lại kho', to: 'DANG_LUU_KHO', label: 'Nơi tìm thấy, tình trạng' },
} as const;

const TrangThaiForm: React.FC<{ kind: keyof typeof TRANG_THAI_FORM; hoSo: HoSoGoc; onClose: () => void }> = ({ kind, hoSo, onClose }) => {
  const { doiTrangThaiHoSo } = useApp();
  const [lyDo, setLyDo] = useState('');
  const c = TRANG_THAI_FORM[kind];
  return (
    <FormModal title={`${c.title}: ${hoSo.ma_ho_so}`} submitText="Xác nhận" danger={kind !== 'tim-thay'} onClose={onClose} onSubmit={() => doiTrangThaiHoSo(hoSo.id, c.to, lyDo)}>
      <Field label={c.label} req><textarea className="textarea" required value={lyDo} onChange={(e) => setLyDo(e.target.value)} /></Field>
    </FormModal>
  );
};

const LOAI_BAN: Record<BanMemHoSoGoc['loai_ban'], string> = {
  BAN_SCAN_GOC: 'Bản scan từ hồ sơ gốc',
  PHU_LUC: 'Phụ lục đi kèm',
  CAP_NHAT: 'Phiên bản cập nhật',
};
export const LoaiBanLabel: React.FC<{ loai: BanMemHoSoGoc['loai_ban'] }> = ({ loai }) => <>{LOAI_BAN[loai]}</>;

export const HoSoForm: React.FC<{ action: HoSoAction; onClose: () => void }> = ({ action: a, onClose }) => {
  switch (a.kind) {
    case 'nhap': return <NhapForm tuVanBan={a.tuVanBan} onClose={onClose} />;
    case 'muon': return <MuonForm hoSo={a.hoSo} onClose={onClose} />;
    case 'giao': return <GiaoForm hoSo={a.hoSo} phieu={a.phieu} onClose={onClose} />;
    case 'chuyen': return <ChuyenForm hoSo={a.hoSo} phieu={a.phieu} onClose={onClose} />;
    case 'tra': return <TraForm hoSo={a.hoSo} phieu={a.phieu} onClose={onClose} />;
    case 'vi-tri': return <ViTriForm hoSo={a.hoSo} onClose={onClose} />;
    case 'ban-mem': return <BanMemForm hoSo={a.hoSo} onClose={onClose} />;
    default: return <TrangThaiForm kind={a.kind} hoSo={a.hoSo} onClose={onClose} />;
  }
};
