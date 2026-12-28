// dùng chung cho các file Excel tạo ở frontend (nhập người dùng, báo cáo hậu kiểm)
// exceljs khá nặng nên chỉ tải khi cần (không nằm trong bundle chính)
export const loadExcelJS = async () => (await import('exceljs')).default;

// tải workbook xuống máy người dùng
export const saveWorkbook = async (workbook, fileName) => {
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
