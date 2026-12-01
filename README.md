> FinKart’s website and Expo Android app share manual entries, transaction history and daily totals. See the [rollout guide](docs/FINANCE_ROLLOUT.md) for database setup and APK installation. The backend requires Node 20.19 or newer.

# 💰 Budget Management Web Application

A full-stack budget management application built with React, Express, Node.js and Supabase PostgreSQL. Track your income, expenses, borrowings, and lendings with a modern, responsive dashboard.

## Tech Stack

| Layer          | Technology                        |
| -------------- | --------------------------------- |
| Frontend       | React.js + Vite                   |
| Backend        | Node.js + Express.js              |
| Database       | Supabase PostgreSQL                |
| Authentication | JWT (JSON Web Tokens)             |
| Styling        | Tailwind CSS v4                   |
| Icons          | react-icons (Feather Icons)       |
| Notifications  | react-hot-toast                   |

## Features

- **Authentication** — Signup, Login with JWT, protected routes
- **Income entries** — Record each amount with a title and date
- **Expense Tracking** — Add, edit, delete expenses with date tracking
- **Borrowing** — Track money you owe to others
- **Lending** — Track money others owe you
- **Dashboard** — Monthly budget balance, today’s credits and debits, and filtered transaction history
- **Shake Quick Add on Android** — Record an expense, borrow or lend over the current app
- **Dark Mode** — Toggle between light and dark themes
- **Responsive** — Mobile-friendly sidebar and layout
- **Confirmation Dialogs** — Before destructive actions
- **Toast Notifications** — For all CRUD operations
