import { Telegraf } from 'telegraf';
import type { Context } from 'telegraf';
import crypto from 'crypto';
import { env } from '../config/env.js';
import { prisma } from '../lib/prisma.js';
import { redis } from '../lib/redis.js';
import { heliusService } from './helius.js';
import { transactionQueue } from '../queues/index.js';
import { TIER_LIMITS } from '@shadowtrack/shared';
import type { SubscriptionTier } from '@shadowtrack/shared';
import { logger } from '../lib/logger.js';

const bot = new Telegraf(env.TELEGRAM_BOT_TOKEN);

async function getUserByChatId(chatId: string) {
  return prisma.user.findUnique({ where: { telegramChatId: chatId } });
}

// /start
bot.command('start', async (ctx: Context) => {
  await ctx.reply(
    '*Welcome to ShadowTrack* \n\n' +
      'I detect side wallets used by Solana KOLs for insider trading.\n\n' +
      '*Getting started:*\n' +
      '1. /connect — Link your dashboard account\n' +
      '2. /track <name> — Start tracking a KOL\n' +
      '3. /help — See all commands\n\n' +
      '_Replace 4 hours of wallet detective work with a 30-second alert._',
    { parse_mode: 'Markdown' }
  );
});

// /connect
bot.command('connect', async (ctx: Context) => {
  const chatId = ctx.chat!.id.toString();

  const existing = await getUserByChatId(chatId);
  if (existing) {
    await ctx.reply('Your Telegram is already connected to your ShadowTrack account.');
    return;
  }

  const code = crypto.randomInt(100000, 999999).toString();
  await redis.setex(`telegram:link:${code}`, 300, chatId);

  await ctx.reply(
    `Your connection code: \`${code}\`\n\n` +
      'Enter this code on your ShadowTrack dashboard to link your account.\n' +
      '_Code expires in 5 minutes._',
    { parse_mode: 'Markdown' }
  );
});

// /track <handle>
bot.command('track', async (ctx: Context) => {
  const chatId = ctx.chat!.id.toString();
  const user = await getUserByChatId(chatId);
  if (!user) {
    await ctx.reply('Please /connect your account first.');
    return;
  }

  const text = (ctx.message as { text?: string })?.text || '';
  const handle = text.split(' ').slice(1).join(' ').trim();
  if (!handle) {
    await ctx.reply('Usage: /track <kol\\_name\\_or\\_handle>');
    return;
  }

  const kol = await prisma.kOL.findFirst({
    where: {
      OR: [
        { name: { contains: handle, mode: 'insensitive' } },
        { twitterHandle: { contains: handle, mode: 'insensitive' } },
      ],
    },
  });

  if (!kol) {
    await ctx.reply(`KOL "${handle}" not found.`);
    return;
  }

  // Check tier limits
  const existingCount = await prisma.alertConfig.count({
    where: { userId: user.id },
  });
  const tier = user.tier as SubscriptionTier;
  const limit = TIER_LIMITS[tier].maxKols;
  if (existingCount >= limit) {
    await ctx.reply(
      `You've reached your limit of ${limit} tracked KOLs. Upgrade to track more.`
    );
    return;
  }

  // Check if already tracking
  const existingAlert = await prisma.alertConfig.findFirst({
    where: { userId: user.id, kolId: kol.id },
  });
  if (existingAlert) {
    await ctx.reply(`You're already tracking *${kol.name}*.`, {
      parse_mode: 'Markdown',
    });
    return;
  }

  await prisma.alertConfig.create({
    data: {
      userId: user.id,
      kolId: kol.id,
      alertTypes: ['new_side_wallet', 'trade', 'bundle'],
      minSolThreshold: 0.1,
    },
  });

  const walletCount = await prisma.wallet.count({ where: { kolId: kol.id } });
  await ctx.reply(
    `Now tracking *${kol.name}*\n` +
      `Known wallets: ${walletCount}\n` +
      'You\'ll receive alerts for new side wallets, trades, and bundles.',
    { parse_mode: 'Markdown' }
  );
});

// /untrack <handle>
bot.command('untrack', async (ctx: Context) => {
  const chatId = ctx.chat!.id.toString();
  const user = await getUserByChatId(chatId);
  if (!user) {
    await ctx.reply('Please /connect your account first.');
    return;
  }

  const text = (ctx.message as { text?: string })?.text || '';
  const handle = text.split(' ').slice(1).join(' ').trim();
  if (!handle) {
    await ctx.reply('Usage: /untrack <kol\\_name\\_or\\_handle>');
    return;
  }

  const kol = await prisma.kOL.findFirst({
    where: {
      OR: [
        { name: { contains: handle, mode: 'insensitive' } },
        { twitterHandle: { contains: handle, mode: 'insensitive' } },
      ],
    },
  });

  if (!kol) {
    await ctx.reply(`KOL "${handle}" not found.`);
    return;
  }

  const deleted = await prisma.alertConfig.deleteMany({
    where: { userId: user.id, kolId: kol.id },
  });

  if (deleted.count === 0) {
    await ctx.reply(`You weren't tracking *${kol.name}*.`, {
      parse_mode: 'Markdown',
    });
  } else {
    await ctx.reply(`Stopped tracking *${kol.name}*.`, {
      parse_mode: 'Markdown',
    });
  }
});

// /wallets <handle>
bot.command('wallets', async (ctx: Context) => {
  const text = (ctx.message as { text?: string })?.text || '';
  const handle = text.split(' ').slice(1).join(' ').trim();
  if (!handle) {
    await ctx.reply('Usage: /wallets <kol\\_name\\_or\\_handle>');
    return;
  }

  const kol = await prisma.kOL.findFirst({
    where: {
      OR: [
        { name: { contains: handle, mode: 'insensitive' } },
        { twitterHandle: { contains: handle, mode: 'insensitive' } },
      ],
    },
    include: {
      wallets: { orderBy: { confidenceScore: 'desc' }, take: 20 },
    },
  });

  if (!kol) {
    await ctx.reply(`KOL "${handle}" not found.`);
    return;
  }

  if (kol.wallets.length === 0) {
    await ctx.reply(`No wallets found for *${kol.name}*.`, {
      parse_mode: 'Markdown',
    });
    return;
  }

  const walletList = kol.wallets
    .map((w) => {
      const short = `${w.address.slice(0, 4)}...${w.address.slice(-4)}`;
      const typeLabel =
        w.type === 'MAIN'
          ? '(main)'
          : w.type === 'SIDE'
            ? '(side)'
            : w.type === 'FRESH'
              ? '(fresh)'
              : '';
      return `\`${short}\` ${typeLabel} ${Math.round(w.confidenceScore)}%`;
    })
    .join('\n');

  await ctx.reply(`Wallets for *${kol.name}*:\n\n${walletList}`, {
    parse_mode: 'Markdown',
  });
});

// /scan <address>
bot.command('scan', async (ctx: Context) => {
  const chatId = ctx.chat!.id.toString();
  const user = await getUserByChatId(chatId);
  if (!user) {
    await ctx.reply('Please /connect your account first.');
    return;
  }

  const text = (ctx.message as { text?: string })?.text || '';
  const address = text.split(' ')[1]?.trim();
  if (!address || address.length < 32) {
    await ctx.reply('Usage: /scan <wallet\\_address>');
    return;
  }

  // Check rate limit
  const tier = user.tier as SubscriptionTier;
  const dailyKey = `ratelimit:scan:${user.id}:${new Date().toISOString().split('T')[0]}`;
  const count = await redis.incr(dailyKey);
  if (count === 1) await redis.expire(dailyKey, 86400);
  if (count > TIER_LIMITS[tier].scansPerDay) {
    await ctx.reply(
      `Scan limit reached (${TIER_LIMITS[tier].scansPerDay}/day). Upgrade for more.`
    );
    return;
  }

  await ctx.reply('Scanning wallet...');

  const txns = await heliusService.getTransactionHistory(address, 100);
  for (const tx of txns) {
    await transactionQueue.add('process-tx', tx, { jobId: tx.signature });
  }

  await prisma.wallet.upsert({
    where: { address },
    update: { lastActive: new Date() },
    create: { address, type: 'UNKNOWN', discoveryMethod: 'manual_scan' },
  });

  await ctx.reply(
    `Scan initiated for \`${address.slice(0, 4)}...${address.slice(-4)}\`\n` +
      `${txns.length} transactions queued for analysis.`,
    { parse_mode: 'Markdown' }
  );
});

// /feed
bot.command('feed', async (ctx: Context) => {
  const chatId = ctx.chat!.id.toString();
  const user = await getUserByChatId(chatId);

  // Get recent activity from tracked KOLs (or all if no user)
  let addresses: string[] = [];
  if (user) {
    const configs = await prisma.alertConfig.findMany({
      where: { userId: user.id, active: true },
      select: { kolId: true },
    });
    const kolIds = configs.map((c) => c.kolId).filter(Boolean) as string[];

    if (kolIds.length > 0) {
      const wallets = await prisma.wallet.findMany({
        where: { kolId: { in: kolIds } },
        select: { address: true },
      });
      addresses = wallets.map((w) => w.address);
    }
  }

  const where = addresses.length > 0 ? { walletAddress: { in: addresses } } : {};

  const txns = await prisma.transaction.findMany({
    where,
    take: 10,
    orderBy: { timestamp: 'desc' },
    include: {
      wallet: {
        select: { type: true, kol: { select: { name: true } } },
      },
    },
  });

  if (txns.length === 0) {
    await ctx.reply('No recent activity found.');
    return;
  }

  const feed = txns
    .map((t) => {
      const kolName = t.wallet.kol?.name || 'Unknown';
      const shortAddr = `${t.walletAddress.slice(0, 4)}...${t.walletAddress.slice(-4)}`;
      const time = t.timestamp.toISOString().split('T')[1].split('.')[0];
      return `${time} | ${kolName} | \`${shortAddr}\` | ${t.type}${t.amountSol ? ` | ${t.amountSol.toFixed(2)} SOL` : ''}`;
    })
    .join('\n');

  await ctx.reply(`*Recent Activity*\n\n${feed}`, {
    parse_mode: 'Markdown',
  });
});

// /alerts
bot.command('alerts', async (ctx: Context) => {
  const chatId = ctx.chat!.id.toString();
  const user = await getUserByChatId(chatId);
  if (!user) {
    await ctx.reply('Please /connect your account first.');
    return;
  }

  const configs = await prisma.alertConfig.findMany({
    where: { userId: user.id },
    include: {
      user: { select: { tier: true } },
    },
  });

  if (configs.length === 0) {
    await ctx.reply(
      'No alert configs found.\nUse /track <handle> or /setalert <handle> <minSOL> to create one.'
    );
    return;
  }

  const list = await Promise.all(
    configs.map(async (c) => {
      let label = 'All KOLs';
      if (c.kolId) {
        const kol = await prisma.kOL.findUnique({ where: { id: c.kolId } });
        label = kol?.name || c.kolId;
      }
      if (c.walletAddress) {
        label = `${c.walletAddress.slice(0, 4)}...${c.walletAddress.slice(-4)}`;
      }
      const status = c.active ? 'ON' : 'OFF';
      return `${status} | ${label} | min ${c.minSolThreshold} SOL | ${c.alertTypes.join(', ')}`;
    })
  );

  await ctx.reply(`*Your Alerts*\n\n${list.join('\n')}`, {
    parse_mode: 'Markdown',
  });
});

// /setalert <handle> <minSOL>
bot.command('setalert', async (ctx: Context) => {
  const chatId = ctx.chat!.id.toString();
  const user = await getUserByChatId(chatId);
  if (!user) {
    await ctx.reply('Please /connect your account first.');
    return;
  }

  const text = (ctx.message as { text?: string })?.text || '';
  const parts = text.split(' ');
  const handle = parts[1]?.trim();
  const minSol = parseFloat(parts[2]) || 0.1;

  if (!handle) {
    await ctx.reply('Usage: /setalert <kol\\_name> <minSOL>\nExample: /setalert ansem 0.5');
    return;
  }

  const kol = await prisma.kOL.findFirst({
    where: {
      OR: [
        { name: { contains: handle, mode: 'insensitive' } },
        { twitterHandle: { contains: handle, mode: 'insensitive' } },
      ],
    },
  });

  if (!kol) {
    await ctx.reply(`KOL "${handle}" not found.`);
    return;
  }

  // Upsert alert config
  const existing = await prisma.alertConfig.findFirst({
    where: { userId: user.id, kolId: kol.id },
  });

  if (existing) {
    await prisma.alertConfig.update({
      where: { id: existing.id },
      data: { minSolThreshold: minSol },
    });
    await ctx.reply(
      `Updated alert for *${kol.name}*: min ${minSol} SOL`,
      { parse_mode: 'Markdown' }
    );
  } else {
    await prisma.alertConfig.create({
      data: {
        userId: user.id,
        kolId: kol.id,
        alertTypes: ['new_side_wallet', 'trade', 'bundle'],
        minSolThreshold: minSol,
      },
    });
    await ctx.reply(
      `Alert created for *${kol.name}*: min ${minSol} SOL`,
      { parse_mode: 'Markdown' }
    );
  }
});

// /status
bot.command('status', async (ctx: Context) => {
  const chatId = ctx.chat!.id.toString();
  const user = await getUserByChatId(chatId);
  if (!user) {
    await ctx.reply('Please /connect your account first.');
    return;
  }

  const tier = user.tier as SubscriptionTier;
  const limits = TIER_LIMITS[tier];
  const alertCount = await prisma.alertConfig.count({
    where: { userId: user.id },
  });

  const dailyKey = `ratelimit:scan:${user.id}:${new Date().toISOString().split('T')[0]}`;
  const scansUsed = parseInt((await redis.get(dailyKey)) || '0', 10);

  await ctx.reply(
    `*Account Status*\n\n` +
      `Tier: *${tier}*\n` +
      `KOLs tracked: ${alertCount}/${limits.maxKols === Infinity ? 'Unlimited' : limits.maxKols}\n` +
      `Scans today: ${scansUsed}/${limits.scansPerDay === Infinity ? 'Unlimited' : limits.scansPerDay}\n` +
      `Alert delay: ${limits.alertDelay === 0 ? 'Real-time' : `${limits.alertDelay / 60} min`}\n` +
      `Wallet graph: ${limits.hasGraph ? 'Yes' : 'No'}\n` +
      `Bundle detector: ${limits.hasBundles ? 'Yes' : 'No'}`,
    { parse_mode: 'Markdown' }
  );
});

// /help
bot.command('help', async (ctx: Context) => {
  await ctx.reply(
    '*ShadowTrack Commands*\n\n' +
      '/start — Welcome message\n' +
      '/connect — Link your dashboard account\n' +
      '/track <handle> — Track a KOL\n' +
      '/untrack <handle> — Stop tracking\n' +
      '/wallets <handle> — List KOL wallets\n' +
      '/scan <address> — Scan any wallet\n' +
      '/feed — Recent activity\n' +
      '/alerts — Manage alert configs\n' +
      '/setalert <handle> <minSOL> — Set alert threshold\n' +
      '/status — Account info\n' +
      '/help — This message',
    { parse_mode: 'Markdown' }
  );
});

export function startTelegramBot() {
  bot.launch().catch((err: unknown) => {
    logger.warn({ err }, 'Telegram bot failed to start (continuing without it)');
  });

  logger.info('Telegram bot starting...');

  process.once('SIGINT', () => bot.stop('SIGINT'));
  process.once('SIGTERM', () => bot.stop('SIGTERM'));
}

export async function sendTelegramAlert(
  chatId: string,
  type: string,
  data: Record<string, unknown>
): Promise<void> {
  let message = '';

  if (type === 'new_side_wallet') {
    const shortAddr = `${(data.walletAddress as string).slice(0, 4)}...${(data.walletAddress as string).slice(-4)}`;
    message = [
      '*NEW SIDE WALLET DETECTED*',
      '━━━━━━━━━━━━━━━━━━━━━━━━',
      `*KOL:* ${data.kolName}`,
      `*Wallet:* \`${shortAddr}\``,
      `*Confidence:* ${data.confidenceScore}% | ${data.discoveryMethod}`,
      '',
      data.amountSol ? `*Funded:* ${data.amountSol} SOL` : '',
      '',
      `[View Wallet](${env.APP_URL}/wallet/${data.walletAddress})`,
    ]
      .filter(Boolean)
      .join('\n');
  } else if (type === 'bundle') {
    message = [
      '*BUNDLE DETECTED*',
      '━━━━━━━━━━━━━━━━━━━━━━━━',
      `*Token:* ${data.tokenSymbol || (data.tokenMint as string)?.slice(0, 8)}`,
      `*Wallets:* ${data.walletCount} coordinated buys`,
      `*Confidence:* ${data.confidenceScore}%`,
      data.knownKols
        ? `*KOLs involved:* ${(data.knownKols as Array<{ name: string }>).map((k) => k.name).join(', ')}`
        : '',
    ]
      .filter(Boolean)
      .join('\n');
  } else if (type === 'trade') {
    message = [
      '*TRADE ALERT*',
      `*KOL:* ${data.kolName}`,
      `*Action:* ${(data.type as string)?.toUpperCase()} ${data.tokenSymbol}`,
      `*Amount:* ${data.amountSol} SOL`,
    ].join('\n');
  }

  if (message) {
    try {
      await bot.telegram.sendMessage(chatId, message, {
        parse_mode: 'Markdown',
      });
    } catch (err) {
      logger.error({ err, chatId }, 'Failed to send Telegram alert');
    }
  }
}
