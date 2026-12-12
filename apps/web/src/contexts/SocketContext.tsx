import React, { createContext, useContext, useEffect, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { useAuth } from './AuthContext';
import { SOCKET_URL } from '../config';

interface SocketContextType {
    socket: Socket | null;
    isConnected: boolean;
    onlineUserIds: Set<string>;
    lastSeenByUser: Record<string, string>;
}

const SocketContext = createContext<SocketContextType>({ socket: null, isConnected: false, onlineUserIds: new Set(), lastSeenByUser: {} });

export const useSocket = () => useContext(SocketContext);

export const SocketProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const { user, token, isAuthenticated } = useAuth();
    const [socket, setSocket] = useState<Socket | null>(null);
    const [isConnected, setIsConnected] = useState(false);
    const [onlineUserIds, setOnlineUserIds] = useState<Set<string>>(new Set());
    const [lastSeenByUser, setLastSeenByUser] = useState<Record<string, string>>({});

    useEffect(() => {
        if (isAuthenticated && user && token) {
            const newSocket = io(SOCKET_URL, {
                transports: ['websocket'],
                auth: { token },
            });

            let heartbeatTimer: number | undefined;
            const sendHeartbeat = () => {
                if (newSocket.connected) newSocket.emit('presence_heartbeat');
            };
            newSocket.on('connect', () => {
                setIsConnected(true);
                newSocket.emit('identify');
                sendHeartbeat();
                if (heartbeatTimer) window.clearInterval(heartbeatTimer);
                heartbeatTimer = window.setInterval(sendHeartbeat, 60_000);
            });

            newSocket.on('presence_snapshot', (data: { onlineUserIds?: string[] }) => {
                setOnlineUserIds(new Set((data.onlineUserIds || []).map(String)));
            });
            newSocket.on('presence_update', (data: { userId: string; status: string; lastSeenAt?: string }) => {
                setOnlineUserIds(previous => {
                    const next = new Set(previous);
                    if (data.status === 'online') next.add(String(data.userId));
                    else next.delete(String(data.userId));
                    return next;
                });
                if (data.lastSeenAt) setLastSeenByUser(previous => ({ ...previous, [String(data.userId)]: data.lastSeenAt! }));
            });
            newSocket.on('disconnect', () => {
                setIsConnected(false);
                if (heartbeatTimer) window.clearInterval(heartbeatTimer);
                heartbeatTimer = undefined;
            });

            setSocket(newSocket);

            return () => {
                if (heartbeatTimer) window.clearInterval(heartbeatTimer);
                newSocket.close();
                setSocket(null);
                setIsConnected(false);
            };
        }
    }, [isAuthenticated, user, token]);

    return (
        <SocketContext.Provider value={{ socket, isConnected, onlineUserIds, lastSeenByUser }}>
            {children}
        </SocketContext.Provider>
    );
};
