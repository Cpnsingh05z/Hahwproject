const CalibrationReport = require('../models/CalibrationReport');

const MAX_PDF_BYTES = 10 * 1024 * 1024; // 10 MB
let legacySeedCleaned = false;

const escapePdfText = (text) =>
    String(text || '')
        .replace(/\\/g, '\\\\')
        .replace(/\(/g, '\\(')
        .replace(/\)/g, '\\)');

const buildSimplePdfBuffer = (report) => {
    const lines = [
        'HAHW RAILWAY MONITORING SYSTEM - CALIBRATION REPORT',
        '------------------------------------------------------------',
        `Serial Number      : ${report.serialNumber}`,
        `Device Name        : ${report.deviceName}`,
        `Calibration Date   : ${report.date}`,
        `Report Name        : ${report.name}`,
        `Calibration Status : ${report.calibrationStatus}`,
        `Processing Progress: ${report.processingProgress}`,
        '------------------------------------------------------------',
        'Verified by Carril Solutions HAHW Monitoring Platform'
    ];

    const streamCommands = [
        'BT',
        '/F1 13 Tf',
        '50 760 Td',
        '18 TL',
        ...lines.map((line, i) =>
            i === 0 ? `(${escapePdfText(line)}) Tj` : `T* (${escapePdfText(line)}) Tj`
        ),
        'ET'
    ].join('\n');

    const objects = [
        '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
        '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
        '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n',
        `4 0 obj\n<< /Length ${Buffer.byteLength(streamCommands, 'utf8')} >>\nstream\n${streamCommands}\nendstream\nendobj\n`,
        '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>\nendobj\n'
    ];

    let pdf = '%PDF-1.4\n';
    const offsets = [0];
    for (const obj of objects) {
        offsets.push(Buffer.byteLength(pdf, 'utf8'));
        pdf += obj;
    }

    const xrefStart = Buffer.byteLength(pdf, 'utf8');
    pdf += `xref\n0 ${objects.length + 1}\n`;
    pdf += '0000000000 65535 f \n';
    for (let i = 1; i < offsets.length; i++) {
        pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
    }
    pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;

    return Buffer.from(pdf, 'utf8');
};

// ==========================================
// 1. GET ALL UPLOADED CALIBRATION REPORTS
// ==========================================
const getCalibrationReports = async (req, res) => {
    try {
        if (!legacySeedCleaned) {
            await CalibrationReport.deleteMany({ fileData: { $exists: false } });
            legacySeedCleaned = true;
        }

        const reports = await CalibrationReport.find()
            .select('-fileData')
            .sort({ createdAt: 1 })
            .lean();

        res.status(200).json({
            success: true,
            count: reports.length,
            data: reports
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

// ==========================================
// 2. UPLOAD CALIBRATION REPORT (PDF)
// ==========================================
const uploadCalibrationReport = async (req, res) => {
    try {
        const {
            deviceName,
            date,
            name,
            calibrationStatus,
            processingProgress,
            fileBase64,
            mimeType
        } = req.body || {};

        if (!deviceName || !String(deviceName).trim()) {
            return res.status(400).json({
                success: false,
                message: 'Device Name is required'
            });
        }

        if (!date || !String(date).trim()) {
            return res.status(400).json({
                success: false,
                message: 'Date is required'
            });
        }

        if (!name || !String(name).trim()) {
            return res.status(400).json({
                success: false,
                message: 'Report file name is required'
            });
        }

        if (!fileBase64 || typeof fileBase64 !== 'string') {
            return res.status(400).json({
                success: false,
                message: 'Please select a PDF file to upload'
            });
        }

        const cleanedBase64 = fileBase64.replace(/^data:[^;]+;base64,/, '').trim();
        const fileBuffer = Buffer.from(cleanedBase64, 'base64');

        if (!fileBuffer.length) {
            return res.status(400).json({
                success: false,
                message: 'Uploaded PDF file is empty or invalid'
            });
        }

        if (fileBuffer.length > MAX_PDF_BYTES) {
            return res.status(400).json({
                success: false,
                message: 'PDF file exceeds the 10 MB size limit'
            });
        }

        if (fileBuffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
            return res.status(400).json({
                success: false,
                message: 'Only valid PDF files are supported'
            });
        }

        const serialNumber = (await CalibrationReport.countDocuments()) + 1;

        const created = await CalibrationReport.create({
            serialNumber,
            deviceName: String(deviceName).trim(),
            date: String(date).trim(),
            name: String(name).trim(),
            calibrationStatus: calibrationStatus ? String(calibrationStatus).trim() : 'completed',
            processingProgress: processingProgress ? String(processingProgress).trim() : 'Completed',
            fileData: fileBuffer,
            fileSize: fileBuffer.length,
            mimeType: mimeType || 'application/pdf'
        });

        const responseDoc = created.toObject ? created.toObject() : { ...created };
        delete responseDoc.fileData;

        return res.status(201).json({
            success: true,
            message: 'Calibration report uploaded successfully',
            data: responseDoc
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

// ==========================================
// 3. DOWNLOAD CALIBRATION REPORT PDF
// ==========================================
const downloadCalibrationReport = async (req, res) => {
    try {
        const report = await CalibrationReport.findById(req.params.id);
        if (!report) {
            return res.status(404).json({
                success: false,
                message: 'Calibration report not found'
            });
        }

        const safeName = report.name.toLowerCase().endsWith('.pdf')
            ? report.name
            : `${report.name}.pdf`;
        const pdfBuffer =
            report.fileData && Buffer.isBuffer(report.fileData) && report.fileData.length > 0
                ? report.fileData
                : buildSimplePdfBuffer(report);

        res.setHeader('Content-Type', report.mimeType || 'application/pdf');
        res.setHeader(
            'Content-Disposition',
            `attachment; filename="${safeName.replace(/"/g, '')}"`
        );
        return res.status(200).send(pdfBuffer);
    } catch (error) {
        return res.status(400).json({
            success: false,
            message: error.message
        });
    }
};

// ==========================================
// 4. DELETE CALIBRATION REPORT
// ==========================================
const deleteCalibrationReport = async (req, res) => {
    try {
        const deleted = await CalibrationReport.findByIdAndDelete(req.params.id);
        if (!deleted) {
            return res.status(404).json({
                success: false,
                message: 'Calibration report not found'
            });
        }

        return res.status(200).json({
            success: true,
            message: 'Calibration report deleted'
        });
    } catch (error) {
        return res.status(400).json({
            success: false,
            message: error.message
        });
    }
};

module.exports = {
    buildSimplePdfBuffer,
    getCalibrationReports,
    uploadCalibrationReport,
    downloadCalibrationReport,
    deleteCalibrationReport
};
