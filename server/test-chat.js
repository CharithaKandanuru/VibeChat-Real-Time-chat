const http = require('http');

const API_URL = 'localhost';
const API_PORT = 5000;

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

async function testChat() {
  try {
    console.log('=== Testing Chat Implementation ===\n');

    // Register User 2 (if doesn't exist)
    console.log('1. Registering user2...');
    const user2Reg = await makeRequest('/api/auth/register', 'POST', {
      username: 'user2',
      email: 'user2@test.com',
      password: 'password123',
      displayName: 'User Two'
    });
    if (user2Reg.status === 200 && user2Reg.data.user) {
      console.log('✓ User 2 registered:', user2Reg.data.user.id);
    } else if (user2Reg.status === 409) {
      console.log('✓ User 2 already exists');
    } else {
      console.log('ERROR: Registration failed for user2');
      console.log('Response status:', user2Reg.status);
      console.log('Response data:', JSON.stringify(user2Reg.data, null, 2));
      return;
    }

    // Login User 1
    console.log('\n2. Logging in user1...');
    const user1Login = await makeRequest('/api/auth/login', 'POST', {
      username: 'user1',
      password: 'password123'
    });
    console.log('Response status:', user1Login.status);
    if (user1Login.status !== 200 || !user1Login.data || !user1Login.data.user) {
      console.log('ERROR: Login failed for user1');
      console.log('Response data:', JSON.stringify(user1Login.data, null, 2));
      return;
    }
    console.log('✓ User 1 logged in:', user1Login.data.user.id);
    const user1Token = user1Login.data.token;

    // Login User 2
    console.log('\n3. Logging in user2...');
    const user2Login = await makeRequest('/api/auth/login', 'POST', {
      username: 'user2',
      password: 'password123'
    });
    if (user2Login.status !== 200 || !user2Login.data || !user2Login.data.user) {
      console.log('ERROR: Login failed for user2');
      console.log('Response data:', JSON.stringify(user2Login.data, null, 2));
      return;
    }
    console.log('✓ User 2 logged in:', user2Login.data.user.id);
    const user2Token = user2Login.data.token;

    // User 1 sends contact request to User 2
    console.log('\n4. User 1 sends contact request to User 2...');
    const contactReq = await makeRequest(
      '/api/contacts/requests',
      'POST',
      { receiverId: user2Login.data.user.id },
      user1Token
    );
    console.log('✓ Contact request sent, ID:', contactReq.data.request.id);

    // User 2 accepts contact request
    console.log('\n5. User 2 accepts contact request...');
    const acceptReq = await makeRequest(
      `/api/contacts/requests/${contactReq.data.request.id}/accept`,
      'POST',
      {},
      user2Token
    );
    console.log('✓ Contact request accepted');

    // Test chat history endpoint (should be empty initially)
    console.log('\n6. Testing chat history endpoint (should be empty)...');
    const history = await makeRequest(
      `/api/messages/${user2Login.data.user.id}`,
      'GET',
      null,
      user1Token
    );
    console.log('✓ Chat history fetched, messages:', history.data.messages.length);

    console.log('\n=== REST API Tests Complete ===');
    console.log('\nNext steps for Socket.IO testing:');
    console.log('- Use browser or Socket.IO client to test real-time messaging');
    console.log('- User IDs:', user1Login.data.user.id, user2Login.data.user.id);
    console.log('- User 1 Token:', user1Token.substring(0, 50) + '...');
    console.log('- User 2 Token:', user2Token.substring(0, 50) + '...');

  } catch (error) {
    console.error('Test failed:', error.message);
  }
}

testChat();
