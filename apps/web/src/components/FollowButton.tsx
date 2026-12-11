import React, { useState, useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { UserPlus, UserCheck } from 'lucide-react';
import api from '../lib/api';
import { useAuth } from '../contexts/AuthContext';

interface FollowButtonProps {
    userId: string;
    initialFollowing?: boolean;
    onFollowChange?: (isFollowing: boolean) => void;
    size?: 'sm' | 'md' | 'lg';
    variant?: 'solid' | 'outline';
}

export const FollowButton: React.FC<FollowButtonProps> = ({
    userId, initialFollowing = false, onFollowChange, size = 'md', variant = 'solid'
}) => {
    const { user: currentUser } = useAuth();
    const [isFollowing, setIsFollowing] = useState(initialFollowing);
    const [isLoading, setIsLoading] = useState(false);
    const [hasResolvedStatus, setHasResolvedStatus] = useState(false);
    const requestVersion = useRef(0);
    const currentUserId = String(currentUser?.id || (currentUser as any)?._id || '');
    const targetUserId = String(userId || '');

    const readFollowState = (payload: any): boolean | null => {
        const candidates = [
            payload?.data?.data?.isFollowing, payload?.data?.isFollowing, payload?.isFollowing,
            payload?.data?.data?.following, payload?.data?.following,
        ];
        const value = candidates.find(item => typeof item === 'boolean');
        return typeof value === 'boolean' ? value : null;
    };

    useEffect(() => {
        const version = ++requestVersion.current;
        let cancelled = false;
        setHasResolvedStatus(false);
        if (!currentUser || !targetUserId || currentUserId === targetUserId) {
            setIsFollowing(false);
            setHasResolvedStatus(true);
            return () => { cancelled = true; };
        }
        const loadStatus = async () => {
            try {
                const response = await api.get(`/follows/${targetUserId}/is-following`);
                const status = readFollowState(response);
                if (status === null) throw new Error('Follow status response did not contain a boolean state');
                if (!cancelled && requestVersion.current === version) {
                    setIsFollowing(status);
                    onFollowChange?.(status);
                }
            } catch (error) {
                console.error('Failed to load follow status', error);
                // Keep the last known state; do not incorrectly reset to Follow on a network error.
            } finally {
                if (!cancelled && requestVersion.current === version) setHasResolvedStatus(true);
            }
        };
        void loadStatus();
        return () => { cancelled = true; };
    }, [targetUserId, currentUserId]);

    const handleToggle = async () => {
        if (!currentUser || !targetUserId || currentUserId === targetUserId || isLoading || !hasResolvedStatus) return;
        setIsLoading(true);
        try {
            const nextFollowing = !isFollowing;
            if (nextFollowing) await api.post(`/follows/${targetUserId}`);
            else await api.delete(`/follows/${targetUserId}`);
            // Reflect the successful mutation immediately, then reconcile with server truth.
            setIsFollowing(nextFollowing);
            onFollowChange?.(nextFollowing);
            const response = await api.get(`/follows/${targetUserId}/is-following`);
            const confirmed = readFollowState(response);
            if (confirmed === null) throw new Error('Follow status response did not contain a boolean state');
            setIsFollowing(confirmed);
            onFollowChange?.(confirmed);
        } catch (error) {
            console.error('Failed to update follow state', error);
            try {
                const response = await api.get(`/follows/${targetUserId}/is-following`);
                const confirmed = readFollowState(response);
                if (confirmed !== null) {
                    setIsFollowing(confirmed);
                    onFollowChange?.(confirmed);
                }
            } catch (refreshError) {
                console.error('Could not reconcile follow state', refreshError);
            }
            const message = (error as any)?.response?.data?.message || (error as Error)?.message || 'Please try again.';
            window.alert(`Could not update follow status: ${message}`);
        } finally {
            setIsLoading(false);
        }
    };

    if (!currentUser || !targetUserId || currentUserId === targetUserId) return null;

    // One shared visual treatment across feed cards, profile headers and every
    // other surface. Keep the legacy props in the interface for compatibility,
    // but never let a caller render a different Follow button style or size.
    const baseClasses = 'px-4 py-2 text-sm gap-1.5';
    const buttonContent = isLoading || !hasResolvedStatus
        ? <div className="w-4 h-4 border-2 border-current/30 border-t-current rounded-full animate-spin" />
        : isFollowing
            ? <><UserCheck size={16} /><span>Following</span></>
            : <><UserPlus size={16} /><span>Follow</span></>;

    const className = `inline-flex items-center justify-center whitespace-nowrap font-bold rounded-xl transition-colors border-2 ${baseClasses} ${isFollowing
        ? 'border-blue-600 bg-blue-600 text-white hover:bg-blue-700 hover:border-blue-700'
        : 'border-blue-600 bg-blue-600 text-white hover:bg-blue-700 hover:border-blue-700'} disabled:opacity-50`;

    return (
        <motion.button
            onClick={handleToggle} disabled={isLoading || !hasResolvedStatus}
            aria-pressed={isFollowing} aria-label={isFollowing ? 'Following' : 'Follow'}
            className={className}>
            {buttonContent}
        </motion.button>
    );
};
