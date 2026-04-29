import React, { useEffect, useMemo, useRef, useState } from 'react';

const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

function DigitTile({ digit, selected, disabled, mine, locked, isPending, isFlash, onClick }) {
  const className = [
    'number-tile',
    'digit-tile',
    selected ? 'selected' : '',
    mine ? 'mine' : '',
    locked ? 'locked' : '',
    isFlash ? 'flash' : '',
    isPending ? 'pending' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button
      type="button"
      className={className}
      disabled={disabled}
      onClick={onClick}
      style={{
        opacity: disabled && !selected ? 0.35 : 1,
        cursor: disabled ? 'not-allowed' : 'pointer',
        outline: selected ? '3px solid #ff3b00' : 'none',
      }}
    >
      <span>{digit}</span>
    </button>
  );
}

export function NumberGrid({ numbers, currentUuid, pendingNumbers, recentlyPurchased, onSelect }) {
  const [tens, setTens] = useState(null);
  const [ones, setOnes] = useState(null);
  const [flashing, setFlashing] = useState(new Set());
  const selectionTimerRef = useRef(null);

  useEffect(() => () => clearTimeout(selectionTimerRef.current), []);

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

  const tilesByNumber = useMemo(() => {
    const map = new Map();
    (numbers || []).forEach((t) => map.set(Number(t.number), t));
    return map;
  }, [numbers]);

  const myNumbers = useMemo(
    () =>
      (numbers || [])
        .filter((t) => t.purchased && t.owner?.uuid === currentUuid)
        .map((t) => Number(t.number))
        .sort((a, b) => a - b),
    [numbers, currentUuid],
  );

  const getTile = (t, o) => tilesByNumber.get(t * 10 + o);

  const isTensDisabled = (t) => {
    if (ones != null) {
      const tile = getTile(t, ones);
      return !tile || tile.purchased || pendingNumbers?.has(tile.number);
    }
    return DIGITS.every((o) => {
      const tile = getTile(t, o);
      return !tile || tile.purchased;
    });
  };

  const isOnesDisabled = (o) => {
    if (tens == null) return true;
    const tile = getTile(tens, o);
    return !tile || tile.purchased || pendingNumbers?.has(tile.number);
  };

  const isTensMine = (t) => {
    if (ones == null) return false;
    const tile = getTile(t, ones);
    return tile?.purchased && tile?.owner?.uuid === currentUuid;
  };

  const isOnesMine = (o) => {
    if (tens == null) return false;
    const tile = getTile(tens, o);
    return tile?.purchased && tile?.owner?.uuid === currentUuid;
  };

  const isTensLocked = (t) => {
    if (ones == null) return false;
    const tile = getTile(t, ones);
    return tile?.purchased && tile?.owner?.uuid !== currentUuid;
  };

  const isOnesLocked = (o) => {
    if (tens == null) return false;
    const tile = getTile(tens, o);
    return tile?.purchased && tile?.owner?.uuid !== currentUuid;
  };

  const flashesFor = (digit, place) =>
    [...flashing].some((n) =>
      place === 'tens' ? Math.floor(n / 10) === digit : n % 10 === digit,
    );

  const pendingFor = (digit, place) => {
    if (!pendingNumbers) return false;
    const partner = place === 'tens' ? ones : tens;
    if (partner == null) return false;
    const num = place === 'tens' ? digit * 10 + partner : partner * 10 + digit;
    return pendingNumbers.has(num);
  };

  const scheduleConfirm = (tile, newTens, newOnes) => {
    clearTimeout(selectionTimerRef.current);
    setTens(newTens);
    setOnes(newOnes);
    selectionTimerRef.current = setTimeout(() => {
      onSelect(tile);
      setTens(null);
      setOnes(null);
    }, 500);
  };

  const handleTensClick = (d) => {
    if (tens === d) {
      clearTimeout(selectionTimerRef.current);
      setTens(null);
      return;
    }
    if (ones != null) {
      const tile = getTile(d, ones);
      if (tile && !tile.purchased && !pendingNumbers?.has(tile.number)) {
        scheduleConfirm(tile, d, ones);
        return;
      }
    }
    clearTimeout(selectionTimerRef.current);
    setTens(d);
  };

  const handleOnesClick = (d) => {
    if (ones === d) {
      clearTimeout(selectionTimerRef.current);
      setOnes(null);
      return;
    }
    if (tens != null) {
      const tile = getTile(tens, d);
      if (tile && !tile.purchased && !pendingNumbers?.has(tile.number)) {
        scheduleConfirm(tile, tens, d);
        return;
      }
    }
    clearTimeout(selectionTimerRef.current);
    setOnes(d);
  };

  const previewNumber = `${tens == null ? '_' : tens}${ones == null ? '_' : ones}`;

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

      <div
        style={{
          textAlign: 'center',
          fontSize: 'clamp(36px, 5vw, 56px)',
          fontWeight: 800,
          letterSpacing: 8,
          margin: '8px 0 20px',
          color: '#ff3b00',
        }}
      >
        {previewNumber}
      </div>

      <div style={{ fontSize: 12, fontWeight: 600, letterSpacing: 1.5, textTransform: 'uppercase', color: '#64748b', marginBottom: 6 }}>
        Tens
      </div>
      <div className="number-grid" style={{ gridTemplateColumns: 'repeat(10, minmax(0, 1fr))', marginBottom: 18 }}>
        {DIGITS.map((d) => (
          <DigitTile
            key={`t-${d}`}
            digit={d}
            selected={tens === d}
            disabled={isTensDisabled(d)}
            mine={isTensMine(d)}
            locked={isTensLocked(d)}
            isFlash={flashesFor(d, 'tens')}
            isPending={pendingFor(d, 'tens')}
            onClick={() => handleTensClick(d)}
          />
        ))}
      </div>

      <div style={{ fontSize: 12, fontWeight: 600, letterSpacing: 1.5, textTransform: 'uppercase', color: '#64748b', marginBottom: 6 }}>
        Ones
      </div>
      <div className="number-grid" style={{ gridTemplateColumns: 'repeat(10, minmax(0, 1fr))' }}>
        {DIGITS.map((d) => (
          <DigitTile
            key={`o-${d}`}
            digit={d}
            selected={ones === d}
            disabled={isOnesDisabled(d)}
            mine={isOnesMine(d)}
            locked={isOnesLocked(d)}
            isFlash={flashesFor(d, 'ones')}
            isPending={pendingFor(d, 'ones')}
            onClick={() => handleOnesClick(d)}
          />
        ))}
      </div>

      <div style={{ marginTop: 24, paddingTop: 18, borderTop: '1px dashed #e2e8f0' }}>
        <div style={{ fontSize: 12, fontWeight: 600, letterSpacing: 1.5, textTransform: 'uppercase', color: '#64748b', marginBottom: 10 }}>
          Your Selected Numbers {myNumbers.length > 0 && <span style={{ color: '#ff3b00' }}>· {myNumbers.length}</span>}
        </div>
        {myNumbers.length === 0 ? (
          <div style={{ fontSize: 14, color: '#94a3b8' }}>
            You haven't picked any numbers yet.
          </div>
        ) : (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {myNumbers.map((n) => (
              <span
                key={`mine-${n}`}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  minWidth: 48,
                  padding: '8px 14px',
                  borderRadius: 12,
                  background: 'linear-gradient(135deg, #ff7a18, #ff3b00)',
                  color: '#ffffff',
                  fontWeight: 800,
                  fontSize: 16,
                  letterSpacing: 1,
                  boxShadow: '0 4px 12px rgba(255, 59, 0, 0.25)',
                }}
              >
                {String(n).padStart(2, '0')}
              </span>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
