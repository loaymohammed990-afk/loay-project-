import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
  ForbiddenException,
} from "@nestjs/common";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { Store } from "./store";
import { Inject } from "@nestjs/common";
export const cookieName = () =>
  process.env.SESSION_COOKIE_NAME || "loay_portfolio_session";
export const hashToken = (s: string) =>
  createHmac("sha256", process.env.SESSION_SECRET!).update(s).digest("hex");
export const token = () => randomBytes(32).toString("hex");
export const cookieOptions = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: `/${process.env.API_BASE_PATH || "api/v1"}`,
  maxAge: 8 * 60 * 60 * 1000,
});
@Injectable()
export class OwnerGuard implements CanActivate {
  constructor(@Inject(Store) private store: Store) {}
  async canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest();
    const raw = req.cookies?.[cookieName()];
    const session =
      typeof raw === "string" &&
      (await this.store.models.sessions
        .findOne({ tokenHash: hashToken(raw), expiresAt: { $gt: new Date() } })
        .lean());
    if (!session) throw new UnauthorizedException("Login required");
    const user = await this.store.models.users.findById(session.userId).lean();
    if (!user || user.role !== "owner")
      throw new UnauthorizedException("Login required");
    if (!["GET", "HEAD", "OPTIONS"].includes(req.method)) {
      const csrf = req.headers["x-csrf-token"];
      if (
        req.headers.origin !== process.env.ADMIN_ORIGIN ||
        typeof csrf !== "string" ||
        !/^[a-f0-9]{64}$/.test(csrf) ||
        !timingSafeEqual(Buffer.from(csrf), Buffer.from(session.csrf))
      )
        throw new ForbiddenException("Invalid CSRF token or origin");
    }
    req.owner = user;
    req.session = session;
    return true;
  }
}
