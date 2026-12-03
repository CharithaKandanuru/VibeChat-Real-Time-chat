const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const {
  createUser,
  findUserByUsername,
  findUserByEmail,
  findUserById,
} = require('../models/user');

const USERNAME_PATTERN = /^[A-Za-z0-9_]+$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const BCRYPT_SALT_ROUNDS = 10;

function toPublicUser(user) {
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    displayName: user.display_name,
    profileImage: user.profile_image ?? null,
    phoneNumber: user.phone_number ?? null,
  };
}

function validateRegistrationInput({ username, email, password, displayName }) {
  const errors = [];

  if (username === undefined || username === null || String(username).trim() === '') {
    errors.push('username is required');
  } else {
    const trimmedUsername = String(username).trim();
    if (trimmedUsername.length < 3 || trimmedUsername.length > 30) {
      errors.push('username must be between 3 and 30 characters');
    }
    if (!USERNAME_PATTERN.test(trimmedUsername)) {
      errors.push('username may contain only letters, numbers and underscores');
    }
  }

  if (email === undefined || email === null || String(email).trim() === '') {
    errors.push('email is required');
  } else if (!EMAIL_PATTERN.test(String(email).trim())) {
    errors.push('email must be a valid email address');
  }

  if (password === undefined || password === null || String(password) === '') {
    errors.push('password is required');
  } else if (String(password).length < 8) {
    errors.push('password must be at least 8 characters');
  }

  if (displayName === undefined || displayName === null || String(displayName).trim() === '') {
    errors.push('displayName is required');
  } else if (String(displayName).trim().length > 100) {
    errors.push('displayName must be between 1 and 100 characters');
  }

  return errors;
}

async function register(req, res) {
  try {
    const { username, email, password, displayName, phoneNumber } = req.body || {};
    const errors = validateRegistrationInput({
      username,
      email,
      password,
      displayName,
    });

    if (errors.length > 0) {
      return res.status(400).json({ message: 'Invalid input', errors });
    }

    const normalizedUsername = String(username).trim().toLowerCase();
    const normalizedEmail = String(email).trim().toLowerCase();
    const normalizedDisplayName = String(displayName).trim();

    const existingUsername = await findUserByUsername(normalizedUsername);
    if (existingUsername) {
      return res.status(409).json({ message: 'Username already exists' });
    }

    const existingEmail = await findUserByEmail(normalizedEmail);
    if (existingEmail) {
      return res.status(409).json({ message: 'Email already exists' });
    }

    const passwordHash = await bcrypt.hash(String(password), BCRYPT_SALT_ROUNDS);

    const user = await createUser({
      username: normalizedUsername,
      email: normalizedEmail,
      passwordHash,
      displayName: normalizedDisplayName,
      phoneNumber: phoneNumber ? String(phoneNumber).trim() : null,
    });

    return res.status(201).json({
      message: 'User registered successfully',
      user: toPublicUser(user),
    });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ message: 'Username or email already exists' });
    }

    console.error('Registration failed:', error.message);
    return res.status(500).json({ message: 'Internal server error' });
  }
}

function createAccessToken(user) {
  const secret = process.env.JWT_SECRET;

  if (!secret) {
    throw new Error('JWT_SECRET is not set');
  }

  return jwt.sign(
    {
      userId: user.id,
      username: user.username,
    },
    secret,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
}

function validateLoginInput({ username, password }) {
  const errors = [];

  if (username === undefined || username === null || String(username).trim() === '') {
    errors.push('username is required');
  }

  if (password === undefined || password === null || String(password) === '') {
    errors.push('password is required');
  }

  return errors;
}

async function login(req, res) {
  try {
    const { username, password } = req.body || {};
    const errors = validateLoginInput({ username, password });

    if (errors.length > 0) {
      return res.status(400).json({ message: 'Invalid input', errors });
    }

    const normalizedUsername = String(username).trim().toLowerCase();
    const user = await findUserByUsername(normalizedUsername);

    if (!user) {
      return res.status(401).json({ message: 'Invalid username or password' });
    }

    const passwordMatches = await bcrypt.compare(String(password), user.password_hash);

    if (!passwordMatches) {
      return res.status(401).json({ message: 'Invalid username or password' });
    }

    const token = createAccessToken(user);

    return res.status(200).json({
      message: 'Login successful',
      token,
      user: toPublicUser(user),
    });
  } catch (error) {
    console.error('Login failed:', error.message);
    return res.status(500).json({ message: 'Internal server error' });
  }
}

async function me(req, res) {
  try {
    const user = await findUserById(req.user.userId);

    if (!user) {
      return res.status(401).json({ message: 'Authentication required' });
    }

    return res.status(200).json({
      user: toPublicUser(user),
    });
  } catch (error) {
    console.error('Fetch current user failed:', error.message);
    return res.status(500).json({ message: 'Internal server error' });
  }
}

module.exports = {
  register,
  login,
  me,
};
