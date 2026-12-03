const { searchUsersByUsername, findUserById, updateUserPhoneNumber } = require('../models/user');
const { toPublicProfile } = require('../models/profile');
const { canSeeProfile } = require('../utils/privacyChecks');

async function searchUsers(req, res) {
  try {
    // Support both 'q' and 'username' query parameters for compatibility
    const query = req.query.q || req.query.username;
    const currentUserId = Number(req.user.id);

    if (query === undefined || String(query).trim() === '') {
      return res.status(400).json({ message: 'Search query parameter is required' });
    }

    const users = await searchUsersByUsername(String(query).trim().toLowerCase(), currentUserId, 20);

    // Filter users based on profile visibility settings
    const visibleUsers = [];
    for (const user of users) {
      const canSee = await canSeeProfile(user.id, currentUserId);
      if (canSee) {
        visibleUsers.push(toPublicProfile(user));
      }
    }

    return res.status(200).json({
      users: visibleUsers,
    });
  } catch (error) {
    console.error('User search failed:', error.message);
    return res.status(500).json({ message: 'Internal server error' });
  }
}

async function getUserById(req, res) {
  try {
    const userId = Number(req.params.id);
    const currentUserId = Number(req.user.id);

    if (!userId || userId <= 0) {
      return res.status(400).json({ message: 'Invalid user ID' });
    }

    const user = await findUserById(userId);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    const canSee = await canSeeProfile(userId, currentUserId);
    if (!canSee) {
      return res.status(403).json({ message: 'Cannot view this user profile' });
    }

    return res.status(200).json({
      user: toPublicProfile(user),
    });
  } catch (error) {
    console.error('Get user by ID failed:', error.message);
    return res.status(500).json({ message: 'Internal server error' });
  }
}

async function getMyProfile(req, res) {
  try {
    const user = await findUserById(Number(req.user.id));
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }
    return res.status(200).json({
      user: {
        ...toPublicProfile(user),
        email: user.email,
        phoneNumber: user.phone_number ?? null,
      },
    });
  } catch (error) {
    console.error('Get my profile failed:', error.message);
    return res.status(500).json({ message: 'Internal server error' });
  }
}

async function updateMyPhone(req, res) {
  try {
    const userId = Number(req.user.id);
    const phoneNumber = req.body?.phoneNumber ? String(req.body.phoneNumber).trim() : null;
    await updateUserPhoneNumber(userId, phoneNumber);
    const updated = await findUserById(userId);
    return res.status(200).json({
      message: 'Mobile number updated',
      phoneNumber: updated?.phone_number ?? null,
    });
  } catch (error) {
    console.error('Update phone failed:', error.message);
    return res.status(500).json({ message: 'Internal server error' });
  }
}

module.exports = {
  searchUsers,
  getUserById,
  getMyProfile,
  updateMyPhone,
};
