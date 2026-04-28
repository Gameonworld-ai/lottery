import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';

export function PurchaseModal({ open, number, price, balance, submitting, onConfirm, onClose }) {
  const insufficient = balance != null && price != null && balance < price;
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
            <h2>Confirm Ticket</h2>
            <p>You're about to lock in this number for the current round. Once purchased, no one else can claim it.</p>

            <div className="modal-number-display">{number}</div>

            <div className="modal-rows">
              <div className="modal-row">
                <span className="label">Number</span>
                <span className="value">#{number}</span>
              </div>
              <div className="modal-row">
                <span className="label">Price</span>
                <span className="value">${price}</span>
              </div>
              <div className="modal-row">
                <span className="label">Wallet Balance</span>
                <span className={`value ${insufficient ? '' : 'lime'}`}>
                  ${balance == null ? '—' : Number(balance).toFixed(2)}
                </span>
              </div>
            </div>

            {insufficient && (
              <p style={{ color: 'var(--accent-rose)', marginTop: -8 }}>
                Insufficient balance. Top up your wallet to continue.
              </p>
            )}

            <div className="modal-actions">
              <button className="btn btn-ghost" onClick={onClose} disabled={submitting}>
                Cancel
              </button>
              <button
                className="btn btn-primary"
                onClick={onConfirm}
                disabled={submitting || insufficient}
              >
                {submitting ? <span className="spinner" /> : `Confirm · $${price}`}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
