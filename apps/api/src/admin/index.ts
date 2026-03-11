import { Hono } from "hono";
import { productsRouter } from "./products";
import { settingsRouter } from "./settings";
import { kycRouter } from "./kyc";
import { templatesRouter } from "./templates";

export const adminRouter = new Hono();
adminRouter.route("/", productsRouter);
adminRouter.route("/", settingsRouter);
adminRouter.route("/", kycRouter);
adminRouter.route("/", templatesRouter);
