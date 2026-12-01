// Pure sign-up rules: no Angular, so they're easy to test.

// Remove the spaces and dashes people like to type: "+389 70-000 012" → "+38970000012"
export function normalizePhone(text: string): string {
  return text.replace(/[\s-]/g, '');
}

// Same rule as the backend: "+" then 8 to 15 digits, e.g. +38970000012.
// Give it the normalized number (see normalizePhone).
export function isValidPhone(phone: string): boolean {
  return /^\+\d{8,15}$/.test(phone);
}

// Which message the sign-up page shows for a failed sign-up, by HTTP status code
export function signupErrorKey(status: number): string {
  if (status === 409) return 'signup.errors.emailTaken'; // this email already has an account
  if (status === 0) return 'login.errors.unreachable'; // no answer: same text as on the login page
  return 'login.errors.general'; // anything else
}
