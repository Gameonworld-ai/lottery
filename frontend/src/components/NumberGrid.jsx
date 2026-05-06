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

function FullNumberTile({ number, mine, locked, isPending, isFlash, onClick }) {
  const disabled = locked || isPending;
  const className = [
    'number-tile',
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
        position: 'relative',
        opacity: disabled && !mine ? 0.45 : 1,
        cursor: disabled ? 'not-allowed' : 'pointer',
        fontSize: 'clamp(10px, 1.4vw, 13px)',
        fontWeight: 700,
        padding: '4px 2px',
        minWidth: 0,
        aspectRatio: '1',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <span style={{ textDecoration: locked ? 'line-through' : 'none' }}>
        {String(number).padStart(2, '0')}
      </span>
      {locked && (
        <span
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 'clamp(14px, 2vw, 18px)',
            color: 'rgba(100,116,139,0.55)',
            pointerEvents: 'none',
          }}
        >
          ×
        </span>
      )}
    </button>
  );
}

export function NumberGrid({ numbers, currentUuid, pendingNumbers, recentlyPurchased, onSelect, numberCount = 50 }) {
  const ALL_NUMBERS = useMemo(() => Array.from({ length: numberCount }, (_, i) => i + 1), [numberCount]);
  const [tens, setTens] = useState(null);
  const [ones, setOnes] = useState(null);
  const [flashing, setFlashing] = useState(new Set());
  const [viewMode, setViewMode] = useState('digit');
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

  const handleAllNumberClick = (n) => {
    const tile = tilesByNumber.get(n);
    if (tile && !tile.purchased && !pendingNumbers?.has(tile.number)) {
      onSelect(tile);
    }
  };

  const previewNumber = `${tens == null ? '_' : tens}${ones == null ? '_' : ones}`;

  return (
    <section className="grid-panel">
      <div className="grid-header" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 className="grid-title">Pick your number</h2>
          {/* Toggle */}
          <div
            style={{
              display: 'flex',
              background: '#f1f5f9',
              borderRadius: 8,
              padding: 3,
              gap: 2,
            }}
          >
            {['digit', 'all'].map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setViewMode(mode)}
                style={{
                  padding: '5px 13px',
                  borderRadius: 6,
                  border: 'none',
                  fontWeight: 700,
                  fontSize: 12,
                  letterSpacing: 0.5,
                  textTransform: 'uppercase',
                  cursor: 'pointer',
                  background: viewMode === mode ? '#ffffff' : 'transparent',
                  color: viewMode === mode ? '#ff3b00' : '#64748b',
                  boxShadow: viewMode === mode ? '0 1px 4px rgba(0,0,0,0.12)' : 'none',
                  transition: 'all 0.15s',
                }}
              >
                {mode === 'digit' ? 'Digit' : 'All'}
              </button>
            ))}
          </div>
        </div>
        <div className="legend">
          <span className="legend-item"><span className="legend-swatch" /> Available</span>
          <span className="legend-item"><span className="legend-swatch mine" /> Yours</span>
          <span className="legend-item"><span className="legend-swatch locked" /> Taken</span>
        </div>
      </div>

      {viewMode === 'digit' ? (
        <>
          <div
            className="digit-preview-number"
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

          <div className="digit-section-label" style={{ fontSize: 12, fontWeight: 600, letterSpacing: 1.5, textTransform: 'uppercase', color: '#64748b', marginBottom: 6 }}>
            Tens
          </div>
          <div className="number-grid digit-grid" style={{ gridTemplateColumns: 'repeat(10, minmax(0, 1fr))', marginBottom: 18 }}>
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

          <div className="digit-section-label" style={{ fontSize: 12, fontWeight: 600, letterSpacing: 1.5, textTransform: 'uppercase', color: '#64748b', marginBottom: 6 }}>
            Ones
          </div>
          <div className="number-grid digit-grid" style={{ gridTemplateColumns: 'repeat(10, minmax(0, 1fr))' }}>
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

          {/* Special 100 tile */}
          {numberCount >= 100 && (() => {
            const tile100 = tilesByNumber.get(100);
            const mine100 = tile100?.purchased && tile100?.owner?.uuid === currentUuid;
            const locked100 = tile100?.purchased && tile100?.owner?.uuid !== currentUuid;
            const isPending100 = pendingNumbers?.has(100) ?? false;
            const isFlash100 = flashing.has(100);
            const disabled100 = (tile100?.purchased || isPending100);
            return (
              <div style={{ marginTop: 14, display: 'flex', justifyContent: 'center' }}>
                <button
                  type="button"
                  className={[
                    'number-tile',
                    mine100 ? 'mine' : '',
                    locked100 ? 'locked' : '',
                    isFlash100 ? 'flash' : '',
                    isPending100 ? 'pending' : '',
                  ].filter(Boolean).join(' ')}
                  disabled={disabled100}
                  onClick={() => {
                    if (tile100 && !tile100.purchased && !isPending100) {
                      onSelect(tile100);
                    }
                  }}
                  style={{
                    width: 80,
                    height: 48,
                    aspectRatio: 'auto',
                    borderRadius: 14,
                    fontSize: 18,
                    fontWeight: 800,
                    opacity: disabled100 && !mine100 ? 0.45 : 1,
                    cursor: disabled100 ? 'not-allowed' : 'pointer',
                  }}
                >
                  <span>100</span>
                </button>
              </div>
            );
          })()}
        </>
      ) : (
        <>
          <div style={{ fontSize: 12, fontWeight: 600, letterSpacing: 1.5, textTransform: 'uppercase', color: '#64748b', margin: '12px 0 8px' }}>
            All Numbers
          </div>
          <div
            className="number-grid"
            style={{ gridTemplateColumns: 'repeat(10, minmax(0, 1fr))', gap: 4 }}
          >
            {ALL_NUMBERS.map((n) => {
              const tile = tilesByNumber.get(n);
              const mine = tile?.purchased && tile?.owner?.uuid === currentUuid;
              const locked = tile?.purchased && tile?.owner?.uuid !== currentUuid;
              const isPending = pendingNumbers?.has(n) ?? false;
              const isFlash = flashing.has(n);
              return (
                <FullNumberTile
                  key={n}
                  number={n}
                  mine={mine}
                  locked={locked}
                  isPending={isPending}
                  isFlash={isFlash}
                  onClick={() => handleAllNumberClick(n)}
                />
              );
            })}
          </div>
        </>
      )}

      <div className="my-numbers-section" style={{ marginTop: 24, paddingTop: 18, borderTop: '1px dashed #e2e8f0' }}>
        <div className="my-numbers-label" style={{ fontSize: 12, fontWeight: 600, letterSpacing: 1.5, textTransform: 'uppercase', color: '#64748b', marginBottom: 10 }}>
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
                className="my-number-pill"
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
