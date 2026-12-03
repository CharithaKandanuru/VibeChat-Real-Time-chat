import React from 'react';

function OutgoingCall({ call, onCancel }) {
  return (
    <div style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      background: 'rgba(0, 0, 0, 0.8)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 9999
    }}>
      <div style={{
        background: 'white',
        borderRadius: '20px',
        padding: '40px',
        textAlign: 'center',
        maxWidth: '400px',
        width: '90%'
      }}>
        <div style={{
          width: '100px',
          height: '100px',
          borderRadius: '50%',
          background: '#007bff',
          margin: '0 auto 20px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: '48px',
          color: 'white',
          animation: 'pulse 1.5s infinite'
        }}>
          {call.callType === 'video' ? '📹' : '📞'}
        </div>

        <h2 style={{ margin: '0 0 10px', fontSize: '24px' }}>
          {call.receiverName}
        </h2>

        <p style={{ margin: '0 0 30px', color: '#666', fontSize: '16px' }}>
          {call.callType === 'video' ? 'Video call' : 'Voice call'}
        </p>

        <p style={{ margin: '0 0 30px', color: '#999', fontSize: '14px' }}>
          Ringing...
        </p>

        <button
          onClick={() => onCancel(call.callId)}
          style={{
            width: '60px',
            height: '60px',
            borderRadius: '50%',
            background: '#dc3545',
            color: 'white',
            border: 'none',
            fontSize: '24px',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto'
          }}
        >
          ✕
        </button>
      </div>

      <style>{`
        @keyframes pulse {
          0%, 100% { transform: scale(1); }
          50% { transform: scale(1.1); }
        }
      `}</style>
    </div>
  );
}

export default OutgoingCall;
