import api from '../lib/api';

export interface UpdateProfileData {
    displayName?: string;
    username?: string;
    bio?: string;
    website?: string;
    location?: string;
    birthday?: string;
    gender?: string;
    privacy?: {
        profileVisibility: 'public' | 'followers' | 'private';
        showFollowersCount: boolean;
        showFollowingCount: boolean;
    };
    publicEmail?: string;
    phone?: string;
    avatarUrl?: string;
    coverUrl?: string;
    city?: string;
    skills?: string[];
    socials?: Record<string, string>;
    skillsPublic?: boolean;
    fieldVisibility?: Record<string, boolean>;
}

export const profileService = {
    getProfile: async (username: string) => {
        const { data } = await api.get(`/users/profile/${username}`);
        return data;
    },

    updateProfile: async (profileData: UpdateProfileData) => {
        const payload: Record<string, any> = {};
        if (profileData.username !== undefined) payload.username = profileData.username;
        if (profileData.bio !== undefined) payload['profile.bio'] = profileData.bio;
        if (profileData.city !== undefined) payload['profile.city'] = profileData.city;
        if (profileData.website !== undefined) payload.website = profileData.website;
        if (profileData.publicEmail !== undefined) payload.publicEmail = profileData.publicEmail;
        if (profileData.phone !== undefined) payload.phoneNumber = profileData.phone;
        if (profileData.avatarUrl !== undefined) payload['profile.avatarUrl'] = profileData.avatarUrl;
        if (profileData.coverUrl !== undefined) payload['profile.coverImage'] = profileData.coverUrl;
        if (profileData.skills !== undefined) payload['profile.skills'] = profileData.skills;
        if (profileData.socials !== undefined) payload['profile.socials'] = profileData.socials;
        if (profileData.skillsPublic !== undefined) payload['profile.skillsPublic'] = profileData.skillsPublic;
        if (profileData.fieldVisibility !== undefined) payload['profile.fieldVisibility'] = profileData.fieldVisibility;
        const { data } = await api.patch('/users/me/profile', payload);
        return data?.data ?? data;
    },

    uploadAvatar: async (file: File) => {
        const formData = new FormData();
        formData.append('file', file);
        const { data } = await api.post('/users/avatar', formData, {
            headers: {
                'Content-Type': 'multipart/form-data',
            },
        });
        return data?.data?.avatarUrl || data?.avatarUrl || data.url;
    },

    uploadCover: async (file: File) => {
        const formData = new FormData();
        formData.append('file', file);
        const { data } = await api.post('/users/cover', formData, {
            headers: {
                'Content-Type': 'multipart/form-data',
            },
        });
        return data?.data?.coverUrl || data?.coverUrl || data.url;
    }
};
