const express = require('express');
const router = express.Router();

const {
  registerUser,
  loginUser
} = require('../controllers/authController');

// Signup API
router.post('/signup', registerUser);

// Login API
router.post('/login', loginUser);

module.exports = router;