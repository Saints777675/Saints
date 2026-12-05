import { expect, test as base } from "@playwright/test";

declare global {
  interface Window {
    recordSaintsPolicyViolation(directive: string): Promise<void>;
  }
}

export const test = base.extend<{ scriptPolicy: void }>({
  scriptPolicy: [async ({ context }, use) => {
    const violations: string[] = [];
    await context.exposeBinding("recordSaintsPolicyViolation", (_, directive: string) => {
      violations.push(directive);
    });
    await context.addInitScript(() => {
      window.addEventListener("securitypolicyviolation", event => {
        if (event.effectiveDirective.startsWith("script-src")) {
          void window.recordSaintsPolicyViolation(event.effectiveDirective);
        }
      });
    });
    await use();
    expect(violations, "Violações da política de scripts durante o percurso").toEqual([]);
  }, { auto: true }],
});
