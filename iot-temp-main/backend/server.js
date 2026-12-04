const express = require('express');
const cors = require('cors');
const zlib = require('zlib');
require('dotenv').config();

const connectDB = require('./config/db');
const hahwRoutes = require('./routes/hahwRoutes');
const authRoutes = require('./routes/authRoutes');
const maintenanceRoutes = require('./routes/maintenanceRoutes');
const calibrationRoutes = require('./routes/calibrationRoutes');

const app = express();

app.use(cors());
app.use(express.json({ limit: '20mb' }));

// Compress larger JSON payloads (e.g. train lists & axle arrays) cleanly
app.use((req, res, next) => {
    const acceptEncoding = String(req.headers['accept-encoding'] || '');
    if (!acceptEncoding.includes('gzip')) {
        return next();
    }

    const origJson = res.json.bind(res);
    res.json = (body) => {
        const payload = JSON.stringify(body);
        if (!payload || Buffer.byteLength(payload, 'utf8') < 1024) {
            return origJson(body);
        }

        return zlib.gzip(payload, (err, compressed) => {
            if (err || res.headersSent) {
                return origJson(body);
            }
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.setHeader('Content-Encoding', 'gzip');
            res.setHeader('Vary', 'Accept-Encoding');
            return res.send(compressed);
        });
    };

    return next();
});

app.use('/api/auth', authRoutes);

app.get('/', (req, res) => {
    res.send('HAHW Backend Server is Running');
});

app.get('/api/test', (req, res) => {
    res.json({
        success: true,
        message: 'API is working'
    });
});

app.use('/api/hahw', hahwRoutes);
app.use('/api/maintenance', maintenanceRoutes);
app.use('/api/calibration', calibrationRoutes);

const PORT = Number(process.env.PORT) || 5000;

connectDB().then(() => {
    const server = app.listen(PORT, '0.0.0.0', () => {
        console.log(`Server running on port ${PORT}`);
        console.log(server.address());
    });

    server.on('error', (error) => {
        console.log('Server Error:', error.message);
    });

}).catch(error => {
    console.log('Database connection failed:', error.message);
});