const mongoose = require('mongoose');

const roomSchema = new mongoose.Schema({
    code: {
        type: String,
        required: true,
        trim: true,
        uppercase: true,
        unique: true
    },

    name: {
        type: String,
        required: true,
        trim: true
    },

    capacity: {
        type: Number,
        required: true,
        min: 1
    },

    building: {
        type: String,
        trim: true,
        maxlength: 32
    },

    description: {
        type: String,
        trim: true,
        maxlength: 256
    },

    active: {
        type: Boolean,
        required: true,
        default: true
    }
}, {
    timestamps: true
});

module.exports = mongoose.model('Room', roomSchema);
