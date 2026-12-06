/** "+919876543210" → "+91 98765 43210" */
export function formatPhone(e164: string | null | undefined): string {
  const m = e164?.match(/^\+91(\d{5})(\d{5})$/);
  return m ? `+91 ${m[1]} ${m[2]}` : (e164 ?? '');
}
