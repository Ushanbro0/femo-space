import api from '../lib/api';

export const KYCStatus = {
    NOT_STARTED: 'NOT_STARTED',
    PENDING: 'PENDING',
    DOCUMENTS_SUBMITTED: 'DOCUMENTS_SUBMITTED',
    ADDITIONAL_DOCUMENTS_REQUESTED: 'ADDITIONAL_DOCUMENTS_REQUESTED',
    IN_REVIEW: 'IN_REVIEW',
    APPROVED: 'APPROVED',
    REJECTED: 'REJECTED',
    REQUIRES_RESUBMISSION: 'REQUIRES_RESUBMISSION',
} as const;

export type KYCStatusType = typeof KYCStatus[keyof typeof KYCStatus];

export const KYCLevel = {
    LEVEL_1: 1,
    LEVEL_2: 2,
    LEVEL_3: 3,
    LEVEL_4: 4,
} as const;

export type KYCLevelType = typeof KYCLevel[keyof typeof KYCLevel];

export interface KYCProfile {
    status: KYCStatusType;
    level: KYCLevelType;
    riskScore: number;
    rejectionReason?: string;
    extractedData?: {
        fullName?: string;
        dob?: string;
        country?: string;
    };
    documents?: { _id?: string; type: string; status?: string; uploadedAt?: string; originalName?: string }[];
    requestedDocuments?: string[];
    requestReason?: string;
    requestStatus?: string;
}

export const kycService = {
    getProfile: async (): Promise<KYCProfile> => {
        const response = await api.get('/kyc/profile');
        return response.data;
    },

    submitLevel1: async (data: { fullName: string; dob: string; country: string }) => {
        const response = await api.post('/kyc/level1', data);
        return response.data;
    },

    uploadDocument: async (type: string, file: File) => {
        const formData = new FormData();
        formData.append('file', file);
        // Do not set Content-Type manually in the browser. Axios must generate
        // the multipart boundary so NestJS/Multer can parse the uploaded file.
        const response = await api.post(`/kyc/document/${encodeURIComponent(type)}`, formData, {
            timeout: 60000,
        });
        return response.data;
    },

    submitLiveness: async (data: { blink: boolean; smile: boolean; headTurn: boolean; faceMatchScore: number }) => {
        const response = await api.post('/kyc/liveness', data);
        return response.data;
    },
};
