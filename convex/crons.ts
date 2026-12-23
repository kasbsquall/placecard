import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();
crons.interval("clear finished dinners", { hours: 1 }, internal.dinners.clearFinished, {});
crons.interval("forget old barcode labels", { hours: 24 }, internal.barcodes.forget, {});
export default crons;
