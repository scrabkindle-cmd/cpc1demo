import React, { useState } from 'react';
import { useApp } from '../store/AppContext';
import { ROLE_LABELS } from './StatusBadge';
import { formatDateTimeVN } from '../utils/vietnamese';
import type { NguoiDung, SoVanBan } from '../types';

type AdminTab = 'books' | 'types' | 'users' | 'config' | 'logs' | 'import';

export const AdminPage: React.FC = () => {
  const [tab, setTab] = useState<AdminTab>('books');
  const tabs: [AdminTab, string][] = [
    ['books', 'Sổ văn bản'], ['types', 'Loại văn bản'], ['users', 'Người dùng'],
    ['config', 'Cấu hình & phân quyền'], ['import', 'Nhập sổ cũ'], ['logs', 'Nhật ký'],
  ];
  return (
    <div>
      <div className="tabs">
        {tabs.map(([k, l]) => (
          <button key={k} className={`tab-btn ${tab === k ? 'active' : ''}`} onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>
      {tab === 'books' && <BooksTab />}
      {tab === 'types' && <TypesTab />}
      {tab === 'users' && <UsersTab />}
      {tab === 'config' && <ConfigTab />}
      {tab === 'import' && <ImportTab />}
      {tab === 'logs' && <LogsTab />}
    </div>
  );
};

const BooksTab: React.FC = () => {
  const { soVbs, loaiVbs, config, saveBook, toggleBookStatus, setBookStartNumber, createNewYearBooks } = useApp();
  const [edit, setEdit] = useState<Partial<SoVanBan> | null>(null);
  const [startMap, setStartMap] = useState<Record<string, string>>({});
  const [year, setYear] = useState(String(Number(config.ngay_he_thong.slice(0, 4)) + 1));

  return (
    <div className="card">
      <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h2 className="card-title">Sổ văn bản</h2>
        <div style={{ display: 'flex', gap: 8 }}>
          <input className="input" style={{ width: 90 }} value={year} onChange={(e) => setYear(e.target.value)} />
          <button className="btn btn-secondary" onClick={() => createNewYearBooks(Number(year))}>Tạo sổ năm mới</button>
          <button className="btn btn-primary" onClick={() => setEdit({ ten: '', nam: Number(config.ngay_he_thong.slice(0, 4)), huong: 'DI', mau_ky_hieu: '{so}/{nam}/{ky_hieu}-{ma_cong_ty}', so_luong_so_trong: 3, loai_id: loaiVbs[0]?.id ?? null })}>+ Thêm sổ</button>
        </div>
      </div>
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>Tên sổ</th><th>Năm</th><th>Hướng</th><th>Mẫu ký hiệu</th><th>Số hiện tại</th><th>Số trống/ngày</th><th>Trạng thái</th><th>Đặt số bắt đầu</th><th /></tr></thead>
          <tbody>
            {soVbs.map((s) => (
              <tr key={s.id}>
                <td><strong>{s.ten}</strong></td><td>{s.nam}</td><td>{s.huong}</td>
                <td><code>{s.mau_ky_hieu}</code></td>
                <td className="tabular">{s.so_hien_tai}</td>
                <td>{s.so_luong_so_trong}</td>
                <td>{s.trang_thai === 'DANG_DUNG' ? <span className="badge badge-emerald">Đang dùng</span> : s.trang_thai === 'DA_KHOA' ? <span className="badge badge-rose">Đã khóa</span> : <span className="badge badge-slate">Ngừng dùng</span>}</td>
                <td style={{ whiteSpace: 'nowrap' }}>
                  <input className="input" style={{ width: 70, display: 'inline-block' }} type="number" min={1} value={startMap[s.id] || ''} onChange={(e) => setStartMap({ ...startMap, [s.id]: e.target.value })} />
                  <button className="btn btn-ghost btn-sm" disabled={!startMap[s.id]} onClick={() => setBookStartNumber(s.id, Number(startMap[s.id]))}>Đặt</button>
                </td>
                <td style={{ whiteSpace: 'nowrap' }}>
                  <button className="btn btn-ghost btn-sm" onClick={() => setEdit(s)}>Sửa</button>
                  {s.trang_thai === 'DANG_DUNG' ? (
                    <>
                      <button className="btn btn-ghost btn-sm" onClick={() => toggleBookStatus(s.id, 'NGUNG_DUNG')}>Ngừng</button>
                      <button className="btn btn-ghost btn-sm" onClick={() => toggleBookStatus(s.id, 'DA_KHOA')}>Khóa sổ</button>
                    </>
                  ) : s.trang_thai === 'NGUNG_DUNG' ? (
                    <button className="btn btn-ghost btn-sm" onClick={() => toggleBookStatus(s.id, 'DANG_DUNG')}>Dùng lại</button>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {edit && (
        <div className="overlay" onClick={() => setEdit(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header"><strong>{edit.id ? 'Sửa sổ' : 'Thêm sổ'}</strong></div>
            <div className="modal-body">
              <div className="form-group"><label className="form-label">Tên sổ</label>
                <input className="input" value={edit.ten || ''} onChange={(e) => setEdit({ ...edit, ten: e.target.value })} /></div>
              <div className="form-grid">
                <div className="form-group"><label className="form-label">Năm</label>
                  <input className="input" type="number" value={edit.nam || ''} onChange={(e) => setEdit({ ...edit, nam: Number(e.target.value) })} /></div>
                <div className="form-group"><label className="form-label">Hướng</label>
                  <select className="select" value={edit.huong} onChange={(e) => setEdit({ ...edit, huong: e.target.value as 'DI' | 'DEN' })}>
                    <option value="DI">Đi</option><option value="DEN">Đến</option></select></div>
                <div className="form-group"><label className="form-label">Loại văn bản</label>
                  <select className="select" value={edit.loai_id || ''} onChange={(e) => setEdit({ ...edit, loai_id: e.target.value || null })}>
                    <option value="">(Theo nơi gửi)</option>
                    {loaiVbs.map((l) => <option key={l.id} value={l.id}>{l.ten}</option>)}</select></div>
                <div className="form-group"><label className="form-label">Số trống mỗi ngày (N)</label>
                  <input className="input" type="number" min={0} value={edit.so_luong_so_trong ?? 0} onChange={(e) => setEdit({ ...edit, so_luong_so_trong: Number(e.target.value) })} /></div>
              </div>
              <div className="form-group"><label className="form-label">Mẫu số, ký hiệu</label>
                <input className="input" value={edit.mau_ky_hieu || ''} onChange={(e) => setEdit({ ...edit, mau_ky_hieu: e.target.value })} />
                <div className="form-hint">Biến: {'{so}'} {'{nam}'} {'{ky_hieu}'} {'{ma_cong_ty}'}. Mặc định: Số/Năm/Loại-Mã đơn vị</div></div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-ghost" onClick={() => setEdit(null)}>Đóng</button>
              <button className="btn btn-primary" disabled={!edit.ten?.trim()} onClick={() => {
                saveBook({ so_hien_tai: 0, ngay_cap_gan_nhat: null, trang_thai: 'DANG_DUNG', ...edit, ten: edit.ten!, nam: edit.nam!, huong: edit.huong! });
                setEdit(null);
              }}>Lưu</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const TypesTab: React.FC = () => {
  const { loaiVbs, saveDocType, toggleDocType } = useApp();
  const [ten, setTen] = useState('');
  const [kh, setKh] = useState('');
  return (
    <div className="card">
      <div className="card-header"><h2 className="card-title">Loại văn bản & ký hiệu</h2></div>
      <div className="card-body">
        <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
          <input className="input" placeholder="Tên loại" value={ten} onChange={(e) => setTen(e.target.value)} />
          <input className="input" placeholder="Ký hiệu (VD: CV)" value={kh} onChange={(e) => setKh(e.target.value)} />
          <button className="btn btn-primary" disabled={!ten.trim() || !kh.trim()} onClick={() => { saveDocType({ ten: ten.trim(), ky_hieu: kh.trim(), dang_dung: true }); setTen(''); setKh(''); }}>Thêm</button>
        </div>
        <table className="table">
          <thead><tr><th>Tên</th><th>Ký hiệu</th><th>Trạng thái</th><th /></tr></thead>
          <tbody>
            {loaiVbs.map((l) => (
              <tr key={l.id}>
                <td>{l.ten}</td><td><code>{l.ky_hieu}</code></td>
                <td>{l.dang_dung ? <span className="badge badge-emerald">Đang dùng</span> : <span className="badge badge-slate">Ngừng</span>}</td>
                <td><button className="btn btn-ghost btn-sm" onClick={() => toggleDocType(l.id)}>{l.dang_dung ? 'Ngừng dùng' : 'Dùng lại'}</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

const UsersTab: React.FC = () => {
  const { users, saveUser, toggleUserActive } = useApp();
  const [u, setU] = useState<Partial<NguoiDung>>({ vai_tro: 'NHAN_VIEN' });
  return (
    <div className="card">
      <div className="card-header"><h2 className="card-title">Người dùng</h2></div>
      <div className="card-body">
        <div style={{ display: 'flex', gap: 8, marginBottom: 14, flexWrap: 'wrap' }}>
          <input className="input" style={{ width: 150 }} placeholder="Tên đăng nhập" value={u.ten_dang_nhap || ''} onChange={(e) => setU({ ...u, ten_dang_nhap: e.target.value })} />
          <input className="input" style={{ width: 180 }} placeholder="Họ tên" value={u.ho_ten || ''} onChange={(e) => setU({ ...u, ho_ten: e.target.value })} />
          <input className="input" style={{ width: 150 }} placeholder="Phòng ban" value={u.phong_ban || ''} onChange={(e) => setU({ ...u, phong_ban: e.target.value })} />
          <select className="select" style={{ width: 150 }} value={u.vai_tro} onChange={(e) => setU({ ...u, vai_tro: e.target.value as NguoiDung['vai_tro'] })}>
            {Object.entries(ROLE_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
          <button className="btn btn-primary" disabled={!u.ten_dang_nhap?.trim() || !u.ho_ten?.trim()} onClick={() => {
            saveUser({ mat_khau: '123456', email: `${u.ten_dang_nhap}@cpc1hn.vn`, dang_hoat_dong: true, phong_ban: '', ...u, ten_dang_nhap: u.ten_dang_nhap!.trim(), ho_ten: u.ho_ten!.trim(), vai_tro: u.vai_tro! });
            setU({ vai_tro: 'NHAN_VIEN' });
          }}>Thêm (mật khẩu 123456)</button>
        </div>
        <table className="table">
          <thead><tr><th>Đăng nhập</th><th>Họ tên</th><th>Phòng ban</th><th>Vai trò</th><th>Trạng thái</th><th /></tr></thead>
          <tbody>
            {users.map((x) => (
              <tr key={x.id}>
                <td>{x.ten_dang_nhap}</td><td>{x.ho_ten}</td><td>{x.phong_ban}</td><td>{ROLE_LABELS[x.vai_tro]}</td>
                <td>{x.dang_hoat_dong ? <span className="badge badge-emerald">Hoạt động</span> : <span className="badge badge-rose">Khóa</span>}</td>
                <td><button className="btn btn-ghost btn-sm" onClick={() => toggleUserActive(x.id)}>{x.dang_hoat_dong ? 'Khóa' : 'Mở khóa'}</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

const ConfigTab: React.FC = () => {
  const { config, updateConfig } = useApp();
  const [c, setC] = useState(config);
  const next = (days: number) => {
    const d = new Date(config.ngay_he_thong + 'T00:00:00Z');
    d.setUTCDate(d.getUTCDate() + days);
    const iso = d.toISOString().slice(0, 10);
    updateConfig({ ngay_he_thong: iso, gia_lap_ngay: true });
  };
  return (
    <div className="card">
      <div className="card-header"><h2 className="card-title">Cấu hình hệ thống</h2></div>
      <div className="card-body">
        <div className="form-grid">
          <div className="form-group"><label className="form-label">Mã công ty</label>
            <input className="input" value={c.ma_cong_ty} onChange={(e) => setC({ ...c, ma_cong_ty: e.target.value })} /></div>
          <div className="form-group"><label className="form-label">Tên công ty</label>
            <input className="input" value={c.ten_cong_ty} onChange={(e) => setC({ ...c, ten_cong_ty: e.target.value })} /></div>
          <div className="form-group"><label className="form-label">Nhắc scan sau (ngày)</label>
            <input className="input" type="number" min={1} value={c.so_ngay_nhac_scan} onChange={(e) => setC({ ...c, so_ngay_nhac_scan: Number(e.target.value) })} /></div>
          <div className="form-group"><label className="form-label">Nhắc trước hạn trả hồ sơ gốc (ngày)</label>
            <input className="input" type="number" min={0} value={c.so_ngay_nhac_tra} onChange={(e) => setC({ ...c, so_ngay_nhac_tra: Number(e.target.value) })} /></div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 14 }}>
          <label><input type="checkbox" checked={c.cho_phep_van_thu_them_loai_vb} onChange={(e) => setC({ ...c, cho_phep_van_thu_them_loai_vb: e.target.checked })} /> Cho phép Văn thư tự thêm loại văn bản</label>
          <label><input type="checkbox" checked={c.cho_phep_van_thu_them_so_den} onChange={(e) => setC({ ...c, cho_phep_van_thu_them_so_den: e.target.checked })} /> Cho phép Văn thư tự thêm sổ văn bản đến</label>
        </div>
        <button className="btn btn-primary" style={{ marginTop: 12 }} onClick={() => updateConfig({ ...c, ngay_he_thong: config.ngay_he_thong, gia_lap_ngay: config.gia_lap_ngay })}>Lưu cấu hình</button>

        <hr style={{ margin: '22px 0', border: 0, borderTop: '1px solid var(--border)' }} />
        <h3 style={{ fontSize: 15 }}>Giả lập ngày (để thử nghiệm)</h3>
        <p className="form-hint">Ngày hệ thống: <strong>{config.ngay_he_thong}</strong> ({config.gia_lap_ngay ? 'đang giả lập' : 'theo ngày thật, tự cập nhật'}). Sang ngày mới, hệ thống tự cách số trống cho ngày vừa qua. Thử xong nên bấm "Reset mẫu".</p>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn btn-secondary" onClick={() => next(1)}>+1 ngày</button>
          <button className="btn btn-secondary" onClick={() => next(7)}>+7 ngày</button>
          <button className="btn btn-secondary" onClick={() => updateConfig({ ngay_he_thong: `${Number(config.ngay_he_thong.slice(0, 4)) + 1}-01-01`, gia_lap_ngay: true })}>Sang 01/01 năm sau</button>
          <button className="btn btn-ghost" disabled={!config.gia_lap_ngay} onClick={() => updateConfig({ gia_lap_ngay: false })}>Về ngày thật</button>
        </div>
      </div>
    </div>
  );
};

const ImportTab: React.FC = () => {
  const { soVbs, importLegacyDocs, addToast } = useApp();
  const [soId, setSoId] = useState(soVbs[0]?.id || '');
  const [text, setText] = useState('');
  const run = () => {
    const rows = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((l) => {
      const p = l.split(/\t|;|,/).map((x) => x.trim());
      return { so: Number(p[0]), ky_hieu: p[1] || '', ngay_vb: p[2] || '', trich_yeu: p[3] || '', nguoi_ky: p[4] || '', noi_gui: p[5] || '', noi_nhan: p[6] || '', ghi_chu: p[7] || '' };
    }).filter((r) => r.so > 0);
    if (rows.length === 0) { addToast('Không đọc được dòng hợp lệ nào.', 'error'); return; }
    const r = importLegacyDocs(soId, rows);
    addToast(`Đã nhập ${r.imported} dòng, bỏ qua ${r.skipped} dòng (trùng số).`, 'success');
    setText('');
  };
  return (
    <div className="card">
      <div className="card-header"><h2 className="card-title">Nhập Excel sổ cũ</h2></div>
      <div className="card-body">
        <div className="alert alert-info" style={{ marginBottom: 12 }}>
          Dán dữ liệu copy từ Excel (hoặc chọn file CSV). Cột: Số · Ký hiệu · Ngày VB (YYYY-MM-DD) · Trích yếu · Người ký · Nơi gửi · Nơi nhận · Ghi chú.
        </div>
        <div className="form-group"><label className="form-label">Sổ</label>
          <select className="select" value={soId} onChange={(e) => setSoId(e.target.value)}>
            {soVbs.map((s) => <option key={s.id} value={s.id}>{s.ten}</option>)}</select></div>
        <input type="file" accept=".csv,.txt,.tsv" style={{ margin: '8px 0' }} onChange={async (e) => { const f = e.target.files?.[0]; if (f) setText(await f.text()); }} />
        <textarea className="textarea" style={{ minHeight: 160, fontFamily: 'monospace' }} value={text} onChange={(e) => setText(e.target.value)} placeholder={'101\t101/CV-CPC1HN\t2026-06-01\tV/v ...\tNguyễn Văn A\t\tPhòng TCHC\t'} />
        <button className="btn btn-primary" style={{ marginTop: 12 }} disabled={!text.trim()} onClick={run}>Nhập dữ liệu</button>
        <div className="form-hint" style={{ marginTop: 8 }}>Để triển khai giữa năm, dùng thêm "Đặt số bắt đầu" ở tab Sổ văn bản.</div>
      </div>
    </div>
  );
};

const LogsTab: React.FC = () => {
  const { logs } = useApp();
  const [q, setQ] = useState('');
  const list = logs.filter((l) => !q || (l.mo_ta + l.nguoi_dung_ten + l.hanh_dong).toLowerCase().includes(q.toLowerCase())).slice(0, 200);
  return (
    <div className="card">
      <div className="card-header"><h2 className="card-title">Nhật ký hệ thống</h2></div>
      <div className="card-body">
        <input className="input" placeholder="Lọc nhật ký…" value={q} onChange={(e) => setQ(e.target.value)} style={{ marginBottom: 12 }} />
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Thời gian</th><th>Người dùng</th><th>Hành động</th><th>Mô tả</th></tr></thead>
            <tbody>
              {list.map((l) => (
                <tr key={l.id}>
                  <td className="tabular" style={{ whiteSpace: 'nowrap' }}>{formatDateTimeVN(l.thoi_gian)}</td>
                  <td>{l.nguoi_dung_ten}</td><td><code>{l.hanh_dong}</code></td><td>{l.mo_ta}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
