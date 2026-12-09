import { motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { LogIn, UserPlus } from 'lucide-react';

interface TopBarProps {
  onLoginClick: () => void;
  onRegisterClick: () => void;
  showButtons?: boolean;
}

export const TopBar = ({ onLoginClick, onRegisterClick, showButtons = true }: TopBarProps) => {
  const { t } = useTranslation();
  const navigate = useNavigate();

  return (
    <motion.header
      className="fixed left-0 right-0 top-0 z-50 w-full px-3 py-3 sm:px-6 sm:py-4"
      initial={{ y: -100, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.6, ease: 'easeOut' }}
    >
      <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-2">
        <motion.div
          className="flex min-w-0 shrink items-center gap-2 sm:gap-3 cursor-pointer"
          onClick={() => navigate('/')}
          whileHover={{ scale: 1.03 }}
          whileTap={{ scale: 0.97 }}
        >
          <motion.div
            className="h-8 w-8 shrink-0 overflow-hidden rounded-full border-2 border-white shadow-lg dark:border-blue-500/30 sm:h-12 sm:w-12"
            whileHover={{ rotate: 10, scale: 1.1 }}
            transition={{ type: 'spring', stiffness: 300 }}
          >
            <img src="/icons/logo_512.png" alt="Femo Space Logo" className="h-full w-full object-cover" />
          </motion.div>
          <div className="flex min-w-0 items-baseline gap-0.5 whitespace-nowrap sm:gap-1">
            <span className="text-base font-bold tracking-tight text-blue-600 dark:text-blue-500 sm:text-2xl">Femo</span>
            <span className="text-base font-bold tracking-tight text-gray-900 dark:text-white sm:text-2xl">Space</span>
          </div>
        </motion.div>

        {showButtons && (
          <div className="flex shrink-0 items-center gap-1 sm:gap-4">
            <motion.button
              onClick={onLoginClick}
              aria-label={t('welcome.login')}
              className="flex items-center gap-1 rounded-lg px-1.5 py-2 text-xs font-medium text-gray-700 transition-colors hover:text-blue-500 dark:text-gray-300 dark:hover:text-blue-400 sm:gap-2 sm:px-4 sm:text-base"
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.96 }}
            >
              <LogIn size={18} />
              <span className="max-[390px]:hidden sm:inline">{t('welcome.login')}</span>
            </motion.button>

            <motion.button
              onClick={onRegisterClick}
              className="flex items-center gap-1 whitespace-nowrap rounded-lg bg-gradient-to-r from-blue-500 to-blue-600 px-2 py-2 text-xs font-semibold text-white shadow-lg transition-all hover:shadow-xl sm:gap-2 sm:px-6 sm:py-2.5 sm:text-base"
              whileHover={{ scale: 1.04, boxShadow: '0 10px 25px rgba(59, 130, 246, 0.4)' }}
              whileTap={{ scale: 0.96 }}
            >
              <UserPlus size={18} />
              <span>{t('welcome.register')}</span>
            </motion.button>
          </div>
        )}
      </div>
    </motion.header>
  );
};
