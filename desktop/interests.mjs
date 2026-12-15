// Shared by collection, matching, field filters and the preference picker.
// Specific titles take precedence over general terms like IT and utvecklare.
export const interests = [
  {
    name: "Cybersecurity",
    examples: "IT-säkerhet, SOC-analytiker, IT-forensiker",
    titles:
      /cyber|it[ -]?säkerhet|informationssäkerhet|nätverkssäkerhet|säkerhetsanalytiker|säkerhetsspecialist|säkerhetsarkitekt|säkerhetsingenjör|it[ -]?forens|digital forens|incidenthanter|penetrationstest|sårbarhetsanalys|behörighetsadministratör|devsecops|infra.?sec|security (engineer|analyst|architect|specialist)|\b(soc|siem|iam|appsec|ciso|incident response)\b/i,
  },
  {
    name: "Cloud & DevOps",
    examples: "Molnplattform, plattformstekniker, DevOps",
    titles:
      /devops|cloud (engineer|architect|developer|specialist|infrastructure)|moln(arkitekt|ingenjör|tekniker|plattform|specialist|utveckl)|plattform(s)?(ingenjör|utveckl|tekniker)|platform engineer|site reliability|kubernetes|\bsre\b/i,
  },
  {
    name: "Data & AI",
    examples: "Dataanalytiker, BI-utvecklare, maskininlärning",
    titles:
      /data[ -]?(analyst|analytiker|engineer|ingenjör|scien|lager|platform|plattform)|datalager|machine learning|maskininlärning|business intelligence|\b(bi|ai|ml)[ -]?(utveckl|developer|engineer|ingenjör|analytiker|specialist|konsult)|analysingenjör inom data/i,
  },
  {
    name: "Testing & QA",
    examples: "Systemtestare, testledare, testautomation",
    titles:
      /testautomati|testingenjör|testledare|mjukvarutest|systemtestare|testutveckl|test engineer|testare\b|software test|\bqa\b/i,
  },
  {
    name: "IT support",
    examples: "Supporttekniker, servicedesk, IT-support",
    titles:
      /supporttekniker|supportspecialist|it[ -]?support|användarsupport|help[ -]?desk|service[ -]?desk|desk side support|technical support|product support|systems? support|systemsupport|klienttekniker/i,
  },
  {
    name: "Systems & requirements",
    examples: "Systemförvaltare, kravanalytiker, applikationsspecialist",
    titles:
      /systemförvalt|applikationsförvalt|applikationsspecialist|systemspecialist|kravanalyt|kravställare inom it|kravledare|requirements (engineer|analyst)|application specialist|system[s]? analyst|systemanalytiker/i,
  },
  {
    name: "Software development",
    examples: "Systemutvecklare, programmerare, webbutvecklare",
    titles:
      /systemutveckl|mjukvaruutveckl|programvaruutveckl|webbutveckl|applikationsutveckl|apputveckl|inbyggda system|integrationsutveckl|programmerare|kodare|fullstackutveckl/i,
  },
  {
    name: "IT & infrastructure",
    examples: "IT-tekniker, nätverkstekniker, drifttekniker",
    titles:
      /it[ -]?(tekniker|drift|infrastruktur|specialist)|nätverks(tekniker|ingenjör|specialist)|drifttekniker inom it|systemadministratör|infrastrukturtekniker|databastekniker/i,
  },
  {
    name: "UX & digital design",
    examples: "Interaktionsdesigner, UX-designer, användbarhet",
    optional: true,
    titles:
      /\b(ux|ui)\b|interaktionsdesign|tjänstedesign|användbarhetsexpert|digital designer/i,
  },
  {
    name: "IT project management",
    examples: "IT-projektledare, produktägare, scrum master",
    optional: true,
    titles:
      /it[ -]?projektled|projektledare (inom |för )?it\b|it project manager|teknisk projektledare|produktägare|product owner|scrum[ -]?master|agil coach/i,
  },
];
export const defaultFields = interests
  .filter((i) => !i.optional)
  .map((i) => i.name);
export const fieldNames = interests.map((i) => i.name);
