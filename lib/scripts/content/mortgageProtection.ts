import type { ScriptType } from "../types";

export const MORTGAGE_PROTECTION_SCRIPT: ScriptType = {
  id: "mortgageProtection",
  label: "Mortgage Protection",
  heading: "Mortgage Protection Script",
  mindset:
    "Speak slowly and loudly. 110% volume at 70% speed. Cool, calm, confident, collected. You are the doctor -- they are the patient. Always go for the one-call close.",
  sections: [
    {
      id: "mp1",
      title: "Introduction",
      objectionsKey: "mp_intro",
      blocks: [
        { kind: "subLabel", text: "Opening Line" },
        {
          kind: "client",
          html: '"(Client\'s name)? <em>[wait for the client to respond]</em> Hey, it\'s (Agent). I manage the brokerage that handles all of the mortgage insurance files for (State).<br><br>The file associated with your property on (street name) just got flagged as incomplete<span class="pause">....</span> did you receive your policy packet in the mail?"',
        },
        { kind: "subLabel", text: "If No to Receiving Policy Packet" },
        {
          kind: "client",
          html: '"So you probably remember we had sent you the stuff in the mail a while back, regarding the Liability Coverage for the mortgage. This would be the coverage that pays off your home if you get sick, disabled, or pass away.<br><br>Now one of my underwriters should have reached out to you already, they should have helped you out with this, but I am not seeing any notes here on your file<span class="pause">....</span><br><br>I\'m just the manager here, reaching out to see if you remember what happened with the Liability Coverage?"',
        },
        {
          kind: "condition",
          html: '<strong>If no one helped them:</strong> "Is it just you in the home or is there a significant other or spouse there with you?<br>I just had a few minutes before my next call<span class="pause">....</span> grab a pen and paper for me real quick. Should only take about 10 minutes or so to get this knocked out for you."<br><br><em>*If no -- book an appointment*</em>',
        },
        {
          kind: "condition",
          html: '<strong>If Yes to Receiving Policy Packet -- Already Have a Policy:</strong> "Perfect. It looks like the address I have on file for the policy is (address)?<br>And looks like I have your date of birth here on the policy as (Date of Birth)?<br><br>Okay, perfect. I do apologize -- it looks like you were helped out by one of our junior underwriters<span class="pause">....</span> they just didn\'t leave any notes here on your file.<br><br>Which one of our companies were you helped out with?<br><br>Mmm got it, and how much coverage did you put in place?<br><br>Gotcha. Well it looks like the reason it was flagged and they had me give you a call here is because you may qualify for a lower risk class and get a better rate on your coverage. There have been several rate reductions here in (state).<br><br>Grab a pen and paper and we\'ll get this knocked out in about 10 minutes or so."',
        },
        {
          kind: "agentNote",
          html: "<strong>*If yes -- one call close it* | *If no -- book an appointment*</strong>",
        },
        {
          kind: "subDropdown",
          title: "Need to Book an Appointment Instead? Click Here",
          blocks: [
            { kind: "subLabel", text: "Appointment Booking Script" },
            {
              kind: "client",
              html: '"No worries, I typically run by appointment only anyways<span class="pause">....</span> let me see when I can squeeze you in here on the calendar so we can go through it properly when you have a bit more time<span class="pause">....</span><br><br>Are you generally more available in the morning or afternoon?"',
            },
            {
              kind: "client",
              html: '"Gotcha<span class="pause">....</span> so looks like I can squeeze you in at __(time)__ or a little bit later at __(time)__. Which one of those works best for you?"',
            },
            {
              kind: "client",
              html: '"Any reason you wouldn\'t be available to speak at that time?"',
            },
            {
              kind: "client",
              html: '"Great, I\'ve got you down for [Appointment Date] at [Time]. Any questions before I let you go?"',
            },
            {
              kind: "client",
              html: '"Perfect<span class="pause">....</span> looking forward to speaking and serving you and your family then, have a blessed rest of your day."',
            },
          ],
        },
      ],
    },
    {
      id: "mp2",
      title: "Set the Frame",
      objectionsKey: "mp_frame",
      blocks: [
        {
          kind: "client",
          html: '"Ok great<span class="pause">....</span> is this your first time going through the mortgage protection process, or have you been through this process before?<br><br>It\'s pretty simple -- basically I\'m going to spend 2 minutes asking you some health and financial questions. Based on that it\'s my job as the medical underwriter to run it through the carriers that offer mortgage protection in the state of (state).<br><br>The reason for that is to figure out some various options you\'ll qualify for. Then God willing we are able to figure something out that would make sense financially for you and your family<span class="pause">....</span> I\'ll present those various options to you.<br><br>From there you just let me know what\'s comfortable and affordable, then we\'ll simply submit a request for coverage. Make sense? <em>[wait for the client to respond]</em> Great."',
        },
        { kind: "subLabel", text: "Three Types of Home Insurance" },
        {
          kind: "client",
          html: '"So when you go to buy a home there are 3 types of insurance on the home:<br><br>1. <strong>Private Mortgage Insurance (PMI)</strong> -- this is something the bank requires on their end if you put less than 20% down but does nothing for you or your family. Simply put in place to protect the bank.<br><br>2. <strong>Homeowners Insurance</strong> -- protects the physical property of the home in the event of a flood, fire, or any type of disaster. I\'m sure we\'re familiar with that one.<br><br>3. <strong>Standard Liability Insurance / Mortgage Protection</strong> -- 3rd and most important type of coverage. This is the coverage that protects you and your family in the event you were to become sick, disabled, or pass away to ensure your family is able to stay in the home and it\'s taken care of.<br><br>Any questions on that? Perfect."',
        },
        { kind: "subLabel", text: "Application Requirements" },
        {
          kind: "client",
          html: '"Mortgage protection isn\'t something you can just sign up for at any time like life insurance -- it is something you do actually have to qualify for.<br><br>So once we go to submit a request for coverage there are 3 pieces of information required on the application just like any other insurance application.<br><br>1. First is your driver\'s license just to confirm your identity and driving record -- do you have that on hand? <em>[wait for the client to respond]</em><br><br>2. Secondly, your social. That\'s how they\'re going to check your prescriptions and medical history -- that being the main factor on if you\'re approved or declined.<br><br>3. Thirdly either a bank statement or a voided check to confirm there is no prior insurance fraud, money laundering, or anything else illegally linked to your account -- and well of course that\'s how you\'re going to be paying for the policy.<br><br>Does that all make sense? <em>[wait for the client to respond]</em> Great."',
        },
      ],
    },
    {
      id: "mp3",
      title: "Financial Inventory + Build the Why",
      objectionsKey: "mp_why",
      blocks: [
        {
          kind: "agentNote",
          html: "<strong>New Agents --</strong> Once the client worksheet is filled out, unmute on Discord OR text your mentor and they will tell you what product to write and how to pitch it.",
        },
        {
          kind: "agentNote",
          html: "<strong>&#9654; FILL IN PRINTED CLIENT SUITABILITY SHEET NOW</strong><br>Complete all financial inventory questions on the printed sheet before moving forward.",
        },
        {
          kind: "gold",
          html: '"Now (Name)<span class="pause">....</span> if you were to pass away yesterday, and I always say yesterday because I never want to speak anything into existence, what would the situation look like for (beneficiary)?<br><br>I\'m assuming it would be pretty tough right? <em>[Dig into their personal situation]</em>"',
        },
        {
          kind: "gold",
          html: '"So if I were able to find something comfortable and affordable that would avoid that situation and make sure the mortgage is taken care of and doesn\'t fall a burden on the family<span class="pause">....</span><br><br>That would be important to you, correct?"',
        },
        {
          kind: "client",
          html: '"Ok (client\'s name)<span class="pause">....</span> before we go any further I\'m obviously here to help and serve you, as well as figure out some form of protection for this home -- because this house is your biggest asset and of course we want to do everything we can to ensure we protect and preserve it."',
        },
        { kind: "subLabel", text: "Living Benefits (Only Use If Pitching Term / IUL)" },
        {
          kind: "client",
          html: '"Now, I\'m assuming you were looking for coverage on the living side as well? <em>[phrased as a statement, not a question -- roll into the next portion WITHOUT pausing]</em><br><br>So God forbid any situation where you become sick, disabled, have cancer, heart attack, or any other sort of critical, terminal, or chronic illness or disability -- that your mortgage is taken care of in that aspect as well?"',
        },
      ],
    },
    {
      id: "mp4",
      title: "\u26a0 Equity Protection -- 55+ or Unhealthy ONLY",
      objectionsKey: "mp_resist",
      blocks: [
        {
          kind: "agentNote",
          html: '<strong>IMPORTANT:</strong> Only pitch this if they are unhealthy and you\'re going the whole life / equity protection route. If the client is healthy and you\'re pitching term or IUL -- <strong>SKIP this section entirely.</strong>',
        },
        {
          kind: "client",
          html: '"As I\'m sure you\'re already aware (client\'s name)<span class="pause">....</span> if you wanted to cover the entire mortgage that would be close to another mortgage payment<span class="pause">....</span> which don\'t worry, none of my clients do in your situation. What my clients do in your situation is put together an equity protection plan.<br><br>Has anyone walked you through how the equity protection process works?<br><br>Gotcha<span class="pause">....</span> well basically it\'s a much more practical, much more affordable approach to protecting the mortgage. My goal with you and all of my clients is to solve the maximum amount of your needs with the least amount of insurance possible. Now this plan is different for every client and their situation.<br><br>And well really<span class="pause">....</span> for your situation the most amount of insurance you would need (client\'s name) is around a year to 2 years of mortgage payments to allow (beneficiary) time to mourn, grieve, recover, figure out the financial situation, and move forward in a healthy manner. Does that make sense?"',
        },
        {
          kind: "condition",
          html: '<em>*If they plan on selling:*</em><br>"As well as get the house cleaned up, cleaned out, put on the market, and eventually sold. And what this policy allows for is to give (beneficiary) that grace period of time to get things figured out and get the home sold so he/she isn\'t forced to fire sale the home for $10k, $20k, $50k less than what it\'s fully worth because they couldn\'t afford to keep making the mortgage payments on top of their own bills. Does that make sense (client\'s name)?"',
        },
        {
          kind: "condition",
          html: '<em>*Only use this if they have equity in their home:*</em><br>"Perfect -- the main goal of this policy is to provide (beneficiary) enough time to get things figured out and move forward in a healthy manner as well as protect the (amount of equity) in your home! Does that make sense?<br><br>Perfect<span class="pause">....</span> so we\'re going to be looking at 9 months, 1 year, and 18 months of mortgage payments."',
        },
      ],
    },
    {
      id: "mp5",
      title: "Present Options + Annual Review Pitch",
      objectionsKey: "mp_app",
      blocks: [
        {
          kind: "client",
          html: '"Now (name)<span class="pause">....</span> what I am going to do now is plug all this information into my software here which is going to go through all the carriers in the state of (state) and find us some options that would make the most sense for you. Ok?<br><br>I\'m going to put you on a brief 2 to 5 minute hold here to go ahead and find those options. If you need to do anything in the meantime feel free to do so<span class="pause">....</span> just keep the phone close in case any additional medical questions pop up.<br><br>Ok, perfect. Any questions before we do that?<br><br>Alright<span class="pause">....</span> I\'ll put you on that hold<span class="pause">....</span> if you need anything feel free to holler."',
        },
        { kind: "condition", html: "<em>*Put on hold until you find options*</em>" },
        {
          kind: "client",
          html: "\"Ok perfect (name)<span class=\"pause\">....</span> are you still with me?<br><br>So do you still have that pen and paper handy? Perfect<span class=\"pause\">....</span> I'm going to give you 3 options<span class=\"pause\">....</span> you let me know what option is comfortable and affordable for you and we'll go from there.<br><br>Now before that I want to preface that once we get approved here, I am assigned to you for life. So what does that mean?<br><br>That means that our job is to make sure that your family is always in the best financial situation possible. So after we get approved, we have what is called annual reviews. Which means that in a year from now we will check in with you and the family.<br><br>At that point we will ask 'Hey (client's name), how is everything going with the family.' If you are at that moment saying 'Yeah (your name), everything is going great financially and we want to upgrade the coverage' -- then yes, we can do that.<br><br>But if you are saying 'Hey (your name), we aren't doing the best financially and we want to lower the coverage' -- then perfect, we can do that as well.<br><br>Again, our job is to make sure that no matter what you are in the best financial position possible. So just understand that before going through these options here. Does that make sense? Ok, perfect.\"",
        },
        {
          kind: "condition",
          html: "<em>*HAVE THEM WRITE DOWN OPTIONS*</em>&nbsp;&nbsp;<em>*Tailor coverage amounts to the client's needs and budget. Doesn't always have to be 50%, 100%, and 100% + 1 -- THESE ARE JUST EXAMPLES*</em>",
        },
        {
          kind: "client",
          html: '"Based on what you\'ve told me<span class="pause">....</span> the system has built 3 packages of coverage and you can decide on which option makes the most sense. Now write down <strong>BRONZE</strong>, <strong>SILVER</strong>, and <strong>GOLD</strong><span class="pause">....</span><br><br>The <strong>BRONZE</strong> option covers 50% of your remaining mortgage balance<span class="pause">....</span> so that gives (beneficiary\'s name) the financial runway to get back on their feet, figure things out, get the home on the market if needed, and move forward without being forced into any bad decisions<span class="pause">....</span> that will be (Coverage Amount) and that\'s just _____ bucks a month.<br><br>The <strong>SILVER</strong> option covers 100% of your remaining mortgage balance<span class="pause">....</span> so god forbid anything happened to you, (beneficiary\'s name) never has to worry about losing this home. The mortgage is completely taken care of<span class="pause">....</span> that will be (Coverage Amount) and that\'s just _____ bucks a month.<br><br>The <strong>GOLD</strong> option covers 100% of your remaining mortgage balance plus one full year of income replacement<span class="pause">....</span> so not only is the home fully protected, but (beneficiary\'s name) has an entire year to grieve, recover, and get back on their feet financially without touching a single bill<span class="pause">....</span> that will be (Coverage Amount) and that\'s just _____ bucks a month."',
        },
        {
          kind: "gold",
          html: '"Ok perfect<span class="pause">....</span> now that we have those written down<span class="pause">....</span> which one of those options would make the most sense financially for the family<span class="pause">....</span> God willing we can get you approved?"',
        },
        {
          kind: "agentNote",
          html: "<strong>&#9654; HEAD OVER TO CARRIER E-APP NOW</strong><br>Open the carrier application portal and begin entering the client's information. Do not wait. Start the eApp immediately while you still have them on the line.",
        },
        {
          kind: "client",
          html: '"Ok<span class="pause">....</span> I don\'t want to jump the gun just yet. Now we are going to go through the application here. Bear with me as I pull that up."',
        },
      ],
    },
    {
      id: "mp6",
      title: "Tie Down the Sale",
      blocks: [
        {
          kind: "agentNote",
          html: "<strong>Mindset:</strong> Tie downs at the end are huge -- PROVIDE VALUE IN YOURSELF.",
        },
        {
          kind: "client",
          html: '"Appreciate your patience<span class="pause">....</span> just wrapping up now (client\'s name). Do you still have that pen and paper handy?<br><br>Perfect<span class="pause">....</span> just going to have you write down the details of your coverage that way there\'s no confusion."',
        },
        {
          kind: "checklist",
          label: "Have Them Write Down",
          items: [
            { text: "Name of the company" },
            { text: "Premium per month and recurring bill date" },
            {
              text: "Their benefits -- living benefits, cash value, permanent coverage, cash back, etc.",
            },
            {
              text: "Your name and number -- make sure they also have your contact saved in their phone",
            },
            {
              text: "Security code -- can be anything you want. Intended to prevent other agents from replacing your policy.",
            },
          ],
        },
        {
          kind: "client",
          html: '"Alright (client\'s name)<span class="pause">....</span> those are the details of your coverage. Make sure when you see (premium amount) that is a <strong>GOOD THING</strong><span class="pause">....</span> that means you were <strong>APPROVED</strong> and coverage <strong>IS IN FORCE</strong>.<br><br>Unlike a lot of life insurance policies where there is that two-year waiting period<span class="pause">....</span> this is <strong>DAY 1 COVERAGE</strong>. What that means is once that first payment is made and something happens to you the next day<span class="pause">....</span> this policy is paying out in full.<br><br>You\'re also going to be receiving the policy packet in the mail within the next 7 to 10 business days. If you don\'t get it within that time<span class="pause">....</span> make sure to give me a call and we\'ll get another one mailed out to you.<br><br>Make sure (beneficiary) also has my contact because God forbid when something happens to you (client\'s name)<span class="pause">....</span> I\'m the guy that\'s going to be putting my foot on the insurance company\'s throat to make sure your family is taken care of and paid out fast.<br><br>Lastly<span class="pause">....</span> that security code I gave you -- make sure to keep that safe because if anyone calls you claiming to be me or from my office and they don\'t have that code<span class="pause">....</span> hang up and block their number because they\'re trying to scam you or get information.<br><br>Any questions on anything we went over?<br><br>Sounds good<span class="pause">....</span> I\'ll be calling you in a year to check in on you and explain your benefits. It was a pleasure helping and serving you (client\'s name). Give me a call or shoot me a text if you need anything else<span class="pause">....</span> have a blessed day, and talk in a year."',
        },
      ],
    },
  ],
};
