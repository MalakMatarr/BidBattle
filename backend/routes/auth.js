const express = require('express');
const bcrypt = require('bcryptjs');
const pool = require('../config/db');

const router = express.Router();

const BCRYPT_ROUNDS = 12;
const USERNAME_PATTERN = /^[A-Za-z0-9_]{3,30}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', BCRYPT_ROUNDS);

function getPasswordProblems(password) {
  const problems = [];
  if (password.length < 8) problems.push('at least 8 characters');
  if (password.length > 72) problems.push('no more than 72 characters');
  if (!/[a-z]/.test(password)) problems.push('a lowercase letter');
  if (!/[A-Z]/.test(password)) problems.push('an uppercase letter');
  if (!/\d/.test(password)) problems.push('a number');
  if (!/[^A-Za-z0-9]/.test(password)) problems.push('a special character');
  return problems;
}

function regenerateSession(req) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((err) => (err ? reject(err) : resolve()));
  });
}

function saveSession(req) {
  return new Promise((resolve, reject) => {
    req.session.save((err) => (err ? reject(err) : resolve()));
  });
}

// POST /api/auth/register
router.post('/register', async (req, res) => {
  try {
    const { username, email, password, confirmPassword } = req.body || {};

    if (
      typeof username !== 'string' ||
      typeof email !== 'string' ||
      typeof password !== 'string' ||
      typeof confirmPassword !== 'string'
    ) {
      return res.status(400).json({
        error: 'Username, email, password and confirm password are required.',
      });
    }

    const cleanUsername = username.trim();
    const cleanEmail = email.trim().toLowerCase();
    const fields = {};

    if (!USERNAME_PATTERN.test(cleanUsername)) {
      fields.username =
        'Username must be 3–30 characters: letters, numbers and underscores only.';
    }

    if (cleanEmail.length > 100 || !EMAIL_PATTERN.test(cleanEmail)) {
      fields.email = 'Please enter a valid email address.';
    }

    const passwordProblems = getPasswordProblems(password);
    if (passwordProblems.length > 0) {
      fields.password = `Password needs ${passwordProblems.join(', ')}.`;
    }

    if (password !== confirmPassword) {
      fields.confirmPassword = 'Passwords do not match.';
    }

    if (Object.keys(fields).length > 0) {
      return res.status(400).json({
        error: 'Please correct the highlighted fields.',
        fields,
      });
    }

    const [existing] = await pool.execute(
      'SELECT username, email FROM users WHERE username = ? OR email = ?',
      [cleanUsername, cleanEmail]
    );

    if (existing.length > 0) {
      const duplicateFields = {};
      existing.forEach((row) => {
        if (row.username.toLowerCase() === cleanUsername.toLowerCase()) {
          duplicateFields.username = 'This username is already taken.';
        }
        if (row.email.toLowerCase() === cleanEmail) {
          duplicateFields.email = 'This email is already registered.';
        }
      });

      return res.status(409).json({
        error: 'An account with these details already exists.',
        fields: duplicateFields,
      });
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

    try {
      const [result] = await pool.execute(
        'INSERT INTO users (username, email, password_hash) VALUES (?, ?, ?)',
        [cleanUsername, cleanEmail, passwordHash]
      );

      return res.status(201).json({
        message: 'Account created successfully.',
        user_id: result.insertId,
      });
    } catch (insertError) {
      if (insertError.code === 'ER_DUP_ENTRY') {
        return res.status(409).json({
          error: 'That username or email is already registered.',
        });
      }
      throw insertError;
    }
  } catch (error) {
    console.error('Register error:', error);
    return res.status(500).json({
      error: 'An error occurred while creating your account.',
    });
  }
});

// POST /api/auth/login body: { identifier, password }
router.post('/login', async (req, res) => {
  try {
    const { identifier, password } = req.body || {};

    if (
      typeof identifier !== 'string' ||
      typeof password !== 'string' ||
      !identifier.trim() ||
      !password
    ) {
      return res.status(400).json({
        error: 'Please enter your username or email and your password.',
      });
    }

    const loginName = identifier.trim();
    const [rows] = await pool.execute(
      `SELECT user_id, username, email, password_hash
       FROM users
       WHERE username = ? OR email = ?
       LIMIT 1`,
      [loginName, loginName.toLowerCase()]
    );

    const user = rows[0];
    const passwordMatches = await bcrypt.compare(
      password,
      user ? user.password_hash : DUMMY_HASH
    );

    if (!user || !passwordMatches) {
      return res.status(401).json({
        error: 'Incorrect username/email or password.',
      });
    }

    // Regenerate the session ID on login to prevent session fixation.
    await regenerateSession(req);
    req.session.userId = user.user_id;
    req.session.username = user.username;
    await saveSession(req);

    return res.status(200).json({
      message: 'Logged in successfully.',
      user: { id: user.user_id, username: user.username, email: user.email },
    });
  } catch (error) {
    console.error('Login error:', error);
    return res.status(500).json({
      error: 'An error occurred while logging in.',
    });
  }
});

// POST /api/auth/logout
router.post('/logout', (req, res) => {
  req.session.destroy((err) => {
    if (err) {
      console.error('Logout error:', err);
      return res.status(500).json({ error: 'Unable to log out.' });
    }
    res.clearCookie('connect.sid');
    return res.status(200).json({ message: 'Logged out.' });
  });
});

// GET /api/auth/me
router.get('/me', async (req, res) => {
  try {
    if (!req.session || !req.session.userId) {
      return res.status(200).json({ user: null });
    }

    const [rows] = await pool.execute(
      'SELECT user_id, username, email FROM users WHERE user_id = ?',
      [req.session.userId]
    );

    if (rows.length === 0) {
      return res.status(200).json({ user: null });
    }

    return res.status(200).json({
      user: {
        id: rows[0].user_id,
        username: rows[0].username,
        email: rows[0].email,
      },
    });
  } catch (error) {
    console.error('Current user error:', error);
    return res.status(500).json({
      error: 'An error occurred while checking your session.',
    });
  }
});

module.exports = router;
