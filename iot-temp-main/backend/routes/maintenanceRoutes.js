const express = require('express');

const router = express.Router();

const {
    getMaintenanceVisits,
    getMaintenanceVisitById,
    createMaintenanceVisit,
    updateMaintenanceVisit,
    deleteMaintenanceVisit,
    deleteMaintenanceActivity
} = require('../controllers/maintenanceController');

router.get('/', getMaintenanceVisits);
router.get('/device/:deviceCode', getMaintenanceVisits);
router.get('/:id', getMaintenanceVisitById);
router.post('/', createMaintenanceVisit);
router.put('/:id', updateMaintenanceVisit);
router.delete('/:id/activity/:activityId', deleteMaintenanceActivity);
router.delete('/:id', deleteMaintenanceVisit);

module.exports = router;
