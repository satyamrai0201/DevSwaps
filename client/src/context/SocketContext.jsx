import React, { createContext, useContext, useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from './AuthContext';
import api from '../services/api';

const SocketContext = createContext();

export function SocketProvider({ children }) {
  const { user, token } = useAuth();
  const [socket, setSocket] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if (!user) {
      if (socket) socket.disconnect();
      setSocket(null);
      setNotifications([]);
      setUnreadCount(0);
      return;
    }

    let active = true;
    const refreshNotifications = async () => {
      try {
        const { data } = await api.get('/notifications');
        if (active) {
          setNotifications(data.notifications || []);
          setUnreadCount(data.unreadCount || 0);
        }
      } catch { /* Notification polling must not interrupt the rest of the app. */ }
    };
    refreshNotifications();
    const poll = setInterval(refreshNotifications, 30000);

    const apiOrigin = import.meta.env.VITE_API_URL
      ? new URL(import.meta.env.VITE_API_URL).origin
      : window.location.origin;
    const s = io(apiOrigin, {
      path: '/socket.io',
      auth: { token },
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000
    });

    s.on('connect', () => {
      s.emit('join:user', user._id);
    });

    s.on('notification:new', (notification) => {
      setNotifications(prev => prev.some(item => item.id === notification.id) ? prev : [notification, ...prev].slice(0, 30));
      setUnreadCount(prev => prev + 1);
    });

    setSocket(s);

    return () => {
      active = false;
      clearInterval(poll);
      s.disconnect();
    };
  }, [user, token]);

  const markNotificationsRead = async () => {
    setNotifications(current => current.map(item => ({ ...item, read: true })));
    setUnreadCount(0);
    try { await api.put('/notifications/read', {}); }
    catch { /* The next polling refresh restores unread state if saving failed. */ }
  };

  return (
    <SocketContext.Provider value={{ socket, notifications, unreadCount, setUnreadCount, setNotifications, markNotificationsRead }}>
      {children}
    </SocketContext.Provider>
  );
}

export function useSocket() {
  return useContext(SocketContext);
}
