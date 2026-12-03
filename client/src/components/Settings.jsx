import { useState, useEffect } from 'react';

const API_URL = import.meta.env.VITE_SERVER_URL || 'http://localhost:5000';

export default function Settings({ token, currentUserId, onChatsCleared }) {
  const [settings, setSettings] = useState({
    online_status_visibility: 'contacts',
    last_seen_visibility: 'contacts',
    profile_visibility: 'everyone',
    contact_request_visibility: 'everyone',
    typing_visibility: 'contacts',
    read_receipts_enabled: true,
  });
  const [phoneNumber, setPhoneNumber] = useState('');
  const [userEmail, setUserEmail] = useState('');
  const [savingPhone, setSavingPhone] = useState(false);
  const [chats, setChats] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState('');

  useEffect(() => {
    if (token) {
      loadSettings();
      loadChats();
      loadMyProfile();
    }
  }, [token]);

  const loadMyProfile = async () => {
    try {
      const response = await fetch(`${API_URL}/api/users/me`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json();
      if (response.ok && data.user) {
        setPhoneNumber(data.user.phoneNumber || '');
        setUserEmail(data.user.email || '');
      }
    } catch (error) {
      console.error('Load profile error:', error);
    }
  };

  const savePhoneNumber = async () => {
    try {
      setSavingPhone(true);
      const response = await fetch(`${API_URL}/api/users/me/phone`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ phoneNumber }),
      });
      const data = await response.json();
      if (response.ok) {
        setPhoneNumber(data.phoneNumber || '');
        showMessage('Mobile number updated! Friends can now find you via device contacts.', 'success');
      } else {
        showMessage(data.message || 'Failed to update mobile number', 'error');
      }
    } catch (error) {
      console.error('Save phone error:', error);
      showMessage('Failed to update mobile number', 'error');
    } finally {
      setSavingPhone(false);
    }
  };

  const loadSettings = async () => {
    try {
      setLoading(true);
      const response = await fetch(`${API_URL}/api/privacy`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json();
      if (response.ok) {
        setSettings({
          ...data,
          read_receipts_enabled: Boolean(data.read_receipts_enabled),
        });
      } else {
        showMessage(data.message || 'Failed to load settings', 'error');
      }
    } catch (error) {
      console.error('Load settings error:', error);
      showMessage('Failed to load settings', 'error');
    } finally {
      setLoading(false);
    }
  };

  const loadChats = async () => {
    try {
      const response = await fetch(`${API_URL}/api/chats`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json();
      if (response.ok) {
        setChats((data.chats || []).filter((c) => c.hasMessages));
      }
    } catch (error) {
      console.error('Load chats in settings error:', error);
    }
  };

  const saveSettings = async () => {
    try {
      setSaving(true);
      const response = await fetch(`${API_URL}/api/privacy`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(settings),
      });
      const data = await response.json();
      if (response.ok) {
        setSettings({
          ...data,
          read_receipts_enabled: Boolean(data.read_receipts_enabled),
        });
        showMessage('Privacy settings saved successfully', 'success');
      } else {
        showMessage(data.message || 'Failed to save settings', 'error');
      }
    } catch (error) {
      console.error('Save settings error:', error);
      showMessage('Failed to save settings', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSingleChat = async (userId, username) => {
    if (!window.confirm(`Delete all messages in your chat with @${username}?`)) return;
    try {
      setDeleting(true);
      const response = await fetch(`${API_URL}/api/chats/${userId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (response.ok) {
        setChats((prev) => prev.filter((c) => c.userId !== userId));
        showMessage(`Chat with @${username} deleted`, 'success');
        onChatsCleared?.();
      } else {
        const data = await response.json();
        showMessage(data.message || 'Failed to delete chat', 'error');
      }
    } catch (error) {
      console.error('Delete chat error:', error);
      showMessage('Failed to delete chat', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleDeleteAllChats = async () => {
    if (!window.confirm('Are you sure you want to delete ALL your chats? This cannot be undone for your account.')) {
      return;
    }
    try {
      setDeleting(true);
      const response = await fetch(`${API_URL}/api/chats`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (response.ok) {
        setChats([]);
        showMessage('All chats deleted successfully', 'success');
        onChatsCleared?.();
      } else {
        const data = await response.json();
        showMessage(data.message || 'Failed to delete all chats', 'error');
      }
    } catch (error) {
      console.error('Delete all chats error:', error);
      showMessage('Failed to delete all chats', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleClearCallHistory = async () => {
    if (!window.confirm('Clear your entire call history?')) return;
    try {
      setDeleting(true);
      const response = await fetch(`${API_URL}/api/calls`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (response.ok) {
        showMessage('Call history cleared', 'success');
        onChatsCleared?.();
      } else {
        const data = await response.json();
        showMessage(data.message || 'Failed to clear call history', 'error');
      }
    } catch (error) {
      console.error('Clear call history error:', error);
      showMessage('Failed to clear call history', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const showMessage = (msg, type) => {
    setMessage(msg);
    setMessageType(type);
    setTimeout(() => {
      setMessage('');
      setMessageType('');
    }, 3000);
  };

  const cardStyle = {
    marginBottom: '16px',
    padding: '16px 20px',
    background: '#fff',
    border: '1px solid #E7E5E4',
    borderRadius: '12px',
    boxShadow: '0 1px 3px rgba(28, 25, 23, 0.04)',
  };

  const selectStyle = {
    padding: '10px 12px',
    borderRadius: '8px',
    border: '1px solid #D6D3D1',
    width: '100%',
    fontSize: '14px',
    background: '#FAF8F5',
    color: '#1C1917',
  };

  if (loading) {
    return (
      <div style={{ padding: '40px', textAlign: 'center', color: '#78716C' }}>
        Loading settings...
      </div>
    );
  }

  return (
    <div style={{ padding: '20px', maxWidth: '680px', margin: '0 auto', overflowY: 'auto' }}>
      {message && (
        <div style={{
          padding: '12px 16px',
          marginBottom: '16px',
          background: messageType === 'success' ? '#ECFDF5' : '#FEF2F2',
          color: messageType === 'success' ? '#065F46' : '#991B1B',
          borderRadius: '10px',
          border: `1px solid ${messageType === 'success' ? '#A7F3D0' : '#FECACA'}`,
          fontSize: '14px',
          fontWeight: 500,
        }}>
          {message}
        </div>
      )}

      {/* Account & Mobile Discovery Section */}
      <h3 style={{ margin: '0 0 12px 0', color: '#9A3412', fontSize: '15px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
        Account & Contact Discovery
      </h3>

      <div style={cardStyle}>
        <h4 style={{ margin: '0 0 4px 0', color: '#1C1917' }}>Mobile Number & Email</h4>
        <p style={{ fontSize: '13px', color: '#78716C', margin: '0 0 12px 0' }}>
          Email: <strong>{userEmail || '—'}</strong>. Add your mobile number so contacts on mobile can find you in real time.
        </p>
        <div style={{ display: 'flex', gap: '10px' }}>
          <input
            type="tel"
            placeholder="e.g. +919876543210"
            value={phoneNumber}
            onChange={(e) => setPhoneNumber(e.target.value)}
            style={{
              flex: 1,
              padding: '10px 12px',
              borderRadius: '8px',
              border: '1px solid #D6D3D1',
              fontSize: '14px',
              background: '#FAF8F5',
            }}
          />
          <button
            onClick={savePhoneNumber}
            disabled={savingPhone}
            style={{
              padding: '10px 18px',
              cursor: savingPhone ? 'not-allowed' : 'pointer',
              background: 'linear-gradient(135deg, #C2410C 0%, #EA580C 100%)',
              color: 'white',
              border: 'none',
              borderRadius: '8px',
              fontWeight: 600,
              fontSize: '14px',
            }}
          >
            {savingPhone ? 'Saving...' : 'Save Number'}
          </button>
        </div>
      </div>

      {/* Privacy Section */}
      <h3 style={{ margin: '22px 0 12px 0', color: '#9A3412', fontSize: '15px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
        Privacy Settings
      </h3>

      <div style={cardStyle}>
        <h4 style={{ margin: '0 0 4px 0', color: '#1C1917' }}>Online Status</h4>
        <p style={{ fontSize: '13px', color: '#78716C', margin: '0 0 10px 0' }}>Who can see when you're online?</p>
        <select
          value={settings.online_status_visibility}
          onChange={(e) => setSettings({ ...settings, online_status_visibility: e.target.value })}
          style={selectStyle}
        >
          <option value="everyone">Everyone</option>
          <option value="contacts">Contacts Only</option>
          <option value="nobody">Nobody</option>
        </select>
      </div>

      <div style={cardStyle}>
        <h4 style={{ margin: '0 0 4px 0', color: '#1C1917' }}>Last Seen</h4>
        <p style={{ fontSize: '13px', color: '#78716C', margin: '0 0 10px 0' }}>Who can see when you were last online?</p>
        <select
          value={settings.last_seen_visibility}
          onChange={(e) => setSettings({ ...settings, last_seen_visibility: e.target.value })}
          style={selectStyle}
        >
          <option value="everyone">Everyone</option>
          <option value="contacts">Contacts Only</option>
          <option value="nobody">Nobody</option>
        </select>
      </div>

      <div style={cardStyle}>
        <h4 style={{ margin: '0 0 4px 0', color: '#1C1917' }}>Profile</h4>
        <p style={{ fontSize: '13px', color: '#78716C', margin: '0 0 10px 0' }}>Who can see your profile information?</p>
        <select
          value={settings.profile_visibility}
          onChange={(e) => setSettings({ ...settings, profile_visibility: e.target.value })}
          style={selectStyle}
        >
          <option value="everyone">Everyone</option>
          <option value="contacts">Contacts Only</option>
          <option value="nobody">Nobody</option>
        </select>
      </div>

      <div style={cardStyle}>
        <h4 style={{ margin: '0 0 4px 0', color: '#1C1917' }}>Contact Requests</h4>
        <p style={{ fontSize: '13px', color: '#78716C', margin: '0 0 10px 0' }}>Who can send you contact requests?</p>
        <select
          value={settings.contact_request_visibility}
          onChange={(e) => setSettings({ ...settings, contact_request_visibility: e.target.value })}
          style={selectStyle}
        >
          <option value="everyone">Everyone</option>
          <option value="contacts">Contacts Only</option>
        </select>
      </div>

      <div style={cardStyle}>
        <h4 style={{ margin: '0 0 4px 0', color: '#1C1917' }}>Typing Indicators</h4>
        <p style={{ fontSize: '13px', color: '#78716C', margin: '0 0 10px 0' }}>Who can see when you're typing?</p>
        <select
          value={settings.typing_visibility}
          onChange={(e) => setSettings({ ...settings, typing_visibility: e.target.value })}
          style={selectStyle}
        >
          <option value="everyone">Everyone</option>
          <option value="contacts">Contacts Only</option>
          <option value="nobody">Nobody</option>
        </select>
      </div>

      <div style={cardStyle}>
        <h4 style={{ margin: '0 0 4px 0', color: '#1C1917' }}>Read Receipts (Blue Ticks)</h4>
        <p style={{ fontSize: '13px', color: '#78716C', margin: '0 0 12px 0' }}>
          If turned off, you won't send or receive read receipts (✓✓).
        </p>
        <div style={{ display: 'flex', gap: '24px' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '14px', fontWeight: 500 }}>
            <input
              type="radio"
              name="read_receipts"
              checked={settings.read_receipts_enabled === true}
              onChange={() => setSettings({ ...settings, read_receipts_enabled: true })}
            />
            ON
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '14px', fontWeight: 500 }}>
            <input
              type="radio"
              name="read_receipts"
              checked={settings.read_receipts_enabled === false}
              onChange={() => setSettings({ ...settings, read_receipts_enabled: false })}
            />
            OFF
          </label>
        </div>
      </div>

      <button
        onClick={saveSettings}
        disabled={saving}
        style={{
          padding: '12px 24px',
          cursor: saving ? 'not-allowed' : 'pointer',
          background: saving ? '#A8A29E' : 'linear-gradient(135deg, #C2410C 0%, #EA580C 100%)',
          color: 'white',
          border: 'none',
          borderRadius: '10px',
          fontWeight: 600,
          fontSize: '15px',
          marginBottom: '28px',
          boxShadow: '0 2px 8px rgba(194, 65, 12, 0.25)',
        }}
      >
        {saving ? 'Saving...' : 'Save Privacy Settings'}
      </button>

      {/* Chats & History Management Section */}
      <h3 style={{ margin: '0 0 12px 0', color: '#9A3412', fontSize: '15px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
        Chats & History
      </h3>

      <div style={cardStyle}>
        <h4 style={{ margin: '0 0 6px 0', color: '#1C1917' }}>Delete Specific Chat</h4>
        <p style={{ fontSize: '13px', color: '#78716C', margin: '0 0 12px 0' }}>
          Remove message history for any conversation on your account.
        </p>

        {chats.length === 0 ? (
          <div style={{ fontSize: '13px', color: '#A8A29E', padding: '10px 0' }}>
            No active chat histories to delete.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '12px' }}>
            {chats.map((chat) => (
              <div
                key={chat.userId}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '10px 12px',
                  background: '#FAF8F5',
                  borderRadius: '8px',
                  border: '1px solid #E7E5E4',
                }}
              >
                <div>
                  <div style={{ fontWeight: 600, fontSize: '14px', color: '#1C1917' }}>
                    {chat.displayName || chat.username} <span style={{ color: '#78716C', fontWeight: 400 }}>@{chat.username}</span>
                  </div>
                  <div style={{ fontSize: '12px', color: '#78716C', maxWidth: '340px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {chat.lastMessage}
                  </div>
                </div>
                <button
                  onClick={() => handleDeleteSingleChat(chat.userId, chat.username)}
                  disabled={deleting}
                  style={{
                    padding: '6px 12px',
                    cursor: deleting ? 'not-allowed' : 'pointer',
                    background: '#FEE2E2',
                    color: '#DC2626',
                    border: '1px solid #FECACA',
                    borderRadius: '8px',
                    fontSize: '13px',
                    fontWeight: 600,
                  }}
                >
                  Delete Chat
                </button>
              </div>
            ))}
          </div>
        )}

        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', paddingTop: '12px', borderTop: '1px solid #F5F5F4' }}>
          <button
            onClick={handleDeleteAllChats}
            disabled={deleting}
            style={{
              padding: '10px 18px',
              cursor: deleting ? 'not-allowed' : 'pointer',
              background: '#DC2626',
              color: 'white',
              border: 'none',
              borderRadius: '8px',
              fontWeight: 600,
              fontSize: '14px',
            }}
          >
            🗑️ Delete All Chats
          </button>
          <button
            onClick={handleClearCallHistory}
            disabled={deleting}
            style={{
              padding: '10px 18px',
              cursor: deleting ? 'not-allowed' : 'pointer',
              background: '#F5F5F4',
              color: '#44403C',
              border: '1px solid #D6D3D1',
              borderRadius: '8px',
              fontWeight: 600,
              fontSize: '14px',
            }}
          >
            📞 Clear Call History
          </button>
        </div>
      </div>
    </div>
  );
}
