const express = require('express');

const router = express.Router();

const {
    getAllHahwRecords,
    getHahwRecordsByDevice,
    getHahwRecordById,
    createHahwRecord,
    deleteHahwRecord,
    importHahwData,
    fixExistingRecords
} = require('../controllers/hahwController');

// Fix existing records
router.post('/fix-records', fixExistingRecords);

// Get all HAHW records
router.get('/', getAllHahwRecords);

// Get KNT or AMRO records
router.get('/device/:deviceCode', getHahwRecordsByDevice);

// Import temperature data
router.post('/import', importHahwData);

// Get one record
router.get('/:id', getHahwRecordById);

// Create record
router.post('/', createHahwRecord);

// Delete record
router.delete('/:id', deleteHahwRecord);

module.exports = router;
