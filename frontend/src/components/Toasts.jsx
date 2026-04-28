import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';

const ICONS = { success: '✓', error: '!', info: 'i' };

export function Toasts({ toasts, onDismiss }) {
  return (
    <div className="toast-stack">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            className={`toast ${t.type}`}
            initial={{ opacity: 0, y: 12, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.95 }}
            onClick={() => onDismiss(t.id)}
          >
            <div className="toast-icon">{ICONS[t.type] || 'i'}</div>
            <div>
              {t.title && <div style={{ fontWeight: 600 }}>{t.title}</div>}
              <div className="soft" style={{ fontSize: 13 }}>{t.message}</div>
            </div>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
