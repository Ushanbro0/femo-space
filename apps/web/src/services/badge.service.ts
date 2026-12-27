import api from '../lib/api';

export const vipService = {
    getPricing: async (accountIds: string[] = ['profile']) => {
        const { data } = await api.get('/vip/pricing', { params: { accountIds: accountIds.join(',') } });
        return data.data;
    },
    buyVip: async (durationMonths: number, paymentMethod: string, paymentUrl: string, transactionId: string, accountIds: string[] = ['profile'], proofFileUrl = '') => {
        const { data } = await api.post('/vip/buy', { durationMonths, paymentMethod, paymentUrl, proofFileUrl, proofUrl: paymentUrl || proofFileUrl, transactionId, accountIds });
        return data;
    },
    createStripeCheckout: async (durationMonths: number, accountIds: string[] = ['profile']) => {
        const { data } = await api.post('/vip/checkout/stripe', { durationMonths, accountIds });
        return data.data;
    },
    getManageableAccounts: async () => {
        const { data } = await api.get('/creator-studio/mine');
        return Array.isArray(data) ? data : [];
    },
    getStatus: async () => {
        const { data } = await api.get('/vip/status');
        return data.data;
    }
};

export const creatorService = {
    getManageableAccounts: async () => {
        const { data } = await api.get('/creator-studio/mine');
        return Array.isArray(data) ? data : [];
    },
    apply: async (formData: any) => {
        const { data } = await api.post('/creator/apply', formData);
        return data;
    },
    getMyApplication: async (accountId = 'profile') => {
        const { data } = await api.get('/creator/my-application', { params: { accountId } });
        return data.data;
    },
    // Admin methods
    getAllApplications: async (status?: string) => {
        const { data } = await api.get(`/creator/admin/applications${status ? `?status=${status}` : ''}`);
        return data.data;
    },
    approveApplication: async (id: string) => {
        const { data } = await api.post(`/creator/admin/approve/${id}`);
        return data;
    },
    rejectApplication: async (id: string, reason?: string) => {
        const { data } = await api.post(`/creator/admin/reject/${id}`, { reason });
        return data;
    }
};
