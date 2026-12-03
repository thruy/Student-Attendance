import { Col, Form, Row } from "react-bootstrap";
import { BUILDINGS } from "../utils/buildings";

// các trường của phòng thi, dùng chung cho modal thêm mới và modal chi tiết
// form: giá trị dạng chuỗi (utils/room.js), errors: { field: message }
function RoomFormFields({ form, errors = {}, onChange }) {
    const field = (name) => ({
        value: form[name],
        isInvalid: !!errors[name],
        onChange: (e) => onChange(name, e.target.value)
    });
    // phòng cũ có tòa nhà ngoài danh sách vẫn hiện được giá trị hiện tại
    const buildingOptions = form.building && !BUILDINGS.includes(form.building)
        ? [...BUILDINGS, form.building]
        : BUILDINGS;

    return (
        <Form>
            <Row className="g-3">
                <Form.Group as={Col} md={6}>
                    <Form.Label>Mã phòng <span className="text-danger">*</span></Form.Label>
                    <Form.Control {...field('code')} maxLength={32} placeholder="VD: D9-101" />
                    <Form.Control.Feedback type="invalid">{errors.code}</Form.Control.Feedback>
                </Form.Group>
                <Form.Group as={Col} md={6}>
                    <Form.Label>Tên phòng <span className="text-danger">*</span></Form.Label>
                    <Form.Control {...field('name')} maxLength={64} />
                    <Form.Control.Feedback type="invalid">{errors.name}</Form.Control.Feedback>
                </Form.Group>
                <Form.Group as={Col} md={6}>
                    <Form.Label>Tòa nhà</Form.Label>
                    <Form.Select {...field('building')}>
                        <option value="">-- Chọn tòa nhà --</option>
                        {buildingOptions.map(b => <option key={b} value={b}>{b}</option>)}
                    </Form.Select>
                    <Form.Control.Feedback type="invalid">{errors.building}</Form.Control.Feedback>
                </Form.Group>
                <Form.Group as={Col} md={6}>
                    <Form.Label>Sức chứa <span className="text-danger">*</span></Form.Label>
                    <Form.Control {...field('capacity')} type="number" min={1} step={1} />
                    <Form.Control.Feedback type="invalid">{errors.capacity}</Form.Control.Feedback>
                </Form.Group>
                <Form.Group as={Col} md={12}>
                    <Form.Label>Mô tả</Form.Label>
                    <Form.Control {...field('description')} as="textarea" rows={2} maxLength={256} />
                    <Form.Control.Feedback type="invalid">{errors.description}</Form.Control.Feedback>
                </Form.Group>
                <Form.Group as={Col} md={6}>
                    <Form.Label>Trạng thái <span className="text-danger">*</span></Form.Label>
                    <Form.Select {...field('active')}>
                        <option value="">-- Chọn trạng thái --</option>
                        <option value="true">Hoạt động</option>
                        <option value="false">Không hoạt động</option>
                    </Form.Select>
                    <Form.Control.Feedback type="invalid">{errors.active}</Form.Control.Feedback>
                </Form.Group>
            </Row>
        </Form>
    );
}

export default RoomFormFields;
