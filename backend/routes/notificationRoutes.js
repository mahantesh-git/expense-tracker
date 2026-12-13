const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const Notification = require('../models/Notification');
const User = require('../models/User');
const { protect } = require('../middleware/auth');

// ─────────────────────────────────────────────
// @route   GET /api/notifications
// @desc    Get user's latest 10 notifications
// @access  Private
// ─────────────────────────────────────────────
router.get('/', protect, async (req, res) => {
  try {
    const notifications = await Notification
      .find({ recipient: req.user._id })
      .sort({ createdAt: -1 })
      .limit(10)
      .lean(); // plain JS objects — no Mongoose hydration cost
    res.json(notifications);
  } catch (error) {
    console.error('Get notifications error:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
});

// ─────────────────────────────────────────────
// @route   GET /api/notifications/unread-count
// @desc    Get count of unread notifications
// @access  Private
// ─────────────────────────────────────────────
router.get('/unread-count', protect, async (req, res) => {
  try {
    const count = await Notification.countDocuments({
      recipient: req.user._id,
      read: false
    });
    res.json({ count });
  } catch (error) {
    console.error('Unread count error:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
});

// ─────────────────────────────────────────────
// @route   PUT /api/notifications/read-all
// @desc    Mark all user's notifications as read
// @access  Private
// ─────────────────────────────────────────────
router.put('/read-all', protect, async (req, res) => {
  try {
    await Notification.updateMany(
      { recipient: req.user._id, read: false },
      { $set: { read: true } }
    );
    res.json({ message: 'All notifications marked as read' });
  } catch (error) {
    console.error('Read all notifications error:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
});

// ─────────────────────────────────────────────
// @route   PUT /api/notifications/:id/read
// @desc    Mark a single notification as read
// @access  Private
// ─────────────────────────────────────────────
router.put('/:id/read', protect, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid notification ID' });
    }
    // findOneAndUpdate is a single atomic write — no need to fetch then save
    const notification = await Notification.findOneAndUpdate(
      { _id: req.params.id, recipient: req.user._id },
      { $set: { read: true } },
      { new: true, lean: true }
    );

    if (!notification) {
      return res.status(404).json({ message: 'Notification not found' });
    }

    res.json(notification);
  } catch (error) {
    console.error('Read notification error:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
});

// ─────────────────────────────────────────────
// @route   POST /api/notifications/device-token
// @desc    Register an FCM device token for push notifications
// @access  Private
// ─────────────────────────────────────────────
router.post('/device-token', protect, async (req, res) => {
  try {
    const token = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
    if (!token || token.length > 512) {
      return res.status(400).json({ message: 'Valid device token is required' });
    }

    await User.updateOne(
      { _id: req.user._id },
      {
        $push: {
          fcmTokens: {
            $each: [token],
            $slice: -10,
          },
        },
      }
    );
    // Avoid duplicates when same token is re-registered
    await User.updateOne(
      { _id: req.user._id },
      { $pull: { fcmTokens: token } }
    );
    await User.updateOne(
      { _id: req.user._id },
      { $push: { fcmTokens: { $each: [token], $slice: -10 } } }
    );

    return res.json({ registered: true });
  } catch (error) {
    console.error('Register device token error:', error.message);
    return res.status(500).json({ message: 'Server error' });
  }
});

// ─────────────────────────────────────────────
// @route   DELETE /api/notifications/device-token
// @desc    Unregister an FCM device token (e.g. on logout)
// @access  Private
// ─────────────────────────────────────────────
router.delete('/device-token', protect, async (req, res) => {
  try {
    const raw = req.body?.token ?? req.query?.token;
    const token = typeof raw === 'string' ? raw.trim() : '';
    if (!token) {
      return res.status(400).json({ message: 'Device token is required' });
    }
    await User.updateOne(
      { _id: req.user._id },
      { $pull: { fcmTokens: token } }
    );
    return res.json({ removed: true });
  } catch (error) {
    console.error('Remove device token error:', error.message);
    return res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;
