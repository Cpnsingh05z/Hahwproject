
const mongoose = require('mongoose');

// ==========================================
// 1. TEMPERATURE SCHEMA
// ==========================================

const temperatureSchema = new mongoose.Schema({
    leftAxleBox: { type: Number, default: null },
    rightAxleBox: { type: Number, default: null },
    axleBoxDifference: { type: Number, default: null },

    leftBrakeDisc: { type: Number, default: null },
    rightBrakeDisc: { type: Number, default: null },
    brakeDiscDifference: { type: Number, default: null },

    leftWheel: { type: Number, default: null },
    rightWheel: { type: Number, default: null },
    wheelDifference: { type: Number, default: null }
}, { _id: false });


// ==========================================
// 2. AXLE SCHEMA
// ==========================================

const axleSchema = new mongoose.Schema({
    axleNumber: {
        type: Number,
        required: true
    },
    vehicleNumber: {
        type: String,
        default: null
    },
    vehicleType: {
        type: String,
        default: null
    },
    temperature: {
        type: temperatureSchema,
        default: () => ({})
    },
    speed: {
        type: Number,
        default: null
    },
    rawRow: {
        type: [mongoose.Schema.Types.Mixed],
        default: []
    }
}, { _id: false });


// ==========================================
// 3. WARNING DETAIL SCHEMA
// ==========================================

const warningDetailSchema = new mongoose.Schema({
    axleNumber: {
        type: Number,
        required: true
    },
    vehicleNumber: {
        type: String,
        default: null
    },
    vehicleType: {
        type: String,
        default: null
    },
    component: {
        type: String,
        enum: ['Axle', 'Brake', 'Wheel'],
        required: true
    },
    warningType: {
        type: String,
        enum: ['Hot', 'Warm', 'Difference'],
        required: true
    },
    side: {
        type: String,
        enum: ['Left', 'Right', 'Both', 'Difference'],
        default: 'Difference'
    },
    temperature: {
        type: Number,
        required: true
    },
    threshold: {
        type: Number,
        required: true
    }
}, { timestamps: false });


// ==========================================
// 4. MAIN HAHW SCHEMA
// ==========================================

const hahwSchema = new mongoose.Schema({
    page: {
        type: Number,
        default: 1
    },
    ID: {
        type: String,
        default: function defaultRecordId() {
            return this._id
                ? String(this._id)
                : new mongoose.Types.ObjectId().toString();
        },
        trim: true
    },
    key: {
        type: String,
        default: null,
        trim: true
    },
    deviceCode: {
        type: String,
        enum: ['KNT', 'AMRO'],
        default: null
    },
    vehicleType: {
        type: String,
        enum: [
            'Passenger(Vande Bharat)',
            'Passenger(ICF)',
            'Passenger(LHB)',
            'Goods'
        ],
        default: null
    },
    zone: {
        type: String,
        default: null
    },
    division: {
        type: String,
        default: null
    },
    location: {
        type: String,
        default: null
    },
    detectionDateTime: {
        type: Date,
        default: null
    },
    speed: {
        type: Number,
        default: null
    },
    warnings: {
        type: Number,
        default: 0
    },
    warningDetails: {
        type: [warningDetailSchema],
        default: []
    },
    temperature_arr: {
        type: [[mongoose.Schema.Types.Mixed]],
        default: undefined
    },
    axles: {
        type: [axleSchema],
        default: undefined
    }
}, { timestamps: true });

hahwSchema.index({ deviceCode: 1, createdAt: -1 });
hahwSchema.index({ createdAt: -1 });

const HahwRecord = mongoose.model('HahwRecord', hahwSchema);

module.exports = HahwRecord;
