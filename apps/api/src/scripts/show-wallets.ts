import { prisma } from '../lib/prisma.js';

async function main() {
  const kolName = process.argv[2] ?? 'EURIS';
  const wallets = await prisma.wallet.findMany({
    where: {
      kol: { name: kolName },
      type: { not: 'MAIN' },
    },
    orderBy: { confidenceScore: 'desc' },
  });

  const knownSides = new Set([
    'GijFWw4oNyh9ko3FaZforNsi3jk6wDovARpkKahPD4o5',
    'HetnuaUUbBjFCx5wFYoiQuTRmDFKbEwqj1z4MsEJ1jYf',
    '8cAb93o9zCB13T97dU83i6pV13p4aMxKFEiysQUKY9vs',
    '2uh8nodZjV9dgjYqFqRr7MJURkWFtHkMZRZdt2rNavTF',
    '9iUkJrazoTe1zpLgAnb2tiZBjpLtjgU4LjcCbi7ue9Np',
    '3HqLFjnX6AnpbLLhUBDDxwn51tAaiYH8iyDpjMsz8dvq',
    '6szYcVRMxwBWM9z4FLjufqw2Ce66d1C328bgSXkgncxv',
    'Gpz8HiRqUWkAa6SFD8DPuXCNzkvqnHbdVhRNNqUxsUbh',
  ]);

  console.log(`\nFound ${wallets.length} non-MAIN wallets for ${kolName}:\n`);
  console.log('ADDRESS                                          | TYPE    | CONF | METHOD     | KNOWN');
  console.log('-'.repeat(100));

  let hits = 0;
  for (const w of wallets) {
    const isKnown = knownSides.has(w.address) ? '✓ MATCH' : '';
    if (isKnown) hits++;
    console.log(
      `${w.address} | ${w.type.padEnd(7)} | ${String(w.confidenceScore ?? 0).padStart(3)} | ${(w.discoveryMethod ?? '').padEnd(10)} | ${isKnown}`
    );
  }

  console.log(`\n${hits}/${knownSides.size} known side wallets matched`);
  await prisma.$disconnect();
}

main().catch((err) => { console.error(err); process.exit(1); });
