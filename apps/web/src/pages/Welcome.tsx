import { useState } from 'react';
import { motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';

import { ContactModal } from '../components/ContactModal';
import { AnimatedBackground } from '../components/AnimatedBackground';
import { LoginModal } from '../components/auth/LoginModal';
import { AuthWizard } from '../components/auth/AuthWizard';
import { LanguageSelector } from '../components/LanguageSelector';
import { ForgotPasswordModal } from '../components/auth/ForgotPasswordModal';
import { TopBar } from '../components/TopBar';
import { Footer } from '../components/Footer';

export const Welcome = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();

  const [isLoginOpen, setIsLoginOpen] = useState(false);
  const [isRegisterOpen, setIsRegisterOpen] = useState(false);
  const [isForgotPasswordOpen, setIsForgotPasswordOpen] = useState(false);
  const [showLanguageSelector, setShowLanguageSelector] = useState(false);
  const [showContactModal, setShowContactModal] = useState(false);

  return (
    <div className="relative flex min-h-screen min-h-[100svh] w-full flex-col overflow-x-hidden bg-[#0f172a] dark">
      <AnimatedBackground />

      <TopBar
        onLoginClick={() => navigate('/auth/login')}
        onRegisterClick={() => navigate('/auth/register')}
      />

      <main className="relative z-10 flex w-full flex-none items-start justify-center px-4 pb-10 pt-24 sm:flex-1 sm:items-center sm:px-6 sm:pb-8 sm:pt-24">
        <div className="mx-auto w-full max-w-4xl text-center">
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8 }}
            className="mb-6 flex justify-center sm:mb-8"
          >
            <img
              src="/icons/Favicon.png"
              alt="Femo Space"
              className="h-16 w-16 object-contain drop-shadow-[0_0_15px_rgba(59,130,246,0.5)] sm:h-20 sm:w-20"
            />
          </motion.div>

          <motion.h1
            className="mb-5 bg-gradient-to-r from-blue-400 via-purple-400 to-blue-400 bg-clip-text text-4xl font-bold leading-tight text-transparent sm:mb-6 sm:text-6xl md:text-7xl lg:text-8xl"
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.2 }}
          >
            {t('welcome.title')}
          </motion.h1>

          <motion.p
            className="mb-8 text-base font-light text-gray-300 sm:mb-12 sm:text-xl md:text-2xl lg:text-3xl"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.4 }}
          >
            {t('welcome.tagline')}
          </motion.p>

          <motion.div
            className="flex flex-col flex-wrap items-center justify-center gap-4 sm:flex-row"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.6 }}
          >
            <motion.button
              onClick={() => navigate('/auth/login')}
              className="min-h-14 w-full min-w-0 rounded-xl border border-white/20 bg-white/10 px-8 py-4 font-semibold text-white shadow-lg backdrop-blur-md transition-all hover:shadow-xl sm:w-auto sm:min-w-[200px]"
              whileHover={{ scale: 1.03, y: -2, backgroundColor: 'rgba(255,255,255,0.15)' }}
              whileTap={{ scale: 0.97 }}
            >
              {t('welcome.login')}
            </motion.button>

            <motion.button
              onClick={() => navigate('/auth/register')}
              className="min-h-14 w-full min-w-0 rounded-xl bg-gradient-to-r from-blue-500 to-blue-600 px-8 py-4 font-semibold text-white shadow-lg transition-all hover:shadow-xl sm:w-auto sm:min-w-[200px]"
              whileHover={{ scale: 1.03, y: -2, boxShadow: '0 20px 40px rgba(59, 130, 246, 0.4)' }}
              whileTap={{ scale: 0.97 }}
            >
              {t('welcome.register')}
            </motion.button>
          </motion.div>
        </div>
      </main>

      <Footer
        onLanguageClick={() => setShowLanguageSelector(true)}
        onContactClick={() => setShowContactModal(true)}
      />

      <LoginModal
        isOpen={isLoginOpen}
        onClose={() => setIsLoginOpen(false)}
        onSwitchToRegister={() => {
          setIsLoginOpen(false);
          setIsRegisterOpen(true);
        }}
        onForgotPassword={() => {
          setIsLoginOpen(false);
          setIsForgotPasswordOpen(true);
        }}
      />

      <AuthWizard
        isOpen={isRegisterOpen}
        onClose={() => setIsRegisterOpen(false)}
        onSwitchMode={() => {
          setIsRegisterOpen(false);
          setIsLoginOpen(true);
        }}
      />

      <ForgotPasswordModal
        isOpen={isForgotPasswordOpen}
        onClose={() => setIsForgotPasswordOpen(false)}
        onBackToLogin={() => {
          setIsForgotPasswordOpen(false);
          setIsLoginOpen(true);
        }}
      />

      {showLanguageSelector && (
        <LanguageSelector onClose={() => setShowLanguageSelector(false)} />
      )}
      {showContactModal && (
        <ContactModal onClose={() => setShowContactModal(false)} />
      )}
    </div>
  );
};
