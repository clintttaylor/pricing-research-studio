import { providerPreset, type ByopProvider, type ByopRedirects } from "@/lib/byop";

export const PANEL_GUIDE_SLUGS = [
  "prolific",
  "cint",
  "purespectrum",
  "dynata",
  "toluna",
  "bilendi",
  "cloudresearch",
] as const;

export type PanelGuideSlug = (typeof PANEL_GUIDE_SLUGS)[number];

export interface PanelGuide {
  slug: PanelGuideSlug;
  provider: ByopProvider;
  name: string;
  summary: string;
  inboundParams: string[];
  exampleQuery: string;
  exits: ByopRedirects;
  setupSteps: string[];
  seoTitle: string;
  seoDescription: string;
  h1: string;
  troubleshooting: string[];
  faqs: Array<{ q: string; a: string }>;
}

export const BLANK_EXIT_TEXT =
  "Paste the return URL from the panel. A blank exit stays on the Pricing Research Studio page.";
export const BLANK_DUPLICATE_EXIT_TEXT =
  "Optional. If Duplicate is blank, a blocked duplicate is sent to the Screenout exit URL. Only if both Duplicate and Screenout are blank does the respondent stay on the Pricing Research Studio page.";

function exitsFor(provider: ByopProvider): ByopRedirects {
  return providerPreset(provider).redirects;
}

export const PANEL_GUIDES: PanelGuide[] = [
  {
    slug: "prolific",
    provider: "prolific",
    name: "Prolific",
    summary: "Prolific sends PROLIFIC_PID, STUDY_ID, and SESSION_ID. Completion codes build the return URL.",
    inboundParams: ["PROLIFIC_PID", "STUDY_ID", "SESSION_ID"],
    exampleQuery: "PROLIFIC_PID={{%PROLIFIC_PID%}}&STUDY_ID={{%STUDY_ID%}}&SESSION_ID={{%SESSION_ID%}}",
    exits: exitsFor("prolific"),
    setupSteps: [
      "Open the study fielding settings, keep Bring Your Own Panel on, and choose Prolific.",
      "Copy the study entry URL into Prolific.",
      "Enter the Complete, Screenout, and Failed attention check codes. Pricing Research Studio builds https://app.prolific.com/submissions/complete?cc=CODE.",
      "Leave Over Quota and Duplicate blank unless you have a return URL. A blank Duplicate falls back to Screenout.",
      "Run the five-exit preview with TEST_12345 before launch.",
    ],
    seoTitle: "Prolific panel setup for Pricing Research Studio",
    seoDescription:
      "Set up a Prolific pricing study with Bring Your Own Panel: copy the entry URL, add completion codes, and test every redirect.",
    h1: "Prolific setup: entry URL, completion codes, and redirects",
    troubleshooting: [
      "Enter completion codes, not full URLs, unless you paste the full Prolific return URL yourself.",
      "Prolific return URLs do not carry the participant id. PROLIFIC_PID, STUDY_ID, and SESSION_ID are stored for reconciliation.",
      "A participant who returns with the same PROLIFIC_PID while their earlier session is still in progress resumes that session.",
    ],
    faqs: [
      {
        q: "What entry URL should I use for a Prolific pricing study?",
        a: "Copy the entry URL from the study fielding settings with the Prolific preset selected. It ends in ?PROLIFIC_PID={{%PROLIFIC_PID%}}&STUDY_ID={{%STUDY_ID%}}&SESSION_ID={{%SESSION_ID%}}.",
      },
      {
        q: "What happens to a duplicate Prolific participant?",
        a: "Duplicate blocking is on by default. A participant whose PROLIFIC_PID already finished, screened out, or hit quota is sent to the Duplicate exit, or to Screenout if Duplicate is blank.",
      },
    ],
  },
  {
    slug: "cint",
    provider: "cint",
    name: "Cint Exchange / Lucid",
    summary: "Cint sends the respondent id in rid. Paste the callback URLs from your Cint project. Server-to-server callbacks come after the first release.",
    inboundParams: ["rid"],
    exampleQuery: "rid=[%RID%]",
    exits: exitsFor("cint"),
    setupSteps: [
      "Choose the Cint Exchange / Lucid preset. Exit URLs start blank.",
      "Copy the entry URL ending in ?rid=[%RID%] into your Cint project.",
      "Paste the Complete, Terminate, Overquota, and Quality/Security Terminate callback URLs, keeping the ID placeholder.",
      "If Duplicate is blank, blocked duplicates follow the Terminate callback.",
      "Test every outcome on a draft Cint target group before launch.",
    ],
    seoTitle: "Cint Exchange panel setup for Pricing Research Studio",
    seoDescription:
      "Connect Cint Exchange or Lucid to a pricing study with BYOP using pasted return redirect URLs and the [%RID%] entry link.",
    h1: "Cint Exchange / Lucid setup: entry link and pasted callbacks",
    troubleshooting: [
      "The first release uses standard pasted return redirect URLs. Cint server-to-server callbacks are planned after the first release.",
      "If a pasted URL has no id placeholder and auto-append is on, Pricing Research Studio adds the respondent id on return.",
    ],
    faqs: [
      {
        q: "Does Pricing Research Studio support Cint server-to-server callbacks?",
        a: "Not in the first release. Paste the Complete, Terminate, Overquota, and Quality callback URLs from your Cint project.",
      },
      {
        q: "What does [%RID%] mean in the Cint entry link?",
        a: "It is Cint's placeholder for the respondent id. Cint replaces [%RID%] before sending the respondent.",
      },
    ],
  },
  {
    slug: "purespectrum",
    provider: "purespectrum",
    name: "PureSpectrum",
    summary: "PureSpectrum sends transaction_id. Status codes are 21 complete, 18 screenout, 20 quality fail, 17 over quota, and 30 duplicate.",
    inboundParams: ["transaction_id"],
    exampleQuery: "transaction_id=[TRANSACTION_ID]",
    exits: exitsFor("purespectrum"),
    setupSteps: [
      "Choose the PureSpectrum preset.",
      "Copy the entry URL ending in ?transaction_id=[TRANSACTION_ID].",
      "Keep the preset exits, or switch to staging.spectrumsurveys.com for staging tests.",
      "Switch back to the live host before live traffic.",
      "Run the five-exit preview with TEST_12345.",
    ],
    seoTitle: "PureSpectrum panel setup for Pricing Research Studio",
    seoDescription:
      "Set up PureSpectrum BYOP redirects for a pricing study, including staging host toggle and the five disposition status codes.",
    h1: "PureSpectrum setup: transaction id, status codes, and staging",
    troubleshooting: [
      "For staging tests, switch exits to staging.spectrumsurveys.com, then switch back before live traffic.",
      "Duplicate uses st=30 on the PureSpectrum preset.",
    ],
    faqs: [
      {
        q: "Which PureSpectrum status codes does Pricing Research Studio use?",
        a: "Completed st=21, Screenout st=18, Quality Fail st=20, Over Quota st=17, and Duplicate st=30.",
      },
    ],
  },
  {
    slug: "dynata",
    provider: "dynata",
    name: "Dynata",
    summary: "Dynata sends psid. Preset exits use rst=1, rst=2, rst=2 with qflag=1, and rst=3.",
    inboundParams: ["psid"],
    exampleQuery: "psid={psid}",
    exits: exitsFor("dynata"),
    setupSteps: [
      "Choose the Dynata preset.",
      "Use the entry URL ending in ?psid={psid}. Dynata may also send age, gender, and region, which are stored.",
      "Confirm qflag=1 against your Dynata project sheet.",
      "Older Samplify projects use https://api.dynata.com/respondent/exit. Replace the preset if your sheet lists that format.",
    ],
    seoTitle: "Dynata panel setup for Pricing Research Studio",
    seoDescription: "Set up Dynata BYOP entry URLs and rst return codes for a Pricing Research Studio pricing study.",
    h1: "Dynata setup: psid entry and rst return codes",
    troubleshooting: [
      "Confirm qflag=1 versus qflag=2 against your Dynata project sheet.",
      "A blank Duplicate falls back to the Screenout rst=2 URL.",
    ],
    faqs: [
      {
        q: "What Dynata return codes does the preset use?",
        a: "Completed rst=1, Screenout rst=2, Quality Fail rst=2 with qflag=1, and Over Quota rst=3.",
      },
    ],
  },
  {
    slug: "toluna",
    provider: "toluna",
    name: "Toluna",
    summary: "Toluna sends gid. Complete, terminate, and quota-full returns use the MSCUI pages.",
    inboundParams: ["gid"],
    exampleQuery: "gid={gid}",
    exits: exitsFor("toluna"),
    setupSteps: [
      "Choose the Toluna preset and use the entry URL ending in ?gid={gid}.",
      "Keep the preset MSCUI exits unless your project sheet lists different pages.",
      "Screenout and Quality Fail share one return page, so use the reconciliation export to tell them apart.",
    ],
    seoTitle: "Toluna panel setup for Pricing Research Studio",
    seoDescription: "Set up Toluna BYOP entry URLs and MSCUI return pages for a pricing study.",
    h1: "Toluna setup: gid entry and MSCUI returns",
    troubleshooting: [
      "Screenout and Quality Fail share SOTerminated.aspx. Use the reconciliation CSV to separate those outcomes.",
    ],
    faqs: [
      {
        q: "Which Toluna pages does the preset use?",
        a: "Completed SOQualified.aspx, Screenout and Quality Fail SOTerminated.aspx, and Over Quota SOQuotafull.aspx.",
      },
    ],
  },
  {
    slug: "bilendi",
    provider: "bilendi",
    name: "Bilendi / Maximiles",
    summary: "Bilendi sends m. Enter the project token to build complete, screenout, quality, and quotasfull exits.",
    inboundParams: ["m"],
    exampleQuery: "m={m}",
    exits: exitsFor("bilendi"),
    setupSteps: [
      "Choose the Bilendi / Maximiles preset and enter your project token.",
      "Use the entry URL ending in ?m={m}.",
      "Exits are built from the token on https://survey.maximiles.com with p=TOKEN and m={m}.",
      "If the token is missing, exits stay blank and the preview warns you.",
    ],
    seoTitle: "Bilendi panel setup for Pricing Research Studio",
    seoDescription: "Set up Bilendi or Maximiles BYOP with the project token builder and m respondent id.",
    h1: "Bilendi / Maximiles setup: project token and m respondent id",
    troubleshooting: [
      "If the token is missing, exits stay blank and the round-trip preview warns that the Bilendi project token is missing.",
    ],
    faqs: [
      {
        q: "How are Bilendi exit URLs built?",
        a: "Enter the project token. Pricing Research Studio builds complete, screenout, quality, and quotasfull URLs with p=TOKEN and m={m}.",
      },
    ],
  },
  {
    slug: "cloudresearch",
    provider: "cloudresearch",
    name: "CloudResearch Connect",
    summary: "Connect sends participantId, projectId, and assignmentId. Paste the completion links Connect gives you.",
    inboundParams: ["participantId", "projectId", "assignmentId"],
    exampleQuery: "participantId=[participantId]&projectId=[projectId]&assignmentId=[assignmentId]",
    exits: exitsFor("cloudresearch"),
    setupSteps: [
      "Choose the CloudResearch Connect preset.",
      "Copy the entry URL into your Connect project.",
      "Paste the completion and redirect links Connect gives you into Completed, Screenout, Over Quota, and Quality Fail.",
      "If Duplicate is blank, blocked duplicates follow Screenout.",
      "Turn on Require a respondent ID if entries without participantId should be blocked.",
    ],
    seoTitle: "CloudResearch Connect panel setup for Pricing Research Studio",
    seoDescription:
      "Set up CloudResearch Connect BYOP with participantId entry and pasted completion links for a pricing study.",
    h1: "CloudResearch Connect setup: participant id and completion links",
    troubleshooting: [
      "projectId and assignmentId are stored for reconciliation.",
      "A blank Duplicate falls back to Screenout.",
    ],
    faqs: [
      {
        q: "What identifier does CloudResearch Connect send?",
        a: "Connect sends participantId as the respondent id, plus projectId and assignmentId for reconciliation.",
      },
    ],
  },
];

export function panelGuideBySlug(slug: string): PanelGuide | null {
  return PANEL_GUIDES.find((guide) => guide.slug === slug) ?? null;
}
