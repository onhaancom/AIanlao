import React from 'react';

export function RiskBadge({ level }) {
  const map = {
    critical: { label: 'Khẩn cấp', cls: 'bg-red-100 text-red-700 border-red-200' },
    high: { label: 'Rủi ro cao', cls: 'bg-orange-100 text-orange-800 border-orange-200' },
    medium: { label: 'Trung bình', cls: 'bg-amber-100 text-amber-800 border-amber-200' },
    low: { label: 'Thấp / An toàn', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  };
  const info = map[level] || map.low;
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold border ${info.cls}`}>
      {info.label}
    </span>
  );
}

export function StatusBadge({ status }) {
  const map = {
    open: { label: 'Chờ xử lý', cls: 'bg-red-600 text-white' },
    acknowledged: { label: 'Đang theo dõi', cls: 'bg-amber-500 text-white' },
    resolved: { label: 'Đã xử lý', cls: 'bg-sage-100 text-sage-800' },
  };
  const info = map[status] || map.open;
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold ${info.cls}`}>
      {info.label}
    </span>
  );
}
