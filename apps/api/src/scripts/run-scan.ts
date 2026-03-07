import { prisma } from '../lib/prisma.js';
import { runHistoricalScan } from '../services/detection/historical-scan.js';

async function main() {
  const kols = await prisma.kOL.findMany({
    include: { wallets: { where: { type: 'MAIN' } } },
  });

  console.log('KOLs in DB:');
  for (const k of kols) {
    console.log(`  ${k.id} | ${k.name} | ${k.wallets[0]?.address ?? 'no main wallet'}`);
  }

  // Scan target by name from CLI arg, default to first KOL
  const targetName = process.argv[2]?.toUpperCase();
  const target = (targetName ? kols.find((k) => k.name === targetName) : null) ?? kols[0];
  if (!target) {
    console.log('No KOLs found');
    process.exit(1);
  }

  console.log(`\nStarting scan for: ${target.name} (${target.id})`);
  const result = await runHistoricalScan(target.id);
  console.log('\nScan result:', result);

  await prisma.$disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
