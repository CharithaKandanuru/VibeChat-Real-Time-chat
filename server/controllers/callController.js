const Call = require('../models/Call');
const { getAllUsers } = require('../models/user');

function getAuthenticatedUserId(req) {
  return Number(req.user.id);
}

async function getCallHistory(req, res) {
  try {
    const currentUserId = getAuthenticatedUserId(req);

    const [logs, allUsers] = await Promise.all([
      Call.find({
        $or: [{ callerId: currentUserId }, { receiverId: currentUserId }],
        deletedFor: { $ne: currentUserId },
      })
        .sort({ createdAt: -1 })
        .limit(50),
      getAllUsers(),
    ]);

    const userMap = new Map();
    for (const user of allUsers) {
      userMap.set(Number(user.id), user);
    }

    const calls = logs.map((log) => {
      const isOutgoing = Number(log.callerId) === currentUserId;
      const partnerId = isOutgoing ? Number(log.receiverId) : Number(log.callerId);
      const partner = userMap.get(partnerId);

      // Normalize status for WhatsApp-style display
      let displayStatus = log.status;
      if (log.status === 'ringing' || log.status === 'initiated') {
        displayStatus = 'missed';
      } else if (log.status === 'ended' && !log.startTime) {
        displayStatus = 'missed';
      }

      return {
        id: log._id.toString(),
        callId: log._id.toString(),
        partnerId,
        partnerUsername: partner ? partner.username : `User ${partnerId}`,
        partnerDisplayName: partner ? partner.display_name : `User ${partnerId}`,
        partnerProfileImage: partner ? partner.profile_image : null,
        direction: isOutgoing ? 'outgoing' : 'incoming',
        callType: log.callType === 'audio' ? 'voice' : log.callType,
        status: displayStatus,
        duration: log.duration || 0,
        startedAt: log.startTime || log.createdAt,
        endedAt: log.endTime,
        createdAt: log.createdAt,
      };
    });

    return res.status(200).json({ calls });
  } catch (error) {
    console.error('Get call history failed:', error.message);
    return res.status(500).json({ message: 'Internal server error' });
  }
}

async function clearCallHistory(req, res) {
  try {
    const currentUserId = getAuthenticatedUserId(req);

    await Call.updateMany(
      {
        $or: [{ callerId: currentUserId }, { receiverId: currentUserId }],
        deletedFor: { $ne: currentUserId },
      },
      { $addToSet: { deletedFor: currentUserId } }
    );

    return res.status(200).json({ message: 'Call history cleared' });
  } catch (error) {
    console.error('Clear call history failed:', error.message);
    return res.status(500).json({ message: 'Internal server error' });
  }
}

module.exports = {
  getCallHistory,
  clearCallHistory,
};
