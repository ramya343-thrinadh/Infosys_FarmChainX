
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 5000;

const JWT_SECRET = process.env.JWT_SECRET;
const MONGODB_URI = process.env.MONGODB_URI;

// Middleware
app.use(cors());
app.use(express.json());

// User Schema
const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true,
  },
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
  },
  passwordHash: {
    type: String,
    required: true,
  },
  role: {
    type: String,
    enum: ['farmer', 'distributor', 'consumer'],
    default: 'farmer',
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

const User = mongoose.model('User', userSchema);

// Validation
const validateEmail = (email) =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

const validatePassword = (password) =>
  typeof password === 'string' && password.length >= 6;

const validateName = (name) =>
  typeof name === 'string' && name.trim().length > 0;

// User Response
const buildUserResponse = (user) => ({
  id: user._id ? user._id.toString() : user.id,
  name: user.name,
  email: user.email,
  role: user.role,
});

// Demo Users
const seedDemoUsers = async () => {
  const count = await User.countDocuments();

  if (count > 0) {
    console.log('Existing users found. Skipping demo seeding.');
    return;
  }

  const demoUsers = [
    {
      name: 'Test Farmer',
      email: 'farmer@demo.com',
      passwordHash: await bcrypt.hash('password123', 10),
      role: 'farmer',
    },
    {
      name: 'Test Distributor',
      email: 'distributor@demo.com',
      passwordHash: await bcrypt.hash('password123', 10),
      role: 'distributor',
    },
    {
      name: 'Test Consumer',
      email: 'consumer@demo.com',
      passwordHash: await bcrypt.hash('password123', 10),
      role: 'consumer',
    },
  ];

  await User.insertMany(demoUsers);

  console.log('Demo users successfully added to MongoDB.');
};

// MongoDB Connection
const connectDatabase = async () => {
  if (!MONGODB_URI) {
    throw new Error('MONGODB_URI is missing in the .env file.');
  }

  await mongoose.connect(MONGODB_URI);

  console.log('MongoDB connected successfully.');

  await seedDemoUsers();
};

// Home Route
app.get('/', (req, res) => {
  res.json({
    message: 'FarmChainX Backend API is running!',
    database: mongoose.connection.readyState === 1
      ? 'Connected'
      : 'Disconnected',
  });
});

// Register API
app.post('/api/auth/register', async (req, res) => {
  try {
    const { name, email, password, role } = req.body;

    if (!validateName(name) || !email || !password) {
      return res.status(400).json({
        error: 'Name, email, and password are required.',
      });
    }

    if (!validateEmail(email)) {
      return res.status(400).json({
        error: 'Invalid email format.',
      });
    }

    if (!validatePassword(password)) {
      return res.status(400).json({
        error: 'Password must be at least 6 characters.',
      });
    }

    const allowedRoles = ['farmer', 'distributor', 'consumer'];
    const userRole = role || 'farmer';

    if (!allowedRoles.includes(userRole)) {
      return res.status(400).json({
        error: 'Invalid user role.',
      });
    }

    const normalizedEmail = email.toLowerCase().trim();

    const existingUser = await User.findOne({
      email: normalizedEmail,
    });

    if (existingUser) {
      return res.status(409).json({
        error: 'Email already registered.',
      });
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const createdUser = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      passwordHash,
      role: userRole,
    });

    const token = jwt.sign(
      {
        id: createdUser._id.toString(),
        email: createdUser.email,
        role: createdUser.role,
      },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    return res.status(201).json({
      message: 'Registration successful.',
      token,
      user: buildUserResponse(createdUser),
    });

  } catch (error) {
    console.error('Registration error:', error);

    if (error.code === 11000) {
      return res.status(409).json({
        error: 'Email already registered.',
      });
    }

    res.status(500).json({
      error: 'Server error during registration.',
    });
  }
});

// Login API
app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        error: 'Email and password are required.',
      });
    }

    if (!validateEmail(email)) {
      return res.status(400).json({
        error: 'Invalid email format.',
      });
    }

    if (!validatePassword(password)) {
      return res.status(400).json({
        error: 'Password must be at least 6 characters.',
      });
    }

    const normalizedEmail = email.toLowerCase().trim();

    const user = await User.findOne({
      email: normalizedEmail,
    });

    if (!user) {
      return res.status(401).json({
        error: 'Invalid email or password.',
      });
    }

    const passwordMatch = await bcrypt.compare(
      password,
      user.passwordHash
    );

    if (!passwordMatch) {
      return res.status(401).json({
        error: 'Invalid email or password.',
      });
    }

    const token = jwt.sign(
      {
        id: user._id.toString(),
        email: user.email,
        role: user.role,
      },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.json({
      message: 'Login successful.',
      token,
      user: buildUserResponse(user),
    });

  } catch (error) {
    console.error('Login error:', error);

    res.status(500).json({
      error: 'Server error during login.',
    });
  }
});

// Products API
app.get('/api/products', (req, res) => {
  res.json([
    {
      id: 'FCX-A1B2',
      name: 'Organic Wheat',
      qty: '500 kg',
      date: '2026-02-15',
      location: 'Punjab Farm',
      status: 'In Transit',
      quality: 92,
    },
    {
      id: 'FCX-C3D4',
      name: 'Basmati Rice',
      qty: '300 kg',
      date: '2026-02-12',
      location: 'Haryana Farm',
      status: 'Delivered',
      quality: 88,
    },
    {
      id: 'FCX-E5F6',
      name: 'Fresh Tomatoes',
      qty: '200 kg',
      date: '2026-02-10',
      location: 'Maharashtra',
      status: 'At Warehouse',
      quality: 76,
    },
    {
      id: 'FCX-G7H8',
      name: 'Green Lentils',
      qty: '150 kg',
      date: '2026-02-08',
      location: 'MP Farm',
      status: 'Harvested',
      quality: 95,
    },
  ]);
});

// Start Server only after successful MongoDB connection
const startServer = async () => {
  try {
    await connectDatabase();

    app.listen(PORT, () => {
      console.log(`FarmChainX server running on port ${PORT}`);
      console.log('MongoDB connection established.');
    });

  } catch (error) {
    console.error('Failed to start server:', error.message);
    process.exit(1);
  }
};

startServer();
