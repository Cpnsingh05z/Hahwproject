
const convertHahwData = (temperatureArr) => {
    if (!Array.isArray(temperatureArr)) {
        throw new Error('temperature_arr must be an array');
    }

    // Calculate average
    const getAverage = (values) => {
        const numbers = values.map(Number);

        if (numbers.some((value) => !Number.isFinite(value))) {
            return null;
        }

        const total = numbers.reduce((sum, value) => sum + value, 0);
        return Number((total / numbers.length).toFixed(2));
    };

    const getDifference = (left, right) => {
        if (left == null || right == null) return null;

        return Number(
            Math.abs(Number(left) - Number(right)).toFixed(2)
        );
    };

    const axles = temperatureArr.map((row) => {
        if (!Array.isArray(row) || row.length < 27) {
            throw new Error('Invalid axle row data');
        }

        // Left Axle Box: row[1] to row[4] (top 4 values)
        const leftAxleBox = getAverage(row.slice(1, 5));

        // Left Brake Disc: row[5] to row[6] (next 2 values)
        const leftBrakeDisc = getAverage(row.slice(5, 7));

        // Right Brake Disc: row[7] to row[8] (next 2 values)
        const rightBrakeDisc = getAverage(row.slice(7, 9));

        // Left Wheel: row[9] to row[10] (next 2 values)
        const leftWheel = getAverage(row.slice(9, 11));

        // Right Wheel: row[11] to row[12] (next 2 values)
        const rightWheel = getAverage(row.slice(11, 13));

        // Right Axle Box: row[13] to row[16] (last 4 sensor values)
        const rightAxleBox = getAverage(row.slice(13, 17));

        const updatedRow = [...row];
        updatedRow[21] = leftAxleBox;
        updatedRow[22] = rightAxleBox;
        updatedRow[23] = leftBrakeDisc;
        updatedRow[24] = rightBrakeDisc;
        updatedRow[25] = leftWheel;
        updatedRow[26] = rightWheel;

        return {
            axleNumber: Number(row[0]),

            temperature: {
                leftAxleBox,
                rightAxleBox,

                axleBoxDifference: getDifference(
                    leftAxleBox,
                    rightAxleBox
                ),

                leftBrakeDisc,
                rightBrakeDisc,

                brakeDiscDifference: getDifference(
                    leftBrakeDisc,
                    rightBrakeDisc
                ),

                leftWheel,
                rightWheel,

                wheelDifference: getDifference(
                    leftWheel,
                    rightWheel
                )
            },

            vehicleNumber: row[19] ?? null,
            vehicleType: row[20] ?? null,
            speed: null,
            rawRow: updatedRow
        };
    });

    return axles;
};

module.exports = convertHahwData;
