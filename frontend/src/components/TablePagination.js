import { Form, Pagination } from "react-bootstrap";

export const PAGE_SIZE_OPTIONS = [50, 100, 300];
export const DEFAULT_PAGE_SIZE = PAGE_SIZE_OPTIONS[0];

// phân trang dưới bảng: danh sách trang bên trái, chọn số dòng mỗi trang bên phải (cùng một hàng)
// đổi số dòng thì trang cha phải quay về trang 1 (onLimitChange tự xử lý)
function TablePagination({ page, totalPages, onPageChange, limit, onLimitChange }) {
    return (
        <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
            <Pagination className="mb-0">
                <Pagination.Prev disabled={page <= 1} onClick={() => onPageChange(page - 1)} />
                {[...Array(totalPages)].map((_, index) => (
                    <Pagination.Item key={index + 1} active={index + 1 === page} onClick={() => onPageChange(index + 1)}>
                        {index + 1}
                    </Pagination.Item>
                ))}
                <Pagination.Next disabled={page >= totalPages} onClick={() => onPageChange(page + 1)} />
            </Pagination>

            <div className="d-flex align-items-center gap-2 ms-auto">
                <span className="text-nowrap">Số dòng mỗi trang</span>
                <Form.Select value={limit} onChange={(e) => onLimitChange(Number(e.target.value))} style={{ width: '90px' }}>
                    {PAGE_SIZE_OPTIONS.map(size => <option key={size} value={size}>{size}</option>)}
                </Form.Select>
            </div>
        </div>
    );
}

export default TablePagination;
