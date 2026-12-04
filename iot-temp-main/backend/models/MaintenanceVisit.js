const mongoose = require('mongoose');

const maintenanceActivitySchema = new mongoose.Schema(
    {
        serialNumber: {
            type: Number,
            required: true,
            min: 1
        },
        activityDescription: {
            type: String,
            required: true,
            trim: true
        },
        completionPeriod: {
            type: String,
            required: true,
            trim: true
        },
        status: {
            type: String,
            enum: ['Pending', 'In Progress', 'Completed'],
            default: 'Pending'
        },
        remarks: {
            type: String,
            default: '',
            trim: true
        }
    },
    { _id: true }
);

const maintenanceVisitSchema = new mongoose.Schema(
    {
        technicianName: {
            type: String,
            required: true,
            trim: true
        },
        technicianId: {
            type: String,
            default: '',
            trim: true
        },
        technicianKey: {
            type: String,
            required: true,
            trim: true,
            lowercase: true
        },
        siteLocation: {
            type: String,
            required: true,
            trim: true
        },
        deviceCode: {
            type: String,
            enum: ['KNT', 'AMRO'],
            required: true
        },
        visitDate: {
            type: Date,
            required: true
        },
        activities: {
            type: [maintenanceActivitySchema],
            validate: {
                validator: (arr) => Array.isArray(arr) && arr.length > 0,
                message: 'At least one maintenance activity is required per visit'
            }
        }
    },
    { timestamps: true }
);

maintenanceVisitSchema.index({ deviceCode: 1, visitDate: -1 });
maintenanceVisitSchema.index({ technicianKey: 1, visitDate: -1 });

const MaintenanceVisit = mongoose.model('MaintenanceVisit', maintenanceVisitSchema);

module.exports = MaintenanceVisit;
