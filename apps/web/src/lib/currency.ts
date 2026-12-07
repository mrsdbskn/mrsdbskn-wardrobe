export async function convertToChf(
  amount: number,
  fromCurrency: string,
  date?: string | null,
): Promise<{ chfAmount: number; rate: number; dateUsed: string } | null> {
  const from = fromCurrency.toUpperCase().trim();
  if (!Number.isFinite(amount) || amount <= 0) return null;
  if (from === 'CHF') {
    return {
      chfAmount: Math.round(amount * 100) / 100,
      rate: 1,
      dateUsed: date || new Date().toISOString().slice(0, 10),
    };
  }

  const endpointDate = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : 'latest';
  const url = `https://api.frankfurter.app/${endpointDate}?amount=${encodeURIComponent(
    String(amount),
  )}&from=${encodeURIComponent(from)}&to=CHF`;

  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      date?: string;
      rates?: { CHF?: number };
    };
    const chf = data.rates?.CHF;
    if (typeof chf !== 'number') return null;
    return {
      chfAmount: Math.round(chf * 100) / 100,
      rate: Math.round((chf / amount) * 10000) / 10000,
      dateUsed: data.date || endpointDate,
    };
  } catch {
    return null;
  }
}
