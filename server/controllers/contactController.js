const { pool } = require('../config/mysql');
const { findUserById, findUsersByPhonesOrEmails } = require('../models/user');
const {
  createContact,
  findContact,
  listContactsForUser,
  lockContactPair,
  deleteContact,
} = require('../models/Contact');
const {
  upsertPendingRequest,
  findRequestById,
  lockRequestsBetween,
  findPendingBetween,
  listPendingIncoming,
  updateRequestStatus,
  rejectPendingBetween,
} = require('../models/ContactRequest');
const {
  createBlock,
  findBlock,
  lockBlocksBetween,
  isEitherBlocked,
  deleteBlock,
  listBlockedUsers,
} = require('../models/BlockedUser');
const { toPublicProfile, parsePositiveId } = require('../models/profile');
const { canSendContactRequest } = require('../utils/privacyChecks');
const { createNotification } = require('../services/notificationService');

function getAuthenticatedUserId(req) {
  return Number(req.user.id);
}

async function sendContactRequest(req, res) {
  const connection = await pool.getConnection();

  try {
    const senderId = getAuthenticatedUserId(req);
    const receiverId = parsePositiveId(req.body && req.body.receiverId);

    if (!receiverId) {
      return res.status(400).json({ message: 'receiverId is required and must be a positive integer' });
    }

    if (receiverId === senderId) {
      return res.status(400).json({ message: 'You cannot send a contact request to yourself' });
    }

    const receiver = await findUserById(receiverId);
    if (!receiver) {
      return res.status(404).json({ message: 'User not found' });
    }

    await connection.beginTransaction();

    await lockBlocksBetween(senderId, receiverId, connection);
    await lockContactPair(senderId, receiverId, connection);
    await lockRequestsBetween(senderId, receiverId, connection);

    const blocked = await isEitherBlocked(senderId, receiverId, connection);
    if (blocked) {
      await connection.rollback();
      return res.status(403).json({ message: 'Cannot send a contact request to this user' });
    }

    // Check privacy settings for contact requests
    const canSendRequest = await canSendContactRequest(senderId, receiverId, connection);
    if (!canSendRequest) {
      await connection.rollback();
      return res.status(403).json({ message: 'This user does not accept contact requests from non-contacts' });
    }

    const existingContact = await findContact(senderId, receiverId, connection);
    if (existingContact) {
      await connection.rollback();
      return res.status(409).json({ message: 'Users are already contacts' });
    }

    const pending = await findPendingBetween(senderId, receiverId, connection);
    const reversePending = pending.find(
      (request) => Number(request.sender_id) === receiverId && Number(request.receiver_id) === senderId
    );
    const sameDirectionPending = pending.find(
      (request) => Number(request.sender_id) === senderId && Number(request.receiver_id) === receiverId
    );

    if (sameDirectionPending) {
      await connection.rollback();
      return res.status(409).json({ message: 'A pending contact request already exists' });
    }

    if (reversePending) {
      await createContact(senderId, receiverId, connection);
      await updateRequestStatus(reversePending.id, 'accepted', connection);
      await rejectPendingBetween(senderId, receiverId, connection);
      await connection.commit();

      // Create notification for sender with real-time emission
      await createAndEmitNotification(
        null,
        senderId,
        'contact_request_accepted',
        'Contact request accepted',
        `${receiver.username} accepted your contact request`,
        String(receiverId)
      );

      return res.status(200).json({
        message: 'Incoming request accepted and contact created',
        contact: toPublicProfile(receiver),
      });
    }

    const request = await upsertPendingRequest(senderId, receiverId, connection);
    await connection.commit();

    // Create notification for receiver with real-time emission
    const sender = await findUserById(senderId);
    await createAndEmitNotification(
      null,
      receiverId,
      'contact_request',
      'New contact request',
      `${sender.username} sent you a contact request`,
      String(request.id)
    );

    return res.status(201).json({
      message: 'Contact request sent',
      request: {
        id: request.id,
        senderId,
        receiverId,
        status: request.status,
        createdAt: request.created_at,
      },
    });
  } catch (error) {
    await connection.rollback().catch(() => {});
    console.error('Send contact request failed:', error.message);
    return res.status(500).json({ message: 'Internal server error' });
  } finally {
    connection.release();
  }
}

async function listContactRequests(req, res) {
  try {
    const userId = getAuthenticatedUserId(req);
    const rows = await listPendingIncoming(userId);

    return res.status(200).json({
      requests: rows.map((row) => ({
        id: row.id,
        createdAt: row.created_at,
        sender: {
          id: row.sender_user_id,
          username: row.username,
          displayName: row.display_name,
          profileImage: row.profile_image ?? null,
        },
      })),
    });
  } catch (error) {
    console.error('List contact requests failed:', error.message);
    return res.status(500).json({ message: 'Internal server error' });
  }
}

async function acceptContactRequest(req, res) {
  const connection = await pool.getConnection();

  try {
    const userId = getAuthenticatedUserId(req);
    const requestId = parsePositiveId(req.params.requestId);

    if (!requestId) {
      return res.status(400).json({ message: 'Invalid request id' });
    }

    await connection.beginTransaction();

    const request = await findRequestById(requestId, connection);
    if (!request) {
      await connection.rollback();
      return res.status(404).json({ message: 'Contact request not found' });
    }

    if (Number(request.receiver_id) !== userId) {
      await connection.rollback();
      return res.status(403).json({ message: 'Only the receiver can accept this request' });
    }

    if (request.status !== 'pending') {
      await connection.rollback();
      return res.status(409).json({ message: 'Contact request is not pending' });
    }

    await lockContactPair(request.sender_id, request.receiver_id, connection);
    await lockRequestsBetween(request.sender_id, request.receiver_id, connection);

    await createContact(request.sender_id, request.receiver_id, connection);
    await updateRequestStatus(request.id, 'accepted', connection);
    await rejectPendingBetween(request.sender_id, request.receiver_id, connection);
    await connection.commit();

    // Create notification for sender with real-time emission
    const sender = await findUserById(request.sender_id);
    const receiver = await findUserById(userId);
    await createAndEmitNotification(
      null,
      request.sender_id,
      'contact_request_accepted',
      'Contact request accepted',
      `${receiver.username} accepted your contact request`,
      String(userId)
    );

    return res.status(200).json({
      message: 'Contact request accepted',
      contact: toPublicProfile(sender),
    });
  } catch (error) {
    await connection.rollback().catch(() => {});
    console.error('Accept contact request failed:', error.message);
    return res.status(500).json({ message: 'Internal server error' });
  } finally {
    connection.release();
  }
}

async function rejectContactRequest(req, res) {
  try {
    const userId = getAuthenticatedUserId(req);
    const requestId = parsePositiveId(req.params.requestId);

    if (!requestId) {
      return res.status(400).json({ message: 'Invalid request id' });
    }

    const request = await findRequestById(requestId);
    if (!request) {
      return res.status(404).json({ message: 'Contact request not found' });
    }

    if (Number(request.receiver_id) !== userId) {
      return res.status(403).json({ message: 'Only the receiver can reject this request' });
    }

    if (request.status !== 'pending') {
      return res.status(409).json({ message: 'Contact request is not pending' });
    }

    await updateRequestStatus(request.id, 'rejected');

    return res.status(200).json({ message: 'Contact request rejected' });
  } catch (error) {
    console.error('Reject contact request failed:', error.message);
    return res.status(500).json({ message: 'Internal server error' });
  }
}

async function listContacts(req, res) {
  try {
    const userId = getAuthenticatedUserId(req);
    const contacts = await listContactsForUser(userId);

    return res.status(200).json({
      contacts: contacts.map(toPublicProfile),
    });
  } catch (error) {
    console.error('List contacts failed:', error.message);
    return res.status(500).json({ message: 'Internal server error' });
  }
}

async function removeContact(req, res) {
  try {
    const userId = getAuthenticatedUserId(req);
    const targetUserId = parsePositiveId(req.params.userId);

    if (!targetUserId) {
      return res.status(400).json({ message: 'Invalid user id' });
    }

    if (targetUserId === userId) {
      return res.status(400).json({ message: 'You cannot remove yourself as a contact' });
    }

    const deleted = await deleteContact(userId, targetUserId);
    if (deleted === 0) {
      return res.status(404).json({ message: 'Contact relationship not found' });
    }

    return res.status(200).json({ message: 'Contact removed' });
  } catch (error) {
    console.error('Remove contact failed:', error.message);
    return res.status(500).json({ message: 'Internal server error' });
  }
}

async function blockUser(req, res) {
  const connection = await pool.getConnection();

  try {
    const userId = getAuthenticatedUserId(req);
    const targetUserId = parsePositiveId(req.params.userId);

    if (!targetUserId) {
      return res.status(400).json({ message: 'Invalid user id' });
    }

    if (targetUserId === userId) {
      return res.status(400).json({ message: 'You cannot block yourself' });
    }

    const target = await findUserById(targetUserId);
    if (!target) {
      return res.status(404).json({ message: 'User not found' });
    }

    await connection.beginTransaction();

    await lockBlocksBetween(userId, targetUserId, connection);
    await lockContactPair(userId, targetUserId, connection);
    await lockRequestsBetween(userId, targetUserId, connection);

    const existingBlock = await findBlock(userId, targetUserId, connection);
    if (existingBlock) {
      await connection.rollback();
      return res.status(409).json({ message: 'User is already blocked' });
    }

    await createBlock(userId, targetUserId, connection);
    await deleteContact(userId, targetUserId, connection);
    await rejectPendingBetween(userId, targetUserId, connection);
    await connection.commit();

    return res.status(200).json({
      message: 'User blocked',
      user: toPublicProfile(target),
    });
  } catch (error) {
    await connection.rollback().catch(() => {});
    console.error('Block user failed:', error.message);
    return res.status(500).json({ message: 'Internal server error' });
  } finally {
    connection.release();
  }
}

async function unblockUser(req, res) {
  try {
    const userId = getAuthenticatedUserId(req);
    const targetUserId = parsePositiveId(req.params.userId);

    if (!targetUserId) {
      return res.status(400).json({ message: 'Invalid user id' });
    }

    const deleted = await deleteBlock(userId, targetUserId);
    if (deleted === 0) {
      return res.status(404).json({ message: 'Block relationship not found' });
    }

    return res.status(200).json({ message: 'User unblocked' });
  } catch (error) {
    console.error('Unblock user failed:', error.message);
    return res.status(500).json({ message: 'Internal server error' });
  }
}

async function listBlocked(req, res) {
  try {
    const userId = getAuthenticatedUserId(req);
    const blocked = await listBlockedUsers(userId);

    return res.status(200).json({
      blockedUsers: blocked.map(toPublicProfile),
    });
  } catch (error) {
    console.error('List blocked users failed:', error.message);
    return res.status(500).json({ message: 'Internal server error' });
  }
}

async function syncDeviceContacts(req, res) {
  try {
    const userId = getAuthenticatedUserId(req);
    const { contacts = [], query = '' } = req.body || {};

    const phones = [];
    const emails = [];

    if (Array.isArray(contacts)) {
      for (const c of contacts) {
        if (Array.isArray(c.tel)) phones.push(...c.tel);
        if (Array.isArray(c.phones)) phones.push(...c.phones);
        if (c.phone) phones.push(c.phone);
        if (Array.isArray(c.email)) emails.push(...c.email);
        if (Array.isArray(c.emails)) emails.push(...c.emails);
      }
    }

    if (query && String(query).trim()) {
      const q = String(query).trim();
      if (q.includes('@')) {
        emails.push(q);
      } else {
        phones.push(q);
      }
    }

    if (phones.length === 0 && emails.length === 0) {
      return res.status(400).json({ message: 'Please provide at least one mobile number or email' });
    }

    const matchedUsers = await findUsersByPhonesOrEmails(phones, emails, userId);

    const results = [];
    for (const user of matchedUsers) {
      const blocked = await isEitherBlocked(userId, user.id);
      if (blocked) continue;
      const existingContact = await findContact(userId, user.id);
      results.push({
        ...toPublicProfile(user),
        email: user.email,
        phoneNumber: user.phone_number ?? null,
        matchedBy: user.matchedBy,
        matchedValue: user.matchedValue,
        isContact: Boolean(existingContact),
      });
    }

    return res.status(200).json({ matchedUsers: results });
  } catch (error) {
    console.error('Sync device contacts failed:', error.message);
    return res.status(500).json({ message: 'Internal server error' });
  }
}

async function addDirectContact(req, res) {
  try {
    const userId = getAuthenticatedUserId(req);
    const targetUserId = parsePositiveId(req.body?.userId);

    if (!targetUserId) {
      return res.status(400).json({ message: 'Valid userId is required' });
    }
    if (targetUserId === userId) {
      return res.status(400).json({ message: 'Cannot add yourself as a contact' });
    }

    const target = await findUserById(targetUserId);
    if (!target) {
      return res.status(404).json({ message: 'User not found' });
    }

    const blocked = await isEitherBlocked(userId, targetUserId);
    if (blocked) {
      return res.status(403).json({ message: 'Cannot add blocked user' });
    }

    await createContact(userId, targetUserId);
    return res.status(200).json({
      message: 'Contact added',
      user: toPublicProfile(target),
    });
  } catch (error) {
    console.error('Add direct contact failed:', error.message);
    return res.status(500).json({ message: 'Internal server error' });
  }
}

module.exports = {
  sendContactRequest,
  listContactRequests,
  acceptContactRequest,
  rejectContactRequest,
  listContacts,
  removeContact,
  blockUser,
  unblockUser,
  listBlocked,
  syncDeviceContacts,
  addDirectContact,
};
