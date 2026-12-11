import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const offices = [
  { code: 'PRES', name: 'Office of the President', category: 'EXECUTIVE' },
  { code: 'VP', name: 'Office of the Vice President', category: 'EXECUTIVE' },
  { code: 'SG', name: 'Office of the Secretary General', category: 'EXECUTIVE' },
  { code: 'PRO', name: 'Office of the Public Relations Officer', category: 'EXECUTIVE' },
  { code: 'MEDIA', name: 'Office of the Media Officer', category: 'EXECUTIVE' },
  { code: 'ORGSEC', name: 'Office of the Organising Secretary', category: 'EXECUTIVE' },
  { code: 'FINSEC', name: 'Office of the Financial Secretary', category: 'EXECUTIVE' },
  { code: 'TREAS', name: 'Office of the Treasurer', category: 'EXECUTIVE' },
  { code: 'AUD', name: 'Office of the Auditor', category: 'EXECUTIVE' },
  { code: 'LEGAL', name: 'Office of the Legal Adviser', category: 'EXECUTIVE' },
  { code: 'WELFARE', name: 'Office of the Welfare Officer', category: 'EXECUTIVE' },
  { code: 'PROTOCOL', name: 'Office of the Protocol Officer', category: 'EXECUTIVE' },
  { code: 'SPORTS', name: 'Office of the Sports Officer', category: 'EXECUTIVE' },
  { code: 'BOT-CHAIR', name: 'Office of the Board of Trustees Chairman', category: 'BOARD_OF_TRUSTEES' },
  { code: 'PATRON', name: 'Office of the Patron', category: 'PATRON' },
];

const permissions = [
  ['members.read', 'View and search member records'],
  ['members.approve', 'Approve member registrations'],
  ['members.status.manage', 'Activate, suspend, or soft-delete member accounts'],
  ['profile-requests.manage', 'Review member profile change requests'],
  ['board.offices.manage', 'Create and edit organizational offices'],
  ['board.appointments.manage', 'Appoint and manage officeholders'],
  ['broadcasts.manage', 'Create and manage broadcasts'],
  ['support.manage', 'View and respond to support tickets'],
  ['payments.read', 'View payment records'],
  ['settings.manage', 'Manage application settings'],
  ['admins.manage', 'Manage administrator accounts'],
  ['audit.read', 'View audit logs'],
  ['correspondence.read', 'View official correspondence'],
  ['correspondence.create', 'Draft official correspondence'],
  ['correspondence.approve', 'Approve official correspondence'],
  ['correspondence.issue', 'Issue approved official correspondence'],
  ['correspondence.revoke', 'Revoke issued official correspondence'],
] as const;

async function main() {
  for (const [name, description] of permissions) {
    await prisma.permission.upsert({
      where: { name },
      create: { name, description },
      update: { description },
    });
  }

  for (const office of offices) {
    await prisma.office.upsert({
      where: { code: office.code },
      create: office,
      update: {},
    });
  }

  await prisma.role.upsert({
    where: { code: 'NO_ACCESS' },
    create: {
      code: 'NO_ACCESS',
      name: 'No Access',
      description: 'No permissions are granted by default.',
      isSystem: true,
    },
    update: {
      permissions: { deleteMany: {} },
    },
  });

  console.log(`Seeded ${permissions.length} permissions, ${offices.length} offices, and the no-access role.`);
}

main()
  .catch((error: unknown) => {
    console.error('Failed to seed board RBAC data:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
