# Solana Telegram Wallet Bot

A Telegram bot built with **Telegraf** and **@solana/web3.js** that allows users to create or import Solana wallets, check balances, request devnet airdrops, and send SOL via a guided chat-based flow.

This project is intended for development, learning, and controlled environments. It demonstrates how to integrate Solana wallet functionality inside a Telegram bot.

## Features

- Generate a new Solana wallet  
- Import an existing wallet using a Base58 private key  
- Display wallet public key  
- Check wallet SOL balance  
- Request SOL airdrop on Devnet  
- Send SOL to another Solana address  
- Step-based transaction flow using in-memory state  
- Devnet-first safety defaults  

## Tech Stack

- Node.js  
- TypeScript  
- Telegraf (Telegram Bot API)  
- @solana/web3.js  
- bs58  
