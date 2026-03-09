/* Lightweight validation library — Zod-inspired, zero-dependency */

type ValidationRule<T> = {
  validate: (value: T) => boolean;
  message: string;
};

type FieldErrors = Record<string, string | undefined>;

export function required(msg = "This field is required"): ValidationRule<string> {
  return { validate: (v) => v.trim().length > 0, message: msg };
}

export function minLength(min: number, msg?: string): ValidationRule<string> {
  return { validate: (v) => v.length >= min, message: msg || `Must be at least ${min} characters` };
}

export function maxLength(max: number, msg?: string): ValidationRule<string> {
  return { validate: (v) => v.length <= max, message: msg || `Must be at most ${max} characters` };
}

export function email(msg = "Enter a valid email address"): ValidationRule<string> {
  return { validate: (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), message: msg };
}

export function phone(msg = "Enter a valid phone number"): ValidationRule<string> {
  return { validate: (v) => /^[\d\s+\-()]{7,15}$/.test(v.trim()), message: msg };
}

export function postalCode(msg = "Enter a valid postal code"): ValidationRule<string> {
  return { validate: (v) => /^\d{4}$/.test(v.trim()), message: msg };
}

export function pattern(regex: RegExp, msg: string): ValidationRule<string> {
  return { validate: (v) => regex.test(v), message: msg };
}

type FieldSchema = {
  rules: ValidationRule<string>[];
};

export function field(...rules: ValidationRule<string>[]): FieldSchema {
  return { rules };
}

type FormSchema = Record<string, FieldSchema>;

export function validateForm(schema: FormSchema, values: Record<string, string>): { valid: boolean; errors: FieldErrors } {
  const errors: FieldErrors = {};
  let valid = true;

  for (const [key, fieldSchema] of Object.entries(schema)) {
    const value = values[key] ?? "";
    for (const rule of fieldSchema.rules) {
      if (!rule.validate(value)) {
        errors[key] = rule.message;
        valid = false;
        break; // First error wins
      }
    }
  }

  return { valid, errors };
}

export function validateField(fieldSchema: FieldSchema, value: string): string | undefined {
  for (const rule of fieldSchema.rules) {
    if (!rule.validate(value)) return rule.message;
  }
  return undefined;
}
