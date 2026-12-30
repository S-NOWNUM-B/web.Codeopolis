import { districtsOf } from "./districts";
import { footprintsOf } from "./footprints";
import { recordsOf, type City } from "./history";
import { layoutBlocks } from "./layout/blocks";
import { emptyPlan, type Plan } from "./layout/plan";

export function planCity(city: City, name: string): Plan {
  const records = recordsOf(city);
  if (records.length === 0) return emptyPlan();
  const districts = districtsOf(records);
  // регистр в адресе репозитория любой, а город у него один
  return layoutBlocks(districts, footprintsOf(records, districts), name.toLowerCase());
}
