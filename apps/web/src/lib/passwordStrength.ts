export type StrengthLevel = 0 | 1 | 2 | 3 | 4;
export type StrengthResult = {
  score: StrengthLevel;
  label: string;
  color: string;
  feedback: string[];
};

const COMMON_PASSWORDS = new Set([
  "password", "123456", "12345678", "qwerty", "abc123", "password1",
  "letmein", "welcome", "monkey", "dragon", "master", "login",
  "princess", "admin", "passw0rd", "iloveyou", "sunshine", "trustno1",
]);

export function checkPasswordStrength(password: string): StrengthResult {
  if (!password) return { score: 0, label: "Too short", color: "#d1d5db", feedback: ["Enter a password"] };

  const feedback: string[] = [];
  let score = 0;

  // Length scoring
  if (password.length >= 8) score++;
  else feedback.push("Use at least 8 characters");

  if (password.length >= 12) score++;
  if (password.length >= 16) score++;

  // Character variety
  const hasLower = /[a-z]/.test(password);
  const hasUpper = /[A-Z]/.test(password);
  const hasDigit = /[0-9]/.test(password);
  const hasSpecial = /[^a-zA-Z0-9]/.test(password);

  const variety = [hasLower, hasUpper, hasDigit, hasSpecial].filter(Boolean).length;
  if (variety >= 3) score++;
  if (variety >= 4) score++;

  if (!hasUpper && !hasLower) feedback.push("Add letters");
  else if (!hasUpper) feedback.push("Add an uppercase letter");
  if (!hasDigit) feedback.push("Add a number");
  if (!hasSpecial) feedback.push("Add a special character");

  // Penalize common patterns
  const lower = password.toLowerCase();
  if (COMMON_PASSWORDS.has(lower)) {
    score = Math.max(0, score - 3) as StrengthLevel;
    feedback.unshift("This is a commonly used password");
  }

  // Repeated characters penalty
  if (/(.)\1{2,}/.test(password)) {
    score = Math.max(0, score - 1);
    feedback.push("Avoid repeated characters");
  }

  // Sequential characters penalty
  if (/(?:abc|bcd|cde|def|efg|123|234|345|456|567|678|789)/i.test(password)) {
    score = Math.max(0, score - 1);
    feedback.push("Avoid sequential characters");
  }

  // Clamp score to 0-4
  const finalScore = Math.min(4, Math.max(0, score)) as StrengthLevel;

  const labels: Record<StrengthLevel, string> = {
    0: "Very weak",
    1: "Weak",
    2: "Fair",
    3: "Strong",
    4: "Very strong",
  };

  const colors: Record<StrengthLevel, string> = {
    0: "#ef4444",
    1: "#f97316",
    2: "#eab308",
    3: "#22c55e",
    4: "#10b981",
  };

  return {
    score: finalScore,
    label: labels[finalScore],
    color: colors[finalScore],
    feedback: feedback.slice(0, 2), // Show max 2 feedback items
  };
}
