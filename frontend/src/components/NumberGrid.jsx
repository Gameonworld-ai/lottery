import React, { useEffect, useState } from 'react';

function NumberTile({ tile, currentUuid, isPending, isFlash, onSelect }) {
  const isMine = tile.purchased && tile.owner?.uuid === currentUuid;
  const isLocked = tile.purchased && !isMine;
  const className = [
    'number-tile',
    isMine ? 'mine' : '',
    isLocked ? 'locked' : '',
    isFlash ? 'flash' : '',
    isPending ? 'pending' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const ariaLabel = tile.purchased
    ? `Number ${tile.number} taken by ${tile.owner?.name || 'another player'}`
    : `Number ${tile.number}, $${tile.price}`;

  return (
    <button
      type="button"
      className={className}
      disabled={tile.purchased || isPending}
      onClick={() => onSelect(tile)}
      aria-label={ariaLabel}
    >
      <span>{tile.number}</span>
      {tile.purchased && tile.owner?.name && (
        <span className="tile-owner">{isMine ? 'YOU' : tile.owner.name.split(' ')[0]}</span>
      )}
    </button>
  );
}

export function NumberGrid({ numbers, currentUuid, pendingNumbers, recentlyPurchased, onSelect }) {
  const [flashing, setFlashing] = useState(new Set());

  useEffect(() => {
    if (recentlyPurchased == null) return undefined;
    setFlashing((prev) => new Set(prev).add(recentlyPurchased));
    const id = setTimeout(() => {
      setFlashing((prev) => {
        const cloned = new Set(prev);
        cloned.delete(recentlyPurchased);
        return cloned;
      });
    }, 1000);
    return () => clearTimeout(id);
  }, [recentlyPurchased]);

  return (
    <section className="grid-panel">
      <div className="grid-header">
        <h2 className="grid-title">Pick your number</h2>
        <div className="legend">
          <span className="legend-item"><span className="legend-swatch" /> Available</span>
          <span className="legend-item"><span className="legend-swatch mine" /> Yours</span>
          <span className="legend-item"><span className="legend-swatch locked" /> Taken</span>
        </div>
      </div>
      <div className="number-grid">
        {(numbers || []).map((tile) => (
          <NumberTile
            key={tile.number}
            tile={tile}
            currentUuid={currentUuid}
            isPending={pendingNumbers?.has(tile.number)}
            isFlash={flashing.has(tile.number)}
            onSelect={onSelect}
          />
        ))}
      </div>
    </section>
  );
}
