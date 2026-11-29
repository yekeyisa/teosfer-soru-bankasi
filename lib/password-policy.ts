export const PASSWORD_MIN_LENGTH = 10;

export function getPasswordValidationMessage(password: string): string | null {
  if (password.length < PASSWORD_MIN_LENGTH) {
    return "En az 10 karakter kullanın.";
  }

  if (!/[A-Z]/.test(password)) {
    return "En az bir büyük harf ekleyin.";
  }

  if (!/[a-z]/.test(password)) {
    return "En az bir küçük harf ekleyin.";
  }

  if (!/[0-9]/.test(password)) {
    return "En az bir rakam ekleyin.";
  }

  if (!/[^A-Za-z0-9]/.test(password)) {
    return "En az bir sembol ekleyin.";
  }

  return null;
}

export function isStrongPassword(password: string): boolean {
  return (
    password.length >= PASSWORD_MIN_LENGTH &&
    /[a-z]/.test(password) &&
    /[A-Z]/.test(password) &&
    /[0-9]/.test(password) &&
    /[^A-Za-z0-9]/.test(password)
  );
}
