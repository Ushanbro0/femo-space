import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';

interface AuthWizardProps {
    isOpen: boolean;
    onClose: () => void;
    onSwitchMode: () => void;
}

/**
 * Legacy modal registration wizard retired.
 * The only supported registration route is the server-verified flow.
 */
export const AuthWizard = ({ isOpen, onClose, onSwitchMode: _onSwitchMode }: AuthWizardProps) => {
    const navigate = useNavigate();

    useEffect(() => {
        if (!isOpen) return;
        onClose();
        navigate('/auth/register/step1', { replace: true });
    }, [isOpen, onClose, navigate]);

    return null;
};
