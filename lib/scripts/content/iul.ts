import type { ScriptType } from "../types";

export const IUL_SCRIPT: ScriptType = {
  id: "iulCashValue",
  label: "IUL / Cash Value",
  heading: "IUL / Cash Value Life Script",
  mindset:
    "Be the educator, not the salesperson. The more they understand, the easier the close. Ask great questions, anchor to their goals, and let the product sell itself.",
  sections: [
    {
      id: "iu1",
      title: "Introduction",
      objectionsKey: "iu_intro",
      blocks: [
        {
          kind: "client",
          html: '"(Client\'s Name)? Hey (Client\'s Name)<span class="pause">....</span> it\'s (Agent). I\'m calling because it looks like we have an open application under your name -- (Client\'s Full Name). You recently asked to get some information about cash value life insurance. Do you remember that?"',
        },
        {
          kind: "condition",
          html: '<strong>IF NO:</strong> "You might have seen our ad on our Facebook platform -- talking about life insurance and becoming your own bank, using cash value life insurance to start a business<span class="pause">....</span> the same way Walt Disney did. Does that ring a bell?"',
        },
        {
          kind: "condition",
          html: '<strong>IF YES:</strong> "Ok, cool. Yes -- what made you submit a request? Anything specific you had in mind or just looking at some options? How can I help?" <em>[Let the client respond]</em>',
        },
      ],
    },
    {
      id: "iu2",
      title: "Discovery Questions",
      objectionsKey: "iu_disc",
      blocks: [
        {
          kind: "checklist",
          label: "Ask ALL of These Before Providing a Quote",
          items: [
            {
              text: 'Anything specific that sparked your interest? Becoming your own bank or building wealth<span class="pause">....</span> maybe starting a business?',
              filler:
                'Make them answer -- do not let them off with "just curious." This anchors the entire conversation. Dig until you get a real answer.',
            },
            {
              text: 'Did you have life insurance before<span class="pause">....</span> or would this potentially be your first policy?',
              filler:
                "If they have existing coverage: flow into the existing insurance questions below.",
            },
            {
              text: 'Ok (Client\'s Name)<span class="pause">....</span> just so we can make sure we\'re on the same page -- what\'s the main reason for doing it this way instead of, say, putting money under the mattress or doing some sort of other fund? Is it the compounding interest<span class="pause">....</span> maybe how you can be your own bank?',
              filler:
                "Let them explain in their own words. Whatever they say here -- use it later when you present the solution.",
            },
            {
              text: "And where does the need for life insurance come into play? (soft tone) If you passed away next week -- God forbid -- who are you leaving behind? Do you have a spouse? Kids? Tell me a little bit about your situation.",
              filler:
                "This is where you find the emotional anchor. Listen carefully. Everything you pitch after this should come back to the people they just named.",
            },
            {
              text: "Who would be the person handling everything?",
              filler:
                '"Got it<span class="pause">....</span> and how old are they?" Note the beneficiary\'s name -- use it throughout the rest of the call.',
            },
            {
              text: 'As of now<span class="pause">....</span> would they pay out of pocket, take a loan, or is that one of the reasons you wanted to set this life insurance up?',
              filler:
                'This reveals how aware they are of the financial gap. If they say "I don\'t know" -- that\'s your moment to educate.',
            },
            {
              text: 'Ok (Client\'s Name)<span class="pause">....</span> you\'ve been looking into this for a while now -- so why do you want to take action on this now? Why is this important?',
              filler:
                'This is the urgency question. Whatever their answer -- validate it and tie it to the solution. If they hesitate, gently push: "Something had to make you fill out that form<span class="pause">....</span> what was it?"',
            },
          ],
        },
        {
          kind: "checklist",
          label: "If They Already Have Insurance -- Ask These",
          items: [
            {
              text: "Ok, great! How long have you had that life insurance policy?",
              filler:
                '"Got it<span class="pause">....</span> and is that through work or something you own personally?"',
            },
            {
              text: "Do you like the policy you have right now?",
              filler:
                'If yes -- "What do you like about it?" | If no -- perfect setup for the next question.',
            },
            {
              text: "What's wrong with the policy you have in place right now? Why do you feel like it isn't enough?",
              filler:
                "Let them tell you the gap. Never assume -- let them say it out loud. That's the problem you're solving.",
            },
            {
              text: "Just for my understanding -- are you looking to replace that policy or supplement it?",
              filler:
                "Critical distinction. Replacement means you're competing with their existing policy. Supplement means you're adding to it. Confirm before presenting.",
            },
          ],
        },
      ],
    },
    {
      id: "iu3",
      title: "Emphasize the Problem + Present the IUL",
      objectionsKey: "iu_pres",
      blocks: [
        {
          kind: "client",
          html: '"Ok (Client\'s Name)<span class="pause">....</span> so just so I can make sure we\'re on the same page -- you\'re looking at a cash value policy to make sure that: (list their specific solutions -- protect my family, make sure they don\'t lose the house, cover burial expenses, build cash value for retirement, start a business, etc.).<br><br>Is that pretty much what you were looking into?" <em>[Let the client respond]</em><br><br>"Ok sweet! So it sounds like you\'re looking at a cash value life insurance policy. That would either be a Whole Life policy or an Indexed Universal Life -- IUL -- policy. Have you ever heard of those two?<br><br>Ok cool. So both of these policies are super similar. An IUL is a good fit for people with great health<span class="pause">....</span> and if you can\'t qualify for an IUL, most people usually get a Whole Life instead. So what you need to know is both of these coverages..."',
        },
        {
          kind: "bulletNote",
          heading: "Cover Each of These Points",
          items: [
            "It protects you for the rest of your life -- it never expires. Your rate is fixed, so you never have to worry about your monthly payment going up or losing your coverage as you age.",
            "Unlike car insurance or a cell phone payment, where you pay and never see that money again -- with an IUL you're stacking your payments and it builds compound interest.",
            "Over time, if you ever need to pull from it for any reason, it's totally available and tax-free. You can really do whatever you want with it. (Provide a specific example for their situation -- down payment on a house, paying for your daughter's college, etc.)",
            "The index follows the S&P 500 -- but it has a ground level of zero. If the stock market is ever going down, you NEVER lose any money. As soon as the market goes back up, you're gaining that compounding interest again.",
            "The money in the index always remains in the index building compounding interest. What you're actually doing is taking out a loan against the death benefit. So if you decided to take out a loan and not pay it back, your death benefit will decrease by the amount you borrowed. Does that make sense?",
          ],
        },
        { kind: "client", html: '"Does that sound like what you were looking for?"' },
      ],
    },
    {
      id: "iu4",
      title: "Qualifying, Quoting + Premium Breakdown",
      objectionsKey: "iu_quote",
      blocks: [
        { kind: "subLabel", text: "IF YES -- Move to Submit" },
        {
          kind: "client",
          html: '"Ok sweet! I really don\'t have much left for you. So what we can do is go ahead and submit a free application to get you approved. You won\'t be paying any application fees or broker fees.<br><br>The only thing you would potentially pay<span class="pause">....</span> if we get you approved<span class="pause">....</span> would be your policy\'s monthly payment. So what would be a comfortable monthly payment for you? And by the way<span class="pause">....</span> there are no right answers. Some people put $1,000 a month, some people put $100 a month -- it\'s totally up to you. So where would you want to start?"',
        },
        {
          kind: "client",
          html: '"Ok (client\'s name)<span class="pause">....</span> I don\'t know for sure if we can get you approved yet -- but assuming I can get you approved I\'m going to get a quote pulled up for you that way we know exactly how much coverage you can get.<br><br>So (client\'s name)<span class="pause">....</span> what\'s your date of birth? Alright<span class="pause">....</span> and you\'re still living in (State)? Perfect<span class="pause">....</span> and do you smoke or use any tobacco? <em>[Ask remaining medical questions]</em><br><br>Ok awesome<span class="pause">....</span> so it looks like we can get you approved for (coverage amount) for (premium) on a monthly basis.<br><br>Now (client\'s name)<span class="pause">....</span> the company I ran you through is (carrier name) -- have you ever heard of them before? Awesome <em>(or "No worries")</em> -- they\'ve been around for over 100 years and known for having some of the best rates and cash value accumulation. They actually have an A+ rating on the Better Business Bureau as well.<br><br>The quote I pulled up for you is (amount of coverage) for ($ bucks a month) -- now (client\'s name)<span class="pause">....</span> is that a good spot to start, do you want to go up or down, or is that perfect?"',
        },
        { kind: "subLabel", text: "Premium Split Breakdown" },
        {
          kind: "client",
          html: '"Ok (client\'s name) -- so it is life insurance. Now the way this works is the monthly premium that you\'re paying is divided into two portions.<br><br>So let\'s take 50% of your monthly premium<span class="pause">....</span> that goes towards the cost of the insurance. The other 50% of your premium goes into an index<span class="pause">....</span> now that index follows the S&amp;P 500<span class="pause">....</span> are you familiar with the S&amp;P 500?"',
        },
        {
          kind: "condition",
          html: '<em>If yes:</em> "Perfect<span class="pause">....</span> so it works just like a 401K, except that it has a ground level of zero. And what I mean by that is IF the stock market is ever going down, you NEVER lose any money. As soon as the market goes back up, you\'re gaining that compounding interest again. Does that make sense?" <em>[let client answer]</em> "Ok perfect."<br><br><em>If no:</em> "Are you familiar with a 401K? Perfect<span class="pause">....</span> so it works just like a 401K, except that it has a ground level of zero. And what I mean by that is IF the stock market ever goes down, you never lose any money. As soon as the market goes back up, you\'re gaining that compounding interest again. Does that make sense?" <em>[let client answer]</em> "Ok perfect. Now the money in the index is what you have access to borrow. What I mean by that is the money in the index will always remain in the index building compounding interest. What you\'re actually doing is taking out a loan against the death benefit<span class="pause">....</span> so if you decided to take out a loan and not pay it back then your death benefit will decrease the amount you borrowed and didn\'t pay back. Does that make sense?"',
        },
      ],
    },
    {
      id: "iu5",
      title: "Straight Into eApp + Lock Down the Close",
      objectionsKey: "iu_close",
      blocks: [
        {
          kind: "agentNote",
          html: "<strong>Agent:</strong> After they approve the quote -- go straight into eApp. No waiting. No pausing. Pull up the application and start moving.",
        },
        {
          kind: "client",
          html: '"Ok (client name)<span class="pause">....</span> I\'ve got good news and bad news for you. What should I start with?<br><br>The bad news -- is that I\'m your new life insurance agent. You\'ll have to hear my annoying voice here and there.<br><br>The good news is that you got approved! Congratulations.<br><br>Now<span class="pause">....</span> a few final remarks before we hop off.<br><br>1. Make sure you lock in my name and my number. <em>[text client your business card and name as you say that]</em><br><br>2. You will receive a physical copy of the policy in the next 3 to 6 weeks. You also have an electronic copy in your email right now.<br><br>3. Be on the lookout for the initial draft coming out on (date). Recurring payments are every Xth of the month.<br><br>4. Last thing<span class="pause">....</span> if at any point of time you feel like this is too much or too little<span class="pause">....</span> just give me a call and we\'ll take care of it.<br><br>Now before I let you go<span class="pause">....</span> any other questions for me about anything? Well you have a blessed rest of your day!"',
        },
      ],
    },
  ],
};
