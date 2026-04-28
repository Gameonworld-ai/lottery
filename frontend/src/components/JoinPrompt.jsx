import React, { useState } from 'react';

export function JoinPrompt({ defaultUuid = '', defaultSession = '', error, onSubmit }) {
  const [uuid, setUuid] = useState(defaultUuid);
  const [gameSessionUuid, setGameSessionUuid] = useState(defaultSession);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!uuid || !gameSessionUuid) return;
    onSubmit({ uuid: uuid.trim(), gameSessionUuid: gameSessionUuid.trim() });
  };

  return (
    <div className="center-stage">
      <div className="center-card">
        <h1>Join a Game Room</h1>
        <p>
          Use a join link from <code style={{ color: 'var(--accent-cyan)' }}>/api/createRoomV2</code>
          {' '}or paste your session credentials below. Players are pre-registered server-side;
          everyone with the same <strong>Game Session UUID</strong> shares the same room.
        </p>
        {error && (
          <div
            style={{
              padding: '12px 14px',
              borderRadius: 12,
              background: 'rgba(255,77,109,0.12)',
              border: '1px solid rgba(255,77,109,0.4)',
              color: 'var(--accent-rose)',
              marginBottom: 16,
              fontSize: 13,
            }}
          >
            {error}
          </div>
        )}
        <form onSubmit={handleSubmit}>
          <div className="input-row">
            <label>Player UUID</label>
            <input
              value={uuid}
              onChange={(e) => setUuid(e.target.value)}
              placeholder="session_id_1"
              autoComplete="off"
            />
          </div>
          <div className="input-row">
            <label>Game Session UUID</label>
            <input
              value={gameSessionUuid}
              onChange={(e) => setGameSessionUuid(e.target.value)}
              placeholder="cxcsvx"
              autoComplete="off"
            />
          </div>
          <button
            className="btn btn-primary"
            type="submit"
            disabled={!uuid || !gameSessionUuid}
            style={{ marginTop: 14 }}
          >
            Enter Game
          </button>
        </form>
      </div>
    </div>
  );
}
