import React, { createContext, useContext, useEffect, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { api } from '../api';

const SocketContext = createContext<Socket | null>(null);

export const SocketProvider = ({ children }: { children: React.ReactNode }) => {
  const [socket, setSocket] = useState<Socket | null>(null);

  useEffect(() => {
    // Подключаемся только если пользователь авторизован
    api.auth.me().then(() => {
      const newSocket = io('http://localhost:3001', { withCredentials: true });
      setSocket(newSocket);
    }).catch(() => {
      setSocket(null);
    });

    return () => {
      setSocket((prev) => { prev?.disconnect(); return null; });
    };
  }, []);

  return <SocketContext.Provider value={socket}>{children}</SocketContext.Provider>;
};

export const useSocket = () => useContext(SocketContext);