require('dotenv').config();

const express = require('express');
const http = require('http');
const cors = require('cors');
const { Server } = require('socket.io');
const { testMySQLConnection } = require('./config/mysql');
const { connectMongoDB } = require('./config/mongodb');
const authRoutes = require('./routes/auth');
const userRoutes = require('./routes/userRoutes');
const contactRoutes = require('./routes/contactRoutes');
const messageRoutes = require('./routes/messageRoutes');
const privacyRoutes = require('./routes/privacyRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const chatsRoutes = require('./routes/chatsRoutes');
const callRoutes = require('./routes/callRoutes');
const { socketAuth } = require('./middleware/socketAuth');
const { registerChatHandlers } = require('./sockets/chatSocket');

const app = express();
const server = http.createServer(app);

const CLIENT_URL = process.env.CLIENT_URL || 'http://localhost:5173';

const io = new Server(server, {
  cors: {
    origin: CLIENT_URL,
    methods: ['GET', 'POST'],
    credentials: true,
  },
});
const PORT = process.env.PORT || 5000;

app.use(cors({
  origin: CLIENT_URL,
  credentials: true
}));
app.use(express.json());

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'VibeChat server is running' });
});

app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/contacts', contactRoutes);
app.use('/api/messages', messageRoutes);
app.use('/api/privacy', privacyRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/chats', chatsRoutes);
app.use('/api/calls', callRoutes);

// Apply Socket.IO authentication middleware
io.use(socketAuth);

// Register chat handlers
registerChatHandlers(io);

// Make io instance available globally for notification service
global.io = io;

async function startServer() {
  try {
    await testMySQLConnection();
  } catch (error) {
    console.error('MySQL connection failed:', error.message);
    process.exit(1);
  }

  try {
    await connectMongoDB();
  } catch (error) {
    console.error('MongoDB connection warning:', error.message);
    console.log('Server will continue running while MongoDB retries...');
  }

  server.listen(PORT, () => {
    console.log(`VibeChat server running on port ${PORT}`);
  });
}

startServer();

module.exports = { app, server, io };
