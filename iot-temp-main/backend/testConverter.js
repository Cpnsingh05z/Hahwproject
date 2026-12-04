const convertHahwData = require('./utils/convertHahwData');

// Generate 120 axles: Vehicle1=Loco(6 axles), Vehicle2-Vehicle29=LHB Coach(4 axles each)
const generateRow = (axleNum, vehicleNum, vehicleType) => {
  const base = 28 + Math.random() * 8;
  const r = () => Number((base + (Math.random() * 4 - 2)).toFixed(2));
  const l1 = r(), l2 = r(), l3 = r(), l4 = r();
  const r1 = r(), r2 = r(), r3 = r(), r4 = r();
  const rfidNum = vehicleType === 'Loco' ? 0 : Math.floor(Math.random() * 9000000) + 1000000;
  const rfidType = vehicleType === 'Loco' ? 0 : 'BCNAM1';
  return [
    axleNum,
    l1, l2, l3, l4,           // row[1-4]  left axle box sensors
    r(), r(), r(), r(),        // row[5-8]
    r(), r(), r(), r(),        // row[9-12]
    r1, r2, r3, r4,            // row[13-16] right axle box sensors
    rfidNum, rfidNum,          // row[17-18]
    vehicleNum, vehicleType,   // row[19-20]
    r(),                       // row[21]
    r(),                       // row[22]
    Number((base + 1).toFixed(2)),  // row[23] left brake disc
    Number((base + 0.5).toFixed(2)), // row[24] right brake disc
    Number((base - 1).toFixed(2)),  // row[25] left wheel
    Number((base - 0.5).toFixed(2)), // row[26] right wheel
    ''
  ];
};

const temperatureArr = [];

// Vehicle1 = Loco, 6 axles
for (let i = 1; i <= 6; i++) {
  temperatureArr.push(generateRow(i, 'Vehicle1', 'Loco'));
}

// Vehicle2 to Vehicle30 = LHB Coach, 4 axles each
let axleNum = 7;
for (let v = 2; v <= 30; v++) {
  for (let a = 0; a < 4; a++) {
    if (axleNum > 120) break;
    temperatureArr.push(generateRow(axleNum++, `Vehicle${v}`, 'LHB Coach'));
  }
  if (axleNum > 120) break;
}

const axles = convertHahwData(temperatureArr);
console.log(`Total axles generated: ${axles.length}`);
console.log('First axle:', JSON.stringify(axles[0], null, 2));
console.log('Axle 7 (first coach):', JSON.stringify(axles[6], null, 2));
console.log('Last axle:', JSON.stringify(axles[axles.length - 1], null, 2));
