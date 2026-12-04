const express = require('express');

const router = express.Router();

const {
    getCalibrationReports,
    uploadCalibrationReport,
    downloadCalibrationReport,
    deleteCalibrationReport
} = require('../controllers/calibrationController');

router.get('/', getCalibrationReports);
router.post('/', uploadCalibrationReport);
router.get('/:id/download', downloadCalibrationReport);
router.delete('/:id', deleteCalibrationReport);

module.exports = router;
