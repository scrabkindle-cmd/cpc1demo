import React, { useState } from 'react';
import { DANH_SACH_PHONG_BAN } from '../data/mockData';

interface Props {
  value: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
}

export const RecipientInput: React.FC<Props> = ({
  value,
  onChange,
  placeholder = 'Chọn phòng ban hoặc nhập nơi nhận và nhấn Enter...',
}) => {
  const [text, setText] = useState('');

  const addItem = (item: string) => {
    const clean = item.trim();
    if (!clean || value.includes(clean)) return;
    onChange([...value, clean]);
    setText('');
  };

  const removeItem = (item: string) => {
    onChange(value.filter((v) => v !== item));
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ display: 'flex', gap: 8 }}>
        <select
          className="select"
          value=""
          onChange={(e) => {
            if (e.target.value) addItem(e.target.value);
          }}
          style={{ flex: 1 }}
        >
          <option value="">+ Chọn nhanh phòng ban / đơn vị...</option>
          {DANH_SACH_PHONG_BAN.filter((pb) => !value.includes(pb)).map((pb) => (
            <option key={pb} value={pb}>
              {pb}
            </option>
          ))}
        </select>
        <input
          className="input"
          style={{ flex: 1 }}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={placeholder}
          onBlur={() => addItem(text)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              addItem(text);
            }
          }}
        />
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => addItem(text)}
          disabled={!text.trim()}
        >
          Thêm
        </button>
      </div>
      {/* Luôn giữ chỗ một dòng: thêm nơi nhận lúc rời ô không đẩy nút Xác nhận xuống dưới con trỏ */}
      <div className="chip-list" style={{ minHeight: 28 }}>
          {value.map((item) => (
            <span className="chip" key={item}>
              {item}
              <button type="button" onClick={() => removeItem(item)} title="Xóa">
                ×
              </button>
            </span>
          ))}
      </div>
    </div>
  );
};
