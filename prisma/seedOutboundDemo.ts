import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const adapter = new PrismaPg({ connectionString: process.env.DIRECT_URL ?? process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

// Reserved-for-fiction numbers (555-01XX) — never a real, dialable number,
// so this is safe to seed anywhere, demo or local dev alike.
const DEMO_PHONES = [
  "+15555550101",
  "+15555550102",
  "+15555550103",
  "+15555550104",
  "+15555550105",
];

const DEMO_CONTACTS = [
  { firstName: "Alice", lastName: "Martin", state: "FL", productInterest: "Final Expense" },
  { firstName: "Robert", lastName: "Hughes", state: "TX", productInterest: "Final Expense" },
  { firstName: "Carla", lastName: "Nguyen", state: "OH", productInterest: "Mortgage Protection" },
  { firstName: "David", lastName: "Osei", state: "GA", productInterest: "Final Expense" },
  { firstName: "Teresa", lastName: "Lopez", state: "AZ", productInterest: "IUL" },
];

async function main() {
  const email = process.env.SEED_ADMIN_EMAIL ?? "admin@example.com";
  const agent = await prisma.user.findUnique({ where: { email } });
  if (!agent) {
    console.error(`No user found for ${email} — run the main seed (npm run db:seed) first.`);
    process.exit(1);
  }

  const existingDemoList = await prisma.contactList.findFirst({
    where: { agentId: agent.id, name: "Demo Leads" },
  });
  if (existingDemoList) {
    console.log("Outbound Suite demo data already seeded for this agent, skipping.");
    return;
  }

  const list = await prisma.contactList.create({
    data: { agentId: agent.id, name: "Demo Leads", sourceType: "MANUAL" },
  });

  for (let i = 0; i < DEMO_CONTACTS.length; i++) {
    const c = DEMO_CONTACTS[i];
    await prisma.contact.create({
      data: {
        agentId: agent.id,
        listId: list.id,
        firstName: c.firstName,
        lastName: c.lastName,
        state: c.state,
        productInterest: c.productInterest,
        consent: "Yes",
        leadSource: "Demo Data",
        phones: { create: [{ phoneE164: DEMO_PHONES[i], priority: 1 }] },
      },
    });
  }

  const campaign = await prisma.campaign.create({
    data: {
      agentId: agent.id,
      name: "Demo List Campaign",
      sourceType: "LIST",
      listId: list.id,
      status: "DRAFT",
      steps: {
        create: [
          {
            stepOrder: 1,
            dayOffset: 0,
            phonePriority: 1,
            messageTemplate: "Hi {{firstName}}, this is {{agentName}} — got a minute to chat about your {{productInterest}} quote?",
            variants: [],
            useAi: false,
          },
          {
            stepOrder: 2,
            dayOffset: 2,
            phonePriority: 1,
            messageTemplate: "Hey {{firstName}}, just following up — still a good time to grab 10 minutes this week?",
            variants: [],
            useAi: true,
          },
        ],
      },
    },
  });

  await prisma.outboundAgentSettings.upsert({
    where: { userId: agent.id },
    update: {},
    create: {
      userId: agent.id,
      aiSystemPrompt: "Be warm, concise, and always confirm before booking.",
      appointmentConfirmationTemplate: "You're all set, {{firstName}}! {{agentName}} will call you at your scheduled time.",
      appointmentReminderTemplate: "Hi {{firstName}}, reminder — {{agentName}} is calling you shortly.",
    },
  });

  console.log(
    `Seeded Outbound Suite demo data for ${email}: list "${list.name}" (${DEMO_CONTACTS.length} contacts), campaign "${campaign.name}".`,
  );
  console.log(
    "No live Google Sheet is seeded — there's no demo Google service account to connect one to. " +
      "Connect your own sheet on the Manage page to see the live-sync path; this demo data only " +
      "exercises the List campaign path.",
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
