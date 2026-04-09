import { Hono } from "hono";
import type { AppEnv } from "./types";
import { sessionRouter } from "./session";
import { registerRouter } from "./register";
import { loginRouter } from "./login";
import { passwordResetRouter } from "./password-reset";
import { refreshRouter } from "./refresh";
import { productsRouter } from "./products";
import { sellerProfileRouter } from "./seller-profile";
import { adminLedgerRouter } from "./admin-ledger";
import { emailVerificationRouter } from "./email-verification";
import { logoutRouter } from "./logout";
import { googleAuthRouter } from "./google";
import { dataDeletionRouter } from "./data-deletion";

export const authRoutesRouter = new Hono<AppEnv>();

authRoutesRouter.route("/", sessionRouter);
authRoutesRouter.route("/", registerRouter);
authRoutesRouter.route("/", loginRouter);
authRoutesRouter.route("/", passwordResetRouter);
authRoutesRouter.route("/", refreshRouter);
authRoutesRouter.route("/", productsRouter);
authRoutesRouter.route("/", sellerProfileRouter);
authRoutesRouter.route("/", adminLedgerRouter);
authRoutesRouter.route("/", emailVerificationRouter);
authRoutesRouter.route("/", logoutRouter);
authRoutesRouter.route("/", googleAuthRouter);
authRoutesRouter.route("/", dataDeletionRouter);
