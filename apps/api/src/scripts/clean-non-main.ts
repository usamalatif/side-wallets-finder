import { prisma } from '../lib/prisma.js';

async function main() {
  await prisma.walletEdge.deleteMany({});
  await prisma.transaction.deleteMany({ where: { wallet: { type: { not: 'MAIN' } } } });
  const deleted = await prisma.wallet.deleteMany({ where: { type: { not: 'MAIN' } } });
  console.log(`Deleted ${deleted.count} non-MAIN wallets`);
  await prisma.$disconnect();
}
main().catch((e) => { console.error(e); process.exit(1); });
