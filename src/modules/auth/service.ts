import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { toAuthUserDto, type AuthUserDto } from "@/modules/users/dto";
import type { LoginInput } from "./schemas";

// Compared against when the email is unknown, so timing does not reveal which emails exist.
let dummyHash: string | null = null;
const getDummyHash = () => (dummyHash ??= bcrypt.hashSync("not-a-real-password", 10));

const invalidCredentials = () => new AppError(401, "INVALID_CREDENTIALS", "Invalid email or password");

/** Generic error for unknown email, wrong password and inactive user alike. */
export async function login(input: LoginInput): Promise<AuthUserDto> {
  const user = await prisma.user.findUnique({ where: { email: input.email } });
  const valid = await bcrypt.compare(input.password, user?.passwordHash ?? getDummyHash());
  if (!user || !valid || !user.isActive) throw invalidCredentials();
  return toAuthUserDto(user);
}

export function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}
