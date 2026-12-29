import React, { useState } from 'react';
import { useApp } from '../store/AppContext';
import { RoleBadge } from './StatusBadge';
import { IconCheck, IconLock, IconShield } from './Icons';

export const LoginScreen: React.FC = () => {
  const { login, quickLogin, users } = useApp();
  const [username, setUsername] = useState('vanthu');
  const [password, setPassword] = useState('123456');
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const res = login(username, password);
    if (!res.ok) setError(res.error || 'Đăng nhập thất bại');
  };

  const demoUsers = users.filter((u) =>
    ['u_vanthu', 'u_nhanvien', 'u_lanhdao', 'u_admin'].includes(u.id)
  );

  return (
    <div className="login-page">
      <div className="login-card">
        <div className="login-left">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 28 }}>
              <div className="brand-logo" style={{ width: 44, height: 44, fontSize: 16 }}>
                CPC1
              </div>
              <div>
                <div style={{ fontWeight: 700, fontSize: 17 }}>CPC1HN Văn thư</div>
                <div style={{ fontSize: 12, color: '#94a3b8' }}>
                  Hệ thống Quản lý Văn bản Đi – Đến
                </div>
              </div>
            </div>
            <h1 style={{ fontSize: 26, lineHeight: 1.3, margin: '0 0 14px', fontWeight: 700 }}>
              Cấp số tự động, lưu bản scan & tra cứu tức thì
            </h1>
            <p style={{ color: '#cbd5e1', fontSize: 13.5, margin: '0 0 28px' }}>
              Quy trình chuẩn quản lý văn bản nội bộ: tự động chừa số trống theo ngày, chống trùng số,
              phân quyền bảo mật sổ HĐQT và xuất báo cáo Excel chỉ trong một cú nhấp chuột.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
              {[
                'Mỗi sổ dãy số riêng, chạy 01/01 đến 31/12',
                'Tự động giữ N số trống cuối mỗi ngày',
                'Tìm kiếm tiếng Việt không dấu, xem trước PDF/ảnh',
                'Nhật ký thay đổi đầy đủ & phân quyền 4 vai trò',
              ].map((item) => (
                <div
                  key={item}
                  style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13, color: '#e2e8f0' }}
                >
                  <span
                    style={{
                      width: 22,
                      height: 22,
                      borderRadius: 999,
                      background: 'rgba(59,130,246,0.28)',
                      color: '#93c5fd',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <IconCheck size={13} />
                  </span>
                  {item}
                </div>
              ))}
            </div>
          </div>

          <div style={{ fontSize: 12, color: '#64748b', marginTop: 24 }}>
            © 2026 Công ty Cổ phần Dược phẩm CPC1 Hà Nội · Bản Demo (Mock Data)
          </div>
        </div>

        <div className="login-right">
          <h2 style={{ margin: '0 0 4px', fontSize: 21, fontWeight: 700 }}>Đăng nhập hệ thống</h2>
          <p style={{ margin: '0 0 22px', color: 'var(--text-muted)', fontSize: 13 }}>
            Nhập tài khoản nội bộ hoặc chọn nhanh vai trò trải nghiệm bên dưới
          </p>

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="form-group">
              <label className="form-label">Tên đăng nhập</label>
              <input
                className="input"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="vanthu / nhanvien / lanhdao / admin"
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Mật khẩu</label>
              <input
                className="input"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="123456"
                required
              />
            </div>
            {error && (
              <div className="alert alert-danger" style={{ padding: '9px 12px' }}>
                <IconLock size={16} /> {error}
              </div>
            )}
            <button type="submit" className="btn btn-primary btn-lg" style={{ width: '100%' }}>
              Đăng nhập
            </button>
          </form>

          <div
            style={{
              margin: '24px 0 12px',
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              color: 'var(--text-muted)',
              fontSize: 12,
              fontWeight: 600,
            }}
          >
            <IconShield size={14} />
            ĐĂNG NHẬP NHANH THEO VAI TRÒ (Mật khẩu: 123456)
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {demoUsers.map((u) => (
              <button
                key={u.id}
                type="button"
                className="demo-role-btn"
                onClick={() => quickLogin(u.id)}
              >
                <div>
                  <div style={{ fontWeight: 600, fontSize: 13.5, color: 'var(--text-primary)' }}>
                    {u.ho_ten}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    {u.phong_ban} · <code>{u.ten_dang_nhap}</code>
                  </div>
                </div>
                <RoleBadge role={u.vai_tro} />
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
