import React, { useRef, useEffect, useState } from 'react';

function ActiveCall({ call, localStream, remoteStream, onEnd, onToggleMute, onToggleVideo }) {
  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const [isMuted, setIsMuted] = useState(false);
  const [isVideoOff, setIsVideoOff] = useState(false);

  useEffect(() => {
    if (localVideoRef.current && localStream) {
      localVideoRef.current.srcObject = localStream;
    }
  }, [localStream]);

  useEffect(() => {
    if (remoteVideoRef.current && remoteStream) {
      remoteVideoRef.current.srcObject = remoteStream;
    }
  }, [remoteStream]);

  const handleMute = () => {
    if (localStream) {
      localStream.getAudioTracks().forEach(track => {
        track.enabled = !track.enabled;
      });
      setIsMuted(!isMuted);
      onToggleMute?.(!isMuted);
    }
  };

  const handleToggleVideo = () => {
    if (localStream) {
      localStream.getVideoTracks().forEach(track => {
        track.enabled = !track.enabled;
      });
      setIsVideoOff(!isVideoOff);
      onToggleVideo?.(!isVideoOff);
    }
  };

  return (
    <div style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      background: '#000',
      display: 'flex',
      flexDirection: 'column',
      zIndex: 9999
    }}>
      {/* Remote video (full screen) */}
      <div style={{ flex: 1, position: 'relative', background: '#333' }}>
        {call.callType === 'video' ? (
          <>
            <video
              ref={remoteVideoRef}
              autoPlay
              playsInline
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'cover'
              }}
            />
            {/* Local video (picture-in-picture) */}
            <div style={{
              position: 'absolute',
              bottom: '100px',
              right: '20px',
              width: '150px',
              height: '200px',
              borderRadius: '10px',
              overflow: 'hidden',
              boxShadow: '0 4px 12px rgba(0,0,0,0.3)',
              background: '#000'
            }}>
              <video
                ref={localVideoRef}
                autoPlay
                playsInline
                muted
                style={{
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                  opacity: isVideoOff ? 0.3 : 1
                }}
              />
              {isVideoOff && (
                <div style={{
                  position: 'absolute',
                  top: '50%',
                  left: '50%',
                  transform: 'translate(-50%, -50%)',
                  fontSize: '40px'
                }}>
                  🎤
                </div>
              )}
            </div>
          </>
        ) : (
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            height: '100%',
            color: 'white',
            fontSize: '80px'
          }}>
            🎤
          </div>
        )}

        {/* Call info */}
        <div style={{
          position: 'absolute',
          top: '20px',
          left: '20px',
          color: 'white',
          fontSize: '20px',
          fontWeight: 'bold',
          textShadow: '0 2px 4px rgba(0,0,0,0.5)'
        }}>
          {call.otherUser?.displayName || call.otherUser?.username}
        </div>
      </div>

      {/* Controls */}
      <div style={{
        padding: '20px',
        display: 'flex',
        justifyContent: 'center',
        gap: '20px',
        background: 'rgba(0,0,0,0.5)'
      }}>
        <button
          onClick={handleMute}
          style={{
            width: '60px',
            height: '60px',
            borderRadius: '50%',
            background: isMuted ? '#dc3545' : '#555',
            color: 'white',
            border: 'none',
            fontSize: '24px',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}
        >
          {isMuted ? '🔇' : '🎤'}
        </button>

        {call.callType === 'video' && (
          <button
            onClick={handleToggleVideo}
            style={{
              width: '60px',
              height: '60px',
              borderRadius: '50%',
              background: isVideoOff ? '#dc3545' : '#555',
              color: 'white',
              border: 'none',
              fontSize: '24px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
          >
            {isVideoOff ? '📷' : '📹'}
          </button>
        )}

        <button
          onClick={() => onEnd(call.callId)}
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
            justifyContent: 'center'
          }}
        >
          ✕
        </button>
      </div>
    </div>
  );
}

export default ActiveCall;
