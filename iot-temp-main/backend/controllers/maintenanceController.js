const MaintenanceVisit = require('../models/MaintenanceVisit');

const VALID_DEVICES = ['KNT', 'AMRO'];
const VALID_STATUSES = ['Pending', 'In Progress', 'Completed'];

const normalizeDeviceCode = (deviceCode) => {
    const normalized = String(deviceCode || '').trim().toUpperCase();
    if (!VALID_DEVICES.includes(normalized)) {
        throw new Error('Invalid device code. Use KNT or AMRO.');
    }
    return normalized;
};

const normalizeTechnicianKey = (name) =>
    String(name || '')
        .trim()
        .replace(/\s+/g, ' ')
        .toLowerCase();

const getNextSerialStart = async () => {
    const visits = await MaintenanceVisit.find().select('activities.serialNumber');
    let maxSerial = 0;

    for (const visit of visits) {
        for (const activity of visit.activities || []) {
            const num = Number(activity.serialNumber || 0);
            if (num > maxSerial) {
                maxSerial = num;
            }
        }
    }

    return maxSerial + 1;
};

const validateAndBuildActivities = (activities, startingSerial) => {
    if (!Array.isArray(activities) || activities.length === 0) {
        throw new Error('At least one maintenance activity is required');
    }

    let nextSerial = startingSerial;

    return activities.map((item) => {
        const description = String(item?.activityDescription || '').trim();
        if (!description) {
            throw new Error('Activity / Milestone Description is required');
        }

        const completionPeriod = String(item?.completionPeriod || '').trim();
        if (!completionPeriod) {
            throw new Error('Completion Date / Period is required');
        }

        const status = item?.status ? String(item.status).trim() : 'Pending';
        if (!VALID_STATUSES.includes(status)) {
            throw new Error(
                `Invalid activity status. Use: ${VALID_STATUSES.join(', ')}`
            );
        }

        let serialNumber;
        if (
            item?.serialNumber !== undefined &&
            item?.serialNumber !== null &&
            item?.serialNumber !== ''
        ) {
            serialNumber = Number(item.serialNumber);
            if (!Number.isInteger(serialNumber) || serialNumber < 1) {
                throw new Error('Serial number must be a positive integer');
            }
            if (serialNumber >= nextSerial) {
                nextSerial = serialNumber + 1;
            }
        } else {
            serialNumber = nextSerial;
            nextSerial += 1;
        }

        const built = {
            serialNumber,
            activityDescription: description,
            completionPeriod,
            status,
            remarks: item?.remarks ? String(item.remarks).trim() : ''
        };

        if (item?._id) {
            built._id = item._id;
        }

        return built;
    });
};

const aggregateMaintenanceData = (visits) => {
    const techMap = new Map();
    let completedActivities = 0;
    let pendingActivities = 0;
    let inProgressActivities = 0;

    // 1. Aggregate per-technician metrics from unique MaintenanceVisit documents
    for (const visit of visits) {
        const techKey =
            visit.technicianKey || normalizeTechnicianKey(visit.technicianName);
        if (!techKey) continue;

        if (!techMap.has(techKey)) {
            techMap.set(techKey, {
                technicianKey: techKey,
                technicianName: visit.technicianName,
                technicianId: visit.technicianId || '',
                totalSiteVisits: 0,
                lastVisitDate: visit.visitDate,
                sitesSet: new Set(),
                deviceCodesSet: new Set(),
                totalCompletedActivities: 0,
                pendingActivities: 0,
                inProgressActivities: 0,
                visitHistory: []
            });
        }

        const techEntry = techMap.get(techKey);
        // Crucial: count 1 per unique visit document, regardless of activities count
        techEntry.totalSiteVisits += 1;

        if (
            visit.visitDate &&
            (!techEntry.lastVisitDate ||
                new Date(visit.visitDate) >= new Date(techEntry.lastVisitDate))
        ) {
            techEntry.lastVisitDate = visit.visitDate;
            techEntry.technicianName = visit.technicianName;
            if (visit.technicianId) {
                techEntry.technicianId = visit.technicianId;
            }
        }

        if (visit.siteLocation) techEntry.sitesSet.add(visit.siteLocation);
        if (visit.deviceCode) techEntry.deviceCodesSet.add(visit.deviceCode);

        let visitCompleted = 0;
        let visitPending = 0;
        let visitInProgress = 0;

        for (const act of visit.activities || []) {
            if (act.status === 'Completed') {
                completedActivities += 1;
                techEntry.totalCompletedActivities += 1;
                visitCompleted += 1;
            } else if (act.status === 'In Progress') {
                inProgressActivities += 1;
                techEntry.inProgressActivities += 1;
                visitInProgress += 1;
            } else {
                pendingActivities += 1;
                techEntry.pendingActivities += 1;
                visitPending += 1;
            }
        }

        techEntry.visitHistory.push({
            _id: visit._id,
            visitDate: visit.visitDate,
            deviceCode: visit.deviceCode,
            siteLocation: visit.siteLocation,
            activityCount: (visit.activities || []).length,
            completedCount: visitCompleted,
            pendingCount: visitPending,
            inProgressCount: visitInProgress,
            activities: visit.activities || []
        });
    }

    const technicianVisits = Array.from(techMap.values())
        .map((entry) => ({
            technicianKey: entry.technicianKey,
            technicianName: entry.technicianName,
            technicianId: entry.technicianId,
            totalSiteVisits: entry.totalSiteVisits,
            lastVisitDate: entry.lastVisitDate,
            sites: Array.from(entry.sitesSet),
            deviceCodes: Array.from(entry.deviceCodesSet),
            totalCompletedActivities: entry.totalCompletedActivities,
            pendingActivities: entry.pendingActivities,
            inProgressActivities: entry.inProgressActivities,
            visitHistory: entry.visitHistory.sort(
                (a, b) => new Date(b.visitDate) - new Date(a.visitDate)
            )
        }))
        .sort(
            (a, b) =>
                b.totalSiteVisits - a.totalSiteVisits ||
                a.technicianName.localeCompare(b.technicianName)
        );

    const visitCountByTech = new Map(
        technicianVisits.map((t) => [t.technicianKey, t.totalSiteVisits])
    );

    // 2. Flatten activity rows for Maintenance Log Sheet while preserving parent visit link
    const logEntries = [];
    for (const visit of visits) {
        const plainVisit =
            typeof visit.toObject === 'function' ? visit.toObject() : { ...visit };
        const techKey =
            plainVisit.technicianKey ||
            normalizeTechnicianKey(plainVisit.technicianName);
        const techTotalVisits = visitCountByTech.get(techKey) || 1;

        for (const activity of plainVisit.activities || []) {
            logEntries.push({
                _id: activity._id,
                visitId: plainVisit._id,
                serialNumber: activity.serialNumber,
                activityDescription: activity.activityDescription,
                completionPeriod: activity.completionPeriod,
                status: activity.status,
                remarks: activity.remarks || '',
                technicianName: plainVisit.technicianName,
                technicianId: plainVisit.technicianId || '',
                technicianKey: techKey,
                technicianTotalVisits: techTotalVisits,
                siteLocation: plainVisit.siteLocation,
                deviceCode: plainVisit.deviceCode,
                visitDate: plainVisit.visitDate,
                visitActivitiesCount: (plainVisit.activities || []).length,
                createdAt: plainVisit.createdAt
            });
        }
    }

    logEntries.sort(
        (a, b) =>
            Number(a.serialNumber || 0) - Number(b.serialNumber || 0) ||
            new Date(b.visitDate) - new Date(a.visitDate)
    );

    return {
        summary: {
            totalSiteVisits: visits.length,
            totalTechnicians: technicianVisits.length,
            completedActivities,
            pendingActivities,
            inProgressActivities,
            totalActivities:
                completedActivities + pendingActivities + inProgressActivities
        },
        technicianVisits,
        logEntries
    };
};

// ==========================================
// 1. GET MAINTENANCE DATA (ALL OR FILTERED)
// ==========================================
const getMaintenanceVisits = async (req, res) => {
    try {
        const filter = {};
        const deviceParam = req.params.deviceCode || req.query.deviceCode;

        if (deviceParam) {
            filter.deviceCode = normalizeDeviceCode(deviceParam);
        }

        if (req.query.siteLocation) {
            filter.siteLocation = String(req.query.siteLocation).trim();
        }

        if (req.query.technician) {
            filter.technicianKey = normalizeTechnicianKey(req.query.technician);
        }

        if (req.query.fromDate || req.query.toDate) {
            filter.visitDate = {};
            if (req.query.fromDate) {
                const from = new Date(req.query.fromDate);
                if (!Number.isNaN(from.getTime())) {
                    from.setHours(0, 0, 0, 0);
                    filter.visitDate.$gte = from;
                }
            }
            if (req.query.toDate) {
                const to = new Date(req.query.toDate);
                if (!Number.isNaN(to.getTime())) {
                    to.setHours(23, 59, 59, 999);
                    filter.visitDate.$lte = to;
                }
            }
            if (Object.keys(filter.visitDate).length === 0) {
                delete filter.visitDate;
            }
        }

        const visits = await MaintenanceVisit.find(filter).sort({
            visitDate: -1,
            createdAt: -1
        });

        const { summary, technicianVisits, logEntries } =
            aggregateMaintenanceData(visits);

        res.status(200).json({
            success: true,
            count: visits.length,
            summary,
            technicianVisits,
            logEntries,
            visits
        });
    } catch (error) {
        res.status(400).json({
            success: false,
            message: error.message
        });
    }
};

// ==========================================
// 2. GET SINGLE MAINTENANCE VISIT
// ==========================================
const getMaintenanceVisitById = async (req, res) => {
    try {
        const visit = await MaintenanceVisit.findById(req.params.id);
        if (!visit) {
            return res.status(404).json({
                success: false,
                message: 'Maintenance visit not found'
            });
        }

        const techVisitsCount = await MaintenanceVisit.countDocuments({
            technicianKey: visit.technicianKey
        });

        res.status(200).json({
            success: true,
            technicianTotalVisits: techVisitsCount,
            data: visit
        });
    } catch (error) {
        res.status(400).json({
            success: false,
            message: error.message
        });
    }
};

// ==========================================
// 3. CREATE NEW MAINTENANCE VISIT
// ==========================================
const createMaintenanceVisit = async (req, res) => {
    try {
        const {
            technicianName,
            technicianId,
            siteLocation,
            deviceCode,
            visitDate,
            activities,
            // Also support flat single-activity payload
            serialNumber,
            activityDescription,
            completionPeriod,
            status,
            remarks
        } = req.body;

        if (!technicianName || !String(technicianName).trim()) {
            return res.status(400).json({
                success: false,
                message: 'Technician Name is required'
            });
        }

        if (!siteLocation || !String(siteLocation).trim()) {
            return res.status(400).json({
                success: false,
                message: 'Railway Site / Location is required'
            });
        }

        const normalizedDeviceCode = normalizeDeviceCode(deviceCode);

        const parsedVisitDate = visitDate ? new Date(visitDate) : new Date();
        if (Number.isNaN(parsedVisitDate.getTime())) {
            return res.status(400).json({
                success: false,
                message: 'Valid Visit Date is required'
            });
        }

        const rawActivities =
            Array.isArray(activities) && activities.length > 0
                ? activities
                : [
                      {
                          serialNumber,
                          activityDescription,
                          completionPeriod,
                          status,
                          remarks
                      }
                  ];

        const startingSerial = await getNextSerialStart();
        const validatedActivities = validateAndBuildActivities(
            rawActivities,
            startingSerial
        );

        const trimmedTechName = String(technicianName)
            .trim()
            .replace(/\s+/g, ' ');
        const techKey = normalizeTechnicianKey(trimmedTechName);

        const created = await MaintenanceVisit.create({
            technicianName: trimmedTechName,
            technicianId: technicianId ? String(technicianId).trim() : '',
            technicianKey: techKey,
            siteLocation: String(siteLocation).trim(),
            deviceCode: normalizedDeviceCode,
            visitDate: parsedVisitDate,
            activities: validatedActivities
        });

        const technicianTotalVisits = await MaintenanceVisit.countDocuments({
            technicianKey: techKey
        });

        res.status(201).json({
            success: true,
            message: 'Maintenance visit recorded successfully',
            technicianTotalVisits,
            data: created
        });
    } catch (error) {
        res.status(400).json({
            success: false,
            message: error.message
        });
    }
};

// ==========================================
// 4. UPDATE MAINTENANCE VISIT & ACTIVITIES
// ==========================================
const updateMaintenanceVisit = async (req, res) => {
    try {
        const visit = await MaintenanceVisit.findById(req.params.id);
        if (!visit) {
            return res.status(404).json({
                success: false,
                message: 'Maintenance visit not found'
            });
        }

        const {
            technicianName,
            technicianId,
            siteLocation,
            deviceCode,
            visitDate,
            activities
        } = req.body;

        if (technicianName !== undefined) {
            if (!String(technicianName).trim()) {
                return res.status(400).json({
                    success: false,
                    message: 'Technician Name cannot be empty'
                });
            }
            const trimmedTechName = String(technicianName)
                .trim()
                .replace(/\s+/g, ' ');
            visit.technicianName = trimmedTechName;
            visit.technicianKey = normalizeTechnicianKey(trimmedTechName);
        }

        if (technicianId !== undefined) {
            visit.technicianId = String(technicianId).trim();
        }

        if (siteLocation !== undefined) {
            if (!String(siteLocation).trim()) {
                return res.status(400).json({
                    success: false,
                    message: 'Railway Site / Location cannot be empty'
                });
            }
            visit.siteLocation = String(siteLocation).trim();
        }

        if (deviceCode !== undefined) {
            visit.deviceCode = normalizeDeviceCode(deviceCode);
        }

        if (visitDate !== undefined) {
            const parsedDate = new Date(visitDate);
            if (Number.isNaN(parsedDate.getTime())) {
                return res.status(400).json({
                    success: false,
                    message: 'Invalid Visit Date'
                });
            }
            visit.visitDate = parsedDate;
        }

        if (activities !== undefined) {
            const startingSerial = await getNextSerialStart();
            visit.activities = validateAndBuildActivities(
                activities,
                startingSerial
            );
        }

        await visit.save();

        res.status(200).json({
            success: true,
            message: 'Maintenance record updated successfully',
            data: visit
        });
    } catch (error) {
        res.status(400).json({
            success: false,
            message: error.message
        });
    }
};

// ==========================================
// 5. DELETE MAINTENANCE VISIT
// ==========================================
const deleteMaintenanceVisit = async (req, res) => {
    try {
        const deleted = await MaintenanceVisit.findByIdAndDelete(req.params.id);
        if (!deleted) {
            return res.status(404).json({
                success: false,
                message: 'Maintenance visit not found'
            });
        }

        res.status(200).json({
            success: true,
            message: 'Maintenance visit deleted successfully'
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

// ==========================================
// 6. DELETE SINGLE ACTIVITY WITHIN A VISIT
// ==========================================
const deleteMaintenanceActivity = async (req, res) => {
    try {
        const { id, activityId } = req.params;
        const visit = await MaintenanceVisit.findById(id);

        if (!visit) {
            return res.status(404).json({
                success: false,
                message: 'Maintenance visit not found'
            });
        }

        const remaining = (visit.activities || []).filter(
            (act) => String(act._id) !== String(activityId)
        );

        if (remaining.length === (visit.activities || []).length) {
            return res.status(404).json({
                success: false,
                message: 'Maintenance activity not found'
            });
        }

        if (remaining.length === 0) {
            await MaintenanceVisit.findByIdAndDelete(id);
            return res.status(200).json({
                success: true,
                deletedVisit: true,
                message: 'Last activity removed and maintenance visit deleted'
            });
        }

        visit.activities = remaining;
        await visit.save();

        res.status(200).json({
            success: true,
            deletedVisit: false,
            message: 'Maintenance activity deleted successfully',
            data: visit
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

module.exports = {
    getMaintenanceVisits,
    getMaintenanceVisitById,
    createMaintenanceVisit,
    updateMaintenanceVisit,
    deleteMaintenanceVisit,
    deleteMaintenanceActivity
};
