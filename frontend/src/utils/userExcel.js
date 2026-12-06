// nhập sinh viên / giảng viên / nhân viên từ Excel: tạo file mẫu, đọc file, xuất các dòng lỗi
// exceljs khá nặng nên chỉ tải khi cần (không nằm trong bundle chính)
import { getProfileLabels } from './profileLabels';

export const MAX_IMPORT_ROWS = 1000; // khớp với backend
export const GENDERS = ['Nam', 'Nữ', 'Khác'];
export const IMPORT_FIELDS = ['name', 'code', 'email', 'gender', 'dob'];

const loadExcelJS = async () => (await import('exceljs')).default;

// tiêu đề cột trong file mẫu, theo thứ tự IMPORT_FIELDS
export const importHeaders = (role) => ({
    name: 'Họ và tên',
    code: getProfileLabels(role).code,
    email: 'Email',
    gender: 'Giới tính',
    dob: 'Ngày sinh (dd/mm/yyyy)'
});

// tên cột được chấp nhận khi đọc file (đã chuẩn hóa: chữ thường, bỏ phần trong ngoặc)
const HEADER_ALIASES = {
    name: ['họ và tên', 'họ tên', 'tên'],
    code: ['mã số sinh viên', 'mssv', 'mã số giảng viên', 'mã giảng viên', 'msgv', 'mã số nhân viên', 'mã nhân viên', 'msnv', 'mã'],
    email: ['email', 'e-mail'],
    gender: ['giới tính'],
    dob: ['ngày sinh']
};

const normalizeHeader = (text) => text.normalize('NFC').toLowerCase().replace(/\(.*\)/, '').replace(/\s+/g, ' ').trim();

// giá trị ô của exceljs: chuỗi, số, Date, rich text, hyperlink (email hay tự thành link), công thức
// -> chuỗi đã trim | số | Date
const cellValue = (value) => {
    if (value == null) return '';
    if (value instanceof Date || typeof value === 'number') return value;
    if (typeof value === 'object') {
        if (value.richText) return value.richText.map(part => part.text).join('').trim();
        if ('result' in value) return cellValue(value.result);
        if ('text' in value) return cellValue(value.text);
        return '';
    }
    return String(value).normalize('NFC').trim();
};

const asText = (value) => (value instanceof Date ? formatDob(dateKeyOf(value) || '') : String(value));

const pad = (n) => String(n).padStart(2, '0');
const toDateKey = (y, m, d) => {
    const date = new Date(Date.UTC(y, m - 1, d));
    // loại ngày không tồn tại như 31/02
    if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
    return `${y}-${pad(m)}-${pad(d)}`;
};

// exceljs trả ngày của ô dưới dạng 00:00 UTC
const dateKeyOf = (date) => toDateKey(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());

// ngày sinh -> YYYY-MM-DD; không đọc được thì giữ nguyên để backend báo lỗi cho dòng đó
const parseDob = (value) => {
    if (value instanceof Date) return dateKeyOf(value) || '';
    if (typeof value === 'number') {
        // số serial của Excel (ô ngày nhưng không được định dạng ngày), chỉ nhận khoảng 1927 - 2064
        // để số khác (vd chỉ nhập năm 2003) không bị hiểu nhầm thành ngày
        if (value < 10000 || value > 60000) return String(value);
        return dateKeyOf(new Date(Math.round((value - 25569) * 86400000))) || String(value);
    }
    let match = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(value);
    if (match) return toDateKey(Number(match[3]), Number(match[2]), Number(match[1])) || value;
    match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(value);
    if (match) return toDateKey(Number(match[1]), Number(match[2]), Number(match[3])) || value;
    return value;
};

const parseGender = (value) => GENDERS.find(g => g.toLowerCase() === value.toLowerCase()) || value;

// YYYY-MM-DD -> dd/mm/yyyy để hiển thị và ghi lại vào file
export const formatDob = (dob) => {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dob || '');
    return match ? `${match[3]}/${match[2]}/${match[1]}` : dob;
};

const saveWorkbook = async (workbook, fileName) => {
    const buffer = await workbook.xlsx.writeBuffer();
    const url = URL.createObjectURL(new Blob([buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    }));
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.click();
    URL.revokeObjectURL(url);
};

// sheet theo mẫu nhập; rows: [{ name, code, email, gender, dob, error? }], withError: thêm cột "Lỗi"
const buildWorkbook = async (role, rows = [], withError = false) => {
    const ExcelJS = await loadExcelJS();
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet(getProfileLabels(role).title);
    const headers = importHeaders(role);
    sheet.columns = [
        { header: headers.name, key: 'name', width: 28 },
        // cột mã và ngày sinh để dạng văn bản để Excel không tự đổi định dạng
        { header: headers.code, key: 'code', width: 18, style: { numFmt: '@' } },
        { header: headers.email, key: 'email', width: 38 },
        { header: headers.gender, key: 'gender', width: 12 },
        { header: headers.dob, key: 'dob', width: 24, style: { numFmt: '@' } },
        ...(withError ? [{ header: 'Lỗi', key: 'error', width: 60 }] : [])
    ];
    sheet.getRow(1).font = { bold: true };
    sheet.views = [{ state: 'frozen', ySplit: 1 }];
    rows.forEach(row => sheet.addRow({ ...row, dob: formatDob(row.dob) }));

    // danh sách chọn giới tính cho các dòng có thể nhập
    for (let r = 2; r <= MAX_IMPORT_ROWS + 1; r++) {
        sheet.getCell(`D${r}`).dataValidation = {
            type: 'list',
            allowBlank: true,
            formulae: [`"${GENDERS.join(',')}"`],
            showErrorMessage: true,
            error: `Chọn một trong: ${GENDERS.join(', ')}`
        };
    }
    return workbook;
};

export const downloadImportTemplate = async (role) => {
    const workbook = await buildWorkbook(role);
    await saveWorkbook(workbook, `mau-nhap-${getProfileLabels(role).title.replace(/\s+/g, '-')}.xlsx`);
};

// rows: dòng đã đọc kèm error (chuỗi) để người dùng sửa rồi nhập lại
export const downloadErrorRows = async (role, rows) => {
    const workbook = await buildWorkbook(role, rows, true);
    await saveWorkbook(workbook, `loi-nhap-${getProfileLabels(role).title.replace(/\s+/g, '-')}.xlsx`);
};

// đọc sheet đầu tiên -> [{ rowNumber, name, code, email, gender, dob }], bỏ qua dòng trống
// lỗi cả file (sai mẫu, quá nhiều dòng) thì throw Error với thông báo tiếng Việt
export const parseImportFile = async (file) => {
    const ExcelJS = await loadExcelJS();
    const workbook = new ExcelJS.Workbook();
    try {
        await workbook.xlsx.load(await file.arrayBuffer());
    } catch {
        throw new Error('Không đọc được file, hãy dùng file .xlsx theo mẫu');
    }
    const sheet = workbook.worksheets[0];
    if (!sheet) throw new Error('File không có sheet nào');

    // cột của từng trường theo dòng tiêu đề (dòng 1)
    const columns = {};
    sheet.getRow(1).eachCell((cell, col) => {
        const header = normalizeHeader(asText(cellValue(cell.value)));
        const field = IMPORT_FIELDS.find(f => HEADER_ALIASES[f].includes(header));
        if (field && !columns[field]) columns[field] = col;
    });
    const missing = IMPORT_FIELDS.filter(f => !columns[f]);
    if (missing.length > 0) {
        const labels = { name: 'Họ và tên', code: 'Mã số', email: 'Email', gender: 'Giới tính', dob: 'Ngày sinh' };
        throw new Error(`File thiếu cột: ${missing.map(f => labels[f]).join(', ')}. Hãy dùng file mẫu.`);
    }

    const rows = [];
    for (let r = 2; r <= sheet.rowCount; r++) {
        const sheetRow = sheet.getRow(r);
        const raw = Object.fromEntries(IMPORT_FIELDS.map(f => [f, cellValue(sheetRow.getCell(columns[f]).value)]));
        if (IMPORT_FIELDS.every(f => raw[f] === '')) continue;
        rows.push({
            rowNumber: r,
            name: asText(raw.name),
            code: asText(raw.code),
            email: asText(raw.email),
            gender: parseGender(asText(raw.gender)),
            dob: parseDob(raw.dob)
        });
    }
    if (rows.length === 0) throw new Error('File không có dòng dữ liệu nào');
    if (rows.length > MAX_IMPORT_ROWS) throw new Error(`Mỗi lần chỉ nhập tối đa ${MAX_IMPORT_ROWS} dòng (file có ${rows.length} dòng)`);
    return rows;
};
