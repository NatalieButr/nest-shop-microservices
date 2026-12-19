/* Test helper (imported only by *.spec.ts): checks a service's env schema against .env.example. */
import { readFileSync } from 'fs';
import { join } from 'path';
import { validateEnv } from '../config/env-validation';

/** KEY=value lines of .env.example (quotes stripped), as the dotenv loader would read them. */
export function envExample(): Record<string, string> {
  const text = readFileSync(join(__dirname, '../../../../.env.example'), 'utf8');
  const entries = text
    .split('\n')
    .map((line) => /^([A-Z][A-Z0-9_]*)=(.*)$/.exec(line.trim()))
    .filter((match): match is RegExpExecArray => match !== null)
    .map(([, key, value]) => [key, value.replace(/^"(.*)"$/, '$1')]);
  return Object.fromEntries(entries) as Record<string, string>;
}

/** Shared cases for every service: the example passes, only the required keys pass, each is required. */
export function describeEnvSchema(
  schema: new () => object,
  required: Record<string, string>,
): void {
  const validate = validateEnv(schema);

  it('accepts .env.example', () => {
    expect(() => validate(envExample())).not.toThrow();
  });

  it('accepts only the required variables (everything else has a default in code)', () => {
    expect(() => validate(required)).not.toThrow();
  });

  it.each(Object.keys(required))('requires %s', (key) => {
    const { [key]: _omitted, ...rest } = required;
    void _omitted;
    expect(() => validate(rest)).toThrow(key);
  });
}

export const VALID_JWT_SECRET = 'x'.repeat(32);
export const DATABASE_REQUIRED = {
  RABBITMQ_URL: 'amqp://shop:shop@localhost:5672',
  POSTGRES_USER: 'shop',
  POSTGRES_PASSWORD: 'shop',
};
