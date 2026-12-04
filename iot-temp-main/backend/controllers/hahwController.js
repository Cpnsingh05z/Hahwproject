
const mongoose = require('mongoose');
const HahwRecord = require('../models/HahwRecord');
const convertHahwData = require('../utils/convertHahwData');
const validateTrainAxles = require('../utils/validateTrainAxles');

// ==========================================
// VALID VEHICLE TYPES
// ==========================================

const validVehicleTypes = [
    'Passenger(Vande Bharat)',
    'Passenger(ICF)',
    'Passenger(LHB)',
    'Goods'
];


// ==========================================
// WARNING THRESHOLDS
// Passenger and Goods (Wagon) trains
// ==========================================

const PASSENGER_WARNING_LIMITS = {
    Axle: {
        hot: 80,
        warm: 65,
        difference: 20
    },
    Brake: {
        hot: 450,
        warm: 350,
        difference: 200
    },
    Wheel: {
        hot: 450,
        warm: 350,
        difference: 200
    }
};

const GOODS_WARNING_LIMITS = {
    Axle: {
        hot: 90,
        warm: 80,
        difference: 35,
        differenceInclusive: true
    }
};

const LOCO_WARNING_LIMITS = {
    Axle: {
        hot: 90,
        warm: 80,
        difference: 35,
        differenceInclusive: true
    },
    Brake: {
        hot: 450,
        warm: 350,
        difference: 250
    },
    Wheel: {
        hot: 450,
        warm: 350,
        difference: 250
    }
};


// ==========================================
// CHECK PASSENGER TRAIN
// ==========================================

const isPassengerTrain = (vehicleType) => {
    return [
        'Passenger(Vande Bharat)',
        'Passenger(ICF)',
        'Passenger(LHB)'
    ].includes(vehicleType);
};


// ==========================================
// CALCULATE TEMPERATURE DIFFERENCES
// ==========================================

const processAxles = (axles) => {
    return axles.map((axle) => {
        const temp = axle.temperature || {};

        const getDifference = (left, right, existing) => {
            if (left == null || right == null) return existing ?? null;

            return Number(
                Math.abs(Number(left) - Number(right)).toFixed(2)
            );
        };

        return {
            ...axle,
            vehicleNumber: axle.vehicleNumber ?? null,
            vehicleType: axle.vehicleType ?? null,

            temperature: {
                ...temp,

                axleBoxDifference: getDifference(
                    temp.leftAxleBox,
                    temp.rightAxleBox,
                    temp.axleBoxDifference
                ),

                brakeDiscDifference: getDifference(
                    temp.leftBrakeDisc,
                    temp.rightBrakeDisc,
                    temp.brakeDiscDifference
                ),

                wheelDifference: getDifference(
                    temp.leftWheel,
                    temp.rightWheel,
                    temp.wheelDifference
                )
            }
        };
    });
};


// ==========================================
// GENERATE AUTOMATIC WARNINGS
// ==========================================

const isLocoAxle = (axle) =>
    String(axle?.vehicleType || '').trim().toLowerCase() === 'loco';

const getAxleWarningLimits = (trainVehicleType, axle) => {
    if (isLocoAxle(axle)) {
        return LOCO_WARNING_LIMITS;
    }

    if (trainVehicleType === 'Goods') {
        return GOODS_WARNING_LIMITS;
    }

    if (isPassengerTrain(trainVehicleType)) {
        return PASSENGER_WARNING_LIMITS;
    }

    return null;
};

const generateWarnings = (vehicleType, axles) => {
    const warningDetails = [];

    const addTemperatureWarning = (
        axle,
        activeLimits,
        component,
        side,
        temperature
    ) => {
        if (temperature == null || !Number.isFinite(Number(temperature))) {
            return;
        }

        const value = Number(temperature);
        const limits = activeLimits[component];
        if (!limits) {
            return;
        }

        let warningType = null;
        let threshold = null;

        // Hot has priority over Warm
        if (value > limits.hot) {
            warningType = 'Hot';
            threshold = limits.hot;
        } else if (value > limits.warm) {
            warningType = 'Warm';
            threshold = limits.warm;
        }

        if (warningType) {
            warningDetails.push({
                axleNumber: axle.axleNumber,
                vehicleNumber: axle.vehicleNumber ?? null,
                vehicleType: axle.vehicleType ?? null,
                component,
                warningType,
                side,
                temperature: value,
                threshold
            });
        }
    };

    const addDifferenceWarning = (
        axle,
        activeLimits,
        component,
        difference
    ) => {
        if (
            difference == null ||
            !Number.isFinite(Number(difference))
        ) {
            return;
        }

        const value = Number(difference);
        const limits = activeLimits[component];
        if (!limits) {
            return;
        }

        const threshold = limits.difference;
        const exceeded = limits.differenceInclusive
            ? value >= threshold
            : value > threshold;

        if (exceeded) {
            warningDetails.push({
                axleNumber: axle.axleNumber,
                vehicleNumber: axle.vehicleNumber ?? null,
                vehicleType: axle.vehicleType ?? null,
                component,
                warningType: 'Difference',
                side: 'Difference',
                temperature: value,
                threshold
            });
        }
    };

    axles.forEach((axle) => {
        const activeLimits = getAxleWarningLimits(vehicleType, axle);
        if (!activeLimits) {
            return;
        }

        const temp = axle.temperature || {};

        // AXLE WARNINGS
        addTemperatureWarning(
            axle,
            activeLimits,
            'Axle',
            'Left',
            temp.leftAxleBox
        );

        addTemperatureWarning(
            axle,
            activeLimits,
            'Axle',
            'Right',
            temp.rightAxleBox
        );

        addDifferenceWarning(
            axle,
            activeLimits,
            'Axle',
            temp.axleBoxDifference
        );

        // BRAKE WARNINGS
        addTemperatureWarning(
            axle,
            activeLimits,
            'Brake',
            'Left',
            temp.leftBrakeDisc
        );

        addTemperatureWarning(
            axle,
            activeLimits,
            'Brake',
            'Right',
            temp.rightBrakeDisc
        );

        addDifferenceWarning(
            axle,
            activeLimits,
            'Brake',
            temp.brakeDiscDifference
        );

        // WHEEL WARNINGS
        addTemperatureWarning(
            axle,
            activeLimits,
            'Wheel',
            'Left',
            temp.leftWheel
        );

        addTemperatureWarning(
            axle,
            activeLimits,
            'Wheel',
            'Right',
            temp.rightWheel
        );

        addDifferenceWarning(
            axle,
            activeLimits,
            'Wheel',
            temp.wheelDifference
        );
    });

    return warningDetails;
};


// ==========================================
// ASSIGN VEHICLE INFORMATION
// ==========================================

const inferLocoAxleCount = (axles, explicitLocoCount) => {
    const hasExplicitLocoCount =
        explicitLocoCount !== undefined &&
        explicitLocoCount !== null &&
        explicitLocoCount !== '';

    if (hasExplicitLocoCount) {
        return Math.max(0, Number(explicitLocoCount));
    }

    const taggedLocoCount = axles.filter((axle) => isLocoAxle(axle)).length;
    if (taggedLocoCount > 0) {
        return taggedLocoCount;
    }

    if (axles.length >= 6 && (axles.length - 6) % 4 === 0) {
        return 6;
    }

    if (axles.length >= 4 && (axles.length - 4) % 4 === 0) {
        return 4;
    }

    return Math.min(6, axles.length);
};

const assignVehicleInfo = (
    axles,
    trainVehicleType,
    locoAxleCount
) => {
    const locoCount = inferLocoAxleCount(axles, locoAxleCount);
    const defaultCoachType =
        trainVehicleType === 'Goods'
            ? 'Wagon'
            : trainVehicleType === 'Passenger(LHB)'
                ? 'LHB Coach'
                : trainVehicleType || 'Coach';

    return axles.map((axle, i) => {
        if (axle.vehicleNumber && axle.vehicleType) {
            return axle;
        }

        let vehicleNumber;
        let vehicleType;

        if (i < locoCount) {
            vehicleNumber = 'Vehicle1';
            vehicleType = 'Loco';
        } else {
            const coachIndex = Math.floor((i - locoCount) / 4) + 2;
            vehicleNumber = `Vehicle${coachIndex}`;
            vehicleType = defaultCoachType;
        }

        return {
            ...axle,
            vehicleNumber: axle.vehicleNumber ?? vehicleNumber,
            vehicleType: axle.vehicleType ?? vehicleType
        };
    });
};

const summarizeAxleComposition = (axles = []) => {
    let locoAxleCount = 0;
    const coachNumbers = new Set();

    for (const axle of axles) {
        if (isLocoAxle(axle)) {
            locoAxleCount++;
        } else if (axle?.vehicleNumber) {
            coachNumbers.add(axle.vehicleNumber);
        }
    }

    return {
        locoAxleCount,
        coachCount: coachNumbers.size
    };
};


const VALID_DEVICES = ['KNT', 'AMRO'];

const extractDeviceFromLocation = (location) => {
    if (typeof location !== 'string' || !location.trim()) {
        return null;
    }

    const matches = location.match(/\b(KNT|AMRO)\b/gi);
    if (!matches || matches.length === 0) {
        return null;
    }

    const uniqueDevices = [...new Set(matches.map((m) => m.toUpperCase()))];
    if (uniqueDevices.length > 1) {
        throw new Error('Location cannot reference both KNT and AMRO');
    }

    return uniqueDevices[0];
};

const resolveDeviceAndLocation = (deviceCode, location) => {
    const normalizedDevice =
        typeof deviceCode === 'string' && deviceCode.trim()
            ? deviceCode.trim().toUpperCase()
            : null;

    if (normalizedDevice && !VALID_DEVICES.includes(normalizedDevice)) {
        throw new Error('Invalid device code. Use KNT or AMRO.');
    }

    const trimmedLocation =
        typeof location === 'string' && location.trim()
            ? location.trim()
            : null;

    const locationDevice = extractDeviceFromLocation(trimmedLocation);

    if (normalizedDevice && locationDevice && normalizedDevice !== locationDevice) {
        throw new Error(
            `Device code (${normalizedDevice}) does not match location (${trimmedLocation})`
        );
    }

    const resolvedDevice = normalizedDevice || locationDevice;

    if (!resolvedDevice) {
        throw new Error('Device code is required (KNT or AMRO)');
    }

    return {
        deviceCode: resolvedDevice,
        location: trimmedLocation || resolvedDevice
    };
};

const resolveDetectionDateTime = (detectionDateTime) => {
    if (!detectionDateTime) {
        return new Date();
    }

    const parsedDate = new Date(detectionDateTime);
    return Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;
};

const inferVehicleTypeFromTemperatureArr = (temperatureArr) => {
    if (!Array.isArray(temperatureArr)) return null;

    for (const row of temperatureArr) {
        const rawType = String(row?.[20] || '').trim().toLowerCase();
        if (!rawType || rawType === 'loco') continue;
        if (rawType === 'wagon') return 'Goods';
        if (rawType.includes('lhb')) return 'Passenger(LHB)';
        if (rawType.includes('vande')) return 'Passenger(Vande Bharat)';
        if (rawType.includes('icf') || rawType === 'coach') return 'Passenger(ICF)';
    }

    return null;
};

const hydrateAxlesForResponse = (record) => {
    if (!record) return record;
    const obj = typeof record.toObject === 'function' ? record.toObject() : { ...record };

    if (
        (!Array.isArray(obj.axles) || obj.axles.length === 0) &&
        Array.isArray(obj.temperature_arr) &&
        obj.temperature_arr.length > 0
    ) {
        obj.axles = processAxles(convertHahwData(obj.temperature_arr)).map((axle) => {
            const cleaned = { ...axle };
            delete cleaned.rawRow;
            return cleaned;
        });
    }

    delete obj.temperature_arr;
    return obj;
};

const SUMMARY_ADD_FIELDS_STAGE = {
    $addFields: {
        axleCount: {
            $cond: [
                { $gt: [{ $size: { $ifNull: ['$axles', []] } }, 0] },
                { $size: { $ifNull: ['$axles', []] } },
                { $size: { $ifNull: ['$temperature_arr', []] } }
            ]
        },
        speed: {
            $ifNull: [
                '$speed',
                { $arrayElemAt: ['$axles.speed', 0] }
            ]
        }
    }
};

// ==========================================
// 1. GET ALL HAHW RECORDS
// ==========================================

const getAllHahwRecords = async (req, res) => {
    try {
        const isSummary = String(req.query.summary || '').toLowerCase() === 'true';

        const records = isSummary
            ? await HahwRecord.aggregate([
                  { $sort: { createdAt: -1 } },
                  SUMMARY_ADD_FIELDS_STAGE,
                  { $project: { axles: 0, temperature_arr: 0 } }
              ])
            : (
                  await HahwRecord.find()
                      .select('-axles.rawRow')
                      .sort({ createdAt: -1 })
                      .lean()
              ).map(hydrateAxlesForResponse);

        res.status(200).json({
            success: true,
            count: records.length,
            data: records
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};


// ==========================================
// 2. GET RECORDS BY DEVICE
// ==========================================

const getHahwRecordsByDevice = async (req, res) => {
    try {
        const normalizedDeviceCode = String(req.params.deviceCode || '')
            .trim()
            .toUpperCase();

        if (!VALID_DEVICES.includes(normalizedDeviceCode)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid device code. Use KNT or AMRO.'
            });
        }

        const otherDevice = normalizedDeviceCode === 'KNT' ? 'AMRO' : 'KNT';
        const isSummary = String(req.query.summary || '').toLowerCase() === 'true';
        const queryFilter = {
            deviceCode: normalizedDeviceCode,
            $or: [
                { location: null },
                { location: { $not: new RegExp(`\\b${otherDevice}\\b`, 'i') } }
            ]
        };

        const records = isSummary
            ? await HahwRecord.aggregate([
                  { $match: queryFilter },
                  { $sort: { createdAt: -1 } },
                  SUMMARY_ADD_FIELDS_STAGE,
                  { $project: { axles: 0, temperature_arr: 0 } }
              ])
            : (
                  await HahwRecord.find(queryFilter)
                      .select('-axles.rawRow')
                      .sort({ createdAt: -1 })
                      .lean()
              ).map(hydrateAxlesForResponse);

        res.status(200).json({
            success: true,
            count: records.length,
            deviceCode: normalizedDeviceCode,
            data: records
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};


// ==========================================
// 3. GET SINGLE RECORD BY ID
// ==========================================

const getHahwRecordById = async (req, res) => {
    try {
        const record = await HahwRecord.findById(req.params.id)
            .select('-axles.rawRow')
            .lean();

        if (!record) {
            return res.status(404).json({
                success: false,
                message: 'HAHW record not found'
            });
        }

        res.status(200).json({
            success: true,
            data: hydrateAxlesForResponse(record)
        });
    } catch (error) {
        res.status(400).json({
            success: false,
            message: error.message
        });
    }
};


// ==========================================
// 4. CREATE NEW HAHW RECORD
// ==========================================

const createHahwRecord = async (req, res) => {
    try {
        const {
            deviceCode,
            vehicleType,
            zone,
            division,
            location,
            detectionDateTime,
            speed,
            coachCount,
            locoAxleCount,
            axles
        } = req.body;

        if (!Array.isArray(axles) || axles.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'Please provide a non-empty axles array'
            });
        }

        if (vehicleType && !validVehicleTypes.includes(vehicleType)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid vehicle type'
            });
        }

        const {
            deviceCode: resolvedDeviceCode,
            location: resolvedLocation
        } = resolveDeviceAndLocation(deviceCode, location);

        const assignedAxles = assignVehicleInfo(
            axles,
            vehicleType,
            locoAxleCount
        );

        validateTrainAxles(vehicleType, assignedAxles, {
            coachCount,
            locoAxleCount
        });

        const processedAxles = processAxles(assignedAxles);

        const warningDetails = generateWarnings(
            vehicleType,
            processedAxles
        );

        const newRecord = await HahwRecord.create({
            deviceCode: resolvedDeviceCode,
            vehicleType,
            zone,
            division,
            location: resolvedLocation,
            detectionDateTime: resolveDetectionDateTime(detectionDateTime),
            speed,
            warnings: warningDetails.length,
            warningDetails,
            axles: processedAxles
        });

        const composition = summarizeAxleComposition(newRecord.axles);

        res.status(201).json({
            success: true,
            message: 'HAHW record saved successfully',
            axleCount: newRecord.axles.length,
            coachCount: composition.coachCount,
            locoAxleCount: composition.locoAxleCount,
            warningCount: newRecord.warnings,
            warningDetails: newRecord.warningDetails,
            data: newRecord
        });
    } catch (error) {
        res.status(400).json({
            success: false,
            message: error.message
        });
    }
};


// ==========================================
// 5. IMPORT HAHW TEMPERATURE DATA
// ==========================================

const importHahwData = async (req, res) => {
    try {
        const {
            page,
            ID,
            key,
            temperature_arr,
            deviceCode,
            vehicleType,
            zone,
            division,
            location,
            detectionDateTime,
            speed,
            coachCount,
            locoAxleCount
        } = req.body;

        if (
            !Array.isArray(temperature_arr) ||
            temperature_arr.length === 0
        ) {
            return res.status(400).json({
                success: false,
                message: 'temperature_arr is required'
            });
        }

        const resolvedVehicleType =
            vehicleType || inferVehicleTypeFromTemperatureArr(temperature_arr);

        if (resolvedVehicleType && !validVehicleTypes.includes(resolvedVehicleType)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid vehicle type'
            });
        }

        const {
            deviceCode: resolvedDeviceCode,
            location: resolvedLocation
        } = resolveDeviceAndLocation(deviceCode || key, location);

        // Convert raw sensor data
        const axles = convertHahwData(temperature_arr);

        // Assign vehicle information when missing
        const assignedAxles = assignVehicleInfo(
            axles,
            resolvedVehicleType,
            locoAxleCount
        );

        // Validate converted & grouped data (coach * 4 + loco)
        validateTrainAxles(resolvedVehicleType, assignedAxles, {
            coachCount,
            locoAxleCount
        });

        // Calculate/preserve differences
        const processedAxles = processAxles(assignedAxles);

        // Generate warnings
        const warningDetails = generateWarnings(
            resolvedVehicleType,
            processedAxles
        );

        const compactTemperatureArr = processedAxles.map((axle) =>
            Array.isArray(axle.rawRow) ? axle.rawRow : []
        );

        const generatedId = new mongoose.Types.ObjectId();

        const record = await HahwRecord.create({
            _id: generatedId,
            page: page != null ? Number(page) : 1,
            ID: ID && String(ID).trim() ? String(ID).trim() : generatedId.toString(),
            key: key ? String(key).trim().toUpperCase() : resolvedDeviceCode,
            deviceCode: resolvedDeviceCode,
            vehicleType: resolvedVehicleType,
            zone,
            division,
            location: resolvedLocation,
            detectionDateTime: resolveDetectionDateTime(detectionDateTime),
            speed,
            warnings: warningDetails.length,
            warningDetails,
            temperature_arr: compactTemperatureArr
        });

        const composition = summarizeAxleComposition(processedAxles);

        res.status(201).json({
            success: true,
            message: 'HAHW data imported successfully',
            axleCount: processedAxles.length,
            coachCount: composition.coachCount,
            locoAxleCount: composition.locoAxleCount,
            warningCount: record.warnings,
            data: record
        });
    } catch (error) {
        res.status(400).json({
            success: false,
            message: error.message
        });
    }
};


// ==========================================
// 6. DELETE RECORD
// ==========================================

const deleteHahwRecord = async (req, res) => {
    try {
        const deletedRecord = await HahwRecord.findByIdAndDelete(
            req.params.id
        );

        if (!deletedRecord) {
            return res.status(404).json({
                success: false,
                message: 'HAHW record not found'
            });
        }

        res.status(200).json({
            success: true,
            message: 'HAHW record deleted successfully'
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};


// ==========================================
// 7. FIX EXISTING RECORDS
// ==========================================

const fixExistingRecords = async (req, res) => {
    try {
        const records = await HahwRecord.find();
        let updatedCount = 0;

        for (const record of records) {
            const hasLegacyAxles =
                Array.isArray(record.axles) && record.axles.length > 0;
            const tempAxles = hasLegacyAxles
                ? record.axles.map((axle) => axle.toObject())
                : Array.isArray(record.temperature_arr) && record.temperature_arr.length > 0
                ? convertHahwData(record.temperature_arr)
                : [];

            let locoAxleCount = 6;

            const locoAxles = tempAxles.filter((axle) =>
                axle.vehicleNumber === 'Vehicle1' ||
                (axle.rawRow && axle.rawRow[20] === 'Loco')
            );

            if (locoAxles.length > 0) {
                locoAxleCount = locoAxles.length;
            }

            const assigned = assignVehicleInfo(
                tempAxles,
                record.vehicleType,
                locoAxleCount
            );

            const fixedAxles = processAxles(
                assigned.map((axle) => {
                    const raw = axle.rawRow || {};

                    return {
                        ...axle,
                        vehicleNumber:
                            axle.vehicleNumber ?? raw[19] ?? null,
                        vehicleType:
                            axle.vehicleType ?? raw[20] ?? null
                    };
                })
            );

            if (hasLegacyAxles) {
                record.axles = fixedAxles;
            } else {
                record.temperature_arr = fixedAxles.map((axle) =>
                    Array.isArray(axle.rawRow) ? axle.rawRow : []
                );
            }

            // Recalculate warnings for passenger and goods trains
            const warningDetails = generateWarnings(
                record.vehicleType,
                fixedAxles
            );

            record.warningDetails = warningDetails;
            record.warnings = warningDetails.length;

            const locationDevice = extractDeviceFromLocation(record.location);
            if (locationDevice) {
                record.deviceCode = locationDevice;
            } else if (record.deviceCode && !record.location) {
                record.location = record.deviceCode;
            }

            await record.save();
            updatedCount++;
        }

        res.status(200).json({
            success: true,
            message: `Fixed ${updatedCount} records out of ${records.length}`
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};


// ==========================================
// 8. EXPORT CONTROLLERS
// ==========================================

module.exports = {
    getAllHahwRecords,
    getHahwRecordsByDevice,
    getHahwRecordById,
    createHahwRecord,
    deleteHahwRecord,
    importHahwData,
    fixExistingRecords
};
