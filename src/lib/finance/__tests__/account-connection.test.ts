import { describe, expect, it } from 'vitest';
import {
  computeRulePreview,
  deriveStageRules,
  parseTradingStatement,
} from '../index';

describe('deriveStageRules & computeRulePreview', () => {
  it('auto-fills exact stage rules for FTMO and Alpha Capital', () => {
    const ftmoP1 = deriveStageRules('FTMO', 'Phase 1');
    expect(ftmoP1.profitTargetPct).toBe(10);
    expect(ftmoP1.dailyDrawdownPct).toBe(5);
    expect(ftmoP1.maxDrawdownPct).toBe(10);
    expect(ftmoP1.drawdownType).toBe('static');

    const ftmoP2 = deriveStageRules('FTMO', 'Phase 2');
    expect(ftmoP2.profitTargetPct).toBe(5);

    const alphaP1 = deriveStageRules('Alpha Capital', 'Phase 1');
    expect(alphaP1.profitTargetPct).toBe(8);
    expect(alphaP1.drawdownType).toBe('trailing');
    expect(alphaP1.consistencyPct).toBe(40);
  });

  it('computes real-time dollar targets and remaining drawdown buffers', () => {
    const preview = computeRulePreview({
      accountSize: 100000,
      currentBalance: 103500,
      currentEquity: 103200,
      profitTargetPct: 8,
      dailyDrawdownPct: 5,
      maxDrawdownPct: 10,
    });

    expect(preview.profitTargetUsd).toBe(8000);
    expect(preview.netPnlUsd).toBe(3500);
    expect(preview.profitTargetRemainingUsd).toBe(4500);
    expect(preview.profitTargetProgressPct).toBe(43.75);
    expect(preview.dailyLossLimitUsd).toBe(5175);
    expect(preview.maxDrawdownLimitUsd).toBe(10000);
    expect(preview.maxDrawdownRemainingUsd).toBe(13200);
  });
});

describe('parseTradingStatement', () => {
  it('parses MT4 HTML account statement with deposit, balance, equity, and trades', () => {
    const html = `
      <html><body>
        <table>
          <tr><td>Account: 52019844</td><td>Name: Trader Demo</td><td>Server: FTMO-Server3</td></tr>
          <tr><td>Balance: 102,450.00</td><td>Equity: 102,450.00</td><td>Deposit: 100,000.00</td></tr>
          <tr>
            <td>1001</td><td>2026.12.01 09:00</td><td>buy</td><td>1.00</td><td>EURUSD</td>
            <td>1.0800</td><td>1.0780</td><td>1.0860</td><td>2026.12.01 12:30</td><td>1.0845</td>
            <td>0.00</td><td>0.00</td><td>0.00</td><td>450.00</td>
          </tr>
          <tr>
            <td>1002</td><td>2026.12.02 14:00</td><td>sell</td><td>2.00</td><td>XAUUSD</td>
            <td>2650.00</td><td>2660.00</td><td>2630.00</td><td>2026.12.02 17:00</td><td>2640.00</td>
            <td>0.00</td><td>0.00</td><td>0.00</td><td>2000.00</td>
          </tr>
        </table>
      </body></html>
    `;

    const parsed = parseTradingStatement('statement.html', html);
    expect(parsed.format).toBe('mt4_mt5_html');
    expect(parsed.accountNumber).toBe('52019844');
    expect(parsed.brokerServer).toBe('FTMO-Server3');
    expect(parsed.initialDeposit).toBe(100000);
    expect(parsed.currentBalance).toBe(102450);
    expect(parsed.netProfit).toBe(2450);
    expect(parsed.trades).toHaveLength(2);
    expect(parsed.trades[0]).toMatchObject({
      instrument: 'EURUSD',
      direction: 'BUY',
      lotSize: 1,
      pnl: 450,
    });
    expect(parsed.trades[1]).toMatchObject({
      instrument: 'XAUUSD',
      direction: 'SELL',
      lotSize: 2,
      pnl: 2000,
    });
  });

  it('parses CSV statement exports cleanly', () => {
    const csv = [
      'Symbol,Type,Lots,Open Price,S/L,T/P,Close Price,Close Time,Profit,Balance',
      'GBPUSD,BUY,1.5,1.2650,1.2620,1.2710,1.2690,2026-12-03 11:00,600,50600',
      'NAS100,SELL,1.0,20500,20550,20400,20550,2026-12-04 15:00,-200,50400',
    ].join('\n');

    const parsed = parseTradingStatement('history.csv', csv);
    expect(parsed.format).toBe('csv');
    expect(parsed.trades).toHaveLength(2);
    expect(parsed.netProfit).toBe(400);
    expect(parsed.currentBalance).toBe(50400);
    expect(parsed.initialDeposit).toBe(50000);
  });
});
