import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useT } from '../i18n/index.jsx';
import { Money } from '../currency/Money.jsx';
import { useCurrency } from '../currency/index.jsx';

export function PurchaseModal({ open, number, price, balance, submitting, onConfirm, onClose }) {
  const t = useT();
  const { fmt } = useCurrency();
  const free = !price;
  const insufficient = !free && balance != null && balance < price;
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="modal-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            className="modal"
            initial={{ y: 30, opacity: 0, scale: 0.96 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 20, opacity: 0, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 320, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
          >
            <h2>{t('purchase.confirmTicket')}</h2>
            <p>{t('purchase.description')}</p>

            <div className="modal-number-display">{number}</div>

            <div className="modal-rows">
              <div className="modal-row">
                <span className="label">{t('purchase.number')}</span>
                <span className="value">#{number}</span>
              </div>
              <div className="modal-row">
                <span className="label">{t('purchase.price')}</span>
                <span className="value">{free ? t('purchase.free') : <Money amount={price} />}</span>
              </div>
              <div className="modal-row">
                <span className="label">{t('purchase.walletBalance')}</span>
                <span className={`value ${insufficient ? '' : 'lime'}`}>
                  <Money amount={balance} />
                </span>
              </div>
            </div>

            {insufficient && (
              <p style={{ color: 'var(--accent-rose)', marginTop: -8 }}>
                {t('purchase.insufficientBalance')}
              </p>
            )}

            <div className="modal-actions">
              <button className="btn btn-ghost" onClick={onClose} disabled={submitting}>
                {t('common.cancel')}
              </button>
              <button
                className="btn btn-primary"
                onClick={onConfirm}
                disabled={submitting || insufficient}
              >
                {submitting ? <span className="spinner" /> : (free ? t('purchase.confirmFree') : t('purchase.confirmWithPrice', { price: fmt(price) }))}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
