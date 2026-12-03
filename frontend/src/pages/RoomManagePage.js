import { useCallback, useEffect, useState } from 'react';
import { Alert, Badge, Button, Col, Form, InputGroup, Modal, Pagination, Row, Spinner, Table } from 'react-bootstrap';
import { HouseAdd, Search, Trash3 } from 'react-bootstrap-icons';
import useManageService from '../hooks/useManageService';
import RoomAddModal from '../components/RoomAddModal';
import RoomDetailModal from '../components/RoomDetailModal';
import './timetable.css';

// quản lý phòng thi (admin, giáo vụ): tìm theo mã/tên, lọc tòa nhà + trạng thái, click dòng để xem/sửa
function RoomManagePage() {
    const { service } = useManageService();
    const [rooms, setRooms] = useState([]);
    const [buildings, setBuildings] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [inputValue, setInputValue] = useState('');
    const [search, setSearch] = useState('');
    const [building, setBuilding] = useState('');
    const [active, setActive] = useState('');
    const [page, setPage] = useState(1);
    const [limit] = useState(8);
    const [totalPages, setTotalPages] = useState(1);
    const [showAdd, setShowAdd] = useState(false);
    const [detailId, setDetailId] = useState(null);
    const [deleteTarget, setDeleteTarget] = useState(null);
    const [deleting, setDeleting] = useState(false);
    const [deleteError, setDeleteError] = useState('');

    const fetchRooms = useCallback(async () => {
        const data = await service.getRooms({ page, limit, search, building: building || undefined, active: active || undefined });
        setRooms(data.rooms);
        setBuildings(data.buildings);
        setTotalPages(data.pagination.totalPages);
    }, [service, page, limit, search, building, active]);

    useEffect(() => {
        setLoading(true);
        fetchRooms()
            .then(() => setError(''))
            .catch(err => setError(err.response?.data?.message || 'Lỗi khi lấy danh sách phòng thi'))
            .finally(() => setLoading(false));
    }, [fetchRooms]);

    useEffect(() => {
        const timer = setTimeout(() => {
            setSearch(inputValue);
            setPage(1); // khi search mới → quay về trang 1
        }, 500);
        return () => clearTimeout(timer);
    }, [inputValue]);

    const changeFilter = (setter) => (e) => {
        setter(e.target.value);
        setPage(1);
    };

    // lỗi để modal tự hiển thị nên không bắt ở đây
    const handleCreate = async (payload) => {
        await service.createRoom(payload);
        setShowAdd(false);
        await fetchRooms();
    };

    const handleUpdate = async (id, payload) => {
        await service.updateRoom(id, payload);
        setDetailId(null);
        await fetchRooms();
    };

    const openDelete = (e, room) => {
        e.stopPropagation();
        setDeleteError('');
        setDeleteTarget(room);
    };

    // backend chặn xóa phòng đã được dùng cho lớp thi
    const handleDelete = async () => {
        try {
            setDeleting(true);
            await service.deleteRoom(deleteTarget._id);
            setDeleteTarget(null);
            if (rooms.length === 1 && page > 1) {
                setPage(page - 1);
            } else {
                await fetchRooms();
            }
        } catch (err) {
            setDeleteError(err.response?.data?.message || 'Lỗi khi xóa phòng thi');
        } finally {
            setDeleting(false);
        }
    };

    return (
        <div>
            <h1 className="timetable-title">Quản lý phòng thi</h1>
            <Row className="align-items-center mb-4 g-2">
                <Col md={4}>
                    <InputGroup className="student-search">
                        <InputGroup.Text><Search /></InputGroup.Text>
                        <Form.Control type="text" placeholder="Tìm kiếm theo mã hoặc tên phòng" value={inputValue} onChange={(e) => setInputValue(e.target.value)} />
                    </InputGroup>
                </Col>
                <Col md={2}>
                    <Form.Select value={building} onChange={changeFilter(setBuilding)}>
                        <option value="">Tất cả tòa nhà</option>
                        {buildings.map(b => <option key={b} value={b}>{b}</option>)}
                    </Form.Select>
                </Col>
                <Col md={2}>
                    <Form.Select value={active} onChange={changeFilter(setActive)}>
                        <option value="">Tất cả trạng thái</option>
                        <option value="true">Hoạt động</option>
                        <option value="false">Không hoạt động</option>
                    </Form.Select>
                </Col>
                <Col md={4} className="text-end">
                    <Button className="add-student-btn" onClick={() => setShowAdd(true)}>
                        <HouseAdd size={18} className="me-2" />Thêm phòng
                    </Button>
                </Col>
            </Row>

            <Table bordered hover responsive className="timetable-table">
                <thead>
                    <tr>
                        <th>STT</th>
                        <th>MÃ PHÒNG</th>
                        <th>TÊN PHÒNG</th>
                        <th>SỨC CHỨA</th>
                        <th>TÒA NHÀ</th>
                        <th>MÔ TẢ</th>
                        <th>TRẠNG THÁI</th>
                        <th>XÓA</th>
                    </tr>
                </thead>
                <tbody>
                    {rooms.map((room, index) => (
                        <tr key={room._id} style={{ cursor: 'pointer' }} onClick={() => setDetailId(room._id)}>
                            <td>{(page - 1) * limit + index + 1}</td>
                            <td className="text-center">{room.code}</td>
                            <td>{room.name}</td>
                            <td className="text-center">{room.capacity}</td>
                            <td className="text-center">{room.building}</td>
                            <td>{room.description}</td>
                            <td className="text-center">
                                {room.active
                                    ? <Badge bg="success">Hoạt động</Badge>
                                    : <Badge bg="secondary">Không hoạt động</Badge>}
                            </td>
                            <td className="text-center">
                                <Button variant="link" className="icon-btn delete" onClick={(e) => openDelete(e, room)}><Trash3 /></Button>
                            </td>
                        </tr>
                    ))}
                </tbody>
            </Table>

            {loading && (
                <div>
                    <Spinner animation="border" role="status"></Spinner>
                    <span>Đang tải thông tin...</span>
                </div>
            )}

            {!loading && rooms.length === 0 && !error && (
                <Alert variant="info">
                    <Alert.Heading>Không có phòng thi nào!</Alert.Heading>
                </Alert>
            )}

            {error && (
                <Alert variant="danger">
                    <Alert.Heading>Lỗi khi tải dữ liệu!</Alert.Heading>
                    <p>{error}</p>
                </Alert>
            )}

            <Pagination>
                <Pagination.Prev disabled={page === 1} onClick={() => setPage(page - 1)} />
                {[...Array(totalPages)].map((_, index) => (
                    <Pagination.Item key={index + 1} active={index + 1 === page} onClick={() => setPage(index + 1)}>
                        {index + 1}
                    </Pagination.Item>
                ))}
                <Pagination.Next disabled={page >= totalPages} onClick={() => setPage(page + 1)} />
            </Pagination>

            <RoomAddModal show={showAdd} onHide={() => setShowAdd(false)} onSave={handleCreate} />
            <RoomDetailModal show={!!detailId} onHide={() => setDetailId(null)} roomId={detailId} service={service} onSave={handleUpdate} />

            <Modal show={!!deleteTarget} onHide={() => setDeleteTarget(null)} centered>
                <Modal.Header closeButton>
                    <Modal.Title>Xóa phòng thi</Modal.Title>
                </Modal.Header>
                <Modal.Body>
                    {deleteError && <Alert variant="danger">{deleteError}</Alert>}
                    Bạn có chắc chắn muốn xóa phòng <strong>{deleteTarget?.name}</strong> không?
                </Modal.Body>
                <Modal.Footer>
                    <Button variant="outline-dark" onClick={() => setDeleteTarget(null)}>Hủy</Button>
                    <Button variant="danger" onClick={handleDelete} disabled={deleting}>{deleting ? 'Đang xóa...' : 'Xóa'}</Button>
                </Modal.Footer>
            </Modal>
        </div>
    );
}

export default RoomManagePage;
