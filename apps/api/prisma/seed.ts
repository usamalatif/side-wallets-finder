import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const SEED_KOLS = [
  {
    name: 'ansem',
    twitterHandle: '@blabordeaux',
    mainWallet: 'Ai4zqY7gjyAPUQCew28bH7J5hBjD3tQ4UKS6BVq2HWMP',
  },
  {
    name: 'hsakatrades',
    twitterHandle: '@HsakaTrades',
    mainWallet: '9uGCaW8V7gBHvjNuJ7iBXoFnFBFSGKDi2aaCbfBLMkR8',
  },
  {
    name: 'crashiusclay',
    twitterHandle: '@CrashiusClay69',
    mainWallet: 'B1rRmMmFanJBDK8kMn7cJSGGgPVjhiDSGBQ1TvbjmPEQ',
  },
  {
    name: 'degendevil',
    twitterHandle: '@DegenSpartan',
    mainWallet: 'AC5RDfQFmDS1deWZos921JfqscXdByf8BKHs5ACWjtW2',
  },
  {
    name: 'soljakey',
    twitterHandle: '@soljakey',
    mainWallet: '2PNq3rh1x3cHk5BWFJZESBL6pBgAUxTApJaf6D7CnRbj',
  },
];

async function main() {
  console.log('Seeding database...');

  for (const kol of SEED_KOLS) {
    const created = await prisma.kOL.create({
      data: {
        name: kol.name,
        twitterHandle: kol.twitterHandle,
        verified: true,
        wallets: {
          create: {
            address: kol.mainWallet,
            type: 'MAIN',
            confidenceScore: 100,
            discoveryMethod: 'manual',
          },
        },
      },
    });
    console.log(`  Created KOL: ${created.name} (${created.id})`);
  }

  console.log('Seeding complete.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
