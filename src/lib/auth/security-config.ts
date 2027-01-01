export type AuthDeploymentEnvironment = {
  vercelEnv?: string;
};

export function isSecureAuthDeployment(environment: AuthDeploymentEnvironment): boolean {
  return environment.vercelEnv === "preview" || environment.vercelEnv === "production";
}

export function isStrongServerSecret(secret: string | undefined): secret is string {
  return typeof secret === "string" &&
    secret.length >= 32 &&
    !/\s/.test(secret) &&
    new Set(secret).size >= 8 &&
    !/(replace-with|change-me|your-secret|placeholder|example-secret)/i.test(secret);
}

const PUBLIC_SECRET_NAME = /^NEXT_PUBLIC_.*(SECRET|TOKEN|PASSWORD|PASS|PRIVATE|DATABASE|MIGRATION_URL|SERVICE_ROLE|SERVICE_KEY|API_KEY|PROTECTION_BYPASS)/i;

export function findPublicSecretEnvironmentVariables(
  environment: Record<string, string | undefined>,
): string[] {
  return Object.keys(environment).filter((name) => PUBLIC_SECRET_NAME.test(name));
}
