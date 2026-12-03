import { useState, useEffect, useRef, useCallback } from 'react';
import {
  initializeSocket,
  getSocket,
  disconnectSocket,
  sendMessage,
  startTyping,
  stopTyping,
  markMessagesRead,
  addReaction,
  removeReaction,
  deleteMessage,
  callInitiate,
  callAccept,
  callReject,
  callEnd,
  callSendOffer,
  callSendAnswer,
  callSendIceCandidate,
} from '../services/socket';
import Settings from './Settings';
import BrandLogo from './BrandLogo';

const ALLOWED_REACTIONS = ['❤️', '😂', '👍', '😢', '😮', '😡'];
const API_URL = import.meta.env.VITE_SERVER_URL || 'http://localhost:5000';

export default function Chat({ navigateToHome, userId: propUserId }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [token, setToken] = useState(null);
  const [currentUserId, setCurrentUserId] = useState(null);
  const [receiverId, setReceiverId] = useState(propUserId || '');
  const [message, setMessage] = useState('');
  const [messages, setMessages] = useState([]);
  const [onlineUsers, setOnlineUsers] = useState([]);
  const [typingUsers, setTypingUsers] = useState(new Set());
  const [socketConnected, setSocketConnected] = useState(false);
  const [replyingTo, setReplyingTo] = useState(null);
  const [showReactionPicker, setShowReactionPicker] = useState(null);
  const [showSettings, setShowSettings] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [showNotifications, setShowNotifications] = useState(false);
  const [chatUser, setChatUser] = useState(null);
  const [sendError, setSendError] = useState('');

  const [loginError, setLoginError] = useState('');
  const [isRegisterMode, setIsRegisterMode] = useState(false);
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');

  const typingTimeoutRef = useRef(null);
  const isTypingRef = useRef(false);
  const socketRef = useRef(null);
  const messagesEndRef = useRef(null);

  // ==================== CALL STATE ====================
  const [callState, setCallState] = useState('idle'); // idle | calling | incoming | active
  const [callInfo, setCallInfo] = useState(null);
  const [callDuration, setCallDuration] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [isVideoOff, setIsVideoOff] = useState(false);

  const peerConnectionRef = useRef(null);
  const localStreamRef = useRef(null);
  const remoteStreamRef = useRef(null);
  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const remoteAudioRef = useRef(null);
  const callTimerRef = useRef(null);
  const iceCandidateQueueRef = useRef([]);
  const pendingOfferRef = useRef(null);
  const callInfoRef = useRef(null);
  const callStateRef = useRef('idle');

  useEffect(() => {
    callInfoRef.current = callInfo;
  }, [callInfo]);

  useEffect(() => {
    callStateRef.current = callState;
  }, [callState]);

  const ICE_SERVERS = {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
    ],
  };

  // ==================== CALL HELPERS ====================

  const stopAllTracks = useCallback(() => {
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
  }, []);

  const cleanupCall = useCallback(() => {
    if (peerConnectionRef.current) {
      peerConnectionRef.current.close();
      peerConnectionRef.current = null;
    }
    stopAllTracks();
    remoteStreamRef.current = null;
    if (localVideoRef.current) localVideoRef.current.srcObject = null;
    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
    if (remoteAudioRef.current) remoteAudioRef.current.srcObject = null;
    if (callTimerRef.current) {
      clearInterval(callTimerRef.current);
      callTimerRef.current = null;
    }
    iceCandidateQueueRef.current = [];
    pendingOfferRef.current = null;
    setCallState('idle');
    setCallInfo(null);
    setCallDuration(0);
    setIsMuted(false);
    setIsVideoOff(false);
  }, [stopAllTracks]);

  const startCallTimer = useCallback(() => {
    if (callTimerRef.current) clearInterval(callTimerRef.current);
    setCallDuration(0);
    callTimerRef.current = setInterval(() => {
      setCallDuration((prev) => prev + 1);
    }, 1000);
  }, []);

  const formatDuration = (seconds) => {
    const m = Math.floor(seconds / 60).toString().padStart(2, '0');
    const s = (seconds % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  useEffect(() => {
    if (callState === 'calling' || callState === 'active') {
      if (localVideoRef.current && localStreamRef.current && callInfo?.callType === 'video') {
        localVideoRef.current.srcObject = localStreamRef.current;
      }
      if (remoteVideoRef.current && remoteStreamRef.current && callInfo?.callType === 'video') {
        remoteVideoRef.current.srcObject = remoteStreamRef.current;
      }
      if (remoteAudioRef.current && remoteStreamRef.current) {
        remoteAudioRef.current.srcObject = remoteStreamRef.current;
      }
    }
  }, [callState, callInfo]);

  const drainIceCandidates = useCallback(async (pc) => {
    while (iceCandidateQueueRef.current.length > 0) {
      const candidate = iceCandidateQueueRef.current.shift();
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch (err) {
        console.error('Error adding queued ICE candidate:', err);
      }
    }
  }, []);

  const createPeerConnection = useCallback(
    (remoteUserId, callId) => {
      const pc = new RTCPeerConnection(ICE_SERVERS);

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          callSendIceCandidate(callId, remoteUserId, event.candidate).catch(console.error);
        }
      };

      pc.ontrack = (event) => {
        const stream = event.streams[0];
        remoteStreamRef.current = stream;
        if (remoteVideoRef.current) remoteVideoRef.current.srcObject = stream;
        if (remoteAudioRef.current) remoteAudioRef.current.srcObject = stream;
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed' || pc.connectionState === 'closed') {
          cleanupCall();
        }
      };

      peerConnectionRef.current = pc;
      return pc;
    },
    [cleanupCall]
  );

  const handleStartCall = useCallback(
    async (callType) => {
      if (callState !== 'idle' || !receiverId) return;

      try {
        const constraints = callType === 'video' ? { audio: true, video: true } : { audio: true, video: false };
        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        localStreamRef.current = stream;

        const response = await callInitiate(Number(receiverId), callType);
        if (!response?.success) {
          stopAllTracks();
          setSendError('Failed to initiate call');
          return;
        }

        const callId = response.callId;
        const remoteUserId = Number(receiverId);
        const remoteName = chatUser ? chatUser.display_name || chatUser.username : `User ${receiverId}`;

        const info = { callId, callType, remoteUserId, remoteUserName: remoteName };
        callInfoRef.current = info;
        setCallInfo(info);
        setCallState('calling');

        const pc = createPeerConnection(remoteUserId, callId);
        stream.getTracks().forEach((track) => pc.addTrack(track, stream));
      } catch (error) {
        console.error('Start call error:', error);
        cleanupCall();
        if (error.name === 'NotAllowedError') {
          setSendError('Camera/microphone permission denied. Please allow access.');
        } else {
          setSendError(error.message || 'Failed to start call');
        }
      }
    },
    [callState, receiverId, chatUser, createPeerConnection, cleanupCall, stopAllTracks]
  );

  const handleAcceptCall = useCallback(async () => {
    if (callState !== 'incoming' || !callInfo) return;

    try {
      const constraints = callInfo.callType === 'video' ? { audio: true, video: true } : { audio: true, video: false };
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      localStreamRef.current = stream;

      const pc = createPeerConnection(callInfo.remoteUserId, callInfo.callId);
      stream.getTracks().forEach((track) => pc.addTrack(track, stream));

      setCallState('active');
      startCallTimer();

      await callAccept(callInfo.callId, callInfo.remoteUserId);

      if (pendingOfferRef.current) {
        const offerData = pendingOfferRef.current;
        pendingOfferRef.current = null;
        await pc.setRemoteDescription(new RTCSessionDescription(offerData.offer));
        await drainIceCandidates(pc);
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        await callSendAnswer(offerData.callId, offerData.callerId, answer);
      }
    } catch (error) {
      console.error('Accept call error:', error);
      cleanupCall();
      if (error.name === 'NotAllowedError') {
        setSendError('Camera/microphone permission denied.');
      } else {
        setSendError(error.message || 'Failed to accept call');
      }
    }
  }, [callState, callInfo, createPeerConnection, cleanupCall, startCallTimer, drainIceCandidates]);

  const handleRejectCall = useCallback(async () => {
    if (!callInfo) return;
    try {
      await callReject(callInfo.callId, callInfo.remoteUserId, 'declined');
    } catch (e) {
      console.error(e);
    }
    cleanupCall();
  }, [callInfo, cleanupCall]);

  const handleEndCall = useCallback(async () => {
    if (!callInfo) return;
    try {
      await callEnd(callInfo.callId, callInfo.remoteUserId);
    } catch (e) {
      console.error(e);
    }
    cleanupCall();
  }, [callInfo, cleanupCall]);

  const toggleMute = useCallback(() => {
    if (localStreamRef.current) {
      localStreamRef.current.getAudioTracks().forEach((track) => {
        track.enabled = !track.enabled;
      });
      setIsMuted((prev) => !prev);
    }
  }, []);

  const toggleVideo = useCallback(() => {
    if (localStreamRef.current) {
      localStreamRef.current.getVideoTracks().forEach((track) => {
        track.enabled = !track.enabled;
      });
      setIsVideoOff((prev) => !prev);
    }
  }, []);

  // ==================== AUTH & SOCKET INIT ====================

  useEffect(() => {
    const currentToken = localStorage.getItem('token');
    const savedUserId = localStorage.getItem('userId');
    const currentUsername = localStorage.getItem('username');

    if (currentToken && savedUserId && currentUsername) {
      setToken(currentToken);
      setCurrentUserId(Number(savedUserId));
      setUsername(currentUsername);
      const existingSocket = getSocket();
      const sock = existingSocket || initializeSocket(currentToken);
      socketRef.current = sock;
      setSocketConnected(Boolean(sock?.connected));

      if (propUserId) {
        setReceiverId(propUserId);
      }
    }
  }, [propUserId]);

  useEffect(() => {
    if (propUserId && propUserId !== receiverId) {
      setReceiverId(propUserId);
    }
  }, [propUserId]);

  // Fetch chat user details
  useEffect(() => {
    if (token && receiverId) {
      fetch(`${API_URL}/api/users/${receiverId}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
        .then((res) => res.json())
        .then((data) => {
          if (data.user) setChatUser(data.user);
        })
        .catch((err) => console.error('Failed to fetch user details:', err));
    }
  }, [token, receiverId]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    };
  }, []);

  // Auto-scroll to newest message
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, typingUsers]);

  // ==================== TYPING & MESSAGING ====================

  const stopTypingIndicator = useCallback(() => {
    if (isTypingRef.current) {
      isTypingRef.current = false;
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
        typingTimeoutRef.current = null;
      }
      if (receiverId) {
        stopTyping(Number(receiverId)).catch((err) => console.error('Typing stop error:', err));
      }
    }
  }, [receiverId]);

  const handleMessageChange = (e) => {
    const newMessage = e.target.value;
    setMessage(newMessage);

    if (!socketConnected || !currentUserId || !receiverId) return;

    if (newMessage.length > 0 && !isTypingRef.current) {
      isTypingRef.current = true;
      startTyping(Number(receiverId)).catch((err) => console.error('Typing start error:', err));
    }

    if (newMessage.length === 0) {
      stopTypingIndicator();
      return;
    }

    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      stopTypingIndicator();
    }, 1500);
  };

  const handleSendMessage = async () => {
    setSendError('');
    if (!message.trim()) return;

    const activeSocket = getSocket() || socketRef.current;
    const isConnected = socketConnected || (activeSocket && activeSocket.connected);

    if (!isConnected) {
      setSendError('Socket disconnected. Attempting to reconnect...');
      if (activeSocket && !activeSocket.connected) activeSocket.connect();
      return;
    }

    stopTypingIndicator();

    try {
      const response = await sendMessage(Number(receiverId), message.trim(), replyingTo?.id || null);
      if (response?.success) {
        setMessages((prev) => {
          const existingIds = new Set(prev.map((m) => m.id));
          if (existingIds.has(response.message.id)) return prev;
          return [...prev, response.message];
        });
        setMessage('');
        setReplyingTo(null);
        setSendError('');
      } else if (response?.error) {
        setSendError(response.error);
      }
    } catch (error) {
      console.error('Send message error:', error);
      setSendError(error.message || 'Failed to send message');
    }
  };

  const handleMarkRead = useCallback(async () => {
    const sock = getSocket() || socketRef.current;
    if (!sock?.connected || !receiverId || !currentUserId) return;
    try {
      await markMessagesRead(Number(receiverId));
      setMessages((prev) =>
        prev.map((msg) => {
          if (msg.senderId === Number(receiverId) && msg.receiverId === currentUserId && msg.status !== 'read') {
            return { ...msg, status: 'read' };
          }
          return msg;
        })
      );
    } catch (error) {
      console.error('Mark read error:', error);
    }
  }, [receiverId, currentUserId]);

  const handleDeleteCurrentChat = async () => {
    setShowMenu(false);
    const partnerLabel = chatUser ? `@${chatUser.username}` : `User ${receiverId}`;
    if (!window.confirm(`Delete all messages in your chat with ${partnerLabel}?`)) return;
    try {
      const response = await fetch(`${API_URL}/api/chats/${receiverId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (response.ok) {
        setMessages([]);
        navigateToHome?.();
      } else {
        const data = await response.json();
        setSendError(data.message || 'Failed to delete chat');
      }
    } catch (error) {
      console.error('Delete chat error:', error);
      setSendError('Failed to delete chat');
    }
  };

  // Mark messages as read whenever chat opens, socket connects, or unread incoming messages appear
  useEffect(() => {
    if (socketConnected && receiverId && currentUserId) {
      const hasUnreadFromPartner = messages.some(
        (m) => m.senderId === Number(receiverId) && m.receiverId === currentUserId && m.status !== 'read'
      );
      if (hasUnreadFromPartner || messages.length === 0) {
        handleMarkRead();
      }
    }
  }, [receiverId, socketConnected, currentUserId, messages, handleMarkRead]);

  // ==================== AUTH HANDLERS ====================

  const handleLogin = async () => {
    setLoginError('');
    try {
      const response = await fetch(`${API_URL}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });

      const data = await response.json();
      if (response.ok && data.token) {
        setToken(data.token);
        setCurrentUserId(data.user.id);
        setUsername(data.user.username);
        localStorage.setItem('token', data.token);
        localStorage.setItem('userId', data.user.id);
        localStorage.setItem('username', data.user.username);
        const sock = initializeSocket(data.token);
        socketRef.current = sock;
        setSocketConnected(Boolean(sock?.connected));
        if (propUserId) setReceiverId(propUserId);
      } else {
        setLoginError(data.message || 'Login failed. Please check your credentials.');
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
        body: JSON.stringify({ username, email, password, displayName }),
      });

      const data = await response.json();
      if (response.ok) {
        setLoginError('');
        setIsRegisterMode(false);
        alert('Registration successful! Please login with your credentials.');
      } else {
        setLoginError(data.message || (data.errors ? data.errors.join(', ') : 'Registration failed'));
      }
    } catch (error) {
      console.error('Register error:', error);
      setLoginError('Server connection error. Make sure backend is running on port 5000.');
    }
  };

  const handleLogout = () => {
    setToken(null);
    setCurrentUserId(null);
    setUsername('');
    setPassword('');
    setMessages([]);
    setOnlineUsers([]);
    setNotifications([]);
    setUnreadCount(0);
    disconnectSocket();
    localStorage.removeItem('token');
    localStorage.removeItem('userId');
    localStorage.removeItem('username');
    navigateToHome();
    window.location.reload();
  };

  // ==================== REPLY / REACT / DELETE ====================

  const handleReply = (msg) => {
    if (msg.isDeleted) return;
    setReplyingTo(msg);
  };

  const handleCancelReply = () => setReplyingTo(null);

  const handleAddReaction = async (messageId, reaction, currentReaction) => {
    try {
      if (currentReaction === reaction) {
        await removeReaction(messageId);
      } else {
        await addReaction(messageId, reaction);
      }
      setShowReactionPicker(null);
    } catch (error) {
      console.error('Add reaction error:', error);
      setSendError(error.message || 'Failed to update reaction');
    }
  };

  const handleRemoveReaction = async (messageId) => {
    try {
      await removeReaction(messageId);
    } catch (error) {
      console.error('Remove reaction error:', error);
      setSendError(error.message || 'Failed to remove reaction');
    }
  };

  const handleDeleteMessage = async (messageId) => {
    try {
      await deleteMessage(messageId);
    } catch (error) {
      console.error('Delete message error:', error);
      setSendError(error.message || 'Failed to delete message');
    }
  };

  // ==================== SOCKET LISTENERS ====================

  useEffect(() => {
    const socket = getSocket() || socketRef.current;
    if (!socket) return;
    socketRef.current = socket;
    if (socket.connected) setSocketConnected(true);

    const handleMessageReceived = (data) => {
      setMessages((prev) => {
        const existingIds = new Set(prev.map((m) => m.id));
        if (existingIds.has(data.id)) return prev;
        return [...prev, data];
      });

      if (data.senderId === Number(receiverId) && socket.connected) {
        setTimeout(() => handleMarkRead(), 80);
      }
    };

    const handleMessageStatus = (data) => {
      setMessages((prev) =>
        prev.map((msg) => {
          if (data.messageId && msg.id === data.messageId) {
            return { ...msg, status: data.status };
          }
          if (data.senderId && data.receiverId && msg.senderId === data.senderId && msg.receiverId === data.receiverId) {
            return { ...msg, status: data.status };
          }
          return msg;
        })
      );
    };

    const handleTypingStart = (data) => {
      setTypingUsers((prev) => new Set([...prev, data.userId]));
    };

    const handleTypingStop = (data) => {
      setTypingUsers((prev) => {
        const newSet = new Set(prev);
        newSet.delete(data.userId);
        return newSet;
      });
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

    const handleReactionUpdated = (data) => {
      setMessages((prev) =>
        prev.map((msg) => {
          if (msg.id === data.messageId) {
            const next = { ...msg, reactions: data.counts || {} };
            if (data.userId === currentUserId) {
              next.myReaction = data.reaction || null;
            }
            return next;
          }
          return msg;
        })
      );
    };

    const handleMessageDeleted = (data) => {
      setMessages((prev) =>
        prev.map((msg) => {
          if (msg.id === data.messageId) {
            return { ...msg, isDeleted: true, content: null, reactions: {} };
          }
          return msg;
        })
      );
    };

    const handleNotification = (data) => {
      setNotifications((prev) => {
        const existingIds = new Set(prev.map((n) => n.id));
        if (existingIds.has(data.id)) return prev;
        return [data, ...prev];
      });
      if (!data.isRead) setUnreadCount((prev) => prev + 1);
    };

    const handleConnect = () => {
      setSocketConnected(true);
      handleMarkRead();
    };

    const handleDisconnect = () => {
      setSocketConnected(false);
      stopTypingIndicator();
    };

    const handleCallIncoming = (data) => {
      if (callStateRef.current !== 'idle') {
        callReject(data.callId, data.callerId, 'busy').catch(console.error);
        return;
      }
      const info = {
        callId: data.callId,
        callType: data.callType,
        remoteUserId: data.callerId,
        remoteUserName: data.callerName || `User ${data.callerId}`,
      };
      callInfoRef.current = info;
      setCallInfo(info);
      setCallState('incoming');
    };

    const handleCallAccepted = async () => {
      const pc = peerConnectionRef.current;
      const info = callInfoRef.current;
      setCallState('active');
      startCallTimer();

      if (pc && info) {
        try {
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          await callSendOffer(info.callId, info.remoteUserId, offer);
        } catch (error) {
          console.error('Create offer error after call accepted:', error);
        }
      }
    };

    const handleCallRejected = (data) => {
      cleanupCall();
      setSendError(data.reason === 'busy' ? 'User is busy on another call' : 'Call was declined');
      setTimeout(() => setSendError(''), 3000);
    };

    const handleCallEnded = () => {
      cleanupCall();
    };

    const handleCallOffer = async (data) => {
      const pc = peerConnectionRef.current;
      if (pc) {
        try {
          await pc.setRemoteDescription(new RTCSessionDescription(data.offer));
          await drainIceCandidates(pc);
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          await callSendAnswer(data.callId, data.callerId, answer);
          setCallState('active');
          startCallTimer();
        } catch (error) {
          console.error('Handle offer error:', error);
        }
      } else {
        pendingOfferRef.current = data;
      }
    };

    const handleCallAnswer = async (data) => {
      const pc = peerConnectionRef.current;
      if (pc) {
        try {
          await pc.setRemoteDescription(new RTCSessionDescription(data.answer));
          await drainIceCandidates(pc);
        } catch (error) {
          console.error('Handle answer error:', error);
        }
      }
    };

    const handleCallIceCandidate = async (data) => {
      const pc = peerConnectionRef.current;
      if (pc && pc.remoteDescription) {
        try {
          await pc.addIceCandidate(new RTCIceCandidate(data.candidate));
        } catch (error) {
          console.error('Add ICE candidate error:', error);
        }
      } else {
        iceCandidateQueueRef.current.push(data.candidate);
      }
    };

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on('message_received', handleMessageReceived);
    socket.on('message_status', handleMessageStatus);
    socket.on('typing_start', handleTypingStart);
    socket.on('typing_stop', handleTypingStop);
    socket.on('user_online', handleUserOnline);
    socket.on('user_offline', handleUserOffline);
    socket.on('online_users', handleOnlineUsers);
    socket.on('reaction_updated', handleReactionUpdated);
    socket.on('message_deleted', handleMessageDeleted);
    socket.on('notification', handleNotification);
    socket.on('call_incoming', handleCallIncoming);
    socket.on('call_accepted', handleCallAccepted);
    socket.on('call_rejected', handleCallRejected);
    socket.on('call_ended', handleCallEnded);
    socket.on('call_offer', handleCallOffer);
    socket.on('call_answer', handleCallAnswer);
    socket.on('call_ice_candidate', handleCallIceCandidate);

    return () => {
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off('message_received', handleMessageReceived);
      socket.off('message_status', handleMessageStatus);
      socket.off('typing_start', handleTypingStart);
      socket.off('typing_stop', handleTypingStop);
      socket.off('user_online', handleUserOnline);
      socket.off('user_offline', handleUserOffline);
      socket.off('online_users', handleOnlineUsers);
      socket.off('reaction_updated', handleReactionUpdated);
      socket.off('message_deleted', handleMessageDeleted);
      socket.off('notification', handleNotification);
      socket.off('call_incoming', handleCallIncoming);
      socket.off('call_accepted', handleCallAccepted);
      socket.off('call_rejected', handleCallRejected);
      socket.off('call_ended', handleCallEnded);
      socket.off('call_offer', handleCallOffer);
      socket.off('call_answer', handleCallAnswer);
      socket.off('call_ice_candidate', handleCallIceCandidate);
    };
  }, [currentUserId, receiverId, cleanupCall, startCallTimer, drainIceCandidates, handleMarkRead, stopTypingIndicator]);

  // Load message history
  useEffect(() => {
    if (!token || !receiverId) return undefined;

    let cancelled = false;

    (async () => {
      try {
        const response = await fetch(`${API_URL}/api/messages/${receiverId}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await response.json();
        if (!cancelled && response.ok) {
          setMessages(data.messages || []);
        }
      } catch (error) {
        console.error('Load history error:', error);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [token, receiverId, propUserId]);

  const isPartnerOnline = onlineUsers.includes(Number(receiverId));
  const isPartnerTyping = typingUsers.has(Number(receiverId));
  const partnerDisplayName = chatUser ? chatUser.display_name || chatUser.username : `User ${receiverId}`;

  return (
    <div style={{ width: '100%', maxWidth: '920px', margin: '0 auto' }}>
      {/* ==================== INCOMING CALL MODAL ==================== */}
      {callState === 'incoming' && callInfo && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          background: 'rgba(15, 23, 42, 0.72)', zIndex: 9999,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          backdropFilter: 'blur(4px)',
        }}>
          <div style={{
            background: 'white', borderRadius: '20px', padding: '40px',
            textAlign: 'center', boxShadow: '0 24px 60px rgba(0,0,0,0.35)',
            minWidth: '320px',
          }}>
            <div style={{
              width: '84px', height: '84px', borderRadius: '50%',
              background: 'linear-gradient(135deg, #C2410C 0%, #F59E0B 100%)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              margin: '0 auto 20px', fontSize: '36px', color: 'white', fontWeight: 'bold',
            }}>
              {callInfo.remoteUserName.charAt(0).toUpperCase()}
            </div>
            <h2 style={{ margin: '0 0 8px 0', color: '#0F172A' }}>{callInfo.remoteUserName}</h2>
            <p style={{ color: '#64748B', margin: '0 0 30px 0', fontSize: '15px' }}>
              Incoming {callInfo.callType} call...
            </p>
            <div style={{ display: 'flex', gap: '24px', justifyContent: 'center' }}>
              <button
                onClick={handleRejectCall}
                style={{
                  width: '62px', height: '62px', borderRadius: '50%', border: 'none',
                  background: '#EF4444', color: 'white', fontSize: '24px',
                  cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
                  boxShadow: '0 4px 14px rgba(239,68,68,0.4)',
                }}
                title="Decline"
              >
                ✕
              </button>
              <button
                onClick={handleAcceptCall}
                style={{
                  width: '62px', height: '62px', borderRadius: '50%', border: 'none',
                  background: '#10B981', color: 'white', fontSize: '24px',
                  cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
                  boxShadow: '0 4px 14px rgba(16,185,129,0.4)',
                }}
                title="Accept"
              >
                {callInfo.callType === 'video' ? '📹' : '📞'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== ACTIVE / CALLING OVERLAY ==================== */}
      {(callState === 'calling' || callState === 'active') && callInfo && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          background: callInfo.callType === 'video' ? '#1C1917' : 'linear-gradient(135deg, #431407 0%, #9A3412 50%, #1C1917 100%)',
          zIndex: 9998, display: 'flex', flexDirection: 'column',
          alignItems: 'center', justifyContent: 'center',
        }}>
          {callInfo.callType === 'video' && (
            <>
              <video
                ref={remoteVideoRef}
                autoPlay
                playsInline
                style={{
                  position: 'absolute', top: 0, left: 0, width: '100%', height: '100%',
                  objectFit: 'cover', background: '#0F172A',
                }}
              />
              <video
                ref={localVideoRef}
                autoPlay
                playsInline
                muted
                style={{
                  position: 'absolute', top: '20px', right: '20px',
                  width: '170px', height: '125px', objectFit: 'cover',
                  borderRadius: '14px', border: '2px solid rgba(255,255,255,0.8)',
                  boxShadow: '0 8px 24px rgba(0,0,0,0.5)', zIndex: 1, background: '#1E293B',
                }}
              />
            </>
          )}

          {(callInfo.callType === 'voice' || callState === 'calling') && (
            <div style={{ textAlign: 'center', zIndex: 1 }}>
              <div style={{
                width: '124px', height: '124px', borderRadius: '50%',
                background: 'linear-gradient(135deg, #C2410C 0%, #F59E0B 100%)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                margin: '0 auto 24px', fontSize: '48px', color: 'white', fontWeight: 'bold',
                boxShadow: callState === 'calling' ? '0 0 0 22px rgba(99,102,241,0.22)' : '0 10px 30px rgba(0,0,0,0.3)',
              }}>
                {callInfo.remoteUserName.charAt(0).toUpperCase()}
              </div>
              <h2 style={{ color: 'white', margin: '0 0 8px 0', fontSize: '28px' }}>
                {callInfo.remoteUserName}
              </h2>
              <p style={{ color: 'rgba(255,255,255,0.75)', margin: 0, fontSize: '16px' }}>
                {callState === 'calling' ? 'Calling...' : formatDuration(callDuration)}
              </p>
            </div>
          )}

          {callInfo.callType === 'video' && callState === 'active' && (
            <div style={{
              position: 'absolute', top: '20px', left: '50%', transform: 'translateX(-50%)',
              background: 'rgba(15, 23, 42, 0.65)', color: 'white', padding: '6px 18px',
              borderRadius: '20px', fontSize: '14px', zIndex: 2,
            }}>
              {formatDuration(callDuration)}
            </div>
          )}

          <audio ref={remoteAudioRef} autoPlay playsInline style={{ display: 'none' }} />

          <div style={{
            position: 'absolute', bottom: '40px', left: '50%', transform: 'translateX(-50%)',
            display: 'flex', gap: '18px', alignItems: 'center', zIndex: 2,
          }}>
            <button
              onClick={toggleMute}
              style={{
                width: '56px', height: '56px', borderRadius: '50%', border: 'none',
                background: isMuted ? '#EF4444' : 'rgba(255,255,255,0.2)',
                color: 'white', fontSize: '22px', cursor: 'pointer',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}
              title={isMuted ? 'Unmute' : 'Mute'}
            >
              {isMuted ? '🔇' : '🎤'}
            </button>

            {callInfo.callType === 'video' && (
              <button
                onClick={toggleVideo}
                style={{
                  width: '56px', height: '56px', borderRadius: '50%', border: 'none',
                  background: isVideoOff ? '#EF4444' : 'rgba(255,255,255,0.2)',
                  color: 'white', fontSize: '22px', cursor: 'pointer',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}
                title={isVideoOff ? 'Turn on camera' : 'Turn off camera'}
              >
                {isVideoOff ? '📷' : '📹'}
              </button>
            )}

            <button
              onClick={handleEndCall}
              style={{
                width: '64px', height: '64px', borderRadius: '50%', border: 'none',
                background: '#EF4444', color: 'white', fontSize: '28px',
                cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
                boxShadow: '0 4px 16px rgba(239,68,68,0.5)',
              }}
              title="End Call"
            >
              📵
            </button>
          </div>
        </div>
      )}

      {/* ==================== MAIN CHAT APP SHELL ==================== */}
      {!currentUserId ? (
        <div style={{
          maxWidth: '420px', margin: '40px auto', padding: '36px 32px',
          background: '#fff', borderRadius: '20px', boxShadow: '0 20px 50px rgba(15, 23, 42, 0.14)',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '20px', justifyContent: 'center' }}>
            <BrandLogo size={38} />
            <h1 style={{ margin: 0, fontSize: '24px', color: '#7C2D12' }}>Confab</h1>
          </div>
          <h2 style={{ textAlign: 'center', fontSize: '18px', margin: '0 0 16px 0' }}>
            {isRegisterMode ? 'Create Account' : 'Sign In'}
          </h2>
          {loginError && (
            <div style={{ padding: '10px', marginBottom: '14px', background: '#FEF2F2', color: '#B91C1C', borderRadius: '8px', fontSize: '13px' }}>
              ⚠️ {loginError}
            </div>
          )}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <input type="text" placeholder="Username" value={username} onChange={(e) => setUsername(e.target.value)}
              style={{ padding: '12px', borderRadius: '10px', border: '1px solid #CBD5E1' }} />
            {isRegisterMode && (
              <>
                <input type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)}
                  style={{ padding: '12px', borderRadius: '10px', border: '1px solid #CBD5E1' }} />
                <input type="text" placeholder="Display Name" value={displayName} onChange={(e) => setDisplayName(e.target.value)}
                  style={{ padding: '12px', borderRadius: '10px', border: '1px solid #CBD5E1' }} />
              </>
            )}
            <input
              type="password"
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') isRegisterMode ? handleRegister() : handleLogin(); }}
              style={{ padding: '12px', borderRadius: '10px', border: '1px solid #CBD5E1' }}
            />
            <button
              onClick={isRegisterMode ? handleRegister : handleLogin}
              style={{
                padding: '12px', cursor: 'pointer', background: 'linear-gradient(135deg, #C2410C 0%, #EA580C 100%)',
                color: 'white', border: 'none', borderRadius: '10px', fontWeight: 600,
              }}
            >
              {isRegisterMode ? 'Register' : 'Sign In'}
            </button>
            <button
              onClick={() => { setIsRegisterMode(!isRegisterMode); setLoginError(''); }}
              style={{ padding: '6px', cursor: 'pointer', background: 'transparent', color: '#C2410C', border: 'none' }}
            >
              {isRegisterMode ? 'Already have an account? Sign in' : "Don't have an account? Register"}
            </button>
          </div>
        </div>
      ) : (
        <div style={{
          height: '92vh',
          background: '#ffffff',
          borderRadius: '16px',
          boxShadow: '0 20px 50px rgba(15, 23, 42, 0.15)',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          border: '1px solid rgba(226, 232, 240, 0.8)',
        }}>
          {/* Top Chat Header */}
          <div style={{
            padding: '12px 18px',
            background: 'linear-gradient(135deg, #9A3412 0%, #C2410C 100%)',
            color: 'white',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <button
                onClick={navigateToHome}
                style={{
                  padding: '6px 12px', cursor: 'pointer',
                  background: 'rgba(255,255,255,0.16)', color: 'white',
                  border: 'none', borderRadius: '8px', fontSize: '15px', fontWeight: 600,
                }}
                title="Back to Chats"
              >
                ←
              </button>

              {/* Partner Avatar */}
              <div style={{ position: 'relative' }}>
                <div style={{
                  width: '42px', height: '42px', borderRadius: '50%',
                  background: 'linear-gradient(135deg, #FB923C 0%, #C2410C 100%)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontWeight: 700, fontSize: '18px', color: 'white',
                  border: '2px solid rgba(255,255,255,0.35)',
                }}>
                  {partnerDisplayName.charAt(0).toUpperCase()}
                </div>
                {isPartnerOnline && (
                  <div style={{
                    position: 'absolute', bottom: '0', right: '0',
                    width: '12px', height: '12px', borderRadius: '50%',
                    background: '#10B981', border: '2px solid #9A3412',
                  }} />
                )}
              </div>

              <div>
                <div style={{ fontWeight: 700, fontSize: '16px', lineHeight: 1.2 }}>
                  {partnerDisplayName}
                </div>
                <div style={{ fontSize: '12px', color: isPartnerTyping ? '#FDE68A' : 'rgba(255,255,255,0.8)' }}>
                  {isPartnerTyping ? 'typing...' : isPartnerOnline ? 'Online' : 'Offline'}
                </div>
              </div>
            </div>

            {/* Right Header Controls */}
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', position: 'relative' }}>
              {receiverId && callState === 'idle' && !showSettings && (
                <>
                  <button
                    onClick={() => handleStartCall('voice')}
                    title="Voice Call"
                    style={{
                      width: '38px', height: '38px', borderRadius: '50%', border: 'none',
                      background: 'rgba(255,255,255,0.16)', color: 'white',
                      fontSize: '17px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
                    }}
                  >
                    📞
                  </button>
                  <button
                    onClick={() => handleStartCall('video')}
                    title="Video Call"
                    style={{
                      width: '38px', height: '38px', borderRadius: '50%', border: 'none',
                      background: 'rgba(255,255,255,0.16)', color: 'white',
                      fontSize: '17px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
                    }}
                  >
                    📹
                  </button>
                </>
              )}

              <button
                onClick={() => setShowSettings(!showSettings)}
                style={{
                  padding: '8px 12px', cursor: 'pointer',
                  background: showSettings ? '#FBBF24' : 'rgba(255,255,255,0.16)',
                  color: showSettings ? '#1C1917' : 'white',
                  border: 'none', borderRadius: '8px', fontSize: '13px', fontWeight: 600,
                }}
              >
                {showSettings ? 'Back to Chat' : '⚙️ Settings'}
              </button>

              {/* More Menu (Delete Chat / Logout) */}
              <button
                onClick={() => setShowMenu(!showMenu)}
                title="More options"
                style={{
                  width: '36px', height: '36px', borderRadius: '50%', border: 'none',
                  background: 'rgba(255,255,255,0.16)', color: 'white',
                  fontSize: '18px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}
              >
                ⋮
              </button>

              {showMenu && (
                <div style={{
                  position: 'absolute', top: '115%', right: 0,
                  background: 'white', color: '#0F172A', borderRadius: '10px',
                  boxShadow: '0 10px 30px rgba(15,23,42,0.2)', border: '1px solid #E2E8F0',
                  minWidth: '170px', zIndex: 1000, overflow: 'hidden',
                }}>
                  <button
                    onClick={handleDeleteCurrentChat}
                    style={{
                      width: '100%', padding: '12px 16px', textAlign: 'left',
                      background: 'white', border: 'none', borderBottom: '1px solid #F1F5F9',
                      color: '#DC2626', fontWeight: 600, fontSize: '14px', cursor: 'pointer',
                    }}
                  >
                    🗑️ Delete Chat
                  </button>
                  <button
                    onClick={handleLogout}
                    style={{
                      width: '100%', padding: '12px 16px', textAlign: 'left',
                      background: 'white', border: 'none',
                      color: '#334155', fontWeight: 500, fontSize: '14px', cursor: 'pointer',
                    }}
                  >
                    🚪 Logout
                  </button>
                </div>
              )}
            </div>
          </div>

          {showSettings ? (
            <div style={{ flex: 1, overflowY: 'auto', background: '#F8FAFC' }}>
              <Settings
                token={token}
                currentUserId={currentUserId}
                onChatsCleared={() => setMessages([])}
              />
            </div>
          ) : (
            <>
              {/* Messages Area */}
              <div style={{
                flex: 1,
                overflowY: 'auto',
                padding: '18px 20px',
                background: '#FAF6F2',
                backgroundImage: 'radial-gradient(rgba(194, 65, 12, 0.06) 1px, transparent 1px)',
                backgroundSize: '20px 20px',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px',
              }}>
                {messages.length === 0 ? (
                  <div style={{ margin: 'auto', textAlign: 'center', color: '#64748B', padding: '40px' }}>
                    <BrandLogo size={46} />
                    <p style={{ marginTop: '12px', fontSize: '15px', fontWeight: 500 }}>
                      No messages yet. Say hello!
                    </p>
                  </div>
                ) : (
                  messages.map((msg) => {
                    const isOwn = msg.senderId === currentUserId;
                    const reactionEntries = Object.entries(msg.reactions || {}).filter(([, count]) => count > 0);

                    return (
                      <div
                        key={msg.id}
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: isOwn ? 'flex-end' : 'flex-start',
                        }}
                      >
                        <div style={{
                          maxWidth: '72%',
                          minWidth: '120px',
                          padding: '10px 14px',
                          borderRadius: isOwn ? '16px 4px 16px 16px' : '4px 16px 16px 16px',
                          background: isOwn ? '#FFEDD5' : '#FFFFFF',
                          color: '#1C1917',
                          boxShadow: '0 1px 3px rgba(28, 25, 23, 0.08)',
                          position: 'relative',
                        }}>
                          {/* Reply Quote */}
                          {msg.replyToPreview && (
                            <div style={{
                              fontSize: '12px', color: '#57534E',
                              background: isOwn ? 'rgba(255,255,255,0.7)' : '#FAF8F5',
                              borderLeft: '3px solid #C2410C',
                              padding: '6px 10px', marginBottom: '6px', borderRadius: '6px',
                            }}>
                              <div style={{ fontWeight: 600, color: '#9A3412', marginBottom: '2px' }}>
                                {msg.replyToPreview.senderId === currentUserId ? 'You' : partnerDisplayName}
                              </div>
                              <div>{msg.replyToPreview.isDeleted ? 'This message was deleted' : msg.replyToPreview.content}</div>
                            </div>
                          )}

                          {/* Message Content */}
                          {msg.isDeleted ? (
                            <p style={{ fontStyle: 'italic', color: '#64748B', margin: '0 0 4px 0', fontSize: '14px' }}>
                              🚫 This message was deleted
                            </p>
                          ) : (
                            <p style={{ margin: '0 0 4px 0', fontSize: '14.5px', lineHeight: 1.45, wordBreak: 'break-word' }}>
                              {msg.content}
                            </p>
                          )}

                          {/* Timestamp + WhatsApp-style Blue Ticks */}
                          <div style={{
                            display: 'flex', alignItems: 'center', justifyContent: 'flex-end',
                            gap: '5px', fontSize: '11px', color: '#64748B',
                          }}>
                            <span>{new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                            {isOwn && (
                              <span style={{ fontSize: '13px', lineHeight: 1 }}>
                                {msg.status === 'read' ? (
                                  <strong style={{ color: '#0EA5E9' }} title="Read">✓✓</strong>
                                ) : msg.status === 'delivered' ? (
                                  <span style={{ color: '#64748B', fontWeight: 600 }} title="Delivered">✓✓</span>
                                ) : (
                                  <span style={{ color: '#94A3B8' }} title="Sent">✓</span>
                                )}
                              </span>
                            )}
                          </div>

                          {/* Reaction Pills */}
                          {!msg.isDeleted && reactionEntries.length > 0 && (
                            <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap', marginTop: '6px' }}>
                              {reactionEntries.map(([emoji, count]) => (
                                <button
                                  key={emoji}
                                  onClick={() => {
                                    if (msg.myReaction === emoji) {
                                      handleRemoveReaction(msg.id);
                                    } else {
                                      handleAddReaction(msg.id, emoji, msg.myReaction);
                                    }
                                  }}
                                  style={{
                                    border: msg.myReaction === emoji ? '1px solid #C2410C' : '1px solid #D6D3D1',
                                    background: msg.myReaction === emoji ? '#FFF7ED' : '#FFFFFF',
                                    borderRadius: '12px',
                                    padding: '2px 8px',
                                    cursor: 'pointer',
                                    fontSize: '12px',
                                  }}
                                >
                                  {emoji} {count}
                                </button>
                              ))}
                            </div>
                          )}

                          {/* Action Buttons */}
                          {!msg.isDeleted && (
                            <div style={{ display: 'flex', gap: '6px', marginTop: '6px', opacity: 0.85 }}>
                              <button
                                onClick={() => handleReply(msg)}
                                style={{ fontSize: '11px', padding: '2px 7px', cursor: 'pointer', borderRadius: '6px', border: '1px solid #CBD5E1', background: 'rgba(255,255,255,0.8)', color: '#334155' }}
                              >
                                ↩ Reply
                              </button>
                              <button
                                onClick={() => setShowReactionPicker(showReactionPicker === msg.id ? null : msg.id)}
                                style={{ fontSize: '11px', padding: '2px 7px', cursor: 'pointer', borderRadius: '6px', border: '1px solid #CBD5E1', background: 'rgba(255,255,255,0.8)', color: '#334155' }}
                              >
                                😊 React
                              </button>
                              {isOwn && (
                                <button
                                  onClick={() => handleDeleteMessage(msg.id)}
                                  style={{ fontSize: '11px', padding: '2px 7px', cursor: 'pointer', borderRadius: '6px', border: '1px solid #FECACA', background: '#FEF2F2', color: '#DC2626' }}
                                >
                                  🗑️ Delete
                                </button>
                              )}
                            </div>
                          )}

                          {/* Reaction Picker */}
                          {showReactionPicker === msg.id && !msg.isDeleted && (
                            <div style={{
                              marginTop: '6px', display: 'flex', gap: '4px',
                              background: 'white', padding: '4px 6px', borderRadius: '20px',
                              boxShadow: '0 4px 12px rgba(0,0,0,0.12)',
                            }}>
                              {ALLOWED_REACTIONS.map((emoji) => (
                                <button
                                  key={emoji}
                                  onClick={() => handleAddReaction(msg.id, emoji, msg.myReaction)}
                                  style={{
                                    fontSize: '17px', padding: '3px 6px', cursor: 'pointer',
                                    border: msg.myReaction === emoji ? '1px solid #4F46E5' : 'none',
                                    borderRadius: '50%', background: 'transparent',
                                  }}
                                >
                                  {emoji}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}

                {isPartnerTyping && (
                  <div style={{ alignSelf: 'flex-start', background: 'white', padding: '8px 14px', borderRadius: '14px', fontSize: '13px', color: '#C2410C', fontStyle: 'italic', boxShadow: '0 1px 2px rgba(0,0,0,0.06)' }}>
                    {partnerDisplayName} is typing...
                  </div>
                )}

                <div ref={messagesEndRef} />
              </div>

              {/* Message Composer */}
              <div style={{ padding: '12px 16px', background: '#FAF8F5', borderTop: '1px solid #E7E5E4' }}>
                {replyingTo && (
                  <div style={{
                    padding: '8px 12px', marginBottom: '8px', background: '#FFF7ED',
                    borderLeft: '3px solid #C2410C', borderRadius: '8px',
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                  }}>
                    <span style={{ fontSize: '13px', color: '#7C2D12' }}>
                      Replying to {replyingTo.senderId === currentUserId ? 'yourself' : partnerDisplayName}:{' '}
                      {replyingTo.isDeleted ? 'This message was deleted' : replyingTo.content}
                    </span>
                    <button onClick={handleCancelReply} style={{ cursor: 'pointer', border: 'none', background: 'transparent', fontSize: '18px', color: '#64748B' }}>
                      ×
                    </button>
                  </div>
                )}

                {sendError && (
                  <div style={{ padding: '8px 12px', marginBottom: '8px', background: '#FEF2F2', color: '#B91C1C', borderRadius: '8px', fontSize: '13px' }}>
                    ⚠️ {sendError}
                  </div>
                )}

                <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                  <input
                    type="text"
                    placeholder="Type a message..."
                    value={message}
                    onChange={handleMessageChange}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleSendMessage();
                      }
                    }}
                    style={{
                      flex: 1,
                      padding: '12px 18px',
                      borderRadius: '24px',
                      border: '1px solid #CBD5E1',
                      fontSize: '14px',
                      outline: 'none',
                      background: '#FFFFFF',
                    }}
                  />
                  <button
                    onClick={handleSendMessage}
                    style={{
                      width: '44px',
                      height: '44px',
                      borderRadius: '50%',
                      border: 'none',
                      background: 'linear-gradient(135deg, #C2410C 0%, #EA580C 100%)',
                      color: 'white',
                      fontSize: '18px',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      boxShadow: '0 4px 12px rgba(194, 65, 12, 0.3)',
                    }}
                    title="Send"
                  >
                    ➤
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
