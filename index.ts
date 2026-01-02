import { Telegraf, Markup } from 'telegraf';
import { message } from "telegraf/filters";
import {
    Keypair,
    Connection,
    PublicKey,
    LAMPORTS_PER_SOL,
    SystemProgram,
    Transaction,
    sendAndConfirmTransaction
} from "@solana/web3.js";
import bs58 from "bs58";

// ================== CONFIG ==================
const bot = new Telegraf(process.env.BOT_TOKEN!);

// Change to mainnet if you REALLY know what you're doing
const connection = new Connection(
    process.env.SOLANA_RPC || "https://api.devnet.solana.com",
    "confirmed"
);

// ================== STATE ==================
const USERS: Record<number, Keypair> = {}

interface PendingRequestType {
    type: "SEND_SOL" | "SEND_TOKEN" | "IMPORT_WALLET",
    amount?: number,
    to?: string
}

const PENDING_REQUESTS: Record<number, PendingRequestType> = {};

// ================== KEYBOARDS ==================
const keyboard = Markup.inlineKeyboard([
    [
        Markup.button.callback('🔑 Generate Wallet', 'generate_wallet'),
        Markup.button.callback('📥 Import Wallet', 'import_wallet'),
    ],
     [
        Markup.button.callback('💰 Check Balance', 'check_balance'),
        Markup.button.callback('🪂 Airdrop SOL', 'airdrop_sol'),
    ],
    [
        Markup.button.callback('Show public key', 'show_public_key'),
        Markup.button.callback('Send SOL', 'send_sol'),
    ],
])

const onlyGenerateBoard = Markup.inlineKeyboard([
    [
        Markup.button.callback('🔑 Generate Wallet', 'generate_wallet'),
        Markup.button.callback('📥 Import Wallet', 'import_wallet'),
    ],
])

const postWalletCreationKeyboard = Markup.inlineKeyboard([
    [
        Markup.button.callback('Send SOL', 'send_sol'),
        Markup.button.callback('Show public key', 'show_public_key'),
    ],
])

// ================== HELPERS ==================
function isValidPublicKey(address: string): boolean {
    try {
        new PublicKey(address);
        return true;
    } catch {
        return false;
    }
}

// ================== START ==================
bot.start(async (ctx) => {
    const userId = ctx.from?.id;
    if (!userId) return;

    return ctx.reply(`Hi there 👋`, {
        parse_mode: 'Markdown',
        ...keyboard
    });
});

// ================== GENERATE WALLET ==================
bot.action("generate_wallet", async (ctx) => {
    await ctx.answerCbQuery('Generating new wallet...');
    const userId = ctx.from?.id;
    if (!userId) return;

    const keypair = Keypair.generate();
    USERS[userId] = keypair;

    return ctx.reply(
        `✅ New wallet created\n\nPublic Key:\n\`${keypair.publicKey.toBase58()}\``,
        {
            parse_mode: 'Markdown',
            ...postWalletCreationKeyboard
        }
    );
});

// ================== IMPORT WALLET ==================
bot.action("import_wallet", async (ctx) => {
    const userId = ctx.from?.id;
    if (!userId) return;

    await ctx.answerCbQuery();
    PENDING_REQUESTS[userId] = { type: "IMPORT_WALLET" };

    return ctx.reply(
        "⚠️ Send your **Base58 private key**.\n\nDevnet recommended.\nThis message will NOT be stored.",
        { parse_mode: "Markdown" }
    );
});
// ================== CHECK BALANCE ==================
bot.action("check_balance", async (ctx) => {
    const userId = ctx.from?.id;
    if (!userId) return;

    const wallet = USERS[userId];
    if (!wallet) {
        return ctx.reply("❌ Please create or import a wallet first.");
    }

    await ctx.answerCbQuery("Fetching balance...");

    const balance = await connection.getBalance(wallet.publicKey);
    const sol = balance / LAMPORTS_PER_SOL;

    return ctx.reply(
        `💰 **Wallet Balance**\n\n${sol} SOL`,
        {
            parse_mode: "Markdown",
            ...postWalletCreationKeyboard
        }
    );
});
// ================== AIRDROP SOL ==================
bot.action("airdrop_sol", async (ctx) => {
    const userId = ctx.from?.id;
    if (!userId) return;

    const wallet = USERS[userId];
    if (!wallet) {
        return ctx.reply("❌ Please create or import a wallet first.");
    }

    // 🚨 Prevent accidental mainnet abuse
    if (!connection.rpcEndpoint.includes("devnet")) {
        return ctx.reply("❌ Airdrop is only available on Devnet.");
    }

    await ctx.answerCbQuery("Requesting airdrop...");

    const sig = await connection.requestAirdrop(
        wallet.publicKey,
        1 * LAMPORTS_PER_SOL
    );

    await connection.confirmTransaction(sig, "confirmed");

    return ctx.reply(
        `🪂 **Airdrop Successful!**\n\n1 SOL credited.`,
        {
            parse_mode: "Markdown",
            ...postWalletCreationKeyboard
        }
    );
});

// ================== SHOW PUBLIC KEY ==================
bot.action("show_public_key", async (ctx) => {
    await ctx.answerCbQuery();
    const userId = ctx.from?.id;
    if (!userId) return;

    const keypair = USERS[userId];
    if (!keypair) {
        return ctx.reply(
            `❌ You don't have a wallet yet.`,
            {
                parse_mode: 'Markdown',
                ...onlyGenerateBoard
            }
        );
    }

    return ctx.reply(
        `🔑 Your public key:\n\`${keypair.publicKey.toBase58()}\``,
        {
            parse_mode: 'Markdown',
            ...postWalletCreationKeyboard
        }
    );
});

// ================== SEND SOL ==================
bot.action("send_sol", async (ctx) => {
    const userId = ctx.from?.id;
    if (!userId) return;

    if (!USERS[userId]) {
        return ctx.reply("❌ Please create or import a wallet first.");
    }

    await ctx.answerCbQuery();
    PENDING_REQUESTS[userId] = { type: "SEND_SOL" };

    return ctx.reply("📤 Enter recipient address:");
});

// ================== TEXT HANDLER ==================
bot.on(message("text"), async (ctx) => {
    const userId = ctx.from?.id;
    if (!userId) return;

    const pending = PENDING_REQUESTS[userId];
    if (!pending) return;

    // -------- IMPORT WALLET --------
    if (pending.type === "IMPORT_WALLET") {
        try {
            const secretKey = bs58.decode(ctx.message.text.trim());
            const keypair = Keypair.fromSecretKey(secretKey);
            USERS[userId] = keypair;

            delete PENDING_REQUESTS[userId];

            return ctx.reply(
                `✅ Wallet imported\n\nPublic Key:\n\`${keypair.publicKey.toBase58()}\``,
                {
                    parse_mode: "Markdown",
                    ...postWalletCreationKeyboard
                }
            );
        } catch {
            return ctx.reply("❌ Invalid private key.");
        }
    }

    // -------- SEND SOL FLOW --------
    if (pending.type === "SEND_SOL") {
        // TODO: Check here if it is a valid public key
        if (!pending.to) {
            if (!isValidPublicKey(ctx.message.text)) {
                return ctx.reply("❌ Invalid Solana address");
            }

            pending.to = ctx.message.text;
            return ctx.reply("💰 How much SOL do you want to send?");
        }

        // TODO: Check if this is a valid amount
        const amount = Number(ctx.message.text);
        if (isNaN(amount) || amount <= 0) {
            return ctx.reply("❌ Invalid amount");
        }

        // TODO: Check if user has this much SOL in their wallet.
        const balance = await connection.getBalance(USERS[userId].publicKey);
        if (balance < amount * LAMPORTS_PER_SOL) {
            delete PENDING_REQUESTS[userId];
            return ctx.reply("❌ Insufficient balance");
        }

        // TODO: Create a txn and forward it to the blockchain
        const tx = new Transaction().add(
            SystemProgram.transfer({
                fromPubkey: USERS[userId].publicKey,
                toPubkey: new PublicKey(pending.to),
                lamports: amount * LAMPORTS_PER_SOL
            })
        );

        const signature = await sendAndConfirmTransaction(
            connection,
            tx,
            [USERS[userId]]
        );

        delete PENDING_REQUESTS[userId];

        return ctx.reply(
            `✅ Transaction sent!\n\nTx Signature:\n${signature}`,
            {
                parse_mode: "Markdown",
                ...postWalletCreationKeyboard
            }
        );
    }
});

// ================== LAUNCH ==================
await bot.launch();

process.once('SIGINT', () => bot.stop('SIGINT'));
process.once('SIGTERM', () => bot.stop('SIGTERM'));
