import React, { useState } from 'react';
import {
  Calculator as CalculatorIcon,
  Delete,
  Ruler,
  Trash2,
} from 'lucide-react';
import { FeetInchCalculator } from './FeetInchCalculator';
import './Calculator.css';

function formatNum(num) {
  if (!Number.isFinite(num)) return 'Error';
  return String(Number(num.toFixed(6)));
}

export function Calculator() {
  const [mode, setMode] = useState('feet-inch'); // standard | feet-inch

  // Standard Calculator State
  const [display, setDisplay] = useState('0');
  const [prevVal, setPrevVal] = useState(null);
  const [operator, setOperator] = useState(null);
  const [waitingForNew, setWaitingForNew] = useState(false);
  const [expression, setExpression] = useState('');
  const [history, setHistory] = useState([]);

  const handleDigit = (digit) => {
    if (waitingForNew) {
      setDisplay(digit === '.' ? '0.' : digit);
      setWaitingForNew(false);
      return;
    }
    if (digit === '.' && display.includes('.')) return;
    setDisplay((prev) => (prev === '0' && digit !== '.' ? digit : prev + digit));
  };

  const compute = (a, b, op) => {
    if (op === '+') return a + b;
    if (op === '−') return a - b;
    if (op === '×') return a * b;
    if (op === '÷') return b === 0 ? NaN : a / b;
    return b;
  };

  const handleOperator = (nextOp) => {
    const current = parseFloat(display);
    if (prevVal === null) {
      setPrevVal(current);
      setExpression(`${display} ${nextOp}`);
    } else if (!waitingForNew && operator) {
      const result = compute(prevVal, current, operator);
      setDisplay(formatNum(result));
      setPrevVal(result);
      setExpression(`${formatNum(result)} ${nextOp}`);
    } else {
      setExpression(`${formatNum(prevVal)} ${nextOp}`);
    }
    setOperator(nextOp);
    setWaitingForNew(true);
  };

  const handleEquals = () => {
    if (operator === null || prevVal === null) return;
    const current = parseFloat(display);
    const result = compute(prevVal, current, operator);
    const formatted = formatNum(result);
    const exprText = `${formatNum(prevVal)} ${operator} ${display}`;
    setHistory((prev) => [{ id: Date.now(), expr: exprText, result: formatted }, ...prev].slice(0, 12));
    setExpression(`${exprText} =`);
    setDisplay(formatted);
    setPrevVal(null);
    setOperator(null);
    setWaitingForNew(true);
  };

  const handlePercent = () => {
    const current = parseFloat(display);
    if (!Number.isFinite(current)) return;
    if (prevVal !== null && operator) {
      const pct = (prevVal * current) / 100;
      setDisplay(formatNum(pct));
    } else {
      setDisplay(formatNum(current / 100));
    }
  };

  const handleClearEntry = () => {
    setDisplay('0');
    setWaitingForNew(false);
  };

  const handleResetAll = () => {
    setDisplay('0');
    setPrevVal(null);
    setOperator(null);
    setWaitingForNew(false);
    setExpression('');
  };

  const handleBackspace = () => {
    if (waitingForNew) return;
    setDisplay((prev) => (prev.length <= 1 ? '0' : prev.slice(0, -1)));
  };

  // Feet-Inch Calculator State (1 Foot = 12 Inches)
  const [feetOnly, setFeetOnly] = useState('5');
  const [inchesOnly, setInchesOnly] = useState('66');
  const [ftInFeet, setFtInFeet] = useState('6');
  const [ftInInches, setFtInInches] = useState('4');
  const [decFeet, setDecFeet] = useState('8.75');

  const [m1Feet, setM1Feet] = useState('10');
  const [m1Inches, setM1Inches] = useState('8');
  const [m2Feet, setM2Feet] = useState('4');
  const [m2Inches, setM2Inches] = useState('9');
  const [fiOp, setFiOp] = useState('add'); // add | sub

  const feetToInchesResult = Number(((parseFloat(feetOnly) || 0) * 12).toFixed(2));
  const rawInches = parseFloat(inchesOnly) || 0;
  const inchesToFeetDec = (rawInches / 12).toFixed(3);
  const inchesToFtPart = Math.floor(Math.abs(rawInches) / 12);
  const inchesToInPart = Number((Math.abs(rawInches) % 12).toFixed(2));

  const ftInDecimalResult = (
    (parseFloat(ftInFeet) || 0) +
    (parseFloat(ftInInches) || 0) / 12
  ).toFixed(3);

  const rawDecFeet = parseFloat(decFeet) || 0;
  const decSign = rawDecFeet < 0 ? '-' : '';
  const absDecFeet = Math.abs(rawDecFeet);
  const decToFtPart = Math.floor(absDecFeet);
  const decToInPart = Number(((absDecFeet - decToFtPart) * 12).toFixed(2));

  const totalIn1 = (parseFloat(m1Feet) || 0) * 12 + (parseFloat(m1Inches) || 0);
  const totalIn2 = (parseFloat(m2Feet) || 0) * 12 + (parseFloat(m2Inches) || 0);
  const diffTotalIn = fiOp === 'add' ? totalIn1 + totalIn2 : totalIn1 - totalIn2;
  const resSign = diffTotalIn < 0 ? '-' : '';
  const absResIn = Math.abs(diffTotalIn);
  const resFeet = Math.floor(absResIn / 12);
  const resInches = Number((absResIn % 12).toFixed(2));

  return (
    <div className="flex-col gap-5 animate-fade">
      <div className="page-header">
        <div className="page-header-left">
          <h1 className="page-title">Calculator Utility</h1>
          <p className="page-subtitle">
            Built-in Standard Calculator and Feet–Inch measurement converter (1 Foot = 12 Inches).
          </p>
        </div>
        <div className="tab-bar">
          <button
            type="button"
            className={`tab-btn ${mode === 'standard' ? 'active' : ''}`}
            onClick={() => setMode('standard')}
          >
            <CalculatorIcon size={15} />
            Standard Calculator
          </button>
          <button
            type="button"
            className={`tab-btn ${mode === 'feet-inch' ? 'active' : ''}`}
            onClick={() => setMode('feet-inch')}
          >
            <Ruler size={15} />
            Feet–Inch Calculator
          </button>
        </div>
      </div>

      {mode === 'standard' ? (
        <div className="calc-grid">
          <div className="calc-device">
            <div className="calc-screen">
              <div className="calc-expression">{expression || ' '}</div>
              <div className="calc-display" aria-live="polite">
                {display}
              </div>
            </div>

            <div className="calc-keypad">
              <button type="button" className="calc-key danger" onClick={handleResetAll} title="Reset All">
                AC
              </button>
              <button type="button" className="calc-key fn" onClick={handleClearEntry} title="Clear Entry">
                C
              </button>
              <button type="button" className="calc-key fn" onClick={handlePercent}>
                %
              </button>
              <button type="button" className="calc-key op" onClick={() => handleOperator('÷')}>
                ÷
              </button>

              {['7', '8', '9'].map((d) => (
                <button key={d} type="button" className="calc-key" onClick={() => handleDigit(d)}>
                  {d}
                </button>
              ))}
              <button type="button" className="calc-key op" onClick={() => handleOperator('×')}>
                ×
              </button>

              {['4', '5', '6'].map((d) => (
                <button key={d} type="button" className="calc-key" onClick={() => handleDigit(d)}>
                  {d}
                </button>
              ))}
              <button type="button" className="calc-key op" onClick={() => handleOperator('−')}>
                −
              </button>

              {['1', '2', '3'].map((d) => (
                <button key={d} type="button" className="calc-key" onClick={() => handleDigit(d)}>
                  {d}
                </button>
              ))}
              <button type="button" className="calc-key op" onClick={() => handleOperator('+')}>
                +
              </button>

              <button type="button" className="calc-key" onClick={() => handleDigit('0')}>
                0
              </button>
              <button type="button" className="calc-key" onClick={() => handleDigit('.')}>
                .
              </button>
              <button type="button" className="calc-key fn" onClick={handleBackspace} aria-label="Backspace">
                <Delete size={18} />
              </button>
              <button type="button" className="calc-key eq" onClick={handleEquals}>
                =
              </button>
            </div>
          </div>

          <div className="panel">
            <div className="panel-header">
              <div>
                <h3 className="panel-title">Calculation History</h3>
                <p className="panel-subtitle">Recent operations in this session</p>
              </div>
              {history.length > 0 && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setHistory([])}
                >
                  <Trash2 size={14} />
                  Clear
                </button>
              )}
            </div>
            <div className="panel-body">
              {history.length === 0 ? (
                <p className="text-muted" style={{ fontSize: 13 }}>
                  Perform a calculation to see results saved here.
                </p>
              ) : (
                <div className="calc-history-list">
                  {history.map((h) => (
                    <div key={h.id} className="calc-history-item">
                      <span className="text-muted">{h.expr}</span>
                      <strong className="text-primary">= {h.result}</strong>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        <FeetInchCalculator />
      )}
    </div>
  );
}
