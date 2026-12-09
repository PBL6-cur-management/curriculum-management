declare module 'express-session' {
  interface SessionData {
    userId: string;
    // Epoch ms of the last non-passive request: the idle clock (the rolling cookie is renewed by polls too).
    lastActivityAt: number;
    // Active role selected by the user when holding multiple roles (UAT2-04).
    activeRoleCode?: string | null;
  }
}

export {};
