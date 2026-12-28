export function createRequest(amount) {
  if (!Number.isSafeInteger(amount) || amount < 1 || amount > 1_000_000_000) {
    throw new Error("Enter a whole-rupee request amount within the displayed limits.");
  }
  return { amount, stage: "manager" };
}

export function approveRequest(request, threshold) {
  if (request.stage === "approved") return request;
  const requiresFinance = request.stage === "manager" && request.amount > threshold;
  return { ...request, stage: requiresFinance ? "finance" : "approved" };
}

export function findThreshold(text) {
  const amount = text.match(/\b(?:above|over|more than)\s*₹?\s*([\d,]+)(?:\s*(thousand|k))?/i);
  if (amount) {
    const value = Number(amount[1].replaceAll(",", "")) * (amount[2] ? 1000 : 1);
    if (Number.isSafeInteger(value) && value > 0 && value <= 1_000_000_000) return value;
  }
  if (/\b(?:above|over|more than)\s+fifty thousand\b/i.test(text)) return 50_000;
}
