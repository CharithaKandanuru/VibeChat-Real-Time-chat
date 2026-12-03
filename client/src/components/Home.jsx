import { useState, useEffect, useCallback } from 'react';
import { initializeSocket, getSocket, disconnectSocket } from '../services/socket';
import BrandLogo from './BrandLogo';
import Settings from './Settings';

const API_URL = import.meta.env.VITE_SERVER_URL || 'http://localhost:5000';

export default function Home({ token, currentUserId, username, onNavigateToChat }) {
  const [chats, setChats] = useState([]);
  const [calls, setCalls] = useState([]);
  const [activeTab, setActiveTab] = useState('chats'); // 'chats' | 'calls' | 'settings'
  const [onlineUsers, setOnlineUsers] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [showNotifications, setShowNotifications] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [callsLoading, setCallsLoading] = useState(false);
  const [authToken, setAuthToken] = useState(token);
  const [authUserId, setAuthUserId] = useState(currentUserId);
  const [authUsername, setAuthUsername] = useState(username);
  const [showLogin, setShowLogin] = useState(false);
  const [isRegisterMode, setIsRegisterMode] = useState(false);
  const [loginUsername, setLoginUsername] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [email, setEmail] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [loginError, setLoginError] = useState('');

  // Device Contacts Modal state
  const [showDeviceContacts, setShowDeviceContacts] = useState(false);
  const [contactLookupQuery, setContactLookupQuery] = useState('');
  const [matchedContacts, setMatchedContacts] = useState([]);
  const [syncingContacts, setSyncingContacts] = useState(false);
  const [contactsStatusMsg, setContactsStatusMsg] = useState('');
  const [contactsError, setContactsError] = useState('');

  const supportsNativeContactPicker =
    typeof navigator !== 'undefined' &&
    'contacts' in navigator &&
    'ContactsManager' in window;

  // Check for saved token on mount
  useEffect(() => {
    const savedToken = localStorage.getItem('token');
    const savedUserId = localStorage.getItem('userId');
    const savedUsername = localStorage.getItem('username');

    if (savedToken && savedUserId && savedUsername) {
      setAuthToken(savedToken);
      setAuthUserId(Number(savedUserId));
      setAuthUsername(savedUsername);
      if (!getSocket()) {
        initializeSocket(savedToken);
      }
    } else {
      setShowLogin(true);
      setLoading(false);
    }
  }, []);

  const handleLogin = async () => {
    setLoginError('');
    try {
      const response = await fetch(`${API_URL}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: loginUsername, password: loginPassword }),
      });

      const data = await response.json();
      if (response.ok && data.token) {
        setAuthToken(data.token);
        setAuthUserId(data.user.id);
        setAuthUsername(data.user.username);
        localStorage.setItem('token', data.token);
        localStorage.setItem('userId', data.user.id);
        localStorage.setItem('username', data.user.username);
        initializeSocket(data.token);
        setShowLogin(false);
        setLoginUsername('');
        setLoginPassword('');
      } else {
        setLoginError(data.message || 'Login failed');
      }
    } catch (error) {
      console.error('Login error:', error);
      setLoginError('Server connection error. Make sure backend is running on port 5000.');
    }
  };

  const handleRegister = async () => {
    setLoginError('');
    try {
      const response = await fetch(`${API_URL}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: loginUsername,
          email,
          password: loginPassword,
          displayName,
          phoneNumber: phoneNumber || undefined,
        }),
      });
      const data = await response.json();
      if (response.ok) {
        setIsRegisterMode(false);
        setLoginError('');
        setPhoneNumber('');
        alert('Registration successful! You can now log in.');
      } else {
        setLoginError(data.message || (data.errors ? data.errors.join(', ') : 'Registration failed'));
      }
    } catch (error) {
      console.error('Register error:', error);
      setLoginError('Server connection error');
    }
  };

  const handleLogout = () => {
    setAuthToken(null);
    setAuthUserId(null);
    setAuthUsername('');
    setChats([]);
    setCalls([]);
    setNotifications([]);
    setUnreadCount(0);
    disconnectSocket();
    localStorage.removeItem('token');
    localStorage.removeItem('userId');
    localStorage.removeItem('username');
    setShowLogin(true);
  };

  const loadChats = useCallback(async () => {
    if (!authToken) return;
    try {
      const response = await fetch(`${API_URL}/api/chats`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = await response.json();
      if (response.ok) {
        setChats(data.chats || []);
      }
    } catch (error) {
      console.error('Load chats error:', error);
    } finally {
      setLoading(false);
    }
  }, [authToken]);

  const loadCalls = useCallback(async () => {
    if (!authToken) return;
    try {
      setCallsLoading(true);
      const response = await fetch(`${API_URL}/api/calls`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = await response.json();
      if (response.ok) {
        setCalls(data.calls || []);
      }
    } catch (error) {
      console.error('Load calls error:', error);
    } finally {
      setCallsLoading(false);
    }
  }, [authToken]);

  const loadNotifications = useCallback(async () => {
    if (!authToken) return;
    try {
      const [notificationsResponse, countResponse] = await Promise.all([
        fetch(`${API_URL}/api/notifications?page=1&limit=20`, {
          headers: { Authorization: `Bearer ${authToken}` },
        }),
        fetch(`${API_URL}/api/notifications/unread-count`, {
          headers: { Authorization: `Bearer ${authToken}` },
        }),
      ]);

      const notificationsData = await notificationsResponse.json();
      const countData = await countResponse.json();

      if (notificationsResponse.ok) {
        setNotifications(notificationsData.notifications || []);
      }
      if (countResponse.ok) {
        setUnreadCount(countData.count || 0);
      }
    } catch (error) {
      console.error('Load notifications error:', error);
    }
  }, [authToken]);

  useEffect(() => {
    if (authToken) {
      loadChats();
      loadCalls();
      loadNotifications();
    }
  }, [authToken, loadChats, loadCalls, loadNotifications]);

  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;

    const handleNotification = (data) => {
      setNotifications((prev) => {
        const existingIds = new Set(prev.map((n) => n.id));
        if (existingIds.has(data.id)) return prev;
        return [data, ...prev];
      });
      if (!data.isRead) {
        setUnreadCount((prev) => prev + 1);
      }
    };

    const handleUserOnline = (data) => {
      setOnlineUsers((prev) => [...new Set([...prev, data.userId])]);
    };

    const handleUserOffline = (data) => {
      setOnlineUsers((prev) => prev.filter((id) => id !== data.userId));
    };

    const handleOnlineUsers = (data) => {
      setOnlineUsers(data.userIds || []);
    };

    const handleMessageReceived = () => {
      loadChats();
    };

    const handleMessageStatus = () => {
      loadChats();
    };

    const handleCallEnded = () => {
      loadCalls();
    };

    socket.on('notification', handleNotification);
    socket.on('user_online', handleUserOnline);
    socket.on('user_offline', handleUserOffline);
    socket.on('online_users', handleOnlineUsers);
    socket.on('message_received', handleMessageReceived);
    socket.on('message_status', handleMessageStatus);
    socket.on('call_ended', handleCallEnded);
    socket.on('call_rejected', handleCallEnded);

    return () => {
      socket.off('notification', handleNotification);
      socket.off('user_online', handleUserOnline);
      socket.off('user_offline', handleUserOffline);
      socket.off('online_users', handleOnlineUsers);
      socket.off('message_received', handleMessageReceived);
      socket.off('message_status', handleMessageStatus);
      socket.off('call_ended', handleCallEnded);
      socket.off('call_rejected', handleCallEnded);
    };
  }, [authToken, loadChats, loadCalls]);

  window.loadHomeChats = loadChats;

  // ==================== DEVICE CONTACTS (REAL-TIME) ====================

  const handleAccessDeviceContacts = async () => {
    setContactsError('');
    setContactsStatusMsg('');

    if (!supportsNativeContactPicker) {
      setContactsError(
        'Native device contact picker is supported on mobile browsers (Android Chrome). Use the Mobile Number or Email lookup below!'
      );
      return;
    }

    try {
      const selected = await navigator.contacts.select(['name', 'email', 'tel'], { multiple: true });
      if (!selected || selected.length === 0) {
        setContactsStatusMsg('No contacts selected.');
        return;
      }

      setSyncingContacts(true);
      const response = await fetch(`${API_URL}/api/contacts/sync`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ contacts: selected }),
      });

      const data = await response.json();
      if (response.ok) {
        setMatchedContacts(data.matchedUsers || []);
        setContactsStatusMsg(
          data.matchedUsers?.length
            ? `Found ${data.matchedUsers.length} Confab user(s) from ${selected.length} selected contact(s).`
            : `Checked ${selected.length} contact(s) — none are registered on Confab yet.`
        );
      } else {
        setContactsError(data.message || 'Failed to sync contacts');
      }
    } catch (error) {
      console.error('Device contacts error:', error);
      if (error.name !== 'AbortError') {
        setContactsError(error.message || 'Could not access device contacts');
      }
    } finally {
      setSyncingContacts(false);
    }
  };

  const handleLookupByPhoneOrEmail = async () => {
    setContactsError('');
    setContactsStatusMsg('');
    const q = contactLookupQuery.trim();
    if (!q) {
      setContactsError('Enter a mobile number or email address');
      return;
    }

    try {
      setSyncingContacts(true);
      const response = await fetch(`${API_URL}/api/contacts/sync`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ query: q }),
      });

      const data = await response.json();
      if (response.ok) {
        setMatchedContacts(data.matchedUsers || []);
        setContactsStatusMsg(
          data.matchedUsers?.length
            ? `Found ${data.matchedUsers.length} user(s) matching "${q}".`
            : `No registered Confab user found for "${q}".`
        );
      } else {
        setContactsError(data.message || 'Lookup failed');
      }
    } catch (error) {
      console.error('Contact lookup error:', error);
      setContactsError('Failed to search contacts');
    } finally {
      setSyncingContacts(false);
    }
  };

  const handleAddAndChat = async (matchedUser) => {
    try {
      if (!matchedUser.isContact) {
        await fetch(`${API_URL}/api/contacts/direct`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({ userId: matchedUser.id }),
        });
      }
      setShowDeviceContacts(false);
      onNavigateToChat && onNavigateToChat(matchedUser.id);
    } catch (error) {
      console.error('Add & chat error:', error);
      setContactsError('Failed to open chat');
    }
  };

  // ==================== DELETE CHAT / CALL HISTORY ====================

  const handleDeleteChat = async (e, targetUserId, targetUsername) => {
    e.stopPropagation();
    if (!window.confirm(`Delete all messages in your chat with @${targetUsername}?`)) return;
    try {
      const response = await fetch(`${API_URL}/api/chats/${targetUserId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (response.ok) {
        loadChats();
      }
    } catch (error) {
      console.error('Delete chat error:', error);
    }
  };

  const handleClearCallHistory = async () => {
    if (!window.confirm('Clear your entire call history?')) return;
    try {
      const response = await fetch(`${API_URL}/api/calls`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (response.ok) {
        setCalls([]);
      }
    } catch (error) {
      console.error('Clear call history error:', error);
    }
  };

  const handleMarkNotificationRead = async (notificationId) => {
    try {
      const response = await fetch(`${API_URL}/api/notifications/${notificationId}/read`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (response.ok) {
        setNotifications((prev) =>
          prev.map((n) => (n.id === notificationId ? { ...n, isRead: true } : n))
        );
        setUnreadCount((prev) => Math.max(0, prev - 1));
      }
    } catch (error) {
      console.error('Mark notification read error:', error);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      const response = await fetch(`${API_URL}/api/notifications/read-all`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (response.ok) {
        setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
        setUnreadCount(0);
      }
    } catch (error) {
      console.error('Mark all read error:', error);
    }
  };

  const formatTime = (dateString) => {
    if (!dateString) return '';
    const date = new Date(dateString);
    if (date.getTime() === 0) return '';
    const now = new Date();
    const diffMs = now - date;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    if (diffDays === 1) return 'Yesterday';
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString();
  };

  const formatCallDuration = (seconds) => {
    if (!seconds || seconds <= 0) return '';
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return m > 0 ? `${m}m ${s}s` : `${s}s`;
  };

  const filteredChats = chats.filter(
    (chat) =>
      chat.username.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (chat.displayName || '').toLowerCase().includes(searchQuery.toLowerCase())
  );

  const filteredCalls = calls.filter(
    (call) =>
      (call.partnerUsername || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (call.partnerDisplayName || '').toLowerCase().includes(searchQuery.toLowerCase())
  );

  const isOnline = (userId) => onlineUsers.includes(userId);

  if (showLogin) {
    return (
      <div style={{
        width: '100%',
        maxWidth: '420px',
        margin: '0 auto',
        padding: '36px 32px',
        background: '#ffffff',
        borderRadius: '20px',
        boxShadow: '0 20px 50px rgba(28, 25, 23, 0.14)',
        border: '1px solid #E7E5E4',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '24px', justifyContent: 'center' }}>
          <BrandLogo size={42} />
          <div>
            <h1 style={{ margin: 0, fontSize: '26px', color: '#7C2D12', fontWeight: 700 }}>Confab</h1>
            <div style={{ fontSize: '12px', color: '#78716C' }}>Fast, private messaging & calls</div>
          </div>
        </div>

        <h2 style={{ margin: '0 0 16px 0', fontSize: '18px', color: '#1C1917', textAlign: 'center' }}>
          {isRegisterMode ? 'Create Account' : 'Sign In'}
        </h2>

        {loginError && (
          <div style={{
            padding: '10px 12px',
            marginBottom: '16px',
            background: '#FEF2F2',
            color: '#B91C1C',
            borderRadius: '8px',
            border: '1px solid #FECACA',
            fontSize: '13px',
          }}>
            ⚠️ {loginError}
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <input
            type="text"
            placeholder="Username"
            value={loginUsername}
            onChange={(e) => setLoginUsername(e.target.value)}
            style={{ padding: '12px 14px', borderRadius: '10px', border: '1px solid #D6D3D1', fontSize: '14px', outline: 'none' }}
          />
          {isRegisterMode && (
            <>
              <input
                type="email"
                placeholder="Email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                style={{ padding: '12px 14px', borderRadius: '10px', border: '1px solid #D6D3D1', fontSize: '14px', outline: 'none' }}
              />
              <input
                type="tel"
                placeholder="Mobile Number (optional, e.g. +919876543210)"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                style={{ padding: '12px 14px', borderRadius: '10px', border: '1px solid #D6D3D1', fontSize: '14px', outline: 'none' }}
              />
              <input
                type="text"
                placeholder="Display Name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                style={{ padding: '12px 14px', borderRadius: '10px', border: '1px solid #D6D3D1', fontSize: '14px', outline: 'none' }}
              />
            </>
          )}
          <input
            type="password"
            placeholder="Password"
            value={loginPassword}
            onChange={(e) => setLoginPassword(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                isRegisterMode ? handleRegister() : handleLogin();
              }
            }}
            style={{ padding: '12px 14px', borderRadius: '10px', border: '1px solid #D6D3D1', fontSize: '14px', outline: 'none' }}
          />
          <button
            onClick={isRegisterMode ? handleRegister : handleLogin}
            style={{
              padding: '12px',
              cursor: 'pointer',
              background: 'linear-gradient(135deg, #C2410C 0%, #EA580C 100%)',
              color: 'white',
              border: 'none',
              borderRadius: '10px',
              fontWeight: 600,
              fontSize: '15px',
              boxShadow: '0 4px 12px rgba(194, 65, 12, 0.3)',
            }}
          >
            {isRegisterMode ? 'Register' : 'Sign In'}
          </button>

          <button
            onClick={() => {
              setIsRegisterMode(!isRegisterMode);
              setLoginError('');
            }}
            style={{
              padding: '6px',
              cursor: 'pointer',
              background: 'transparent',
              color: '#C2410C',
              border: 'none',
              fontSize: '13px',
              fontWeight: 500,
            }}
          >
            {isRegisterMode ? 'Already have an account? Sign in' : "Don't have an account? Register"}
          </button>
        </div>

        {!isRegisterMode && (
          <div style={{ marginTop: '20px', paddingTop: '16px', borderTop: '1px solid #E7E5E4' }}>
            <p style={{ margin: '0 0 10px 0', fontSize: '12px', color: '#78716C', fontWeight: 600, textTransform: 'uppercase' }}>
              Quick Login (Demo Accounts)
            </p>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              {['user1', 'user2', 'charan', 'maya'].map((demoUser) => (
                <button
                  key={demoUser}
                  onClick={() => {
                    setLoginUsername(demoUser);
                    setLoginPassword('password123');
                    setLoginError('');
                  }}
                  style={{
                    padding: '6px 12px',
                    background: '#FFEDD5',
                    color: '#9A3412',
                    border: '1px solid #FED7AA',
                    borderRadius: '8px',
                    cursor: 'pointer',
                    fontSize: '13px',
                    fontWeight: 500,
                  }}
                >
                  {demoUser}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div style={{
      width: '100%',
      maxWidth: '920px',
      height: '92vh',
      margin: '0 auto',
      background: '#ffffff',
      borderRadius: '16px',
      boxShadow: '0 20px 50px rgba(28, 25, 23, 0.16)',
      overflow: 'hidden',
      display: 'flex',
      flexDirection: 'column',
      border: '1px solid rgba(231, 229, 228, 0.9)',
    }}>
      {/* ==================== DEVICE CONTACTS MODAL ==================== */}
      {showDeviceContacts && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          background: 'rgba(28, 25, 23, 0.6)', zIndex: 9999,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          padding: '16px',
          backdropFilter: 'blur(3px)',
        }}>
          <div style={{
            width: '100%', maxWidth: '480px', background: '#fff',
            borderRadius: '16px', overflow: 'hidden',
            boxShadow: '0 24px 60px rgba(0,0,0,0.28)',
          }}>
            <div style={{
              padding: '16px 20px',
              background: 'linear-gradient(135deg, #9A3412 0%, #C2410C 100%)',
              color: 'white',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}>
              <div>
                <div style={{ fontWeight: 700, fontSize: '17px' }}>📱 Device Contacts</div>
                <div style={{ fontSize: '12px', color: 'rgba(255,255,255,0.8)' }}>
                  Find friends in real time by mobile number or email
                </div>
              </div>
              <button
                onClick={() => setShowDeviceContacts(false)}
                style={{
                  background: 'rgba(255,255,255,0.2)', border: 'none', color: 'white',
                  width: '32px', height: '32px', borderRadius: '50%', fontSize: '18px', cursor: 'pointer',
                }}
              >
                ×
              </button>
            </div>

            <div style={{ padding: '20px' }}>
              {/* Native Mobile Contact Picker */}
              <button
                onClick={handleAccessDeviceContacts}
                disabled={syncingContacts}
                style={{
                  width: '100%',
                  padding: '12px 16px',
                  background: 'linear-gradient(135deg, #C2410C 0%, #EA580C 100%)',
                  color: 'white',
                  border: 'none',
                  borderRadius: '10px',
                  fontWeight: 600,
                  fontSize: '14px',
                  cursor: syncingContacts ? 'not-allowed' : 'pointer',
                  marginBottom: '14px',
                  boxShadow: '0 4px 12px rgba(194, 65, 12, 0.25)',
                }}
              >
                {syncingContacts ? 'Syncing Contacts...' : '📲 Access Mobile Device Contacts'}
              </button>

              <div style={{ fontSize: '12px', color: '#78716C', textAlign: 'center', marginBottom: '12px' }}>
                — or search directly by Mobile Number or Email —
              </div>

              {/* Manual Mobile Number or Email Lookup */}
              <div style={{ display: 'flex', gap: '8px', marginBottom: '14px' }}>
                <input
                  type="text"
                  placeholder="Enter mobile number or email..."
                  value={contactLookupQuery}
                  onChange={(e) => setContactLookupQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleLookupByPhoneOrEmail();
                  }}
                  style={{
                    flex: 1,
                    padding: '10px 14px',
                    borderRadius: '10px',
                    border: '1px solid #D6D3D1',
                    fontSize: '14px',
                    outline: 'none',
                  }}
                />
                <button
                  onClick={handleLookupByPhoneOrEmail}
                  disabled={syncingContacts}
                  style={{
                    padding: '10px 16px',
                    background: '#FFEDD5',
                    color: '#9A3412',
                    border: '1px solid #FED7AA',
                    borderRadius: '10px',
                    fontWeight: 600,
                    fontSize: '14px',
                    cursor: 'pointer',
                  }}
                >
                  Find
                </button>
              </div>

              {contactsError && (
                <div style={{ padding: '10px 12px', marginBottom: '12px', background: '#FEF2F2', color: '#B91C1C', borderRadius: '8px', fontSize: '13px' }}>
                  {contactsError}
                </div>
              )}

              {contactsStatusMsg && (
                <div style={{ padding: '10px 12px', marginBottom: '12px', background: '#FFF7ED', color: '#9A3412', borderRadius: '8px', fontSize: '13px', border: '1px solid #FED7AA' }}>
                  {contactsStatusMsg}
                </div>
              )}

              {/* Matched Results */}
              <div style={{ maxHeight: '240px', overflowY: 'auto' }}>
                {matchedContacts.map((user) => (
                  <div
                    key={user.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '10px 12px',
                      borderBottom: '1px solid #F5F5F4',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <div style={{
                        width: '40px', height: '40px', borderRadius: '50%',
                        background: 'linear-gradient(135deg, #EA580C 0%, #F59E0B 100%)',
                        color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center',
                        fontWeight: 700, fontSize: '16px',
                      }}>
                        {(user.displayName || user.username).charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <div style={{ fontWeight: 600, fontSize: '14px', color: '#1C1917' }}>
                          {user.displayName || user.username}{' '}
                          <span style={{ fontWeight: 400, color: '#78716C', fontSize: '12px' }}>@{user.username}</span>
                        </div>
                        <div style={{ fontSize: '12px', color: '#C2410C' }}>
                          Matched via {user.matchedBy}: {user.matchedValue}
                        </div>
                      </div>
                    </div>

                    <button
                      onClick={() => handleAddAndChat(user)}
                      style={{
                        padding: '7px 14px',
                        background: '#C2410C',
                        color: 'white',
                        border: 'none',
                        borderRadius: '8px',
                        fontSize: '13px',
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      {user.isContact ? 'Chat' : 'Add & Chat'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Top Burnt Orange Header */}
      <div style={{
        padding: '14px 20px',
        background: 'linear-gradient(135deg, #9A3412 0%, #C2410C 100%)',
        color: 'white',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '10px',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <BrandLogo size={36} />
          <div>
            <div style={{ fontSize: '20px', fontWeight: 700, letterSpacing: '-0.02em', lineHeight: 1.1 }}>
              Confab
            </div>
            <div style={{ fontSize: '12px', color: 'rgba(255,255,255,0.8)' }}>
              Signed in as @{authUsername}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
          {/* Device Contacts Button */}
          <button
            onClick={() => {
              setShowDeviceContacts(true);
              setContactsError('');
              setContactsStatusMsg('');
            }}
            title="Access device contacts by mobile number or email"
            style={{
              padding: '8px 12px',
              cursor: 'pointer',
              background: 'rgba(255,255,255,0.18)',
              color: 'white',
              border: 'none',
              borderRadius: '8px',
              fontSize: '13px',
              fontWeight: 600,
            }}
          >
            📱 Contacts
          </button>

          {/* Notifications Bell */}
          <div style={{ position: 'relative' }}>
            <button
              onClick={() => setShowNotifications(!showNotifications)}
              title="Notifications"
              style={{
                width: '38px',
                height: '38px',
                borderRadius: '50%',
                border: 'none',
                background: 'rgba(255,255,255,0.16)',
                color: 'white',
                cursor: 'pointer',
                fontSize: '17px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              🔔
            </button>
            {unreadCount > 0 && (
              <span style={{
                position: 'absolute',
                top: '-3px',
                right: '-3px',
                background: '#FBBF24',
                color: '#1C1917',
                borderRadius: '50%',
                minWidth: '18px',
                height: '18px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '11px',
                fontWeight: 700,
                padding: '0 4px',
              }}>
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
            {showNotifications && (
              <div style={{
                position: 'absolute',
                top: '115%',
                right: 0,
                width: '310px',
                maxHeight: '380px',
                overflowY: 'auto',
                background: 'white',
                color: '#1C1917',
                border: '1px solid #E7E5E4',
                borderRadius: '12px',
                boxShadow: '0 12px 30px rgba(28, 25, 23, 0.2)',
                zIndex: 1000,
              }}>
                <div style={{ padding: '12px 14px', borderBottom: '1px solid #F5F5F4', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong style={{ fontSize: '14px' }}>Notifications</strong>
                  {unreadCount > 0 && (
                    <button
                      onClick={handleMarkAllRead}
                      style={{ fontSize: '12px', padding: '4px 10px', cursor: 'pointer', background: '#C2410C', color: 'white', border: 'none', borderRadius: '6px' }}
                    >
                      Mark all read
                    </button>
                  )}
                </div>
                {notifications.length === 0 ? (
                  <div style={{ padding: '24px', textAlign: 'center', color: '#78716C', fontSize: '13px' }}>
                    No notifications
                  </div>
                ) : (
                  notifications.map((n) => (
                    <div
                      key={n.id}
                      onClick={() => !n.isRead && handleMarkNotificationRead(n.id)}
                      style={{
                        padding: '12px 14px',
                        borderBottom: '1px solid #F5F5F4',
                        cursor: n.isRead ? 'default' : 'pointer',
                        background: n.isRead ? '#FAF8F5' : '#FFF7ED',
                      }}
                    >
                      <div style={{ fontWeight: n.isRead ? 500 : 700, fontSize: '13px', marginBottom: '2px' }}>{n.title}</div>
                      <div style={{ fontSize: '12px', color: '#57534E', marginBottom: '4px' }}>{n.message}</div>
                      <div style={{ fontSize: '11px', color: '#A8A29E' }}>{new Date(n.createdAt).toLocaleString()}</div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>

          <button
            onClick={() => setActiveTab(activeTab === 'settings' ? 'chats' : 'settings')}
            title="Settings"
            style={{
              padding: '8px 14px',
              cursor: 'pointer',
              background: activeTab === 'settings' ? '#FBBF24' : 'rgba(255,255,255,0.16)',
              color: activeTab === 'settings' ? '#1C1917' : 'white',
              border: 'none',
              borderRadius: '8px',
              fontSize: '13px',
              fontWeight: 600,
            }}
          >
            ⚙️ Settings
          </button>

          <button
            onClick={handleLogout}
            style={{
              padding: '8px 14px',
              cursor: 'pointer',
              background: 'rgba(127, 29, 29, 0.85)',
              color: 'white',
              border: 'none',
              borderRadius: '8px',
              fontSize: '13px',
              fontWeight: 600,
            }}
          >
            Logout
          </button>
        </div>
      </div>

      {/* WhatsApp-style Tabs (Chats | Calls) */}
      <div style={{
        display: 'flex',
        background: '#9A3412',
        borderBottom: '1px solid rgba(255,255,255,0.12)',
      }}>
        <button
          onClick={() => setActiveTab('chats')}
          style={{
            flex: 1,
            padding: '12px',
            background: 'transparent',
            border: 'none',
            borderBottom: activeTab === 'chats' ? '3px solid #FBBF24' : '3px solid transparent',
            color: activeTab === 'chats' ? '#FFFFFF' : 'rgba(255,255,255,0.68)',
            fontWeight: 600,
            fontSize: '14px',
            cursor: 'pointer',
            letterSpacing: '0.02em',
          }}
        >
          💬 CHATS
        </button>
        <button
          onClick={() => {
            setActiveTab('calls');
            loadCalls();
          }}
          style={{
            flex: 1,
            padding: '12px',
            background: 'transparent',
            border: 'none',
            borderBottom: activeTab === 'calls' ? '3px solid #FBBF24' : '3px solid transparent',
            color: activeTab === 'calls' ? '#FFFFFF' : 'rgba(255,255,255,0.68)',
            fontWeight: 600,
            fontSize: '14px',
            cursor: 'pointer',
            letterSpacing: '0.02em',
          }}
        >
          📞 CALLS
        </button>
      </div>

      {/* Main Body */}
      {activeTab === 'settings' ? (
        <div style={{ flex: 1, overflowY: 'auto', background: '#FAF8F5' }}>
          <Settings
            token={authToken}
            currentUserId={authUserId}
            onChatsCleared={() => {
              loadChats();
              loadCalls();
            }}
          />
        </div>
      ) : (
        <>
          {/* Search Bar */}
          <div style={{ padding: '12px 16px', background: '#FAF8F5', borderBottom: '1px solid #E7E5E4', display: 'flex', gap: '10px', alignItems: 'center' }}>
            <input
              type="text"
              placeholder={activeTab === 'chats' ? 'Search or start a new chat...' : 'Search call history...'}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{
                flex: 1,
                padding: '10px 16px',
                borderRadius: '20px',
                border: '1px solid #E7E5E4',
                fontSize: '14px',
                background: '#FFFFFF',
                outline: 'none',
              }}
            />
            {activeTab === 'calls' && calls.length > 0 && (
              <button
                onClick={handleClearCallHistory}
                style={{
                  padding: '8px 14px',
                  borderRadius: '18px',
                  border: '1px solid #FECACA',
                  background: '#FEF2F2',
                  color: '#DC2626',
                  fontSize: '13px',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Clear Calls
              </button>
            )}
          </div>

          {/* List Area */}
          <div style={{ flex: 1, overflowY: 'auto', background: '#FFFFFF' }}>
            {activeTab === 'chats' ? (
              loading ? (
                <div style={{ padding: '40px', textAlign: 'center', color: '#78716C' }}>
                  Loading chats...
                </div>
              ) : filteredChats.length === 0 ? (
                <div style={{ padding: '60px 20px', textAlign: 'center', color: '#78716C' }}>
                  <p style={{ fontSize: '16px', margin: 0 }}>
                    {searchQuery ? 'No matching chats found' : 'No chats yet'}
                  </p>
                </div>
              ) : (
                filteredChats.map((chat) => {
                  const sentByMe = chat.lastMessageSenderId === authUserId;
                  return (
                    <div
                      key={chat.userId}
                      onClick={() => onNavigateToChat && onNavigateToChat(chat.userId)}
                      style={{
                        padding: '13px 20px',
                        borderBottom: '1px solid #F5F5F4',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '14px',
                        transition: 'background 0.15s',
                      }}
                      onMouseEnter={(e) => (e.currentTarget.style.background = '#FFF7ED')}
                      onMouseLeave={(e) => (e.currentTarget.style.background = '#FFFFFF')}
                    >
                      {/* Avatar with Online Dot */}
                      <div style={{ position: 'relative', flexShrink: 0 }}>
                        <div style={{
                          width: '50px',
                          height: '50px',
                          borderRadius: '50%',
                          background: chat.profileImage
                            ? `url(${chat.profileImage}) center/cover`
                            : 'linear-gradient(135deg, #C2410C 0%, #F59E0B 100%)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          color: 'white',
                          fontSize: '20px',
                          fontWeight: 700,
                        }}>
                          {chat.profileImage ? '' : (chat.displayName || chat.username).charAt(0).toUpperCase()}
                        </div>
                        {isOnline(chat.userId) && (
                          <div style={{
                            position: 'absolute',
                            bottom: '1px',
                            right: '1px',
                            width: '13px',
                            height: '13px',
                            background: '#10B981',
                            borderRadius: '50%',
                            border: '2px solid white',
                          }} />
                        )}
                      </div>

                      {/* Chat Details */}
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '3px' }}>
                          <span style={{ fontWeight: 600, fontSize: '15px', color: '#1C1917' }}>
                            {chat.displayName || chat.username}{' '}
                            <span style={{ fontWeight: 400, fontSize: '13px', color: '#78716C' }}>@{chat.username}</span>
                          </span>
                          <span style={{ fontSize: '12px', color: chat.unreadCount > 0 ? '#C2410C' : '#A8A29E', fontWeight: chat.unreadCount > 0 ? 600 : 400 }}>
                            {formatTime(chat.lastMessageAt)}
                          </span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          {sentByMe && chat.hasMessages && (
                            <span style={{
                              fontSize: '13px',
                              fontWeight: 700,
                              color: chat.lastMessageStatus === 'read' ? '#0EA5E9' : '#A8A29E',
                            }}>
                              {chat.lastMessageStatus === 'sent' ? '✓' : '✓✓'}
                            </span>
                          )}
                          <span style={{
                            fontSize: '13px',
                            color: '#78716C',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}>
                            {chat.lastMessage}
                          </span>
                        </div>
                      </div>

                      {/* Unread Badge + Delete Chat */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        {chat.unreadCount > 0 && (
                          <div style={{
                            background: '#C2410C',
                            color: 'white',
                            borderRadius: '12px',
                            minWidth: '22px',
                            height: '22px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: '12px',
                            fontWeight: 700,
                            padding: '0 7px',
                          }}>
                            {chat.unreadCount > 99 ? '99+' : chat.unreadCount}
                          </div>
                        )}
                        {chat.hasMessages && (
                          <button
                            onClick={(e) => handleDeleteChat(e, chat.userId, chat.username)}
                            title="Delete chat"
                            style={{
                              padding: '6px 8px',
                              border: 'none',
                              background: 'transparent',
                              color: '#A8A29E',
                              cursor: 'pointer',
                              fontSize: '15px',
                              borderRadius: '6px',
                            }}
                            onMouseEnter={(e) => {
                              e.currentTarget.style.color = '#DC2626';
                              e.currentTarget.style.background = '#FEE2E2';
                            }}
                            onMouseLeave={(e) => {
                              e.currentTarget.style.color = '#A8A29E';
                              e.currentTarget.style.background = 'transparent';
                            }}
                          >
                            🗑️
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )
            ) : (
              /* CALL HISTORY TAB */
              callsLoading ? (
                <div style={{ padding: '40px', textAlign: 'center', color: '#78716C' }}>
                  Loading call history...
                </div>
              ) : filteredCalls.length === 0 ? (
                <div style={{ padding: '60px 20px', textAlign: 'center', color: '#78716C' }}>
                  <div style={{ fontSize: '40px', marginBottom: '12px' }}>📞</div>
                  <p style={{ fontSize: '16px', margin: '0 0 6px 0', fontWeight: 600, color: '#44403C' }}>
                    No recent calls
                  </p>
                  <p style={{ fontSize: '13px', margin: 0 }}>
                    Your voice and video calls will appear here.
                  </p>
                </div>
              ) : (
                filteredCalls.map((call) => {
                  const isMissedOrRejected = call.status === 'missed' || call.status === 'rejected';
                  const arrow = call.direction === 'outgoing' ? '↗' : '↙';
                  const statusColor = isMissedOrRejected ? '#EF4444' : '#10B981';
                  const statusLabel =
                    call.status === 'missed'
                      ? (call.direction === 'outgoing' ? 'No answer' : 'Missed')
                      : call.status === 'rejected'
                        ? 'Declined'
                        : call.direction === 'outgoing'
                          ? 'Outgoing'
                          : 'Incoming';

                  return (
                    <div
                      key={call.id}
                      onClick={() => onNavigateToChat && onNavigateToChat(call.partnerId)}
                      style={{
                        padding: '13px 20px',
                        borderBottom: '1px solid #F5F5F4',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '14px',
                        transition: 'background 0.15s',
                      }}
                      onMouseEnter={(e) => (e.currentTarget.style.background = '#FFF7ED')}
                      onMouseLeave={(e) => (e.currentTarget.style.background = '#FFFFFF')}
                    >
                      {/* Avatar */}
                      <div style={{
                        width: '48px',
                        height: '48px',
                        borderRadius: '50%',
                        background: call.partnerProfileImage
                          ? `url(${call.partnerProfileImage}) center/cover`
                          : 'linear-gradient(135deg, #C2410C 0%, #F59E0B 100%)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: 'white',
                        fontSize: '19px',
                        fontWeight: 700,
                        flexShrink: 0,
                      }}>
                        {call.partnerProfileImage ? '' : (call.partnerDisplayName || call.partnerUsername).charAt(0).toUpperCase()}
                      </div>

                      {/* Call Info */}
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{
                          fontWeight: 600,
                          fontSize: '15px',
                          color: isMissedOrRejected ? '#DC2626' : '#1C1917',
                          marginBottom: '3px',
                        }}>
                          {call.partnerDisplayName || call.partnerUsername}{' '}
                          <span style={{ fontWeight: 400, fontSize: '13px', color: '#78716C' }}>@{call.partnerUsername}</span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', color: '#78716C' }}>
                          <span style={{ color: statusColor, fontWeight: 700, fontSize: '14px' }}>{arrow}</span>
                          <span>{statusLabel}</span>
                          <span>•</span>
                          <span>{formatTime(call.createdAt || call.startedAt)}</span>
                          {call.duration > 0 && (
                            <>
                              <span>•</span>
                              <span style={{ color: '#44403C', fontWeight: 500 }}>{formatCallDuration(call.duration)}</span>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Call Type Icon */}
                      <div style={{
                        padding: '8px 12px',
                        borderRadius: '20px',
                        background: '#FFEDD5',
                        color: '#C2410C',
                        fontSize: '16px',
                      }} title={call.callType === 'video' ? 'Video call' : 'Voice call'}>
                        {call.callType === 'video' ? '📹' : '📞'}
                      </div>
                    </div>
                  );
                })
              )
            )}
          </div>
        </>
      )}
    </div>
  );
}
