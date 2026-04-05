import { Hono } from "hono";
import { productsRouter } from "./products";
import { settingsRouter } from "./settings";
import { kycRouter } from "./kyc";
import { templatesRouter } from "./templates";
import { sandboxRouter } from "./sandbox";
import { bundlesRouter } from "./bundles";

export const adminRouter = new Hono();
adminRouter.route("/", productsRouter);
adminRouter.route("/", settingsRouter);
adminRouter.route("/", kycRouter);
adminRouter.route("/", templatesRouter);
adminRouter.route("/", sandboxRouter);
adminRouter.route("/", bundlesRouter);
