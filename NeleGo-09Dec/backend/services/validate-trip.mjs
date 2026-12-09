import Ajv from "ajv";
import { readFileSync } from "node:fs";
import { PlanError } from "./itineraries.mjs";
const schema = JSON.parse(
  readFileSync(new URL("../schema/itinerary.v1.json", import.meta.url), "utf8"),
);
const validator = new Ajv({ strict: true }).compile(schema);
export function validateTrip(plan) {
  if (!validator(plan) || plan.schedule.length !== plan.days)
    throw new PlanError("This itinerary didn’t pass the travel document checks.");
}
