import type { TradeDirection } from './types';

export interface ParsedStatementTrade {
  instrument: string;
  direction: TradeDirection;
  lotSize: number;
  entryPrice: number;
  stopLoss: number;
  takeProfit: number | null;
  exitPrice: number;
  pnl: number;
  rrRatio: number | null;
  tradedAt: string;
}

export interface ParsedStatementResult {
  format: 'mt4_mt5_html' | 'csv';
  accountNumber: string | null;
  accountName: string | null;
  brokerServer: string | null;
  initialDeposit: number;
  currentBalance: number;
  currentEquity: number;
  netProfit: number;
  trades: ParsedStatementTrade[];
  warnings: string[];
}

function cleanNumber(raw: string | undefined | null): number | null {
  if (!raw) return null;
  const cleaned = raw.replace(/\s+/g, '').replace(/,/g, '').replace(/[^\d.-]/g, '');
  if (!cleaned || cleaned === '-' || cleaned === '.') return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

function normalizeDateIso(raw: string | undefined): string {
  if (!raw) return new Date().toISOString();
  const normalized = raw.trim().replace(/\./g, '-').replace(' ', 'T');
  const parsed = new Date(normalized);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString();
  }
  return new Date().toISOString();
}

function computeRR(
  direction: TradeDirection,
  entry: number,
  sl: number,
  exit: number
): number | null {
  if (sl <= 0 || entry <= 0) return null;
  const risk = Math.abs(entry - sl);
  if (risk <= 0) return null;
  const reward = direction === 'BUY' ? exit - entry : entry - exit;
  return Math.round((reward / risk) * 100) / 100;
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
}

function stripTags(html: string): string {
  return decodeHtmlEntities(html.replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseMtHtmlStatement(html: string): ParsedStatementResult {
  const warnings: string[] = [];
  const plain = stripTags(html);

  const accountMatch =
    /Account[:\s]+(\d{4,14})/i.exec(plain) ??
    /Login[:\s]+(\d{4,14})/i.exec(plain);
  const nameMatch = /Name[:\s]+([A-Za-z0-9 ._-]{2,50}?)(?:\s+Currency|\s+Leverage|\s+Server|\s+Date|$)/i.exec(
    plain
  );
  const serverMatch = /(?:Server|Broker)[:\s]+([A-Za-z0-9._-]{3,60})/i.exec(plain);

  const balanceMatch = /Balance[:\s]+([-+]?[\d\s,]+\.\d{1,2})/i.exec(plain);
  const equityMatch = /Equity[:\s]+([-+]?[\d\s,]+\.\d{1,2})/i.exec(plain);
  const depositMatch = /(?:Deposit\/Withdrawal|Initial Deposit|Deposit)[:\s]+([-+]?[\d\s,]+\.\d{1,2})/i.exec(
    plain
  );
  const netProfitMatch = /(?:Total Net Profit|Closed Trade P\/L|Closed P\/L)[:\s]+([-+]?[\d\s,]+\.\d{1,2})/i.exec(
    plain
  );

  const rows: string[][] = [];
  const trRegex = /<tr[^>]*>([\s\S]*?)<\/tr>/gi;
  let trMatch: RegExpExecArray | null;
  while ((trMatch = trRegex.exec(html)) !== null) {
    const cells: string[] = [];
    const tdRegex = /<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi;
    let tdMatch: RegExpExecArray | null;
    while ((tdMatch = tdRegex.exec(trMatch[1])) !== null) {
      cells.push(stripTags(tdMatch[1]));
    }
    if (cells.length > 0) rows.push(cells);
  }

  const trades: ParsedStatementTrade[] = [];
  let detectedDepositFromRows = 0;

  for (const cells of rows) {
    const rowLower = cells.map((c) => c.toLowerCase());
    if (rowLower.includes('balance') && cells.length >= 4) {
      const lastVal = cleanNumber(cells[cells.length - 1]);
      if (lastVal !== null && lastVal > 0 && detectedDepositFromRows === 0) {
        detectedDepositFromRows = lastVal;
      }
      continue;
    }

    const typeIndex = rowLower.findIndex((c) => c === 'buy' || c === 'sell');
    if (typeIndex === -1 || cells.length < typeIndex + 6) continue;

    const direction: TradeDirection = rowLower[typeIndex] === 'buy' ? 'BUY' : 'SELL';
    const lotSize = cleanNumber(cells[typeIndex + 1]);
    const symbolRaw = cells[typeIndex + 2]?.trim();

    // MT4: [Ticket, OpenTime, Type, Size, Item, Price, S/L, T/P, CloseTime, Price, Commission, Taxes, Swap, Profit]
    // MT5 Positions: [Time, Position, Symbol, Type, Volume, Price, S/L, T/P, Time, Price, Commission, Swap, Profit]
    let instrument = '';
    let entryPrice: number | null = null;
    let stopLoss: number | null = null;
    let takeProfit: number | null = null;
    let exitPrice: number | null = null;
    let tradedAtRaw: string | undefined;
    let pnl: number | null = null;

    if (lotSize !== null && lotSize > 0 && symbolRaw && /[A-Za-z]{3,}/.test(symbolRaw)) {
      // MT4 ordering: Type -> Size -> Symbol -> OpenPrice -> SL -> TP -> CloseTime -> ClosePrice ... -> Profit
      instrument = symbolRaw.toUpperCase();
      entryPrice = cleanNumber(cells[typeIndex + 3]);
      stopLoss = cleanNumber(cells[typeIndex + 4]);
      takeProfit = cleanNumber(cells[typeIndex + 5]);
      tradedAtRaw = cells[typeIndex + 6] || cells[typeIndex - 1];
      exitPrice = cleanNumber(cells[typeIndex + 7]);
      pnl = cleanNumber(cells[cells.length - 1]);
    } else if (typeIndex >= 1) {
      // MT5 ordering: [Time, Ticket/Position, Symbol, Type, Volume, OpenPrice, SL, TP, CloseTime, ClosePrice, ..., Profit]
      const symCandidate = cells[typeIndex - 1]?.trim();
      if (symCandidate && /[A-Za-z]{3,}/.test(symCandidate)) {
        instrument = symCandidate.toUpperCase();
        entryPrice = cleanNumber(cells[typeIndex + 2]);
        stopLoss = cleanNumber(cells[typeIndex + 3]);
        takeProfit = cleanNumber(cells[typeIndex + 4]);
        tradedAtRaw = cells[typeIndex + 5] || cells[0];
        exitPrice = cleanNumber(cells[typeIndex + 6]);
        pnl = cleanNumber(cells[cells.length - 1]);
      }
    }

    if (
      !instrument ||
      lotSize === null ||
      entryPrice === null ||
      entryPrice <= 0 ||
      exitPrice === null ||
      exitPrice <= 0 ||
      pnl === null
    ) {
      continue;
    }

    const safeSl = stopLoss && stopLoss > 0 ? stopLoss : entryPrice;
    trades.push({
      instrument,
      direction,
      lotSize,
      entryPrice,
      stopLoss: safeSl,
      takeProfit: takeProfit && takeProfit > 0 ? takeProfit : null,
      exitPrice,
      pnl,
      rrRatio: stopLoss && stopLoss > 0 ? computeRR(direction, entryPrice, stopLoss, exitPrice) : null,
      tradedAt: normalizeDateIso(tradedAtRaw),
    });
  }

  const tradesNetPnl = Math.round(trades.reduce((acc, t) => acc + t.pnl, 0) * 100) / 100;
  const parsedBalance = cleanNumber(balanceMatch?.[1]);
  const parsedEquity = cleanNumber(equityMatch?.[1]);
  const parsedDeposit = cleanNumber(depositMatch?.[1]) ?? (detectedDepositFromRows || null);
  const parsedNet = cleanNumber(netProfitMatch?.[1]);

  const initialDeposit =
    parsedDeposit ??
    (parsedBalance !== null ? Math.max(100, Math.round((parsedBalance - tradesNetPnl) * 100) / 100) : 100000);
  const netProfit = parsedNet ?? tradesNetPnl;
  const currentBalance = parsedBalance ?? Math.round((initialDeposit + netProfit) * 100) / 100;
  const currentEquity = parsedEquity ?? currentBalance;

  if (trades.length === 0) {
    warnings.push('No closed BUY/SELL trade rows were detected in the HTML report.');
  }

  return {
    format: 'mt4_mt5_html',
    accountNumber: accountMatch?.[1] ?? null,
    accountName: nameMatch?.[1]?.trim() ?? null,
    brokerServer: serverMatch?.[1]?.trim() ?? null,
    initialDeposit,
    currentBalance,
    currentEquity,
    netProfit,
    trades,
    warnings,
  };
}

function splitCsvLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function parseCsvStatement(csvText: string): ParsedStatementResult {
  const warnings: string[] = [];
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    return {
      format: 'csv',
      accountNumber: null,
      accountName: null,
      brokerServer: null,
      initialDeposit: 100000,
      currentBalance: 100000,
      currentEquity: 100000,
      netProfit: 0,
      trades: [],
      warnings: ['CSV file must contain a header row and at least one trade row.'],
    };
  }

  const firstLine = lines[0];
  const delimiter = firstLine.includes(';') ? ';' : firstLine.includes('\t') ? '\t' : ',';
  const headers = splitCsvLine(firstLine, delimiter).map((h) => h.toLowerCase());

  const findCol = (patterns: RegExp[]) =>
    headers.findIndex((h) => patterns.some((p) => p.test(h)));

  const symbolIdx = findCol([/symbol/i, /instrument/i, /pair/i, /item/i]);
  const dirIdx = findCol([/type/i, /direction/i, /side/i, /action/i]);
  const lotIdx = findCol([/lot/i, /volume/i, /size/i, /qty/i]);
  const entryIdx = findCol([/open\s*price/i, /entry/i]);
  const slIdx = findCol([/^s\/?l$/i, /stop\s*loss/i]);
  const tpIdx = findCol([/^t\/?p$/i, /take\s*profit/i]);
  const exitIdx = findCol([/close\s*price/i, /exit/i]);
  const pnlIdx = findCol([/net\s*profit/i, /profit/i, /pnl/i, /p\/l/i]);
  const timeIdx = findCol([/close\s*time/i, /traded/i, /time/i, /date/i]);
  const balanceIdx = findCol([/balance/i]);

  const trades: ParsedStatementTrade[] = [];
  let latestBalance: number | null = null;

  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i], delimiter);
    if (cols.length < 3) continue;

    if (balanceIdx !== -1) {
      const bVal = cleanNumber(cols[balanceIdx]);
      if (bVal !== null) latestBalance = bVal;
    }

    const dirRaw = (dirIdx !== -1 ? cols[dirIdx] : '').toUpperCase();
    if (!dirRaw.includes('BUY') && !dirRaw.includes('SELL')) continue;

    const direction: TradeDirection = dirRaw.includes('SELL') ? 'SELL' : 'BUY';
    const instrument = (symbolIdx !== -1 ? cols[symbolIdx] : 'UNKNOWN')
      .replace(/[^A-Za-z0-9]/g, '')
      .toUpperCase();
    const lotSize = (lotIdx !== -1 ? cleanNumber(cols[lotIdx]) : 1) ?? 1;
    const entryPrice = (entryIdx !== -1 ? cleanNumber(cols[entryIdx]) : 1) ?? 1;
    const exitPrice = (exitIdx !== -1 ? cleanNumber(cols[exitIdx]) : entryPrice) ?? entryPrice;
    const slVal = slIdx !== -1 ? cleanNumber(cols[slIdx]) : null;
    const tpVal = tpIdx !== -1 ? cleanNumber(cols[tpIdx]) : null;
    const pnl = pnlIdx !== -1 ? cleanNumber(cols[pnlIdx]) : null;

    if (!instrument || pnl === null || lotSize <= 0 || entryPrice <= 0 || exitPrice <= 0) {
      continue;
    }

    const safeSl = slVal && slVal > 0 ? slVal : entryPrice;
    trades.push({
      instrument,
      direction,
      lotSize,
      entryPrice,
      stopLoss: safeSl,
      takeProfit: tpVal && tpVal > 0 ? tpVal : null,
      exitPrice,
      pnl,
      rrRatio: slVal && slVal > 0 ? computeRR(direction, entryPrice, slVal, exitPrice) : null,
      tradedAt: normalizeDateIso(timeIdx !== -1 ? cols[timeIdx] : undefined),
    });
  }

  const netProfit = Math.round(trades.reduce((sum, t) => sum + t.pnl, 0) * 100) / 100;
  const currentBalance = latestBalance ?? Math.round((100000 + netProfit) * 100) / 100;
  const initialDeposit = Math.max(
    100,
    Math.round((currentBalance - netProfit) * 100) / 100
  );

  if (trades.length === 0) {
    warnings.push(
      'No BUY/SELL trades matched standard CSV headers (Symbol, Type, Volume/Lots, Entry, Exit, Profit).'
    );
  }

  return {
    format: 'csv',
    accountNumber: null,
    accountName: null,
    brokerServer: null,
    initialDeposit,
    currentBalance,
    currentEquity: currentBalance,
    netProfit,
    trades,
    warnings,
  };
}

export function parseTradingStatement(
  fileName: string,
  content: string
): ParsedStatementResult {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.csv') || (!content.trim().startsWith('<') && content.includes(','))) {
    return parseCsvStatement(content);
  }
  return parseMtHtmlStatement(content);
}
