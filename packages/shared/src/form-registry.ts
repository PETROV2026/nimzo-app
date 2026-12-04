import cabinetsRacksAnnual from '../formatos/cabinets_racks_annual.json' with { type: 'json' };
import cabinetsRacksMonthly from '../formatos/cabinets_racks_monthly.json' with { type: 'json' };
import cleanAgentMonthly from '../formatos/clean_agent_monthly.json' with { type: 'json' };
import cleanAgentSemiannualAnnual from '../formatos/clean_agent_semiannual_annual.json' with { type: 'json' };
import controlValvesAnnual from '../formatos/control_valves_annual.json' with { type: 'json' };
import controlValvesMonthly from '../formatos/control_valves_monthly.json' with { type: 'json' };
import controlValvesQuarterly from '../formatos/control_valves_quarterly.json' with { type: 'json' };
import controlValvesWeekly from '../formatos/control_valves_weekly.json' with { type: 'json' };
import dieselPumpAnnual from '../formatos/diesel_pump_annual.json' with { type: 'json' };
import dieselPumpMonthly from '../formatos/diesel_pump_monthly.json' with { type: 'json' };
import dieselPumpWeekly from '../formatos/diesel_pump_weekly.json' with { type: 'json' };
import dryChemicalSystems from '../formatos/dry_chemical_systems.json' with { type: 'json' };
import electricPump from '../formatos/electric_pump.json' with { type: 'json' };
import enclosureIntegrityTest from '../formatos/enclosure_integrity_test.json' with { type: 'json' };
import fireAlarmAnnual from '../formatos/fire_alarm_annual.json' with { type: 'json' };
import fireAlarmMonthly from '../formatos/fire_alarm_monthly.json' with { type: 'json' };
import fireAlarmWeekly from '../formatos/fire_alarm_weekly.json' with { type: 'json' };
import fireHoseHydrostaticTest from '../formatos/fire_hose_hydrostatic_test.json' with { type: 'json' };
import hydrantTest from '../formatos/hydrant_test.json' with { type: 'json' };
import kitchenSuppression from '../formatos/kitchen_suppression.json' with { type: 'json' };
import observationsReport from '../formatos/observations_report.json' with { type: 'json' };
import pumpPerformanceTest from '../formatos/pump_performance_test.json' with { type: 'json' };
import quoteRequest from '../formatos/quote_request.json' with { type: 'json' };
import siteSurvey from '../formatos/site_survey.json' with { type: 'json' };
import sparkSuppression from '../formatos/spark_suppression.json' with { type: 'json' };
import sprinklersAnnual from '../formatos/sprinklers_annual.json' with { type: 'json' };
import sprinklersMonthly from '../formatos/sprinklers_monthly.json' with { type: 'json' };
import sprinklersWeekly from '../formatos/sprinklers_weekly.json' with { type: 'json' };
import waterNetworkQuarterly from '../formatos/water_network_quarterly.json' with { type: 'json' };
import workOrder from '../formatos/work_order.json' with { type: 'json' };

import { type FormDefinition, formDefinitionSchema } from './form-definition.ts';

const sources: Record<string, unknown> = {
  cabinets_racks_annual: cabinetsRacksAnnual,
  cabinets_racks_monthly: cabinetsRacksMonthly,
  clean_agent_monthly: cleanAgentMonthly,
  clean_agent_semiannual_annual: cleanAgentSemiannualAnnual,
  control_valves_annual: controlValvesAnnual,
  control_valves_monthly: controlValvesMonthly,
  control_valves_quarterly: controlValvesQuarterly,
  control_valves_weekly: controlValvesWeekly,
  diesel_pump_annual: dieselPumpAnnual,
  diesel_pump_monthly: dieselPumpMonthly,
  diesel_pump_weekly: dieselPumpWeekly,
  dry_chemical_systems: dryChemicalSystems,
  electric_pump: electricPump,
  enclosure_integrity_test: enclosureIntegrityTest,
  fire_alarm_annual: fireAlarmAnnual,
  fire_alarm_monthly: fireAlarmMonthly,
  fire_alarm_weekly: fireAlarmWeekly,
  fire_hose_hydrostatic_test: fireHoseHydrostaticTest,
  hydrant_test: hydrantTest,
  kitchen_suppression: kitchenSuppression,
  observations_report: observationsReport,
  pump_performance_test: pumpPerformanceTest,
  quote_request: quoteRequest,
  site_survey: siteSurvey,
  spark_suppression: sparkSuppression,
  sprinklers_annual: sprinklersAnnual,
  sprinklers_monthly: sprinklersMonthly,
  sprinklers_weekly: sprinklersWeekly,
  water_network_quarterly: waterNetworkQuarterly,
  work_order: workOrder,
};

const parsed = new Map<string, FormDefinition>();

export const formDefinitionCodes = Object.keys(sources);

export function formDefinitionFor(code: string): FormDefinition | null {
  if (!Object.hasOwn(sources, code)) return null;
  let definition = parsed.get(code);
  if (!definition) {
    definition = formDefinitionSchema.parse(sources[code]);
    parsed.set(code, definition);
  }
  return definition;
}
