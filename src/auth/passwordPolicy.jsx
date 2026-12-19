// Mirrors the backend password policy (app/core/security.py), used on register and password reset:
// 8–128 characters, upper + lower case letter + digit, not one repeated character,
// not a common password and not the email address. The server stays the final judge (422).

export const COMMON_PASSWORDS = new Set([
  "password", "password1", "password123", "12345678", "123456789", "1234567890", "qwerty123",
  "qwertyuiop", "abc12345", "letmein1", "welcome1", "admin123", "iloveyou1", "changeme1", "passw0rd",
]);

export function passwordRules(password, email = "") {
  const p = password || "";
  return [
    ["length", "8 to 128 characters", p.length >= 8 && p.length <= 128],
    ["upper", "An uppercase letter (A–Z)", /[A-Z]/.test(p)],
    ["lower", "A lowercase letter (a–z)", /[a-z]/.test(p)],
    ["digit", "A number (0–9)", /\d/.test(p)],
    ["repeat", "Not one repeated character", p.length > 0 && new Set(p).size > 1],
    ["common", "Not a common password", p.length > 0 && !COMMON_PASSWORDS.has(p.trim().toLowerCase())],
    ["email", "Not your email address", p.length > 0 && (!email || p.trim().toLowerCase() !== email.trim().toLowerCase())],
  ];
}

export const isStrongPassword = (password, email) => passwordRules(password, email).every(([, , ok]) => ok);

/** Live checklist under a password field. */
export function PasswordChecklist({ password, email }) {
  const touched = (password || "").length > 0;
  return (
    <ul className="pw-rules" aria-label="Password requirements">
      {passwordRules(password, email).map(([key, label, ok]) => (
        <li key={key} className={!touched ? "" : ok ? "ok" : "bad"}>
          {touched ? (ok ? "✓" : "✗") : "•"} {label}
        </li>
      ))}
    </ul>
  );
}
