import type { ScriptType } from "../types";

export const FIA_ANNUITY_SCRIPT: ScriptType = {
  id: "fiaAnnuity",
  label: "FIA / Annuity",
  heading: "Fixed Indexed Annuity Script",
  mindset:
    "2-Call Close System. Call 1 is discovery only -- do not pitch, just listen and qualify. Call 2 is the presentation and close. Patience and process win this sale.",
  sections: [
    {
      id: "fia1",
      title: "Call 1 -- Opener",
      objectionsKey: "fia_open",
      blocks: [
        { kind: "subLabel", text: "Opening Line" },
        {
          kind: "client",
          html: '"Hi, is this [Client Name]? Hey [Client Name]<span class="pause">....</span> this is [Agent Name] with Tier 1 Financial -- how are you doing today?"',
        },
        {
          kind: "agentNote",
          html: "<strong>Genuine pause. Let them respond. Do not steamroll into the pitch.</strong>",
        },
        { kind: "subLabel", text: "Bridge to Purpose" },
        {
          kind: "client",
          html: '"The reason for my call -- you had reached out about your retirement savings and looking at options to grow your money without the risk of losing it in the market. Is that right? Perfect. I just want to ask a few quick questions to see if what I do is even a fit. Cool?"',
        },
        {
          kind: "agentNote",
          html: "<strong>Get the yes. Micro-commitment before you ask anything personal.</strong>",
        },
      ],
    },
    {
      id: "fia2",
      title: "Call 1 -- Funds Discovery",
      objectionsKey: "fia_funds",
      blocks: [
        {
          kind: "checklist",
          label: "Ask All Three -- Flow Conversationally",
          items: [
            {
              text: '"So [Client Name]<span class="pause">....</span> help me understand your situation a little better -- what\'s the account or money you\'re thinking about? Is it a 401(k), IRA, pension rollover, CDs, savings -- what are we working with?"',
              filler: "Listen for source of funds. Repeat it back. Confirm.",
            },
            {
              text: '"And roughly how much are we talking about? Ballpark is completely fine."',
              filler:
                'If they hesitate: "Even a range helps me make sure I\'m showing you the right options."',
            },
            {
              text: '"Got it. And what\'s that money doing for you right now -- do you know what it\'s earning or how it\'s been performing?"',
              filler:
                'If in the market: "Has it been up and down with everything, or is it in something more stable?"',
            },
          ],
        },
      ],
    },
    {
      id: "fia3",
      title: "Call 1 -- Uncover the Pain",
      objectionsKey: "fia_pain",
      blocks: [
        {
          kind: "gold",
          html: '<span class="q">"What made you start looking into other options? Like what\'s going on that made you want to take a closer look at this?"</span>',
        },
        {
          kind: "agentNote",
          html: "<strong>Most important question on the call. Shut up and let them talk.</strong> Key pain points to listen for: market volatility fear, nearing retirement, spouse's concern, lost money before, frustration with no growth. Whatever they say -- reflect it back.",
        },
        {
          kind: "client",
          html: '"Has there been a point -- maybe 2008, 2020, or even recently -- where you watched that account drop and it made your stomach drop with it?"',
        },
        {
          kind: "agentNote",
          html: 'If yes -- anchor that emotion. <em>"And that\'s exactly what we\'re trying to make sure never happens again."</em>',
        },
        {
          kind: "client",
          html: '"Here\'s a question I ask everyone -- if you had to rank what matters more to you: making sure you absolutely cannot lose this money, or making sure it grows as fast as possible -- which wins?"',
        },
        {
          kind: "agentNote",
          html: "Most FIA prospects say protection, or 'both.' If they say pure growth above all else -- they may be a better fit for something else. Qualify here.",
        },
        {
          kind: "client",
          html: '"Are you thinking about this money as something that\'ll eventually pay you a monthly income -- like a personal pension -- or more of a long-term nest egg you want growing in the background?"',
        },
        {
          kind: "agentNote",
          html: "Income = income rider conversation on Call 2. Growth only = focus on cap rates and index performance.",
        },
        {
          kind: "client",
          html: '"When are you thinking you\'d want to start drawing on this money? Are you retired now, or do you have a few years still?"',
        },
        {
          kind: "agentNote",
          html: "Under 5 years to retirement with this being ALL their money -- flag a suitability concern. Over 5 years -- ideal FIA candidate.",
        },
      ],
    },
    {
      id: "fia4",
      title: "Call 1 -- Position the Concept",
      objectionsKey: "fia_concept",
      blocks: [
        { kind: "subLabel", text: "Recap Their Situation First" },
        {
          kind: "client",
          html: '"Okay<span class="pause">....</span> so let me make sure I have this right -- you\'ve got [Rollover Amount] in a [Source of Funds], it\'s [been in the market / sitting earning (Current Rate)], and what you really want is to make sure that money grows without having to worry about losing it every time the market has a bad quarter. Is that fair?"',
        },
        {
          kind: "agentNote",
          html: "<strong>Get confirmation before you introduce the product.</strong>",
        },
        { kind: "subLabel", text: "Introduce the FIA Concept" },
        {
          kind: "client",
          html: '"So what I specialize in is something called a Fixed Indexed Annuity -- and before you tune out, I know \'annuity\' has a bad reputation, but hear me out for 30 seconds because this is genuinely different from what most people think.<br><br>A Fixed Indexed Annuity is a contract with an insurance company. Your money is NOT in the stock market -- but your growth is linked to how the market performs. So when the market goes up, you capture a portion of those gains up to a cap. And when the market goes down? You earn zero. Not negative. Zero. Your principal is completely protected by a 0% floor. You simply cannot lose money."',
        },
        {
          kind: "agentNote",
          html: 'Watch for their reaction. If they say "what\'s the catch" -- perfect. Move to next block.',
        },
        { kind: "subLabel", text: 'Handle the "What\'s the Catch" Moment' },
        {
          kind: "client",
          html: '"Now you\'re probably thinking -- what\'s the catch, right? And it\'s a fair question. The trade-off is the cap rate. In exchange for the downside protection, there\'s a ceiling on how much you can earn in a given year. So you won\'t capture the full 25% the S&P had in 2023 -- but you also didn\'t lose 38% in 2008. For most people who are protecting retirement money, that trade-off is worth every penny."',
        },
      ],
    },
    {
      id: "fia5",
      title: "Call 1 -- Set the Close Appointment",
      objectionsKey: "fia_appt",
      blocks: [
        {
          kind: "client",
          html: '"What I\'d like to do is take your specific situation -- [Rollover Amount] from your [Source of Funds] -- and put together the actual numbers for you. Show you what the current cap rates look like, what your money could realistically grow to, and if income is on the table, what that guaranteed monthly number could be. Does that sound worth a second conversation?"',
        },
        {
          kind: "client",
          html: '"Are you generally more available in the morning or afternoon? And would [day option 1] or [day option 2] work for you?"',
        },
        { kind: "agentNote", html: "<strong>Two options only. Never open-ended.</strong>" },
        {
          kind: "client",
          html: '"Perfect, I\'ve got you for [Appointment Date] at [Time]. One thing -- is [Client Name] the only person on this call, or will your spouse or partner be joining us? Because this affects both of you, and I\'d love to have them there so nobody\'s out of the loop."',
        },
        {
          kind: "agentNote",
          html: "<strong>Getting both spouses on the close call is non-negotiable. Absent spouse is the #1 reason for stalls.</strong>",
        },
        {
          kind: "client",
          html: '"Excellent. So I\'ll see you [Appointment Date]. I\'m going to put together the numbers specifically for [Rollover Amount] -- cap rates, growth projections, and income scenarios -- and we\'ll walk through it together. Any questions before I let you go?"',
        },
      ],
    },
    {
      id: "fia6",
      title: "Call 2 -- Re-Engage and Education",
      objectionsKey: "fia_edu",
      blocks: [
        { kind: "subLabel", text: "Warm Opener" },
        {
          kind: "client",
          html: '"Hey [Client Name]<span class="pause">....</span> it\'s [Agent Name] with Tier 1 Financial -- we spoke [X days] ago. How\'s everything going?"',
        },
        {
          kind: "agentNote",
          html: "Brief. Do not over-chit-chat. They're showing up for the numbers.",
        },
        { kind: "subLabel", text: "Re-Anchor to Their Pain" },
        {
          kind: "client",
          html: '"Before I pull up the numbers<span class="pause">....</span> I just want to make sure nothing\'s changed on your end. You had mentioned you had [Rollover Amount] in your [Source of Funds], and the main thing you wanted was to make sure that money keeps growing without the risk of watching it drop every time the market has a rough stretch. Still the goal?"',
        },
        {
          kind: "agentNote",
          html: "If anything changed -- new concern, spouse has questions, they talked to someone -- surface it NOW, before you present.",
        },
        { kind: "subLabel", text: "Set the Frame for Education" },
        {
          kind: "client",
          html: '"Before I show you the specific product, I want to make sure we\'re on the same page about how these work -- because I think it makes the numbers make a lot more sense. Is that okay?"',
        },
        { kind: "subLabel", text: "Explain the Floor" },
        {
          kind: "client",
          html: '"So the cornerstone of a Fixed Indexed Annuity is what\'s called the floor. Your floor is 0%. What that means in plain English is -- no matter what the stock market does, you cannot lose a single dollar of your principal. 2008, the market dropped 38%. Someone in an FIA that year earned zero. Not negative 38. Zero. Their account looked exactly the same on January 1st as it did the year before. That\'s the floor."',
        },
        {
          kind: "agentNote",
          html: 'Let that land. <strong>Pause after "zero."</strong> Watch for their reaction.',
        },
        { kind: "subLabel", text: "Explain the Cap" },
        {
          kind: "client",
          html: '"Now the other side of that is the cap. Because the insurance company is guaranteeing your downside, they put a ceiling on your upside. Right now the cap on this product is [Cap Rate]. So if the [Index] goes up 20% this year, you earn [Cap Rate]. If it goes up 8%, you earn 8%. The cap only matters when the market outperforms it -- and when it does, you still win. You just don\'t win as much as someone who was fully exposed to the risk."',
        },
        { kind: "subLabel", text: "The Trade-Off Summary" },
        {
          kind: "client",
          html: '"So the way I describe it is this: you\'re giving up the ceiling in exchange for a bulletproof floor. For money you cannot afford to lose -- retirement money -- most people look at that trade and say \'that\'s exactly what I want.\' Does that make sense?"',
        },
        { kind: "agentNote", html: "Get a yes before moving to the product presentation." },
        { kind: "subLabel", text: "Income Rider -- Only If Client Expressed Income Need on Call 1" },
        {
          kind: "client",
          html: '"Now there\'s one more piece that\'s relevant for you specifically, since you mentioned wanting this to become income eventually. This carrier offers what\'s called an income rider -- think of it as a separate account that grows at a guaranteed rate of [Roll-Up Rate] every single year, regardless of what the index does. That account is specifically used to calculate your guaranteed lifetime income. So even if the market flatlines for five years, your income base keeps growing. When you\'re ready to turn the income on, it pays you [Monthly Income] per month, guaranteed for life."',
        },
      ],
    },
    {
      id: "fia7",
      title: "Call 2 -- Present the Numbers",
      objectionsKey: "fia_pres",
      blocks: [
        {
          kind: "client",
          html: '"Alright<span class="pause">....</span> so here\'s what I put together for your situation. The product I want to walk you through is the [Product Name] through [Carrier]. [Carrier] has been around since [Year], they\'re A-rated, and this is one of the strongest FIA products in the market right now for someone in your position."',
        },
        {
          kind: "client",
          html: '"This product is linked to the [Index]. The current cap rate is [Cap Rate]. That means in any year the index finishes positive, you can earn up to [Cap Rate]. In any year it finishes negative -- you earn zero. Principal protected. No losses."',
        },
        {
          kind: "client",
          html: '"Now I always like to put this in perspective. Looking at the S&P 500 historically, it\'s been positive about 75% of years. So roughly 3 out of every 4 years, you\'d be earning something -- up to your cap. The years it\'s down, you sit at zero. Over a 7 or 10-year period, this strategy has historically outperformed keeping money in CDs or money markets while completely eliminating the downside. You\'re not getting rich overnight, but you\'re not going backwards either."',
        },
        {
          kind: "agentNote",
          html: 'Do NOT guarantee historical results. Frame as "historically" and "based on index performance." Stay compliant. Use carrier illustration software -- moderate and conservative scenarios only. Never best-case only.',
        },
        {
          kind: "client",
          html: '"Let me show you what this could look like on [Rollover Amount]. In a moderate scenario -- assuming the index averages somewhere around [Conservative Credited Rate] per year net of the cap -- over [Term] years you\'re looking at roughly [Projected Value]. And remember -- that\'s with zero possibility of it going below [Rollover Amount]. Your starting point is your worst case."',
        },
        { kind: "subLabel", text: "If Income Rider -- Present the Income" },
        {
          kind: "client",
          html: '"And if you turn the income on at [Retirement Age] -- based on the [Income Rider] growing your income base at [Roll-Up Rate] per year -- you\'d be looking at [Monthly Income] per month for the rest of your life. That\'s [Annual Income] a year, guaranteed, no matter how long you live and regardless of what the market does."',
        },
      ],
    },
    {
      id: "fia8",
      title: "Call 2 -- Rollover Process + Trial Close + Application",
      objectionsKey: "fia_close",
      blocks: [
        { kind: "subLabel", text: "Make the Rollover Simple" },
        {
          kind: "client",
          html: '"Now -- the logistics of moving the money. I know \'rollover\' sounds like a headache, but it\'s genuinely one of the most straightforward things we do. We initiate a direct transfer from your [Source of Funds] to [Carrier]. It goes account to account. You never touch the money<span class="pause">....</span> so there\'s zero tax event, no penalties, no withholding. My team handles the paperwork end-to-end. Your job is just to get started."',
        },
        {
          kind: "client",
          html: '"From application to funds transfer typically runs about 3 to 6 weeks depending on your current custodian. The second those funds arrive at [Carrier], your contract is in force and your floor kicks in immediately."',
        },
        { kind: "subLabel", text: "Trial Close" },
        {
          kind: "gold",
          html: '<span class="q">"Based on everything I\'ve walked you through -- does this feel like something that makes sense for your situation?"</span>',
        },
        {
          kind: "agentNote",
          html: "<strong>STOP TALKING. Let them respond. Silence is the close.</strong>",
        },
        { kind: "subLabel", text: "If Positive -- Move to Application" },
        {
          kind: "client",
          html: '"Great. So the next step is straightforward -- we get the application submitted. It\'s a digital e-app, takes about 10 minutes, and I walk you through it. I\'ll need your full legal name, date of birth, Social Security number, and the name of your beneficiary. Do you have that handy?"',
        },
        {
          kind: "client",
          html: '"And who would you want to name as your beneficiary -- the person this money goes to if something were to happen to you?"',
        },
        {
          kind: "agentNote",
          html: "Naming a beneficiary makes it concrete and personal. It is a natural closing step that confirms commitment.",
        },
        { kind: "subLabel", text: "Assumptive Close" },
        {
          kind: "client",
          html: '"Let\'s go ahead and get the application in while we have all the numbers in front of us. I\'ll send the e-app link to your email right now -- what\'s the best address to send that to?"',
        },
        {
          kind: "agentNote",
          html: "Move forward. If they stop you, that is the next objection to address -- do not preemptively hesitate.",
        },
        { kind: "subLabel", text: "Post-Application Confirmation" },
        {
          kind: "client",
          html: '"Perfect, [Client Name]. Application is submitted. Here\'s what happens from here -- [Carrier] will send a welcome packet, and my team will initiate the transfer from your [Source of Funds]. The whole process takes about [Timeline]. I\'ll be your point of contact throughout. My direct number is [Agent Number] -- anything at all, text or call me."',
        },
        { kind: "subLabel", text: "Referral Seed" },
        {
          kind: "client",
          html: '"One last thing -- if you know anyone else who has retirement money that\'s just sitting somewhere not working for them, I\'d love to help. That\'s exactly what we do."',
        },
      ],
    },
  ],
};
