const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const dotenv = require('dotenv');
const User = require('../models/User');

dotenv.config({ path: '../.env' });

async function resetAdminPassword() {
  const uri = process.env.MONGODB_URI || process.env.DEVELOPMENT_DB;
  const newPassword = process.env.ADMIN_PASSWORD;
  if (!uri) throw new Error('MONGODB_URI or DEVELOPMENT_DB must be set');
  if (!newPassword || newPassword.length < 6) {
    throw new Error('ADMIN_PASSWORD must be set (min 6 characters)');
  }

  await mongoose.connect(uri);
  const adminUser = await User.findOne({ username: 'admin' });
  if (!adminUser) {
    throw new Error('Admin user not found');
  }

  const salt = await bcrypt.genSalt(10);
  adminUser.password = await bcrypt.hash(newPassword, salt);
  adminUser.tokenVersion = (adminUser.tokenVersion || 0) + 1;
  await adminUser.save();
  await mongoose.disconnect();
  console.log('Admin password updated cleanly.');
}

resetAdminPassword()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err.message);
    process.exit(1);
  });