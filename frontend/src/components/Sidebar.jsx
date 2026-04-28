import React, { useEffect, useState } from 'react';
import { initials } from '../utils/url';
import { getHistory } from '../services/api';

function PlayerRow({ player, isYou }) {
  return (
    <div className={`player-row ${isYou ? 'you' : ''}`}>
      <div className="player-avatar">
        {player.profileImage ? <img src={player.profileImage} alt={player.name} /> : initials(player.name)}
      </div>
      <div className="player-name">{player.name || 'Player'}</div>
      {isYou && <span className="player-tag">You</span>}
    </div>
  );
}

function WinnerRow({ record, currentUuid, profileImage }) {
  const isYou = record.winnerUuid === currentUuid;
  return (
    <div className={`player-row ${isYou ? 'you' : ''}`} style={{ justifyContent: 'space-between', padding: '10px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 }}>
        <div className="player-avatar">
          {profileImage ? <img src={profileImage} alt={record.winnerName} /> : initials(record.winnerName)}
        </div>
        <div className="player-name" style={{ display: 'flex', flexDirection: 'column' }}>
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{record.winnerName || 'Unknown'}</span>
          <span style={{ fontSize: 11, color: 'var(--ink-mute)', marginTop: 2 }}>
            Won ${record.poolAmount}
          </span>
        </div>
      </div>
      <div style={{ fontSize: 16, fontWeight: 800, color: 'var(--accent-lime)' }}>
        #{record.winningNumber}
      </div>
    </div>
  );
}

export function Sidebar({ user, numbers, players, gameSessionUuid, roundId }) {
  const [history, setHistory] = useState([]);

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
  (numbers || []).forEach(n => {
    if (n.purchased && n.owner) {
      const enrichedOwner = { ...n.owner, profileImage: playerMap.get(n.owner.uuid)?.profileImage };
      bettorsMap.set(n.owner.uuid, enrichedOwner);
    }
  });
  const bettors = Array.from(bettorsMap.values());

  return (
    <aside className="sidebar">
      <div className="panel">
        <div className="panel-title">Active Players · {bettors.length}</div>
        <div className="players-list">
          {bettors.map((p) => (
            <PlayerRow key={p.uuid} player={p} isYou={p.uuid === user?.uuid} />
          ))}
          {bettors.length === 0 && (
            <div className="muted" style={{ fontSize: 13, color: 'var(--ink-mute)' }}>No bets placed yet</div>
          )}
        </div>
      </div>

      <div className="panel">
        <div className="panel-title">Past Winners</div>
        <div className="players-list">
          {history.map((record) => (
            <WinnerRow key={record._id || record.roundId} record={record} currentUuid={user?.uuid} profileImage={playerMap.get(record.winnerUuid)?.profileImage} />
          ))}
          {history.length === 0 && (
            <div className="muted" style={{ fontSize: 13, color: 'var(--ink-mute)' }}>No past winners yet</div>
          )}
        </div>
      </div>
    </aside>
  );
}
