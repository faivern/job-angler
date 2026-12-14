import places from "./places.geo?raw";
import { municipalities } from "../../desktop/sweden.json";
import { makeAreaLookup, makeLocator } from "./locations.mjs";

const data = JSON.parse(places);
export const locate = makeLocator(data);
export const areaOf = makeAreaLookup(data.countries, locate, municipalities);
