import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { initials } from '../utils/url';
import { getHistory } from '../services/api';
import { useT } from '../i18n/index.jsx';
import { Money } from '../currency/Money.jsx';

function PlayerRow({ player, isYou, purchasedNumbers }) {
  const t = useT();
  return (
    <div className={`player-row ${isYou ? 'you' : ''}`} style={{ flexWrap: 'wrap', gap: 8 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 }}>
        <div className="player-avatar">
          {player.profileImage ? <img src={player.profileImage} alt={player.name} /> : initials(player.name)}
        </div>
        <div className="player-name">{player.name || t('sidebar.player')}</div>
        {isYou && <span className="player-tag">{t('common.you')}</span>}
      </div>
      {purchasedNumbers && purchasedNumbers.length > 0 && (
        <div className="player-numbers">
          {purchasedNumbers.map((num) => (
            <span key={num} className="player-number-pill">
              {String(num).padStart(2, '0')}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function WinnerRow({ record, currentUuid, profileImage, goldCoin }) {
  const t = useT();
  // A number was drawn but nobody held it (open draw mode).
  if (!record.winnerUuid) {
    return (
      <div className="player-row" style={{ justifyContent: 'space-between', padding: '10px', opacity: 0.7 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 }}>
          <div className="player-avatar">–</div>
          <div className="player-name" style={{ display: 'flex', flexDirection: 'column' }}>
            <span>{t('winner.noWinner')}</span>
            <span style={{ fontSize: 11, color: 'var(--ink-mute)', marginTop: 2 }}>
              {t('sidebar.winningNumber', { number: record.winningNumber })}
            </span>
          </div>
        </div>
        <div style={{ fontSize: 14, fontWeight: 800, color: 'var(--ink-mute)', flexShrink: 0 }}>—</div>
      </div>
    );
  }
  const isYou = record.winnerUuid === currentUuid;
  return (
    <div className={`player-row ${isYou ? 'you' : ''}`} style={{ justifyContent: 'space-between', padding: '10px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 }}>
        <div className="player-avatar">
          {profileImage ? <img src={profileImage} alt={record.winnerName} /> : initials(record.winnerName)}
        </div>
        <div className="player-name" style={{ display: 'flex', flexDirection: 'column' }}>
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {record.winnerName || t('sidebar.unknown')}
            {isYou && <span className="player-tag" style={{ marginLeft: 8 }}>{t('common.you')}</span>}
          </span>
          <span style={{ fontSize: 11, color: 'var(--ink-mute)', marginTop: 2 }}>
            {t('sidebar.winningNumber', { number: record.winningNumber })}
          </span>
        </div>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 14, fontWeight: 800, color: 'var(--accent-lime)', flexShrink: 0 }}>
        <Money amount={record.poolAmount} lkr={record.prizeLkr || null} goldCoin={goldCoin} />
      </div>
    </div>
  );
}

function ListPopup({ open, title, onClose, children }) {
  const t = useT();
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
            style={{ maxHeight: '70vh', display: 'flex', flexDirection: 'column' }}
          >
            <h2 style={{ marginBottom: 12, flexShrink: 0 }}>{title}</h2>
            <div style={{ flex: 1, overflowY: 'auto', marginBottom: 16, scrollbarWidth: 'none', msOverflowStyle: 'none' }}>
              {children}
            </div>
            <div className="modal-actions" style={{ justifyContent: 'flex-end', flexShrink: 0 }}>
              <button className="btn btn-ghost" onClick={onClose}>{t('common.close')}</button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function Sidebar({ user, numbers, players, gameSessionUuid, roundId }) {
  const t = useT();
  const [history, setHistory] = useState([]);
  const [openSheet, setOpenSheet] = useState(null);

  useEffect(() => {
    if (!gameSessionUuid) return;
    getHistory(gameSessionUuid)
      .then(setHistory)
      .catch(err => console.error('Failed to fetch history', err));
  }, [gameSessionUuid, roundId]);

  const playerMap = new Map();
  (players || []).forEach(p => {
    if (p && p.uuid) playerMap.set(p.uuid, p);
  });

  const bettorsMap = new Map();
  const numbersByUser = new Map();
  (numbers || []).forEach(n => {
    if (n.purchased && n.owner) {
      const uuid = n.owner.uuid;
      const enrichedOwner = { ...n.owner, profileImage: playerMap.get(uuid)?.profileImage };
      bettorsMap.set(uuid, enrichedOwner);
      if (!numbersByUser.has(uuid)) numbersByUser.set(uuid, []);
      numbersByUser.get(uuid).push(Number(n.number));
    }
  });
  // Sort each user's numbers
  numbersByUser.forEach((nums) => nums.sort((a, b) => a - b));
  const bettors = Array.from(bettorsMap.values());

  const playersListNode = (
    <div className="players-list">
      {bettors.map((p) => (
        <PlayerRow
          key={p.uuid}
          player={p}
          isYou={p.uuid === user?.uuid}
          purchasedNumbers={numbersByUser.get(p.uuid)}
        />
      ))}
      {bettors.length === 0 && (
        <div className="muted" style={{ fontSize: 13, color: 'var(--ink-mute)' }}>{t('sidebar.noBets')}</div>
      )}
    </div>
  );

  // Rounds with a winner, plus open draws that landed on an unsold number.
  // Voided rounds and rounds with no tickets have no winningNumber and stay hidden.
  const pastWinners = history.filter((record) => record.winnerUuid || record.winningNumber != null);
  const winnersListNode = (
    <div className="players-list">
      {pastWinners.map((record) => (
        <WinnerRow
          key={record._id || record.roundId}
          record={record}
          currentUuid={user?.uuid}
          profileImage={playerMap.get(record.winnerUuid)?.profileImage}
          goldCoin={Boolean(record.goldCoin)}
        />
      ))}
      {pastWinners.length === 0 && (
        <div className="muted" style={{ fontSize: 13, color: 'var(--ink-mute)' }}>{t('sidebar.noWinners')}</div>
      )}
    </div>
  );

  return (
    <>
      <aside className="sidebar sidebar-desktop">
        <div className="panel">
          <div className="panel-title">{t('sidebar.activePlayers')} · {bettors.length}</div>
          {playersListNode}
        </div>

        <div className="panel">
          <div className="panel-title">{t('sidebar.pastWinners')}</div>
          {winnersListNode}
        </div>
      </aside>

      <div className="mobile-shortcuts">
        <button
          type="button"
          className="mobile-shortcut-btn"
          onClick={() => setOpenSheet('players')}
        >
          <span>{t('sidebar.activePlayers')}</span>
          <span className="mobile-shortcut-badge">{bettors.length}</span>
        </button>
        <button
          type="button"
          className="mobile-shortcut-btn"
          onClick={() => setOpenSheet('winners')}
        >
          <span>{t('sidebar.pastWinners')}</span>
          <span className="mobile-shortcut-badge">{pastWinners.length}</span>
        </button>
      </div>

      <ListPopup
        open={openSheet === 'players'}
        title={`${t('sidebar.activePlayers')} · ${bettors.length}`}
        onClose={() => setOpenSheet(null)}
      >
        {playersListNode}
      </ListPopup>

      <ListPopup
        open={openSheet === 'winners'}
        title={t('sidebar.pastWinners')}
        onClose={() => setOpenSheet(null)}
      >
        {winnersListNode}
      </ListPopup>
    </>
  );
}
