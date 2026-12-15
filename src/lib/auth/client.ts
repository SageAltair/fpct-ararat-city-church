"use client";

import { createAuthClient } from "better-auth/react";
import { adminClient } from "better-auth/client/plugins";
import { accessControl, churchRoles } from "./permissions";

// Let Better Auth use the browser's current origin. This avoids localhost/127.0.0.1
// cross-origin cookie and CORS failures during local development.
export const authClient = createAuthClient({
  plugins: [
    adminClient({
      ac: accessControl,
      roles: churchRoles,
    }),
  ],
});
