const crypto = require('crypto');
const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const User = require('../models/User');
const { protect, admin, invalidateUserCache, getJwtSecret } = require('../middleware/auth');
const emailUtils = require('../utils/sendEmail');

const OTP_TTL_MS = 10 * 60 * 1000;
const INVITE_OTP_TTL_MS = 24 * 60 * 60 * 1000;
const OTP_COOLDOWN_MS = 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;
const SAFE_USER_PROJECTION = '-password -otp -otpExpiry -otpRequestedAt -otpAttempts';
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const hashOtp = (otp) => crypto.createHash('sha256').update(String(otp)).digest('hex');

const verifyOtpHash = (providedOtp, storedHash) => {
  if (!storedHash || typeof storedHash !== 'string') return false;
  const candidate = Buffer.from(hashOtp(providedOtp), 'utf8');
  const expected = Buffer.from(storedHash, 'utf8');
  if (candidate.length !== expected.length) return false;
  return crypto.timingSafeEqual(candidate, expected);
};

const clearOtpFields = (user) => {
  user.otp = null;
  user.otpExpiry = null;
  user.otpRequestedAt = null;
  user.otpAttempts = 0;
};

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const generateToken = (userOrId) => {
  const isObj = userOrId && typeof userOrId === 'object' && userOrId._id;
  const id = isObj ? userOrId._id : userOrId;
  const tv = isObj ? (userOrId.tokenVersion ?? 0) : 0;
  return jwt.sign({ id, tv }, getJwtSecret(), {
    expiresIn: '30d',
  });
};

// @route   POST /api/auth/login
// @desc    Auth user & get token
router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body || {};
    if (typeof username !== 'string' || typeof password !== 'string' || !username.trim() || !password) {
      return res.status(400).json({ message: 'Username and password are required' });
    }
    const cleanUsername = username.trim();
    // .lean() — plain JS object, no hydration cost
    const user = await User.findOne({ username: cleanUsername }).lean();

    if (!user) {
      return res.status(401).json({ message: 'Invalid username or password' });
    }
    if (user.isActive === false) {
      return res.status(403).json({ message: 'Your account has been deactivated' });
    }
    if (!(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({ message: 'Invalid username or password' });
    }

    res.json({
      _id: user._id,
      username: user.username,
      role: user.role,
      token: generateToken(user),
    });
  } catch (error) {
    console.error('Login error:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   POST /api/auth/register
// @desc    Register a new client (Admin only)
// No transaction needed — single document write is already atomic.
router.post('/register', protect, admin, async (req, res) => {
  try {
    const { email, username } = req.body || {};
    if (typeof email !== 'string' || !EMAIL_REGEX.test(email.trim())) {
      return res.status(400).json({ message: 'Valid email is required' });
    }
    const cleanEmail = email.trim().toLowerCase();
    const rawUsername = typeof username === 'string' && username.trim()
      ? username.trim()
      : cleanEmail.split('@')[0].toLowerCase();
    if (rawUsername.length > 40) {
      return res.status(400).json({ message: 'Username must be 40 characters or fewer' });
    }

    const userExists = await User.findOne({
      $or: [{ username: rawUsername }, { email: cleanEmail }],
    }).lean();

    if (userExists) {
      return res.status(400).json({ message: 'User already exists' });
    }

    // Generate high-entropy random initial password so new accounts never use predictable username passwords.
    const randomSecret = crypto.randomBytes(16).toString('base64url');
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(randomSecret, salt);

    const inviteOtp = String(crypto.randomInt(100000, 1000000));
    const now = Date.now();

    const user = await User.create({
      email: cleanEmail,
      username: rawUsername,
      password: hashedPassword,
      role: 'client',
      otp: hashOtp(inviteOtp),
      otpExpiry: new Date(now + INVITE_OTP_TTL_MS),
      otpRequestedAt: new Date(now),
      otpAttempts: 0,
    });

    let emailSent = false;
    try {
      const invite = emailUtils.buildWelcomeInviteEmail({
        username: user.username,
        email: user.email,
        otp: inviteOtp,
        expiresInHours: 24,
      });
      await emailUtils.sendEmail({
        email: user.email,
        subject: invite.subject,
        message: invite.message,
        html: invite.html,
      });
      emailSent = true;
    } catch (mailErr) {
      console.error('Failed to send client invite email:', mailErr.message);
    }

    res.status(201).json({
      _id: user._id,
      username: user.username,
      role: user.role,
      emailSent,
      message: emailSent
        ? 'Client added. Setup instructions sent to their email.'
        : 'Client added. Ask them to use Forgot password or send an OTP to set their password.',
    });
  } catch (error) {
    console.error('Register error:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   POST /api/auth/reset-password-otp/:email
// @desc    Send OTP to user's email (Admin only)
// No transaction — single document update.
router.post('/reset-password-otp/:email', protect, admin, async (req, res) => {
  try {
    const rawEmail = typeof req.params.email === 'string' ? req.params.email.trim() : '';
    if (!rawEmail || !rawEmail.includes('@') || rawEmail === 'undefined' || rawEmail === 'null') {
      return res.status(400).json({ message: 'Valid user email is required' });
    }

    const user =
      (await User.findOne({ email: rawEmail })) ||
      (await User.findOne({ email: new RegExp(`^${escapeRegex(rawEmail)}$`, 'i') }));
    if (!user || !user.email) {
      return res.status(404).json({ message: 'User not found' });
    }

    const now = Date.now();
    const lastRequested = user.otpRequestedAt ? new Date(user.otpRequestedAt).getTime() : 0;
    const expiryMs = user.otpExpiry ? new Date(user.otpExpiry).getTime() : 0;
    if (lastRequested && expiryMs > now && now - lastRequested < OTP_COOLDOWN_MS) {
      return res.status(429).json({ success: false, message: 'Please wait a minute before requesting another OTP' });
    }

    const otp = String(crypto.randomInt(100000, 1000000));
    user.otp = hashOtp(otp);
    user.otpExpiry = new Date(now + OTP_TTL_MS);
    user.otpRequestedAt = new Date(now);
    user.otpAttempts = 0;
    await user.save();

    const { subject, message, html } = emailUtils.buildPasswordResetOtpEmail({
      username: user.username,
      email: user.email,
      otp,
      expiresInMinutes: OTP_TTL_MS / 60000,
    });
    const options = {
      email: user.email,
      subject,
      message,
      html,
    };

    try {
      await emailUtils.sendEmail(options);
    } catch (mailError) {
      console.error('Failed to send OTP', mailError);
      clearOtpFields(user);
      await user.save().catch(() => {});
      return res.status(502).json({ message: 'Failed to send OTP email' });
    }

    return res.json({ message: 'OTP sent successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   POST /api/auth/forgot-password
// @desc    Self-serve password reset OTP request (Public, rate-limited, non-enumerating)
router.post('/forgot-password', async (req, res) => {
  const genericMessage = 'If an active account with that email exists, a verification code has been sent.';
  try {
    const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
    if (!rawEmail || !EMAIL_REGEX.test(rawEmail)) {
      return res.status(400).json({ message: 'Please enter a valid email address' });
    }

    const user =
      (await User.findOne({ email: rawEmail.toLowerCase() })) ||
      (await User.findOne({ email: new RegExp(`^${escapeRegex(rawEmail)}$`, 'i') }));

    if (!user || !user.email || user.isActive === false) {
      return res.json({ message: genericMessage });
    }

    const now = Date.now();
    const lastRequested = user.otpRequestedAt ? new Date(user.otpRequestedAt).getTime() : 0;
    const expiryMs = user.otpExpiry ? new Date(user.otpExpiry).getTime() : 0;
    if (lastRequested && expiryMs > now && now - lastRequested < OTP_COOLDOWN_MS) {
      return res.status(429).json({ message: 'Please wait a minute before requesting another code.' });
    }

    const otp = String(crypto.randomInt(100000, 1000000));
    user.otp = hashOtp(otp);
    user.otpExpiry = new Date(now + OTP_TTL_MS);
    user.otpRequestedAt = new Date(now);
    user.otpAttempts = 0;
    await user.save();

    const { subject, message, html } = emailUtils.buildPasswordResetOtpEmail({
      username: user.username,
      email: user.email,
      otp,
      expiresInMinutes: OTP_TTL_MS / 60000,
    });

    try {
      await emailUtils.sendEmail({
        email: user.email,
        subject,
        message,
        html,
      });
    } catch (mailError) {
      console.error('Failed to send forgot-password OTP:', mailError.message);
      clearOtpFields(user);
      await user.save().catch(() => {});
      return res.status(502).json({ message: 'Failed to send verification email. Please try again.' });
    }

    return res.json({ message: genericMessage });
  } catch (error) {
    console.error('Forgot password error:', error.message);
    return res.status(500).json({ message: 'Server error' });
  }
});

// @route   POST /api/auth/reset-password
// @desc    Self-serve password reset using email + OTP (Public, rate-limited)
router.post('/reset-password', async (req, res) => {
  try {
    const { email, otp, newPassword } = req.body || {};
    const rawEmail = typeof email === 'string' ? email.trim() : '';

    if (!rawEmail || !EMAIL_REGEX.test(rawEmail)) {
      return res.status(400).json({ message: 'Valid email is required' });
    }
    if (otp === undefined || otp === null || String(otp).trim() === '') {
      return res.status(400).json({ message: 'Verification code is required' });
    }
    if (typeof newPassword !== 'string' || newPassword.trim().length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters' });
    }

    const user =
      (await User.findOne({ email: rawEmail.toLowerCase() })) ||
      (await User.findOne({ email: new RegExp(`^${escapeRegex(rawEmail)}$`, 'i') }));

    if (!user || user.isActive === false) {
      return res.status(400).json({ message: 'Invalid or expired verification code' });
    }
    if (!user.otp || !user.otpExpiry) {
      return res.status(400).json({ message: 'No active code. Please request a new one.' });
    }
    if (new Date(user.otpExpiry).getTime() < Date.now()) {
      clearOtpFields(user);
      await user.save();
      return res.status(400).json({ message: 'Verification code expired' });
    }
    if ((user.otpAttempts || 0) >= MAX_OTP_ATTEMPTS) {
      clearOtpFields(user);
      await user.save();
      return res.status(429).json({ message: 'Too many invalid attempts. Request a new code.' });
    }

    if (!verifyOtpHash(String(otp).trim(), user.otp)) {
      user.otpAttempts = (user.otpAttempts || 0) + 1;
      if (user.otpAttempts >= MAX_OTP_ATTEMPTS) {
        clearOtpFields(user);
        await user.save();
        return res.status(429).json({ message: 'Too many invalid attempts. Request a new code.' });
      }
      await user.save();
      return res.status(400).json({ message: 'Invalid verification code' });
    }

    const salt = await bcrypt.genSalt(10);
    user.password = await bcrypt.hash(newPassword, salt);
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    clearOtpFields(user);
    await user.save();
    invalidateUserCache(user._id);

    return res.json({ message: 'Password updated. You can now sign in.' });
  } catch (error) {
    console.error('Self-serve reset-password error:', error.message);
    return res.status(500).json({ message: 'Server error' });
  }
});

// @route   PUT /api/auth/reset-password/:userId
// @desc    Reset a user's password using OTP (Admin only)
// No transaction — single document update.
router.put('/reset-password/:userId', protect, admin, async (req, res) => {
  try {
    const { userId } = req.params;
    const { newPassword, otp, email } = req.body || {};

    if (!mongoose.isValidObjectId(userId)) {
      return res.status(400).json({ message: 'Invalid user ID' });
    }
    if (otp === undefined || otp === null || String(otp).trim() === '') {
      return res.status(400).json({ message: 'OTP is required' });
    }
    if (typeof newPassword !== 'string' || newPassword.trim().length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters' });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }
    if (email !== undefined && email !== null && String(email).trim() !== '') {
      if (!user.email || user.email.toLowerCase() !== String(email).trim().toLowerCase()) {
        return res.status(400).json({ message: 'Email does not match user' });
      }
    }

    if (!user.otp || !user.otpExpiry) {
      return res.status(400).json({ message: 'No active OTP. Please request a new OTP.' });
    }
    if (new Date(user.otpExpiry).getTime() < Date.now()) {
      clearOtpFields(user);
      await user.save();
      return res.status(400).json({ message: 'OTP expired' });
    }
    if ((user.otpAttempts || 0) >= MAX_OTP_ATTEMPTS) {
      clearOtpFields(user);
      await user.save();
      return res.status(429).json({ message: 'Too many invalid OTP attempts. Request a new OTP.' });
    }

    if (!verifyOtpHash(String(otp).trim(), user.otp)) {
      user.otpAttempts = (user.otpAttempts || 0) + 1;
      if (user.otpAttempts >= MAX_OTP_ATTEMPTS) {
        clearOtpFields(user);
        await user.save();
        return res.status(429).json({ message: 'Too many invalid OTP attempts. Request a new OTP.' });
      }
      await user.save();
      return res.status(400).json({ message: 'Invalid OTP' });
    }

    const salt = await bcrypt.genSalt(10);
    user.password = await bcrypt.hash(newPassword, salt);
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    clearOtpFields(user);
    await user.save();

    // Evict cache so existing JWTs are invalidated immediately
    invalidateUserCache(user._id);

    return res.json({ message: 'Password reset successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   GET /api/auth/users
// @desc    Get all users (Admin only)
router.get('/users', protect, admin, async (req, res) => {
  try {
    const users = await User.find({}).select(SAFE_USER_PROJECTION).lean();
    res.json(users);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   GET /api/auth/peers
// @desc    Get all active clients — for split participant selection
router.get('/peers', protect, async (req, res) => {
  try {
    const users = await User
      .find({ role: 'client', isActive: { $ne: false } })
      .select('_id username')
      .lean();
    res.json(users);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   GET /api/auth/me
// @desc    Get current user profile
router.get('/me', protect, async (req, res) => {
  try {
    // req.user is already populated by protect middleware (cached)
    const user = await User.findById(req.user._id).select(SAFE_USER_PROJECTION).lean();
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json(user);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   PATCH /api/auth/profile
// @desc    Update current user username
// No transaction — single document update.
router.patch('/profile', protect, async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    if (req.body?.username !== undefined) {
      if (typeof req.body.username !== 'string') {
        return res.status(400).json({ message: 'Invalid username' });
      }
      const nextUsername = req.body.username.trim();
      if (!nextUsername || nextUsername.length > 40) {
        return res.status(400).json({ message: 'Username must be 1 to 40 characters' });
      }
      if (nextUsername !== user.username) {
        const existing = await User.findOne({ username: nextUsername }).lean();
        if (existing) {
          return res.status(400).json({ message: 'Username is already taken' });
        }
        user.username = nextUsername;
      }
    }

    await user.save();
    // Invalidate so the next request sees the new username
    invalidateUserCache(user._id);

    return res.json({ _id: user._id, username: user.username, role: user.role });
  } catch (error) {
    return res.status(500).json({ message: 'Server error' });
  }
});

// @route   POST /api/auth/change-password
// @desc    Change current user password
// No transaction — single document update.
router.post('/change-password', protect, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body || {};
    if (typeof currentPassword !== 'string' || typeof newPassword !== 'string' || !currentPassword) {
      return res.status(400).json({ message: 'Current and new password are required' });
    }
    if (newPassword.trim().length < 6) {
      return res.status(400).json({ message: 'New password must be at least 6 characters' });
    }

    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    const isMatch = await bcrypt.compare(currentPassword, user.password);
    if (!isMatch) {
      return res.status(400).json({ message: 'Incorrect current password' });
    }

    const salt = await bcrypt.genSalt(10);
    user.password = await bcrypt.hash(newPassword, salt);
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    await user.save();
    invalidateUserCache(user._id);

    return res.status(200).json({
      message: 'Password updated successfully',
      token: generateToken(user),
    });
  } catch (error) {
    return res.status(500).json({ message: 'Server error' });
  }
});

// @route   PATCH /api/auth/users/:id/status
// @desc    Toggle user active status (Admin only)
// No transaction — single document update.
router.patch('/users/:id/status', protect, admin, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid user ID' });
    }
    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    user.isActive = !user.isActive;
    if (!user.isActive) {
      user.tokenVersion = (user.tokenVersion || 0) + 1;
    }
    await user.save();

    // Clear cache so the next request re-checks isActive from the DB
    invalidateUserCache(user._id);

    return res.json({ _id: user._id, username: user.username, isActive: user.isActive });
  } catch (error) {
    return res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;