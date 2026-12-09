/** Types only. The auth endpoints return AuthUserDto (see users/dto.ts). */
export type { AuthUserDto } from "@/modules/users/dto";

/** Shown on the login page when SHOW_DEMO_ACCOUNTS=true (seeded test accounts only). */
export interface DemoAccount {
  label: string;
  email: string;
  password: string;
}
