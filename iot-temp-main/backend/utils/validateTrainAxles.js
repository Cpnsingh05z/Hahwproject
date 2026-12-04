const AXLES_PER_COACH = 4;

const isLocoType = (type) =>
    typeof type === 'string' && type.trim().toLowerCase() === 'loco';

const parseNonNegativeInt = (value, label) => {
    const parsed = Number(value);
    if (!Number.isInteger(parsed) || parsed < 0) {
        throw new Error(`${label} must be a non-negative integer`);
    }
    return parsed;
};

const validateTrainAxles = (vehicleType, axles, options = {}) => {
    if (!Array.isArray(axles) || axles.length === 0) {
        throw new Error('At least one axle record is required');
    }

    const { coachCount, locoAxleCount } = options;
    const hasCoachCount = coachCount !== undefined && coachCount !== null && coachCount !== '';
    const hasLocoCount = locoAxleCount !== undefined && locoAxleCount !== null && locoAxleCount !== '';

    const expectedCoachCount = hasCoachCount
        ? parseNonNegativeInt(coachCount, 'coachCount')
        : null;
    const expectedLocoCount = hasLocoCount
        ? parseNonNegativeInt(locoAxleCount, 'locoAxleCount')
        : null;

    const vehicles = {};
    let actualLocoAxles = 0;

    for (const axle of axles) {
        const { vehicleNumber, vehicleType: axleVehicleType, axleNumber } = axle;

        if (!Number.isInteger(axleNumber) || axleNumber < 1) {
            throw new Error('Every axle must have a valid axleNumber');
        }

        if (vehicleType === 'Passenger(LHB)' && (!vehicleNumber || !axleVehicleType)) {
            throw new Error(
                'Every LHB axle must contain vehicleNumber and vehicleType'
            );
        }

        if (isLocoType(axleVehicleType)) {
            actualLocoAxles++;
        }

        if (vehicleNumber) {
            if (!vehicles[vehicleNumber]) {
                vehicles[vehicleNumber] = {
                    vehicleType: axleVehicleType || null,
                    axleNumbers: []
                };
            }

            if (
                axleVehicleType &&
                vehicles[vehicleNumber].vehicleType &&
                vehicles[vehicleNumber].vehicleType !== axleVehicleType
            ) {
                throw new Error(
                    `Inconsistent vehicle type for ${vehicleNumber}`
                );
            }

            if (vehicles[vehicleNumber].axleNumbers.includes(axleNumber)) {
                throw new Error(
                    `Duplicate axle number ${axleNumber} in ${vehicleNumber}`
                );
            }

            vehicles[vehicleNumber].axleNumbers.push(axleNumber);
        }
    }

    const effectiveLocoCount =
        expectedLocoCount !== null ? expectedLocoCount : actualLocoAxles;

    // Optional strict check only when caller explicitly supplies coachCount
    if (expectedCoachCount !== null) {
        const expectedTotalAxles = (expectedCoachCount * AXLES_PER_COACH) + effectiveLocoCount;
        if (axles.length !== expectedTotalAxles) {
            throw new Error(
                `Invalid axle count: expected ${expectedTotalAxles} (${expectedCoachCount} * ${AXLES_PER_COACH} + ${effectiveLocoCount} loco), got ${axles.length}`
            );
        }
    }

    for (const [vehicleNumber, vehicle] of Object.entries(vehicles)) {
        if (vehicle.axleNumbers.length < 1) {
            throw new Error(`${vehicleNumber} must have at least 1 axle`);
        }
    }

    return true;
};

module.exports = validateTrainAxles;
