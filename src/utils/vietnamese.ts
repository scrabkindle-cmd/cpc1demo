export function removeDiacritics(str: string): string {
  return (str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

export function padNumber(so: number, hauTo = ''): string {
  const base = so < 10 ? `0${so}` : String(so);
  return `${base}${hauTo || ''}`;
}

export function formatKyHieu(
  mauKyHieu: string,
  so: number,
  hauTo: string,
  kyHieuLoai: string,
  maCongTy: string,
  nam?: number
): string {
  const soStr = padNumber(so, hauTo);
  if (!mauKyHieu) return `${soStr}/${nam ?? new Date().getFullYear()}/${kyHieuLoai}-${maCongTy}`;
  return mauKyHieu
    .replace(/\{so\}/g, soStr)
    .replace(/\{nam\}/g, String(nam ?? new Date().getFullYear()))
    .replace(/\{ky_hieu\}/g, kyHieuLoai)
    .replace(/\{ma_cong_ty\}/g, maCongTy);
}

export function formatDateVN(isoDate: string | null | undefined): string {
  if (!isoDate) return '—';
  const parts = isoDate.slice(0, 10).split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function formatDateTimeVN(isoDateTime: string | null | undefined): string {
  if (!isoDateTime) return '—';
  const d = new Date(isoDateTime);
  if (Number.isNaN(d.getTime())) return isoDateTime;
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${hh}:${mi}`;
}

export function diffDays(dateA: string, dateB: string): number {
  const a = new Date(`${dateA.slice(0, 10)}T00:00:00Z`).getTime();
  const b = new Date(`${dateB.slice(0, 10)}T00:00:00Z`).getTime();
  return Math.round((a - b) / (1000 * 60 * 60 * 24));
}

/** "Quy trình" -> "QuyTrinh" (dùng cho tên file và thư mục lưu) */
export function toPascal(text: string): string {
  return removeDiacritics(text)
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join('');
}

/**
 * YYYY.MM.DD_SoKyHieu_TrichYeuVB.pdf
 * Windows không cho phép dấu "/" trong tên file nên 145/2026/CV-CPC1HN thành 145-2026-CV-CPC1HN.
 */
export function buildAutoFileName(
  ngayVb: string,
  kyHieu: string,
  trichYeu: string,
  originalName: string
): string {
  const ext = originalName.match(/\.([a-zA-Z0-9]+)$/)?.[1].toLowerCase() ?? 'pdf';
  const date = ngayVb.slice(0, 10).replace(/-/g, '.');
  const kh = kyHieu
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const ty = toPascal(trichYeu.trim().replace(/^v\s*\/\s*v\s*:?\s*/i, '')).slice(0, 60);
  return `${date}_${kh}_${ty || 'VB'}.${ext}`;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function escapeXml(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Generates an Excel-compatible SpreadsheetML (.xls) file with full Vietnamese UTF-8 support
 * and triggers a browser download.
 */
export function exportToExcel(
  filename: string,
  sheetName: string,
  headers: string[],
  rows: (string | number)[][]
): void {
  const headerXml = headers
    .map(
      (h) =>
        `<Cell ss:StyleID="Header"><Data ss:Type="String">${escapeXml(h)}</Data></Cell>`
    )
    .join('');

  const rowsXml = rows
    .map((row) => {
      const cells = row
        .map((cell) => {
          const isNum = typeof cell === 'number' && !Number.isNaN(cell);
          return `<Cell ss:StyleID="Cell"><Data ss:Type="${isNum ? 'Number' : 'String'}">${escapeXml(String(cell ?? ''))}</Data></Cell>`;
        })
        .join('');
      return `<Row>${cells}</Row>`;
    })
    .join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
  xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
  <Styles>
    <Style ss:ID="Header">
      <Font ss:Bold="1" ss:Color="#FFFFFF" ss:Size="11"/>
      <Interior ss:Color="#1E3A8A" ss:Pattern="Solid"/>
      <Alignment ss:Vertical="Center" ss:WrapText="1"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/>
        <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/>
      </Borders>
    </Style>
    <Style ss:ID="Cell">
      <Font ss:Size="10"/>
      <Alignment ss:Vertical="Top" ss:WrapText="1"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
        <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
      </Borders>
    </Style>
  </Styles>
  <Worksheet ss:Name="${escapeXml(sheetName.slice(0, 31))}">
    <Table>
      <Row ss:Height="26">${headerXml}</Row>
      ${rowsXml}
    </Table>
  </Worksheet>
</Workbook>`;

  const blob = new Blob([xml], {
    type: 'application/vnd.ms-excel;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.xls') ? filename : `${filename}.xls`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function generateId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}
