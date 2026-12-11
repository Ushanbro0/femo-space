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
        const syncFollowState = (event: Event) => {
            const detail = (event as CustomEvent<{ userId: string; isFollowing: boolean }>).detail;
            if (detail?.userId === targetUserId && typeof detail.isFollowing === 'boolean') {
                setIsFollowing(detail.isFollowing);
            }
        };
        window.addEventListener('femo:follow-state', syncFollowState);
        return () => window.removeEventListener('femo:follow-state', syncFollowState);
    }, [targetUserId]);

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
                const response = await api.get(`/follows/${targetUserId}/is-following`, { params: { _t: Date.now() }, headers: { 'Cache-Control': 'no-cache' } });
                const status = readFollowState(response);
                if (status === null) throw new Error('Follow status response did not contain a boolean state');
                if (!cancelled && requestVersion.current === version) {
                    setIsFollowing(status);
                    onFollowChange?.(status);
                    window.dispatchEvent(new CustomEvent('femo:follow-state', { detail: { userId: targetUserId, isFollowing: status } }));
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
            window.dispatchEvent(new CustomEvent('femo:follow-state', { detail: { userId: targetUserId, isFollowing: nextFollowing } }));
            const response = await api.get(`/follows/${targetUserId}/is-following`, { params: { _t: Date.now() }, headers: { 'Cache-Control': 'no-cache' } });
            const confirmed = readFollowState(response);
            if (confirmed === null) throw new Error('Follow status response did not contain a boolean state');
            setIsFollowing(confirmed);
            onFollowChange?.(confirmed);
            window.dispatchEvent(new CustomEvent('femo:follow-state', { detail: { userId: targetUserId, isFollowing: confirmed } }));
        } catch (error) {
            console.error('Failed to update follow state', error);
            try {
                const response = await api.get(`/follows/${targetUserId}/is-following`);
                const confirmed = readFollowState(response);
                if (confirmed !== null) {
                    setIsFollowing(confirmed);
                    onFollowChange?.(confirmed);
                    window.dispatchEvent(new CustomEvent('femo:follow-state', { detail: { userId: targetUserId, isFollowing: confirmed } }));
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

    // Profile keeps its original solid treatment; feed/video cards keep
    // the compact outline treatment. Both use the same state and API logic.
    const baseClasses = size === 'sm' ? 'px-3 py-1.5 text-xs gap-1' : size === 'lg' ? 'px-6 py-3 text-base gap-2' : 'px-4 py-2 text-sm gap-1.5';
    const buttonContent = isLoading || !hasResolvedStatus
        ? <div className="w-4 h-4 border-2 border-current/30 border-t-current rounded-full animate-spin" />
        : isFollowing
            ? <><UserCheck size={16} /><span>Following</span></>
            : <><UserPlus size={16} /><span>Follow</span></>;

    const className = variant === 'outline'
        ? `inline-flex items-center justify-center whitespace-nowrap font-bold rounded-xl transition-all border-2 ${baseClasses} ${isFollowing
            ? 'border-blue-500 text-blue-500 hover:bg-blue-50 dark:hover:bg-blue-900/20'
            : 'border-gray-300 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:border-blue-500 hover:text-blue-500'} disabled:opacity-50`
        : `inline-flex items-center justify-center whitespace-nowrap font-bold rounded-xl transition-all ${baseClasses} ${isFollowing
            ? 'bg-gray-200 dark:bg-gray-700 text-gray-800 dark:text-gray-200 hover:bg-gray-300 dark:hover:bg-gray-600'
            : 'bg-blue-600 hover:bg-blue-700 text-white shadow-lg shadow-blue-500/30'} disabled:opacity-50`;

    return (
        <motion.button
            onClick={handleToggle} disabled={isLoading || !hasResolvedStatus}
            aria-pressed={isFollowing} aria-label={isFollowing ? 'Following' : 'Follow'}
            className={className}>
            {buttonContent}
        </motion.button>
    );
};
