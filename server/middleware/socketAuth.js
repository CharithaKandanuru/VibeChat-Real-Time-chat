const jwt = require('jsonwebtoken');

/**
 * Socket.IO authentication middleware
 * Verifies JWT token and attaches user info to socket
 */
function socketAuth(socket, next) {
  const token = socket.handshake.auth.token;

  if (!token) {
    return next(new Error('Authentication required: token missing'));
  }

  const secret = process.env.JWT_SECRET;
  if (!secret) {
    console.error('JWT_SECRET is not set');
    return next(new Error('Server configuration error'));
  }

  try {
    const payload = jwt.verify(token, secret);
    socket.user = {
      id: payload.userId,
      userId: payload.userId,
      username: payload.username,
    };
    next();
  } catch (error) {
    return next(new Error('Invalid or expired token'));
  }
}

module.exports = {
  socketAuth,
};
