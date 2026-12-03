const http = require('http');
const { io } = require('socket.io-client');

const API_URL = 'localhost';
const API_PORT = 5000;
const SOCKET_URL = 'http://localhost:5000';

function makeRequest(path, method, data = null, token = null) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: API_URL,
      port: API_PORT,
      path: path,
      method: method,
      headers: {
        'Content-Type': 'application/json',
      },
    };

    if (token) {
      options.headers['Authorization'] = `Bearer ${token}`;
    }

    const req = http.request(options, (res) => {
      let body = '';
      res.on('data', (chunk) => body += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, data: JSON.parse(body) });
        } catch (e) {
          resolve({ status: res.statusCode, data: body });
        }
      });
    });

    req.on('error', reject);

    if (data) {
      req.write(JSON.stringify(data));
    }

    req.end();
  });
}

async function login(username, password) {
  const response = await makeRequest('/api/auth/login', 'POST', { username, password });
  if (response.status !== 200 || !response.data || !response.data.user) {
    throw new Error(`Login failed for ${username}: ${JSON.stringify(response.data)}`);
  }
  return {
    userId: response.data.user.id,
    token: response.data.token,
    username: response.data.user.username
  };
}

async function fetchChatHistory(token, targetUserId) {
  const response = await makeRequest(`/api/messages/${targetUserId}`, 'GET', null, token);
  return response;
}

async function runTests() {
  console.log('=== END-TO-END SOCKET.IO TEST ===\n');

  let user1, user2, socket1, socket2;
  const results = [];

  try {
    // Step 1: Login both users
    console.log('1. Logging in both users...');
    user1 = await login('user1', 'password123');
    user2 = await login('user2', 'password123');
    console.log(`✓ User 1 logged in: ${user1.username} (ID: ${user1.userId})`);
    console.log(`✓ User 2 logged in: ${user2.username} (ID: ${user2.userId})`);
    results.push({ test: 'Login both users', status: 'PASS' });

    // Step 2: Connect sockets
    console.log('\n2. Connecting sockets...');
    
    socket1 = io(SOCKET_URL, {
      auth: { token: user1.token },
      transports: ['websocket']
    });

    socket2 = io(SOCKET_URL, {
      auth: { token: user2.token },
      transports: ['websocket']
    });

    await new Promise((resolve) => {
      socket1.on('connect', () => {
        console.log(`✓ User 1 socket connected: ${socket1.id}`);
        socket2.on('connect', () => {
          console.log(`✓ User 2 socket connected: ${socket2.id}`);
          resolve();
        });
      });
      
      socket1.on('connect_error', (err) => {
        console.error(`✗ User 1 connection error: ${err.message}`);
        resolve();
      });
      
      socket2.on('connect_error', (err) => {
        console.error(`✗ User 2 connection error: ${err.message}`);
        resolve();
      });
    });

    if (socket1.connected && socket2.connected) {
      results.push({ test: 'Socket connection', status: 'PASS' });
    } else {
      results.push({ test: 'Socket connection', status: 'FAIL', error: 'One or both sockets failed to connect' });
    }

    // Step 3: Verify online presence
    console.log('\n3. Verifying online presence...');
    let user1OnlineUsers = null;
    let user2OnlineUsers = null;

    await new Promise((resolve) => {
      socket1.on('online_users', (data) => {
        user1OnlineUsers = data.userIds;
        console.log(`✓ User 1 sees online users: ${data.userIds.join(', ')}`);
        resolve();
      });
    });

    await new Promise((resolve) => {
      socket2.on('online_users', (data) => {
        user2OnlineUsers = data.userIds;
        console.log(`✓ User 2 sees online users: ${data.userIds.join(', ')}`);
        resolve();
      });
    });

    const bothOnline = user1OnlineUsers?.includes(user1.userId) && 
                      user1OnlineUsers?.includes(user2.userId) &&
                      user2OnlineUsers?.includes(user1.userId) && 
                      user2OnlineUsers?.includes(user2.userId);

    if (bothOnline) {
      console.log('✓ Both users appear online to each other');
      results.push({ test: 'Online presence', status: 'PASS' });
    } else {
      console.log('✗ Online presence check failed');
      results.push({ test: 'Online presence', status: 'FAIL' });
    }

    // Step 4: Send message from User 1 to User 2
    console.log('\n4. Sending message from User 1 to User 2...');
    let user1Ack = null;
    let user2Received = null;

    socket1.emit('send_message', { receiverId: user2.userId, content: 'Hello from user1' }, (response) => {
      user1Ack = response;
    });

    await new Promise((resolve) => {
      socket2.on('message_received', (data) => {
        user2Received = data;
        console.log(`✓ User 2 received message: ${data.content}`);
        resolve();
      });
      
      setTimeout(resolve, 3000);
    });

    if (user1Ack?.success && user2Received?.content === 'Hello from user1') {
      console.log('✓ Message sent and received successfully');
      results.push({ test: 'Message send (User 1 → User 2)', status: 'PASS' });
    } else {
      console.log('✗ Message send/receive failed');
      console.log('  User 1 ack:', user1Ack);
      console.log('  User 2 received:', user2Received);
      results.push({ test: 'Message send (User 1 → User 2)', status: 'FAIL' });
    }

    // Step 5: Send message from User 2 to User 1
    console.log('\n5. Sending message from User 2 to User 1...');
    let user2Ack = null;
    let user1Received = null;

    socket2.emit('send_message', { receiverId: user1.userId, content: 'Hello from user2' }, (response) => {
      user2Ack = response;
    });

    await new Promise((resolve) => {
      socket1.on('message_received', (data) => {
        user1Received = data;
        console.log(`✓ User 1 received message: ${data.content}`);
        resolve();
      });
      
      setTimeout(resolve, 3000);
    });

    if (user2Ack?.success && user1Received?.content === 'Hello from user2') {
      console.log('✓ Message sent and received successfully');
      results.push({ test: 'Message send (User 2 → User 1)', status: 'PASS' });
    } else {
      console.log('✗ Message send/receive failed');
      console.log('  User 2 ack:', user2Ack);
      console.log('  User 1 received:', user1Received);
      results.push({ test: 'Message send (User 2 → User 1)', status: 'FAIL' });
    }

    // Step 6: Test chat history for User 1
    console.log('\n6. Testing chat history for User 1...');
    const history1 = await fetchChatHistory(user1.token, user2.userId);
    if (history1.status === 200 && history1.data.messages.length === 2) {
      console.log(`✓ User 1 fetched ${history1.data.messages.length} messages`);
      results.push({ test: 'Chat history (User 1)', status: 'PASS' });
    } else {
      console.log(`✗ Chat history failed: ${history1.status}, messages: ${history1.data?.messages?.length}`);
      results.push({ test: 'Chat history (User 1)', status: 'FAIL' });
    }

    // Step 7: Test chat history for User 2
    console.log('\n7. Testing chat history for User 2...');
    const history2 = await fetchChatHistory(user2.token, user1.userId);
    if (history2.status === 200 && history2.data.messages.length === 2) {
      console.log(`✓ User 2 fetched ${history2.data.messages.length} messages`);
      results.push({ test: 'Chat history (User 2)', status: 'PASS' });
    } else {
      console.log(`✗ Chat history failed: ${history2.status}, messages: ${history2.data?.messages?.length}`);
      results.push({ test: 'Chat history (User 2)', status: 'FAIL' });
    }

    // Step 8: Test self-messaging restriction
    console.log('\n8. Testing self-messaging restriction...');
    let selfMessageError = null;
    socket1.emit('send_message', { receiverId: user1.userId, content: 'Test self' }, (response) => {
      selfMessageError = response?.error;
    });

    await new Promise(resolve => setTimeout(resolve, 1000));

    if (selfMessageError && selfMessageError.includes('yourself')) {
      console.log('✓ Self-messaging correctly rejected');
      results.push({ test: 'Self-messaging restriction', status: 'PASS' });
    } else {
      console.log('✗ Self-messaging restriction failed');
      results.push({ test: 'Self-messaging restriction', status: 'FAIL' });
    }

    // Step 9: Test presence - disconnect User 2
    console.log('\n9. Testing presence (disconnect User 2)...');
    let user1SawOffline = false;
    socket1.on('user_offline', (data) => {
      if (data.userId === user2.userId) {
        user1SawOffline = true;
        console.log(`✓ User 1 saw User 2 go offline`);
      }
    });

    socket2.disconnect();
    await new Promise(resolve => setTimeout(resolve, 1000));

    if (user1SawOffline) {
      results.push({ test: 'Presence (disconnect)', status: 'PASS' });
    } else {
      results.push({ test: 'Presence (disconnect)', status: 'FAIL' });
    }

    // Step 10: Test presence - reconnect User 2
    console.log('\n10. Testing presence (reconnect User 2)...');
    let user1SawOnline = false;
    socket1.on('user_online', (data) => {
      if (data.userId === user2.userId) {
        user1SawOnline = true;
        console.log(`✓ User 1 saw User 2 come online`);
      }
    });

    socket2 = io(SOCKET_URL, {
      auth: { token: user2.token },
      transports: ['websocket']
    });

    await new Promise((resolve) => {
      socket2.on('connect', () => {
        console.log(`✓ User 2 reconnected: ${socket2.id}`);
        setTimeout(resolve, 500);
      });
    });

    if (user1SawOnline) {
      results.push({ test: 'Presence (reconnect)', status: 'PASS' });
    } else {
      results.push({ test: 'Presence (reconnect)', status: 'FAIL' });
    }

    // Step 11: Test non-contact messaging (create user3)
    console.log('\n11. Testing non-contact messaging restriction...');
    const user3Reg = await makeRequest('/api/auth/register', 'POST', {
      username: 'user3',
      email: 'user3@test.com',
      password: 'password123',
      displayName: 'User Three'
    });
    
    if (user3Reg.status === 200 || user3Reg.status === 409) {
      const user3Login = await makeRequest('/api/auth/login', 'POST', {
        username: 'user3',
        password: 'password123'
      });
      
      if (user3Login.status === 200) {
        const user3 = { userId: user3Login.data.user.id, token: user3Login.data.token };
        
        let nonContactError = null;
        socket1.emit('send_message', { receiverId: user3.userId, content: 'Test' }, (response) => {
          nonContactError = response?.error;
        });

        await new Promise(resolve => setTimeout(resolve, 1000));

        if (nonContactError && nonContactError.includes('contacts')) {
          console.log('✓ Non-contact messaging correctly rejected');
          results.push({ test: 'Non-contact messaging restriction', status: 'PASS' });
        } else {
          console.log('✗ Non-contact messaging restriction failed');
          results.push({ test: 'Non-contact messaging restriction', status: 'FAIL' });
        }
      }
    }

    // Step 12: Test blocked user messaging
    console.log('\n12. Testing blocked user messaging restriction...');
    const blockReq = await makeRequest(
      `/api/contacts/${user2.userId}/block`,
      'POST',
      {},
      user1.token
    );

    if (blockReq.status === 200) {
      let blockedError = null;
      socket1.emit('send_message', { receiverId: user2.userId, content: 'Test blocked' }, (response) => {
        blockedError = response?.error;
      });

      await new Promise(resolve => setTimeout(resolve, 1000));

      if (blockedError) {
        console.log('✓ Blocked user messaging correctly rejected');
        results.push({ test: 'Blocked user messaging restriction', status: 'PASS' });
      } else {
        console.log('✗ Blocked user messaging restriction failed');
        results.push({ test: 'Blocked user messaging restriction', status: 'FAIL' });
      }

      // Unblock for cleanup
      await makeRequest(`/api/contacts/${user2.userId}/block`, 'DELETE', null, user1.token);
    }

  } catch (error) {
    console.error('\n✗ Test error:', error.message);
    results.push({ test: 'Overall', status: 'ERROR', error: error.message });
  } finally {
    if (socket1) socket1.disconnect();
    if (socket2) socket2.disconnect();
  }

  // Print results
  console.log('\n=== TEST RESULTS ===\n');
  results.forEach(r => {
    const icon = r.status === 'PASS' ? '✓' : r.status === 'FAIL' ? '✗' : '⚠';
    console.log(`${icon} ${r.test}: ${r.status}${r.error ? ` - ${r.error}` : ''}`);
  });

  const passed = results.filter(r => r.status === 'PASS').length;
  const failed = results.filter(r => r.status === 'FAIL').length;
  const errors = results.filter(r => r.status === 'ERROR').length;

  console.log(`\nTotal: ${results.length} | Passed: ${passed} | Failed: ${failed} | Errors: ${errors}`);
}

runTests();
