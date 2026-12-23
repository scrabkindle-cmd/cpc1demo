import React from 'react';
import type { TrangThaiVanBan, VaiTro } from '../types';

export const StatusBadge: React.FC<{ status: TrangThaiVanBan; overdueDays?: number }> = ({
  status,
  overdueDays,
}) => {
  switch (status) {
    case 'DA_CAP_SO':
      return (
        <span className={`badge ${overdueDays && overdueDays > 0 ? 'badge-rose' : 'badge-amber'}`}>
          {overdueDays && overdueDays > 0 ? `Thiếu scan (quá ${overdueDays} ngày)` : 'Đã cấp'}
        </span>
      );
    case 'DA_CO_SCAN':
      return <span className="badge badge-emerald">Đã có scan</span>;
    case 'DA_HUY':
      return <span className="badge badge-rose">Đã hủy</span>;
    default:
      return <span className="badge badge-slate">{status}</span>;
  }
};

export const RoleBadge: React.FC<{ role: VaiTro }> = ({ role }) => {
  switch (role) {
    case 'ADMIN':
      return <span className="badge badge-violet">Admin</span>;
    case 'VAN_THU':
      return <span className="badge badge-blue">Văn thư</span>;
    case 'LANH_DAO':
      return <span className="badge badge-emerald">Lãnh đạo</span>;
    case 'NHAN_VIEN':
      return <span className="badge badge-slate">Nhân viên</span>;
  }
};

export const ROLE_LABELS: Record<VaiTro, string> = {
  NHAN_VIEN: 'Nhân viên',
  VAN_THU: 'Văn thư',
  LANH_DAO: 'Lãnh đạo',
  ADMIN: 'Admin',
};
