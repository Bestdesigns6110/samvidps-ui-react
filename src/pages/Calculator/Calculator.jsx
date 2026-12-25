import React from 'react';
import { FeetInchCalculator } from './FeetInchCalculator';
import './Calculator.css';

export function Calculator() {
  return (
    <div className="flex-col gap-5 animate-fade">
      <div className="page-header">
        <div className="page-header-left">
          <h1 className="page-title">Feet–Inch Calculator</h1>
          <p className="page-subtitle">
            Calculate feet, inches, and fractions (1 Foot = 12 Inches) with live metric
            conversions and session review history.
          </p>
        </div>
      </div>

      <FeetInchCalculator />
    </div>
  );
}
