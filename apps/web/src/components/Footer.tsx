import { motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { LanguageTrigger } from './LanguageSelector';
import { useNavigate } from 'react-router-dom';
import clsx from 'clsx';

interface FooterProps {
  onLanguageClick?: () => void;
  onContactClick?: () => void;
  isAuth?: boolean;
}

export const Footer = ({ onLanguageClick, onContactClick, isAuth = false }: FooterProps) => {
  const { t } = useTranslation();
  const navigate = useNavigate();

  return (
    <motion.footer
      className={clsx(
        "relative z-20 mt-8 w-full shrink-0 px-4 pb-5 pt-3 sm:mt-auto sm:px-6 sm:py-6",
        isAuth ? "mt-auto" : "mt-auto"
      )}
      initial={{ y: 30, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.6, ease: 'easeOut', delay: 0.2 }}
    >
      <div className="mx-auto w-full max-w-7xl">
        <div className="flex flex-col items-center justify-center gap-3 sm:flex-row sm:justify-between sm:gap-4">
          {!isAuth && (
            <motion.p
              className="text-center text-xs text-gray-400 sm:text-sm"
              whileHover={{ scale: 1.03 }}
            >
              {t('footer.copyright')}
            </motion.p>
          )}

          <div className={clsx("flex flex-wrap items-center justify-center gap-x-5 gap-y-2", isAuth && "flex-1")}>
            <motion.button
              className="text-xs font-medium text-gray-400 transition-colors hover:text-blue-400 sm:text-sm"
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={onContactClick}
            >
              {t('footer.contact')}
            </motion.button>
            <motion.button
              className="text-xs font-semibold text-blue-300 transition-colors hover:text-blue-200 sm:text-sm"
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={() => navigate('/help')}
            >
              Help Center
            </motion.button>
            <motion.button
              className="text-xs font-medium text-gray-400 transition-colors hover:text-blue-400 sm:text-sm"
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={() => navigate('/terms')}
            >
              {t('footer.terms')}
            </motion.button>
            <motion.button
              className="text-xs font-medium text-gray-400 transition-colors hover:text-blue-400 sm:text-sm"
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={() => navigate('/privacy')}
            >
              {t('footer.privacy')}
            </motion.button>
          </div>

          <div className="flex items-center justify-center">
            <LanguageTrigger onClick={onLanguageClick || (() => {})} />
          </div>
        </div>
      </div>
    </motion.footer>
  );
};
