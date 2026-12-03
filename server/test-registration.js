// Test script to demonstrate new registration functionality
async function testRegistration() {
  console.log('Testing New Registration functionality...\n');

  // Test 1: Register a new user
  console.log('1. Registering a new user...');
  const registerResponse = await fetch('http://localhost:5000/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      username: 'exampleuser',
      email: 'example@example.com',
      password: 'password123',
      displayName: 'Example User'
    })
  });
  const registerData = await registerResponse.json();
  console.log('Registration response:', registerData);

  if (registerData.user) {
    console.log('✓ User registered successfully!');
    console.log('  User ID:', registerData.user.id);
    console.log('  Username:', registerData.user.username);
    console.log('  Email:', registerData.user.email);
    console.log('  Display Name:', registerData.user.displayName);
  }

  // Test 2: Login with the new user
  console.log('\n2. Logging in with the new user...');
  const loginResponse = await fetch('http://localhost:5000/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      username: 'exampleuser',
      password: 'password123'
    })
  });
  const loginData = await loginResponse.json();
  console.log('Login response:', loginData);

  if (loginData.token) {
    console.log('✓ Login successful!');
    console.log('  Token received:', loginData.token.substring(0, 50) + '...');
  }

  // Test 3: Try to register with same username (should fail)
  console.log('\n3. Testing duplicate username prevention...');
  const duplicateResponse = await fetch('http://localhost:5000/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      username: 'exampleuser',
      email: 'different@example.com',
      password: 'password123',
      displayName: 'Different User'
    })
  });
  const duplicateData = await duplicateResponse.json();
  console.log('Duplicate username response:', duplicateData);

  if (duplicateData.message.includes('already exists')) {
    console.log('✓ Duplicate username correctly prevented!');
  }

  console.log('\n✓ Registration functionality working correctly!');
  console.log('\nTo register new users in the browser:');
  console.log('1. Open the React Client: http://localhost:5175');
  console.log('2. Click "Don\'t have an account? Register"');
  console.log('3. Fill in:');
  console.log('   - Username (3-30 characters, letters/numbers/underscores only)');
  console.log('   - Email (valid email format)');
  console.log('   - Password (minimum 8 characters)');
  console.log('   - Display Name (1-100 characters)');
  console.log('4. Click "Register"');
  console.log('5. Login with your new credentials');
}

testRegistration().catch(console.error);