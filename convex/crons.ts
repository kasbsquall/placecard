import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();
crons.interval("clear finished dinners", { hours: 1 }, internal.dinners.clearFinished, {});
export default crons;
