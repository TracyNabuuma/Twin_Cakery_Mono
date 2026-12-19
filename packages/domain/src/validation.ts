/** Uganda phone normalisation: accepts 07XXXXXXXX, 2567XXXXXXXX, +2567XXXXXXXX -> +2567XXXXXXXX. */
export function normalizeUgandaPhone(input: string): string | null {
  const digits = input.replace(/[^\d]/g, '');
  let local: string | null = null;
  if (digits.length === 9 && digits.startsWith('7')) local = digits;
  else if (digits.length === 10 && digits.startsWith('07')) local = digits.slice(1);
  else if (digits.length === 12 && digits.startsWith('2567')) local = digits.slice(3);
  if (!local || !/^7\d{8}$/.test(local)) return null;
  return `+256${local}`;
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

export type PersonalInfo = {
  firstName: string;
  lastName: string;
  email: string;
  dateOfBirth?: string;
};

export function validatePersonalInfo(info: PersonalInfo): Partial<Record<keyof PersonalInfo, string>> {
  const errors: Partial<Record<keyof PersonalInfo, string>> = {};
  if (!info.firstName.trim()) errors.firstName = 'Enter your first name';
  if (!info.lastName.trim()) errors.lastName = 'Enter your last name';
  if (!isValidEmail(info.email)) errors.email = 'Enter a valid email address';
  if (info.dateOfBirth) {
    const date = new Date(info.dateOfBirth);
    if (Number.isNaN(date.getTime()) || date > new Date()) errors.dateOfBirth = 'Enter a valid date of birth';
  }
  return errors;
}

export type CustomCakeDraft = {
  occasion: string;
  servings: number;
  tiers: number;
  flavour: string;
  filling: string;
  message: string;
  neededFor: string;
  budget: number;
  notes: string;
};

export function validateCustomCake(draft: CustomCakeDraft): Partial<Record<keyof CustomCakeDraft, string>> {
  const errors: Partial<Record<keyof CustomCakeDraft, string>> = {};
  if (!draft.occasion.trim()) errors.occasion = 'Tell us the occasion';
  if (!Number.isFinite(draft.servings) || draft.servings < 1) errors.servings = 'At least 1 serving';
  if (!Number.isFinite(draft.tiers) || draft.tiers < 1 || draft.tiers > 5) errors.tiers = 'Choose 1 to 5 tiers';
  if (!draft.flavour.trim()) errors.flavour = 'Choose a flavour';
  if (!draft.filling.trim()) errors.filling = 'Choose a filling';
  if (!draft.neededFor) errors.neededFor = 'Pick a date';
  else if (new Date(draft.neededFor).getTime() < Date.now()) errors.neededFor = 'Choose a future date';
  if (!Number.isFinite(draft.budget) || draft.budget <= 0) errors.budget = 'Enter your budget in UGX';
  return errors;
}

export function validateAddress(input: { line: string; zoneId: string }): Record<string, string> {
  const errors: Record<string, string> = {};
  if (input.line.trim().length < 3) errors.line = 'Enter your address or pick a pin on the map';
  if (!input.zoneId) errors.zoneId = 'Choose your delivery area';
  return errors;
}
