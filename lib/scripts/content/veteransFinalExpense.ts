import type { ScriptType } from "../types";

export const VETERANS_FINAL_EXPENSE_SCRIPT: ScriptType = {
  id: "veteransFinalExpense",
  label: "Veterans Final Expense",
  heading: "Veterans Final Expense Script",
  mindset:
    "Speak from the heart. These are veterans and their families -- lead with empathy, earn their trust, and serve them the right coverage.",
  sections: [
    {
      id: "fe1",
      title: "Introduction",
      objectionsKey: "fe_intro",
      blocks: [
        { kind: "subLabel", text: "Open" },
        {
          kind: "client",
          html: '"Hey (client first name)<span class="pause">....</span> this is (Agent) with the Benefits Office.<br><br>I was just giving you a call in regards to the Life options for Veterans. I have your Date of Birth listed here as ___. Correct?<br><br>How are you doing today? That\'s great to hear<span class="pause">....</span><br><br>Now, your main concern was just wanting to make sure that the funeral expense doesn\'t fall a burden on your loved ones, right?<br><br>Got it<span class="pause">....</span> were you also looking to leave some extra money behind as well for your family or just have the funeral expense taken care of?"',
        },
        {
          kind: "agentNote",
          html: "<strong>Agent:</strong> If they have both goals, go to Americo for a replacement.",
        },
      ],
    },
    {
      id: "fe2",
      title: "Dig Into Why",
      objectionsKey: "fe_why",
      blocks: [
        {
          kind: "client",
          html: '"Now god forbid<span class="pause">....</span> if you were to pass away yesterday, and I always say yesterday because I never want to speak anything into existence, who would be the beneficiary responsible for paying for the funeral expenses<span class="pause">....</span> and picking up all the pieces tomorrow?<br><br>What is their name<span class="pause">....</span> spell that out for me.<br><br>Have you thought about whether you were to be buried or cremated?<br><br>Okay and do you have any life insurance or a large savings (beneficiary name) can use to cover the funeral costs?"',
        },
        { kind: "subLabel", text: "If NO Coverage" },
        {
          kind: "client",
          html: '"Got it<span class="pause">....</span> so you just want to make sure (beneficiary name) doesn\'t have to go into any debt or any financial burden, correct??? Yeah, I don\'t think most families can afford it nowadays<span class="pause">....</span> that\'s why most veterans are looking to get this covered.<br><br><span class="q">Do you know how much that costs nowadays???</span><br><br>It looks in the state of (state name)<span class="pause">....</span> an average --<br><br>Cremation costs: $5,000 to $7,000 depending on the celebration and urn.<br><br>Burial costs: $10,000 to $15,000 depending on the fanciness of the service and the opening and closing.<br><br>Granted you are buried in a national cemetery where the VA covers the plot and headstone<span class="pause">....</span> was that what you were planning on?<br><br><em>[If NOT a national cemetery -- $15,000 to $20,000]</em><br><br>After this -- <strong>SKIP to Client Suitability Sheet below.</strong>"',
        },
        { kind: "subLabel", text: "If They HAVE Coverage" },
        {
          kind: "client",
          html: '"Perfect<span class="pause">....</span> I\'m glad you have something that can help out. Now how much do you have in place already to help (beneficiary name)???"',
        },
        {
          kind: "condition",
          html: '<strong>If NOT enough for funeral costs:</strong> "Got it<span class="pause">....</span> do you know how much a funeral can cost nowadays?!<br><br>It looks in the state of (state name)<span class="pause">....</span> an average --<br><br>Cremation costs: $5,000 to $7,000 depending on the celebration and urn.<br><br>Burial costs: $10,000 to $15,000 depending on the fanciness of the service and the opening and closing.<br><br>Granted you are buried in a national cemetery where the VA covers the plot and headstone<span class="pause">....</span> was that what you were planning on?"<br><br><em>[If NOT a national cemetery -- $15,000 to $20,000]</em><br><br>"So you were looking to get additional coverage to fill the gap so (beneficiary name) isn\'t left with any debt<span class="pause">....</span> correct?" <strong>SKIP to Client Suitability Sheet below.</strong>',
        },
        {
          kind: "condition",
          html: '<strong>If DO have enough:</strong> "Perfect<span class="pause">....</span> you were just looking to get this in place to cover the funeral so (beneficiary name) can use that money to help them get by instead of using it to cover the funeral, correct?<br><br>Push Back: God forbid if you were to pass away yesterday, and I always say yesterday because I never want to speak anything into existence<span class="pause">....</span> what would it look like for (beneficiary name) without your income?"',
        },
      ],
    },
    {
      id: "fe3",
      title: "Client Suitability Sheet",
      objectionsKey: "fe_suit",
      blocks: [
        {
          kind: "client",
          html: '"So my job\'s simple<span class="pause">....</span> what we\'ll do is spend a minute on your financial situation just to make sure we can find an affordable option for ya.<br><br>Then about 2 minutes on your medical history to make sure we can get you approved through one of the 26 A-rated carriers."',
        },
        {
          kind: "checklist",
          label: "Financial Questions -- Flow Through These Conversationally",
          items: [
            {
              text: "Now are you currently working, retired, or disabled?",
              filler:
                'IF retired: "I can\'t wait to say that one day! Is every day like a Saturday now?" | IF disabled: "God bless your heart! We\'ll go ahead and add that disability discount."',
            },
            {
              text: "Alright<span class=\"pause\">....</span> what's your total monthly income? Just a ballpark is fine.",
              filler: 'Keep it light -- "No judgment, just need a ballpark for the system."',
            },
            {
              text: 'ALWAYS ASK: Now at the end of the month once you pay all your bills, utilities, and all the fun things you like to do<span class="pause">....</span> how much would you say you are typically left with?',
              filler:
                'Little to no income left ($200 or under): "I completely understand, so that being said<span class="pause">....</span> plans start at $40 to $50 a month. Is that something you could work into your budget every month?" Push back: "I understand<span class="pause">....</span> $40 to $50 a month might be tight on your budget, but how do you expect (beneficiary\'s name) to afford that entire funeral expense? I\'m sure you wouldn\'t want to be remembered as a burden<span class="pause">....</span> am I right?" Income objection "Why do you need to know that?": "By law I\'m not allowed to show you options for more than 10% of your income. Now what would you say you bring in per month, just a ballpark?"',
            },
          ],
        },
        {
          kind: "gold",
          html: '"Now<span class="pause">....</span> (Name) if you were to pass away, what would the situation look like for (beneficiary)?<br>I\'m assuming it would be pretty tough right? <em>[Dig into their personal situation]</em>"',
        },
        {
          kind: "gold",
          html: '"So if I were able to find something comfortable and affordable that would avoid that situation and make sure the final expense doesn\'t fall a burden on the family<span class="pause">....</span><br>that would be important to you, correct?"',
        },
        {
          kind: "checklist",
          label: "Discounts and Banking",
          items: [
            {
              text: "There are two discounts you may qualify for. First -- are you a smoker or non-smoker? Just be honest with me (chuckle)",
              filler:
                'If smoker: "Do you plan on quitting anytime soon over the next couple of years? If YES: Perfect, then we will be able to save you some money there!" | Non-smoker: "We will definitely be able to save you some money there!"',
            },
            {
              text: "Do you bank locally or do you use a digital bank like Chime or Cash App, or one of the bigger banks like Wells Fargo, Chase, or a Credit Union?",
              filler:
                '"And you opened that in the state of (client\'s state), correct? The reason we ask is because most carriers only accept direct deposit as their payment type so we\'ll be able to help you there." Note the name of the financial institution for banking section later.',
            },
          ],
        },
        {
          kind: "agentNote",
          html: "<strong>&#9654; FILL IN PRINTED CLIENT SUITABILITY SHEET NOW</strong>",
        },
        {
          kind: "checklist",
          label: "Health Questions -- Note Year for Any Yes Answers",
          items: [
            {
              text: 'Now a little bit on your health<span class="pause">....</span> for all of your medical needs do you go to the VA or a civilian doctor? Are all of your prescriptions through the VA or civilian?',
            },
            {
              text: "Any heart attacks, heart failure, strokes, TIA, or stents in the last 5 years? If yes: any blood thinners (Plavix, warfarin) or heart meds (Nitrostat, nitroglycerin, Eliquis)?",
            },
            { text: "Any cancer in the last 5 years? What kind? How long in remission -- that means cancer free?" },
            { text: "Any diabetes? If yes: on metformin or insulin?" },
            { text: "Any neuropathy? If yes: taking gabapentin?" },
            { text: "Any breathing complications or COPD? If yes: taking oxygen or inhaler?" },
            { text: "Any kidney or liver problems? If yes to kidney: any kidney failure, disorder, or dialysis?" },
            { text: "Any anxiety or depression? If yes: taking Xanax?" },
            { text: "Are we on any prescription medications for anything aside from what we went over?" },
            { text: 'Then one last thing<span class="pause">....</span> a rough height and weight for you?' },
          ],
        },
        {
          kind: "client",
          html: '"Alrighty<span class="pause">....</span> so just gonna put you on a brief 2 to 5 minute hold and get these options pulled up for you. Any questions for me before I do so? Perfect."',
        },
      ],
    },
    {
      id: "fe4",
      title: "Before Presenting Numbers + Benefits",
      objectionsKey: "fe_benefits",
      blocks: [
        {
          kind: "agentNote",
          html: '<strong>Agent -- Prep While on Hold:</strong> You should be on the FEX Quote Tool putting in the age, gender, and coverage amount and preparing your Bronze, Silver, Gold options. Search their address on <strong>truepeoplesearch.com</strong> by phone number to build credibility before presenting.',
        },
        { kind: "subLabel", text: "Before Presenting Numbers" },
        {
          kind: "client",
          html: '"Now before we go over the packages I\'m going to explain how the process works okay<span class="pause">....</span> so it\'s not like going to your local grocery store<span class="pause">....</span> where you just see it, like it, buy it.<br><br>With this kind of thing we have to get approved for it. The carriers will look at what\'s called the Medical Information Bureau -- the MIB report. It\'s a collection of your medical records, hospitalizations, prescriptions over the last few years.<br><br>It\'s not up to me or the VA to approve you<span class="pause">....</span> it\'s up to the carriers. Which is why we spent a little bit of time on your health. Does that make sense?"',
        },
        { kind: "subLabel", text: "Send Credentials" },
        {
          kind: "client",
          html: '"Now do you receive text messages on this phone? Got it<span class="pause">....</span> there\'s a new protocol here in the state. By law<span class="pause">....</span> I have to send over a copy of my Department of Insurance License so that you have it for your records. Can I trust you with that information?<br><br><em>[SEND ID CARD]</em><br><br>Are you able to pull up my ID card? I apologize in advance for the ugly picture<span class="pause">....</span><br><br>On the left you should see my NPN number which is just a government ID number<span class="pause">....</span> under that my name and contact info<span class="pause">....</span> so you can always reach me."',
        },
        { kind: "subLabel", text: "Write Down Benefits" },
        {
          kind: "client",
          html: '"Now go ahead and grab a pen and paper<span class="pause">....</span><br><br>I\'m gonna give you some information about the benefits that come with this type of plan.<br><br><strong>1. Write down Immediate Coverage:</strong> That means as soon as you make your first premium your loved ones will be covered day 1<span class="pause">....</span> there\'s no 2-year waiting period like most carriers!<br><br><strong>2. Write down Locked In:</strong> Premium never increases and coverage never decreases!<br><br><strong>3. Write down Tax-Free:</strong> This one\'s my favorite because your loved ones don\'t have to pay any taxes on the money they receive. It\'s really the only thing that\'s tax free nowadays<span class="pause">....</span> am I right? <em>(chuckle)</em><br><br><strong>4. Write down Living Benefit:</strong> This one is important -- if you get a terminal illness and the doctor tells you that you have 12 to 24 months to live<span class="pause">....</span> you\'ll have access to 50% of the benefit tax-free while you\'re still living!<br><br><strong>5. Write down Double Accidental Payout:</strong> If your cause of death is choking, drowning, slipping, falling, or dying in a car accident<span class="pause">....</span> your coverage would double. It\'s something included in your policy as well.<br><br><strong>6. Lastly, write down Permanent Coverage:</strong> This coverage will never expire on you<span class="pause">....</span> it is a whole life policy."',
        },
        {
          kind: "client",
          html: "\"I just want to preface that once we get approved here, I am assigned to you for life. So what does that mean?<br><br>Simply just means that our job is to make sure that your family is always in the best financial situation possible. So after we get approved, we have what is called annual reviews. Which means that in a year from now we will check in with you and the family.<br><br>At that point we will ask<span class=\"pause\">....</span> 'Hey (client's name), how is everything going with the family.' If you are at that moment saying 'Yeah (your name), everything is going great financially and we want to upgrade the coverage' -- then yes, we can do that.<br><br>But if you are saying 'Hey (your name), we aren't doing the best financially and we want to lower the coverage' -- then no worries, we can do that as well.<br><br>Again, our job is to make sure that no matter what you are in the best financial position possible. So just understand that before going through these options here. Does that make sense? Ok, perfect.\"",
        },
      ],
    },
    {
      id: "fe5",
      title: "Quote Bronze / Silver / Gold",
      objectionsKey: "fe_numbers",
      blocks: [
        {
          kind: "client",
          html: '"Based on what you\'ve told me<span class="pause">....</span> the system has built 3 packages of coverage and you can decide on which option makes the most sense. Now write down <strong>BRONZE</strong>, <strong>SILVER</strong>, and <strong>GOLD</strong><span class="pause">....</span><br><br>The <strong>BRONZE</strong> option will cover a full funeral expense and make sure (beneficiary\'s name) won\'t have to come out of pocket for your funeral<span class="pause">....</span> that will be (Coverage Amount) and that\'s just _____ bucks a month.<br><br>The <strong>SILVER</strong> option will leave a little bit extra behind to cover any leftover bills<span class="pause">....</span> help with inflation<span class="pause">....</span> or even leave a few extra thousand behind for (beneficiary\'s name)<span class="pause">....</span> and that will be (Coverage Amount) and that\'s just _____ bucks a month.<br><br>The <strong>GOLD</strong> option is going to make sure (beneficiary\'s name) is in really good hands<span class="pause">....</span> and doesn\'t really have anything to worry about<span class="pause">....</span> and that will be (Coverage Amount) for _____ bucks a month."',
        },
        {
          kind: "gold",
          html: '<span class="q">Golden Question: "Ok perfect<span class="pause">....</span> now that we have those written down<span class="pause">....</span> which one of those options would make the most sense financially for the family<span class="pause">....</span> God willing we can get you approved?"</span>',
        },
      ],
    },
    {
      id: "fe6",
      title: "Start Application + Health Fillers + Beneficiary",
      objectionsKey: "fe_social",
      blocks: [
        {
          kind: "client",
          html: '"Alright<span class="pause">....</span> now we\'ll go ahead and send in a request for coverage -- it is something you do actually have to qualify for.<br><br>So once we go to submit a request for coverage there\'s 3 pieces of information required on the application just like any other insurance application.<br><br>1. First is your driver\'s license just to confirm your identity<span class="pause">....</span> do you have that on hand? Awesome.<br><br>2. Secondly, your social. That\'s how they\'re going to check your prescriptions and medical history<span class="pause">....</span> that being the main factor on if you\'re approved or declined.<br><br>3. Thirdly either a bank statement or a voided check to confirm there is no prior insurance fraud, money laundering, or anything else illegally linked to your account<span class="pause">....</span> and well of course that\'s how you\'re going to be paying for the policy.<br><br>Does that all make sense? Great."',
        },
        {
          kind: "agentNote",
          html: "<strong>&#9654; HEAD OVER TO CARRIER E-APP NOW</strong><br>Open the carrier application portal and begin entering the client's information. Do not wait until after the call. Start the eApp immediately while you still have them on the line.",
        },
        {
          kind: "checklist",
          label: "First Page of Application",
          items: [
            { text: "Confirm spelling first and last name" },
            { text: "Confirm date of birth and height/weight" },
            {
              text: 'Phone number on file -- "Alright, we\'ll text you over a policy summary afterwards just so you have something in the meanwhile."',
            },
            { text: "What's a good email for you?" },
            {
              text: 'Mailing address -- house or apartment? "This is where we will be mailing out a policy packet with all of your policy details -- something you will want to keep in a safe place."',
            },
            {
              text: 'State born in? City? -- "Obviously you are a US Citizen!" -- Then Social: "Go ahead with your Social." <em>[Make them repeat it twice]</em>',
              filler:
                'SSN Pushback 1: "It\'s just for the application." | PB2: "That\'s just how they go over your medical history and make sure you don\'t weigh 500 pounds or are tied to a hospital bed. Does that make sense? Now go ahead with the social." | PB3: "Most importantly that\'s the ONLY thing on your death certificate when you die for them to pay out your loved ones. Does that make sense? Now go ahead." | Last resort: Send pic of app with their name and carrier showing.',
            },
          ],
        },
        {
          kind: "client",
          html: '"Okay now<span class="pause">....</span> I\'m just going to confirm a few more medical questions for the sake of the application. I know I\'ve already bored you enough. <em>(chuckle)</em>"',
        },
        {
          kind: "checklist",
          label: "Health Filler Questions -- Keep It Light, About 5 Minutes",
          items: [
            { text: "Do you use anything to help you walk around the house? Such as a cane, wheelchair, or scooter?" },
            { text: "Any oxygen equipment to help you breathe?" },
            { text: "Any help with daily activities -- like eating, bathing, toileting, or dressing?" },
            { text: "Any COVID-19 in the last 90 days?" },
            { text: "Any alcohol or drug abuse in your past?" },
            { text: "Any Alzheimer's or Dementia?" },
            { text: "Any AIDS or HIV? Any hepatitis? Any brain tumor or brain aneurysm?" },
            {
              text: 'Lastly<span class="pause">....</span> do you plan on doing any dangerous activities in the next two years like bungee jumping, skydiving, or rock climbing?',
            },
          ],
        },
        {
          kind: "agentNote",
          html: '<strong>Beneficiary Section -- Agent Only:</strong> Confirm beneficiary from earlier. Confirm spelling of name, relationship, and date of birth. Confirm the % of death benefit they will receive. If spouse, ask if they want to put a back-up or contingent beneficiary.<br><br><strong>SPOUSE:</strong> "How long have you been married for??? Any tips for me??? Any grandkids???"<br><strong>CHILD:</strong> "Awesome, do you see them often??? What do you all like to do when you spend time together??? Any grandkids for you???"',
        },
        {
          kind: "gold",
          html: '<span class="q">Golden Question: "Got it<span class="pause">....</span> if you don\'t mind me asking (sir/ma\'am)<span class="pause">....</span> what really got you thinking into getting something like this in place for (beneficiary\'s name)?" <em>[LET THEM TALK]</em></span>',
        },
      ],
    },
    {
      id: "fe7",
      title: "Banking + Lock Down the Close",
      objectionsKey: "fe_close",
      blocks: [
        { kind: "subLabel", text: "Banking Word Track" },
        {
          kind: "client",
          html: '"Hey (client name)<span class="pause">....</span> the next part here is the state\'s anti-money laundering verification portion<span class="pause">....</span> most veterans like for their policy to start when they receive their benefits<span class="pause">....</span> what day is that for you?"',
        },
        {
          kind: "agentNote",
          html: "<strong>Agent:</strong> 1st, 3rd of the month, or 2nd/3rd/4th Wednesday are the ONLY payment dates you should set.",
        },
        {
          kind: "checklist",
          label: "",
          items: [
            { text: "Is your name spelled the same way with (bank name)? Or do you use a middle initial or name?" },
            {
              text: '"Alright, it looks like we are partnered with them<span class="pause">....</span> 9 out of 10 times the routing number that automates is correct. Go ahead and grab a checkbook to confirm it. It should start with<span class="pause">....</span> (first 3 numbers)."',
              filler:
                'Read it off to them. "And the account number?" Make them repeat it twice. "And is this a checking or savings account? Perfect, give me one moment while the system verifies that information is linked to your name -- for your safety and the safety of others." No checkbook Q1: "Do you get your statements via mail or email? My spouse usually leaves that on the kitchen table -- where do you leave yours? Go ahead and grab that." | Q2: "Obviously you have the mobile app on your phone, correct?" | CHECKMATE (no checkbook, no statement, no app): "No worries, I\'ll do you a favor. We\'ll just add the debit card on file for now and update it later. Is it a Visa or Mastercard? Is your name spelled the same on that card? Go ahead with the card number -- then expiration -- then CVV." Make them repeat it twice. Pivot to AIG SIWL.',
            },
          ],
        },
        { kind: "subLabel", text: "Lock Down the Close" },
        {
          kind: "client",
          html: '"So (client name)<span class="pause">....</span> everything is fully submitted at this point. A couple things to recap -- the coverage we applied for was for $XXX and the name of the insurance carrier is XXX. Perfect<span class="pause">....</span> now look out for that policy in the mail -- typically it takes 10 to 12 business days.<br><br>Also, this number we are talking on<span class="pause">....</span> this is my direct line. It\'s the same number my mom calls me on. Anything you ever need in regards to this coverage<span class="pause">....</span> I\'m always the first person you can reach out to. I\'m just a phone call or text away.<br><br>Lastly<span class="pause">....</span> this is important. We always contact the department of insurance in the state and let them know that we have completed the request and submitted an application. The reason we do that is because it should remove you from any kind of lists of solicitations about this coverage. No one will ever contact you about this coverage other than myself or the carrier asking for any personal information.<br><br>But with the internet these days you will still probably get some calls<span class="pause">....</span> but none will be anything in regard to what we did. So if they say they\'re my manager, it\'s incomplete, due for review<span class="pause">....</span> it\'s just a line of crap from some telemarketer trying to pull a fast one on you. Just give us a call so we can report them. We know this coverage is important for you and I don\'t want to see some random person mess up the coverage for your family."',
        },
        { kind: "subLabel", text: "Referrals and Close" },
        {
          kind: "client",
          html: '"I\'ll be sending you a quick text so you can save my number -- my digital card will be in there too if you\'d like to save or share it. The great news is your friends and family may qualify for the same benefits!<br><br>Can you think of one or two people who might benefit from a quick chat about their coverage options<span class="pause">....</span> just have them mention your name if they reach out.<br><br>Before I go, are there any questions I didn\'t answer? Lastly<span class="pause">....</span> was I of service to you and your loved ones? I truly appreciate the chance to serve you. Have a blessed day!"',
        },
        {
          kind: "condition",
          html: '<strong>After close -- Text Client:</strong> "Hey (Client Name), save this number in your phone. Here\'s some basic information about your coverage -- your full policy packet will arrive in the mail within 10-14 business days. Feel free to call me anytime with questions. If you know anyone that could benefit from our services please feel free to share my number or digital card. Referrals are much appreciated! God bless. [Your Name] | Carrier: [ ] | Policy #: [ ] | Coverage: $[ ] | Effective Date: [ ] | Premium: $[ ]"',
        },
      ],
    },
  ],
};
