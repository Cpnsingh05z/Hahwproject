const mongoose = require('mongoose');

const calibrationReportSchema = new mongoose.Schema(
    {
        serialNumber: {
            type: Number,
            required: true,
            min: 1
        },
        deviceName: {
            type: String,
            required: true,
            trim: true
        },
        date: {
            type: String,
            required: true,
            trim: true
        },
        name: {
            type: String,
            required: true,
            trim: true
        },
        calibrationStatus: {
            type: String,
            default: 'completed',
            trim: true
        },
        processingProgress: {
            type: String,
            default: 'Completed',
            trim: true
        },
        fileData: {
            type: Buffer,
            required: true
        },
        fileSize: {
            type: Number,
            default: 0
        },
        mimeType: {
            type: String,
            default: 'application/pdf',
            trim: true
        }
    },
    { timestamps: true }
);

calibrationReportSchema.index({ serialNumber: 1 });

const CalibrationReport = mongoose.model(
    'CalibrationReport',
    calibrationReportSchema
);

module.exports = CalibrationReport;
