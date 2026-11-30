import React, { createContext, useContext, useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from './AuthContext';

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
      return;
    }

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
      setNotifications(prev => [notification, ...prev]);
      setUnreadCount(prev => prev + 1);
    });

    setSocket(s);

    return () => {
      s.disconnect();
    };
  }, [user, token]);

  return (
    <SocketContext.Provider value={{ socket, notifications, unreadCount, setUnreadCount, setNotifications }}>
      {children}
    </SocketContext.Provider>
  );
}

export function useSocket() {
  return useContext(SocketContext);
}
