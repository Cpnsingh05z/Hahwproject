const generateRow = (axleNum, vehicleNum, vehicleType) => {
  const base = 28 + Math.random() * 8;
  const r = () => Number((base + (Math.random() * 4 - 2)).toFixed(2));
  const rfidNum = vehicleType === 'Loco' ? 0 : Math.floor(Math.random() * 9000000) + 1000000;
  return [axleNum, r(),r(),r(),r(), r(),r(),r(),r(), r(),r(),r(),r(), r(),r(),r(),r(),
    rfidNum, 'BCNAM1', vehicleNum, vehicleType, r(), r(),
    Number((base+1).toFixed(2)), Number((base+0.5).toFixed(2)),
    Number((base-1).toFixed(2)), Number((base-0.5).toFixed(2)), ''];
};

const build = (total, locoAxleCount, deviceCode, speed, dt) => {
  const temperature_arr = [];
  for (let i = 1; i <= locoAxleCount; i++)
    temperature_arr.push(generateRow(i, 'Vehicle1', 'Loco'));
  let n = locoAxleCount + 1, v = 2;
  while (n <= total) {
    for (let a = 0; a < 4 && n <= total; a++)
      temperature_arr.push(generateRow(n++, `Vehicle${v}`, 'LHB Coach'));
    v++;
  }
  return { deviceCode, vehicleType: 'Passenger(LHB)', zone: 'Northern Railway',
    division: 'Moradabad', location: deviceCode, detectionDateTime: dt,
    speed, warnings: 0, locoAxleCount, temperature_arr };
};

const fs = require('fs');
fs.writeFileSync('./thunder_92.json',  JSON.stringify(build(92,  6, 'AMRO', 58, '2026-12-02T10:00:00.000+05:30'), null, 2));
console.log('thunder_92.json ready!');
