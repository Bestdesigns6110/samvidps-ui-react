import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  HelpCircle,
  PlaySquare,
  Settings,
  Wrench,
  X,
} from 'lucide-react';

const FRACTIONS = [
  { label: '1/8', num: 1, den: 8 },
  { label: '1/4', num: 1, den: 4 },
  { label: '3/8', num: 3, den: 8 },
  { label: '1/2', num: 1, den: 2 },
  { label: '5/8', num: 5, den: 8 },
  { label: '3/4', num: 3, den: 4 },
  { label: '7/8', num: 7, den: 8 },
  { label: '1/16', num: 1, den: 16 },
  { label: '3/16', num: 3, den: 16 },
  { label: '5/16', num: 5, den: 16 },
  { label: '7/16', num: 7, den: 16 },
  { label: '9/16', num: 9, den: 16 },
  { label: '11/16', num: 11, den: 16 },
  { label: '13/16', num: 13, den: 16 },
  { label: '15/16', num: 15, den: 16 },
];

const FEET_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '.'];

function gcd(a, b) {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}

function formatTotalInches(totalInches, precisionDen = 16) {
  if (!Number.isFinite(totalInches)) return 'Error';
  const sign = totalInches < 0 ? '-' : '';
  const abs = Math.abs(totalInches);

  const wholeFeet = Math.floor(abs / 12);
  let remInches = abs - wholeFeet * 12;
  let wholeInches = Math.floor(remInches);
  let fracNum = Math.round((remInches - wholeInches) * precisionDen);
  let finalFeet = wholeFeet;

  if (fracNum === precisionDen) {
    fracNum = 0;
    wholeInches += 1;
  }
  if (wholeInches >= 12) {
    wholeInches -= 12;
    finalFeet += 1;
  }

  if (fracNum === 0) {
    return `${sign}${finalFeet}' ${wholeInches}"`;
  }
  const divisor = gcd(fracNum, precisionDen);
  return `${sign}${finalFeet}' ${wholeInches} ${fracNum / divisor}/${precisionDen / divisor}"`;
}

function formatEntry(feetStr, inchStr, frac) {
  const ft = feetStr === '' ? '0' : feetStr;
  const inc = inchStr === '' ? '0' : inchStr;
  if (frac && frac.num > 0) {
    return `${ft}' ${inc} ${frac.label}"`;
  }
  return `${ft}' ${inc}"`;
}

function entryToInches(feetStr, inchStr, frac) {
  const ft = parseFloat(feetStr) || 0;
  const inc = parseFloat(inchStr) || 0;
  const f = frac ? frac.num / frac.den : 0;
  return ft * 12 + inc + f;
}

export function FeetInchCalculator() {
  const [feetStr, setFeetStr] = useState('');
  const [inchStr, setInchStr] = useState('');
  const [frac, setFrac] = useState(null);
  const [scalarStr, setScalarStr] = useState('');

  // Pending calculation state
  const [operandA, setOperandA] = useState(null); // total inches
  const [operandALabel, setOperandALabel] = useState('');
  const [pendingOp, setPendingOp] = useState(null); // '+' | '-' | '*n' | '/n' | '*d' | '/d'
  const [specialResult, setSpecialResult] = useState(null); // for area / ratio display
  const [justEvaluated, setJustEvaluated] = useState(false);

  // UI toggles matching the design
  const [metricMode, setMetricMode] = useState(false);
  const [precisionDen, setPrecisionDen] = useState(16); // 8 | 16 | 32
  const [activePanel, setActivePanel] = useState(null); // null | 'settings' | 'help' | 'review' | 'tools'
  const [reviewLog, setReviewLog] = useState([]);

  // Quick tools state
  const [toolFeet, setToolFeet] = useState('5');
  const [toolInches, setToolInches] = useState('66');

  const isScalarInput = pendingOp === '*n' || pendingOp === '/n';

  const currentInches = useMemo(() => {
    if (isScalarInput) return operandA ?? 0;
    return entryToInches(feetStr, inchStr, frac);
  }, [isScalarInput, operandA, feetStr, inchStr, frac]);

  const displayText = useMemo(() => {
    if (specialResult) return specialResult;
    if (isScalarInput) {
      return scalarStr === '' ? '0' : scalarStr;
    }
    return formatEntry(feetStr, inchStr, frac);
  }, [specialResult, isScalarInput, scalarStr, feetStr, inchStr, frac]);

  const opSymbol = (op) => {
    if (op === '+') return '+';
    if (op === '-') return '−';
    if (op === '*n') return '×';
    if (op === '/n') return '÷';
    if (op === '*d') return '×d';
    if (op === '/d') return '÷d';
    return '';
  };

  const resetCurrentEntry = () => {
    setFeetStr('');
    setInchStr('');
    setFrac(null);
    setScalarStr('');
    setSpecialResult(null);
  };

  const handleFeetKey = (key) => {
    setSpecialResult(null);
    if (justEvaluated && !pendingOp) {
      resetCurrentEntry();
      setJustEvaluated(false);
    }
    if (isScalarInput) {
      if (key === '.' && scalarStr.includes('.')) return;
      setScalarStr((prev) => (prev === '0' && key !== '.' ? key : prev + key));
      return;
    }
    if (key === '.' && feetStr.includes('.')) return;
    setFeetStr((prev) => {
      const next = justEvaluated && !pendingOp ? '' : prev;
      return next === '0' && key !== '.' ? key : next + key;
    });
    if (justEvaluated && !pendingOp) setJustEvaluated(false);
  };

  const handleFeetBack = () => {
    if (isScalarInput) {
      setScalarStr((prev) => prev.slice(0, -1));
      return;
    }
    setFeetStr((prev) => prev.slice(0, -1));
  };

  const handleInchKey = (key) => {
    setSpecialResult(null);
    if (justEvaluated && !pendingOp) {
      resetCurrentEntry();
      setJustEvaluated(false);
    }
    if (isScalarInput) {
      if (key === '.' && scalarStr.includes('.')) return;
      setScalarStr((prev) => (prev === '0' && key !== '.' ? key : prev + key));
      return;
    }
    if (key === '.' && inchStr.includes('.')) return;
    setInchStr((prev) => (prev === '0' && key !== '.' ? key : prev + key));
  };

  const handleInchBack = () => {
    if (isScalarInput) {
      setScalarStr((prev) => prev.slice(0, -1));
      return;
    }
    setInchStr((prev) => prev.slice(0, -1));
  };

  const handleFraction = (f) => {
    if (isScalarInput) return;
    setSpecialResult(null);
    if (justEvaluated && !pendingOp) {
      setFeetStr('');
      setInchStr('');
      setJustEvaluated(false);
    }
    setFrac(f);
  };

  const handleFracBack = () => {
    setFrac(null);
  };

  const setEntryFromTotalInches = (totalInches) => {
    const sign = totalInches < 0 ? '-' : '';
    const abs = Math.abs(totalInches);
    let wholeFeet = Math.floor(abs / 12);
    let rem = abs - wholeFeet * 12;
    let wholeIn = Math.floor(rem);
    let fNum = Math.round((rem - wholeIn) * precisionDen);

    if (fNum === precisionDen) {
      fNum = 0;
      wholeIn += 1;
    }
    if (wholeIn >= 12) {
      wholeIn -= 12;
      wholeFeet += 1;
    }

    setFeetStr(wholeFeet === 0 && sign === '' ? '' : `${sign}${wholeFeet}`);
    setInchStr(wholeIn === 0 ? '' : String(wholeIn));
    if (fNum === 0) {
      setFrac(null);
    } else {
      const div = gcd(fNum, precisionDen);
      const n = fNum / div;
      const d = precisionDen / div;
      setFrac({ label: `${n}/${d}`, num: n, den: d });
    }
  };

  const evaluatePending = (recordHistory = true) => {
    if (!pendingOp || operandA === null) return null;

    if (pendingOp === '*n' || pendingOp === '/n') {
      const factor = parseFloat(scalarStr);
      if (!Number.isFinite(factor)) return null;
      if (pendingOp === '/n' && factor === 0) {
        setSpecialResult('Error');
        setPendingOp(null);
        setOperandA(null);
        setOperandALabel('');
        return null;
      }
      const resIn = pendingOp === '*n' ? operandA * factor : operandA / factor;
      const formatted = formatTotalInches(resIn, precisionDen);
      if (recordHistory) {
        setReviewLog((prev) => [
          {
            id: Date.now(),
            expr: `${operandALabel} ${opSymbol(pendingOp)} ${factor}`,
            result: formatted,
            metric: `${((resIn * 25.4) / 1000).toFixed(3)} m`,
          },
          ...prev,
        ]);
      }
      setEntryFromTotalInches(resIn);
      setScalarStr('');
      setPendingOp(null);
      setOperandA(null);
      setOperandALabel('');
      setJustEvaluated(true);
      setSpecialResult(null);
      return { resIn, formatted };
    }

    const bIn = entryToInches(feetStr, inchStr, frac);
    const bLabel = formatEntry(feetStr, inchStr, frac);

    if (pendingOp === '*d') {
      const sqIn = operandA * bIn;
      const sqFt = sqIn / 144;
      const formatted = `${sqFt.toFixed(2)} sq ft`;
      if (recordHistory) {
        setReviewLog((prev) => [
          {
            id: Date.now(),
            expr: `${operandALabel} × ${bLabel}`,
            result: formatted,
            metric: `${(sqFt * 0.092903).toFixed(3)} m²`,
          },
          ...prev,
        ]);
      }
      setSpecialResult(formatted);
      setPendingOp(null);
      setOperandA(null);
      setOperandALabel('');
      setJustEvaluated(true);
      return { formatted };
    }

    if (pendingOp === '/d') {
      if (bIn === 0) {
        setSpecialResult('Error');
        setPendingOp(null);
        setOperandA(null);
        setOperandALabel('');
        return null;
      }
      const ratio = operandA / bIn;
      const formatted = Number(ratio.toFixed(4)).toString();
      if (recordHistory) {
        setReviewLog((prev) => [
          {
            id: Date.now(),
            expr: `${operandALabel} ÷ ${bLabel}`,
            result: formatted,
            metric: 'ratio',
          },
          ...prev,
        ]);
      }
      setSpecialResult(formatted);
      setPendingOp(null);
      setOperandA(null);
      setOperandALabel('');
      setJustEvaluated(true);
      return { formatted };
    }

    const resIn = pendingOp === '+' ? operandA + bIn : operandA - bIn;
    const formatted = formatTotalInches(resIn, precisionDen);
    if (recordHistory) {
      setReviewLog((prev) => [
        {
          id: Date.now(),
          expr: `${operandALabel} ${opSymbol(pendingOp)} ${bLabel}`,
          result: formatted,
          metric: `${((resIn * 25.4) / 1000).toFixed(3)} m`,
        },
        ...prev,
      ]);
    }
    setEntryFromTotalInches(resIn);
    setPendingOp(null);
    setOperandA(null);
    setOperandALabel('');
    setJustEvaluated(true);
    setSpecialResult(null);
    return { resIn, formatted };
  };

  const handleOperator = (op) => {
    if (pendingOp && !isScalarInput && (feetStr !== '' || inchStr !== '' || frac)) {
      const evaluated = evaluatePending(true);
      if (evaluated && typeof evaluated.resIn === 'number') {
        setOperandA(evaluated.resIn);
        setOperandALabel(evaluated.formatted);
        setPendingOp(op);
        resetCurrentEntry();
        setJustEvaluated(false);
        return;
      }
    } else if (pendingOp && isScalarInput && scalarStr !== '') {
      const evaluated = evaluatePending(true);
      if (evaluated && typeof evaluated.resIn === 'number') {
        setOperandA(evaluated.resIn);
        setOperandALabel(evaluated.formatted);
        setPendingOp(op);
        resetCurrentEntry();
        setJustEvaluated(false);
        return;
      }
    }

    const curIn = entryToInches(feetStr, inchStr, frac);
    setOperandA(curIn);
    setOperandALabel(formatEntry(feetStr, inchStr, frac));
    setPendingOp(op);
    setScalarStr('');
    if (op === '+' || op === '-' || op === '*d' || op === '/d') {
      setFeetStr('');
      setInchStr('');
      setFrac(null);
    }
    setSpecialResult(null);
    setJustEvaluated(false);
  };

  const handleEquals = () => {
    if (!pendingOp) return;
    evaluatePending(true);
  };

  const handleClear = () => {
    resetCurrentEntry();
    setJustEvaluated(false);
  };

  const handleAllClear = () => {
    resetCurrentEntry();
    setOperandA(null);
    setOperandALabel('');
    setPendingOp(null);
    setJustEvaluated(false);
  };

  const totalMm = currentInches * 25.4;
  const totalCm = totalMm / 10;
  const totalM = totalMm / 1000;
  const decimalFt = currentInches / 12;

  const togglePanel = (name) => {
    setActivePanel((prev) => (prev === name ? null : name));
  };

  return (
    <div className="fi-calc-shell-wrap">
      <div className="fi-phone-calc">
        {/* Top Step / Expression Area */}
        <button
          type="button"
          className="fi-step-bar"
          onClick={() => togglePanel('settings')}
          title="Open precision & step settings"
        >
          {pendingOp ? (
            <span className="fi-step-expr">
              {operandALabel} <strong className="fi-step-op">{opSymbol(pendingOp)}</strong>{' '}
              {isScalarInput ? 'Enter number' : 'Enter dimension'}
            </span>
          ) : metricMode ? (
            <span className="fi-step-metrics">
              <span>{totalM.toFixed(3)} m</span>
              <span>•</span>
              <span>{totalCm.toFixed(1)} cm</span>
              <span>•</span>
              <span>{totalMm.toFixed(1)} mm</span>
              <span>•</span>
              <span>{decimalFt.toFixed(3)} ft</span>
            </span>
          ) : (
            <span className="fi-step-hint">
              <Settings size={14} />
              Tap for step settings (1/{precisionDen}&quot;)
            </span>
          )}
        </button>

        {/* Tutorial & Metric / Advanced Bar */}
        <div className="fi-top-controls">
          <button
            type="button"
            className="fi-tutorial-btn"
            onClick={() => togglePanel('help')}
          >
            <span>Tutorial</span>
            <PlaySquare size={22} />
          </button>

          <label className="fi-metric-toggle">
            <span>Metric / Advanced</span>
            <input
              type="checkbox"
              checked={metricMode}
              onChange={(e) => setMetricMode(e.target.checked)}
            />
            <span className="fi-toggle-track">
              <span className="fi-toggle-thumb" />
            </span>
          </label>
        </div>

        {/* Display Row */}
        <div className="fi-display-row">
          <div className="fi-display-box" aria-live="polite">
            {displayText}
          </div>
          <button
            type="button"
            className="fi-clear-btn"
            onClick={handleClear}
          >
            Clear
          </button>
        </div>

        {/* Main 3-Column Keypad Layout */}
        <div className="fi-main-grid">
          {/* Left Column: Feet (Blue) + Utility Buttons */}
          <div className="fi-col-left">
            <div className="fi-num-pad fi-feet-pad">
              {FEET_KEYS.map((k) => (
                <button
                  key={`ft-${k}`}
                  type="button"
                  className="fi-key fi-key-blue"
                  onClick={() => handleFeetKey(k)}
                >
                  {k}
                </button>
              ))}
              <button
                type="button"
                className="fi-key fi-key-blue"
                onClick={handleFeetBack}
                aria-label="Backspace feet"
              >
                <ArrowLeft size={20} strokeWidth={2.5} />
              </button>
            </div>

            <div className="fi-label-badge fi-label-blue">Feet</div>

            <div className="fi-util-pair">
              <button
                type="button"
                className={`fi-key-dark fi-util-btn ${activePanel === 'settings' ? 'active' : ''}`}
                onClick={() => togglePanel('settings')}
              >
                <Settings size={20} />
                <span>Settings</span>
              </button>
              <button
                type="button"
                className={`fi-key-dark fi-util-btn ${activePanel === 'help' ? 'active' : ''}`}
                onClick={() => togglePanel('help')}
              >
                <HelpCircle size={20} />
                <span>Help</span>
              </button>
            </div>

            <button
              type="button"
              className={`fi-key-dark fi-review-btn ${activePanel === 'review' ? 'active' : ''}`}
              onClick={() => togglePanel('review')}
            >
              <span className="fi-review-count">{reviewLog.length}</span>
              <span>Review</span>
            </button>

            <button
              type="button"
              className={`fi-key-teal fi-tools-btn ${activePanel === 'tools' ? 'active' : ''}`}
              onClick={() => togglePanel('tools')}
            >
              <Wrench size={20} />
              <span>Tools</span>
            </button>

            <button
              type="button"
              className="fi-key-red fi-all-clear-btn"
              onClick={handleAllClear}
            >
              All clear
            </button>
          </div>

          {/* Middle Column: Inches (Green) + Operators (Amber) */}
          <div className="fi-col-mid">
            <div className="fi-num-pad fi-inch-pad">
              {FEET_KEYS.map((k) => (
                <button
                  key={`in-${k}`}
                  type="button"
                  className="fi-key fi-key-green"
                  onClick={() => handleInchKey(k)}
                >
                  {k}
                </button>
              ))}
              <button
                type="button"
                className="fi-key fi-key-green"
                onClick={handleInchBack}
                aria-label="Backspace inches"
              >
                <ArrowLeft size={20} strokeWidth={2.5} />
              </button>
            </div>

            <div className="fi-label-badge fi-label-green">Inches</div>

            <div className="fi-ops-grid">
              <button
                type="button"
                className={`fi-key-amber ${pendingOp === '+' ? 'active' : ''}`}
                onClick={() => handleOperator('+')}
              >
                <span className="fi-op-lg">+</span>
              </button>
              <button
                type="button"
                className={`fi-key-amber ${pendingOp === '-' ? 'active' : ''}`}
                onClick={() => handleOperator('-')}
              >
                <span className="fi-op-lg">−</span>
              </button>

              <button
                type="button"
                className={`fi-key-amber fi-op-sub-btn ${pendingOp === '*n' ? 'active' : ''}`}
                onClick={() => handleOperator('*n')}
              >
                <span className="fi-op-md">×</span>
                <span className="fi-op-sub">Number</span>
              </button>
              <button
                type="button"
                className={`fi-key-amber fi-op-sub-btn ${pendingOp === '/n' ? 'active' : ''}`}
                onClick={() => handleOperator('/n')}
              >
                <span className="fi-op-md">÷</span>
                <span className="fi-op-sub">Number</span>
              </button>

              <button
                type="button"
                className={`fi-key-amber fi-op-sub-btn ${pendingOp === '*d' ? 'active' : ''}`}
                onClick={() => handleOperator('*d')}
              >
                <span className="fi-op-md">×d</span>
                <span className="fi-op-sub">Dimension</span>
              </button>
              <button
                type="button"
                className={`fi-key-amber fi-op-sub-btn ${pendingOp === '/d' ? 'active' : ''}`}
                onClick={() => handleOperator('/d')}
              >
                <span className="fi-op-md">÷d</span>
                <span className="fi-op-sub">Dimension</span>
              </button>

              <button
                type="button"
                className="fi-key-amber fi-op-eq"
                onClick={handleEquals}
              >
                <span className="fi-op-lg">=</span>
              </button>
            </div>
          </div>

          {/* Right Column: Scrollable Fractions Strip */}
          <div className="fi-col-frac">
            <button
              type="button"
              className="fi-frac-key fi-frac-back"
              onClick={handleFracBack}
              title="Clear fraction"
            >
              <ArrowLeft size={14} strokeWidth={2.5} />
              <span>(Frac)</span>
            </button>

            <div className="fi-frac-scroll">
              {FRACTIONS.map((f) => (
                <button
                  key={f.label}
                  type="button"
                  className={`fi-frac-key ${frac?.label === f.label ? 'selected' : ''}`}
                  onClick={() => handleFraction(f)}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Contextual Side / Drawer Panel */}
      {activePanel && (
        <div className="fi-side-panel">
          <div className="fi-side-header">
            <h3>
              {activePanel === 'settings' && 'Step & Precision Settings'}
              {activePanel === 'help' && 'How to Use'}
              {activePanel === 'review' && `Review History (${reviewLog.length})`}
              {activePanel === 'tools' && 'Quick Unit Tools'}
            </h3>
            <button
              type="button"
              className="fi-side-close"
              onClick={() => setActivePanel(null)}
              aria-label="Close panel"
            >
              <X size={16} />
            </button>
          </div>

          {activePanel === 'settings' && (
            <div className="fi-side-body">
              <p className="fi-side-muted">
                Choose the fractional rounding precision used for results:
              </p>
              <div className="fi-precision-row">
                {[8, 16, 32].map((d) => (
                  <button
                    key={d}
                    type="button"
                    className={`fi-precision-btn ${precisionDen === d ? 'active' : ''}`}
                    onClick={() => setPrecisionDen(d)}
                  >
                    1/{d}&quot;
                  </button>
                ))}
              </div>
              <div className="fi-live-summary">
                <div><span>Decimal Feet</span><strong>{decimalFt.toFixed(4)} ft</strong></div>
                <div><span>Total Inches</span><strong>{currentInches.toFixed(3)} in</strong></div>
                <div><span>Meters</span><strong>{totalM.toFixed(4)} m</strong></div>
                <div><span>Millimeters</span><strong>{totalMm.toFixed(1)} mm</strong></div>
              </div>
            </div>
          )}

          {activePanel === 'help' && (
            <div className="fi-side-body fi-help-list">
              <div><strong>Blue Pad (Feet):</strong> Enter whole or decimal feet.</div>
              <div><strong>Green Pad (Inches):</strong> Enter inches.</div>
              <div><strong>Fraction Strip:</strong> Tap any fraction (1/8&quot; to 15/16&quot;) to append to inches.</div>
              <div><strong>+ / −:</strong> Add or subtract two dimensions.</div>
              <div><strong>× / ÷ Number:</strong> Multiply or divide a dimension by a plain number.</div>
              <div><strong>×d Dimension:</strong> Multiply two dimensions to get area (sq ft).</div>
              <div><strong>÷d Dimension:</strong> Divide two dimensions to get a ratio/count.</div>
              <div><strong>Review:</strong> View all saved calculation results from this session.</div>
            </div>
          )}

          {activePanel === 'review' && (
            <div className="fi-side-body">
              {reviewLog.length === 0 ? (
                <p className="fi-side-muted">No calculations recorded yet. Press = to log a result.</p>
              ) : (
                <>
                  <button
                    type="button"
                    className="fi-clear-log-btn"
                    onClick={() => setReviewLog([])}
                  >
                    Clear History
                  </button>
                  <div className="fi-review-list">
                    {reviewLog.map((item) => (
                      <div key={item.id} className="fi-review-item">
                        <div className="fi-review-expr">{item.expr}</div>
                        <div className="fi-review-res-row">
                          <strong>= {item.result}</strong>
                          <span>{item.metric}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}

          {activePanel === 'tools' && (
            <div className="fi-side-body">
              <div className="fi-tool-card">
                <label htmlFor="tool-ft">Feet → Inches</label>
                <input
                  id="tool-ft"
                  type="number"
                  value={toolFeet}
                  onChange={(e) => setToolFeet(e.target.value)}
                />
                <div className="fi-tool-out">
                  {Number(((parseFloat(toolFeet) || 0) * 12).toFixed(2))} in ({((parseFloat(toolFeet) || 0) * 0.3048).toFixed(3)} m)
                </div>
              </div>
              <div className="fi-tool-card">
                <label htmlFor="tool-in">Inches → Feet</label>
                <input
                  id="tool-in"
                  type="number"
                  value={toolInches}
                  onChange={(e) => setToolInches(e.target.value)}
                />
                <div className="fi-tool-out">
                  {formatTotalInches(parseFloat(toolInches) || 0, precisionDen)} ({((parseFloat(toolInches) || 0) / 12).toFixed(3)} ft)
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
