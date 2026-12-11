export function validateCsrf(input: {
  header: string | undefined;
  cookie: string | undefined;
  expected: string;
}): boolean {
  if (!input.header || input.header !== input.expected) return false;
  if (input.cookie && input.cookie !== input.header) return false;
  return true;
}
