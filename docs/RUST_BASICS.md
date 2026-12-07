# Rust basics — just enough for Chat Finder

You know TypeScript. This page explains Rust from zero, compares it to TypeScript where it helps, and ends with how Rust fits into our app.

---

## 0. Setup (do this once)

### Install — run these in order
Already on this Mac: Xcode, Node 24, pnpm. Only Rust is missing.

```bash
# 1. Install rustup (Rust's installer + version manager). When asked, press Enter for the default.
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh

# 2. Load Rust into this terminal (or just open a new terminal)
source "$HOME/.cargo/env"

# 3. Check it worked — both should print a version
rustc --version
cargo --version

# 4. Add the standard tools: formatter, linter, editor support
rustup component add rustfmt clippy rust-analyzer

# 5. Editor extension (VS Code / Cursor). In Zed it is built in.
code --install-extension rust-lang.rust-analyzer
```

Nothing else is installed globally. The Tauri CLI, React, Tailwind and shadcn are added inside the project with pnpm during M0.

Keep Rust up to date later with `rustup update`. Don't install Rust with Homebrew; it clashes with rustup.

### The tools
| Tool | Command | Job | TypeScript equivalent |
|---|---|---|---|
| rustup | `rustup update` | installs and updates Rust | nvm |
| cargo | `cargo build`, `cargo add` | builds and manages packages | pnpm |
| rustfmt | `cargo fmt` | formats code | Prettier |
| clippy | `cargo clippy` | finds bugs and bad habits | ESLint |
| rust-analyzer | (in the editor) | types on hover, errors as you type | TS language server |

### Project settings (added in M0)
- `rust-toolchain.toml` pins the Rust version, so builds don't change until we choose to upgrade:
  ```toml
  [toolchain]
  channel = "stable"
  components = ["rustfmt", "clippy", "rust-analyzer"]
  ```
- `Cargo.toml`:
  ```toml
  [package]
  edition = "2024"            # current language version

  [profile.dev.package."*"]
  opt-level = 2               # libraries (SQLite, AI model) run fast even in dev builds

  [profile.release]
  lto = true                  # smaller, faster final app
  codegen-units = 1
  strip = true

  [lints.clippy]
  unwrap_used = "deny"        # no crashing shortcuts in app code
  ```
- `clippy.toml`: `allow-unwrap-in-tests = true` (tests may still use `unwrap()`).

### Daily use
| When | Command |
|---|---|
| Run the app while building | `pnpm tauri dev` (compiles Rust, reloads on save) |
| Quick error check | `cargo check` (in `src-tauri/`) |
| Format + lint | `cargo fmt` · `cargo clippy` |
| Tests | `cargo test` |
| Final `.app` | `pnpm tauri build` |

---

## 1. What Rust is, and why we use it

Rust is a programming language, like TypeScript or Python. Three things make it different:

- **It is compiled.** Before the program runs, a tool called the *compiler* turns your code into a ready-to-run machine program. There is no Node or browser running it.
- **It is fast.** Roughly as fast as C. Good for reading 30,000 messages, building a search index and running an AI model on your Mac.
- **It is safe.** The compiler checks a lot before the program ever runs: wrong types, missing error handling, memory mistakes. Many bugs that would crash a JavaScript app at runtime become red errors while you build.

**Why Chat Finder uses it:** Tauri apps have two halves.

```
┌──────────────── Chat Finder.app ────────────────┐
│  Screen (React + TypeScript)  ← what you see     │
│          │  invoke("search", {...})             │
│          ▼                                      │
│  Backend (Rust)  ← reads WhatsApp DB, searches,  │
│                    embeds, calls Claude          │
└─────────────────────────────────────────────────┘
```

The screen is the same React you know. Rust is only the backend: the part that touches files, databases and the network. You will mostly read and change small Rust functions, not write large programs.

---

## 2. From code to a running app (compilation)

### The tools
| Tool | What it is | TypeScript world equivalent |
|---|---|---|
| `rustc` | the compiler | `tsc` |
| `cargo` | build tool + package manager | `npm` / `pnpm` |
| crate | a package (library) | an npm package |
| `Cargo.toml` | project file: name, dependencies | `package.json` |
| `Cargo.lock` | exact versions | `pnpm-lock.yaml` |
| crates.io | public package registry | npmjs.com |

### Everyday commands
```bash
cargo build            # compile (debug mode: fast to build, slower to run)
cargo build --release  # compile optimised (slow to build, fast to run) — for the final app
cargo run              # build + run
cargo check            # only check for errors, no program produced (fastest)
cargo test             # run tests
cargo add rusqlite     # add a dependency (like pnpm add)
```

In our app you rarely call these directly: `pnpm tauri dev` builds the Rust part and starts the window, and `pnpm tauri build` makes the final `.app`.

### What to expect
- **The first build is slow** (a few minutes): cargo compiles every dependency once. Later builds only recompile what changed.
- **Errors come at build time**, not when you click something. The messages are long but usually say exactly what is wrong and often suggest the fix.
- The output is one program file. No `node_modules` ships with the app.

---

## 3. Hello world

```rust
fn main() {
    println!("Hello, Chat Finder!");
}
```

- `fn main()` — every Rust program starts at `main`.
- `println!` — prints a line. The `!` means it is a *macro* (see section 11), not a normal function.
- Statements end with `;`. Blocks use `{ }`, like TypeScript.

---

## 4. Variables

```rust
let name = "Client";          // cannot change (like const)
let mut count = 0;            // `mut` = can change (like let in TS)
count += 1;

let limit: u32 = 20;          // type written explicitly
let score = 0.87;             // type guessed: f64
```

| TypeScript | Rust |
|---|---|
| `const x = 1` | `let x = 1;` |
| `let x = 1` | `let mut x = 1;` |
| `number` | `i32`, `i64` (whole numbers), `u32` (no negatives), `f64` (decimals) |
| `string` | `String` (owned text) or `&str` (borrowed text, see section 9) |
| `boolean` | `bool` |
| `T[]` | `Vec<T>` |
| `T \| null` | `Option<T>` |

**Everything is unchangeable by default.** You add `mut` only where a value really changes. This makes it easy to see what can move.

**Shadowing:** you may declare the same name again; the new one replaces the old.
```rust
let text = "  hello ";
let text = text.trim();       // new `text`, the old one is gone
```

---

## 5. Functions

```rust
fn add(a: i32, b: i32) -> i32 {
    a + b                     // no `;` → this value is returned
}

fn greet(name: &str) {        // no `->` → returns nothing
    println!("Hi {name}");
}
```

- Parameter types are always written. The return type comes after `->`.
- **The last line without a semicolon is the return value.** `return x;` also works for an early exit.
- TS equivalent: `function add(a: number, b: number): number { return a + b; }`

---

## 6. Structs — your own data shapes

A `struct` is like a TypeScript `interface` or `type`, but it is real data.

```rust
struct Message {
    id: i64,
    chat_id: i64,
    sender: String,
    text: String,
    done: bool,
}

let m = Message { id: 7, chat_id: 1, sender: "Client".into(), text: "Payslips are optional".into(), done: false };
println!("{}", m.text);
```

Methods are added in an `impl` block (like methods on a class):

```rust
impl Message {
    fn preview(&self) -> String {        // &self = "this", read-only
        self.text.chars().take(40).collect()   // first 40 letters (safe for ü, ß, emoji)
    }
    fn mark_done(&mut self) {             // &mut self = "this", can change it
        self.done = true;
    }
}
```

Names: `snake_case` for variables and functions, `PascalCase` for types.

---

## 7. Enums and `match`

An `enum` is a value that is one of several kinds. It is like a TypeScript union (`"client" | "team" | "other"`), but each kind can carry data.

```rust
enum ChatKind { Client, Team, Other }

fn label(kind: ChatKind) -> &'static str {   // 'static = text written in the code itself
    match kind {
        ChatKind::Client => "Client",
        ChatKind::Team => "Team",
        ChatKind::Other => "Other",
    }
}
```

`match` is a `switch` that the compiler checks: if you forget a case, it does not build.

### `Option` — "maybe there is a value"
Rust has no `null`. A value that might be missing is an `Option`:

```rust
let quoted: Option<i64> = Some(42);   // has a value
let none: Option<i64> = None;         // no value

match quoted {
    Some(id) => println!("replies to {id}"),
    None => println!("not a reply"),
}
```

You cannot use an `Option` as if the value were there; you must handle `None`. That removes the whole "cannot read property of undefined" class of bugs.

---

## 8. Errors — `Result` and `?`

Rust has no exceptions and no `try/catch`. A function that can fail returns a `Result`: either `Ok(value)` or `Err(error)`.

```rust
fn parse_limit(input: &str) -> Result<u32, String> {
    match input.parse::<u32>() {
        Ok(n) => Ok(n),
        Err(_) => Err(format!("'{input}' is not a number")),
    }
}
```

The `?` operator means "if this failed, return the error now; otherwise give me the value". It keeps code short:

```rust
fn load_chat(db: &Connection, id: i64) -> Result<Chat, AppError> {
    let chat = db.query_row("SELECT … WHERE id = ?1", [id], Chat::from_row)?;   // fails → returns early
    Ok(chat)
}
```

In TypeScript terms: every possible failure is part of the function's type, and the compiler makes sure someone handles it. In our app every Tauri command returns `Result`, and errors reach the screen as a rejected promise.

---

## 9. Ownership and borrowing — the one truly new idea

JavaScript cleans up memory with a garbage collector. Rust has none. Instead it follows three rules, checked at build time:

1. **Every value has one owner** (one variable).
2. **When the owner goes out of scope, the value is freed.**
3. **Others may *borrow* it** with `&` (read) or `&mut` (change), but not keep it longer than the owner lives.

```rust
let a = String::from("hello");
let b = a;                 // ownership MOVES to b
// println!("{a}");        // ✗ error: a no longer owns anything

let c = String::from("hi");
print_it(&c);              // lend it (borrow) — c still owns it
println!("{c}");           // ✓ fine

fn print_it(s: &str) { println!("{s}"); }
```

Practical rules you will use:
- Pass `&thing` when a function only needs to read it.
- Pass `&mut thing` when it needs to change it (only one `&mut` at a time).
- Call `.clone()` when you really need a second copy.
- `String` = owned text you can keep. `&str` = a borrowed view of some text.

When the compiler complains about "borrowed" or "moved", it is one of these rules. The fix is usually adding `&`, or `.clone()`.

---

## 10. Collections and loops

```rust
let mut ids: Vec<i64> = Vec::new();
ids.push(7);
let names = vec!["Client", "Team lead"];      // quick list

for name in &names {                          // loop over a borrowed list
    println!("{name}");
}

// iterators: like array.map/filter in TS
let long: Vec<&str> = names.iter().filter(|n| n.len() > 6).copied().collect();
let upper: Vec<String> = names.iter().map(|n| n.to_uppercase()).collect();

use std::collections::HashMap;                // like a JS Map / object
let mut counts: HashMap<i64, u32> = HashMap::new();
*counts.entry(1).or_insert(0) += 1;
```

`|n| n.len() > 6` is a closure, Rust's arrow function (`n => n.length > 6`). `.collect()` turns the result back into a `Vec`.

---

## 11. Macros and attributes

- **Macros** end in `!` and write code for you: `println!`, `format!("{} msgs", n)`, `vec![1, 2, 3]`.
- **Attributes** start with `#[...]` and add behaviour to the thing below them:

```rust
#[derive(Debug, Clone, serde::Serialize)]   // auto-generate: print, copy, convert to JSON
struct SearchHit { message_id: i64, snippet: String, score: f64 }
```

`serde::Serialize` is how Rust data becomes JSON for the React side. You will see `#[derive(...)]` on almost every struct.

---

## 12. Modules — how files are organised

```
src-tauri/src/
  main.rs            entry point
  lib.rs             registers modules and Tauri commands
  db/mod.rs          `mod db;` in lib.rs makes this folder a module
  features/search/mod.rs
```

```rust
mod db;                              // include src/db/mod.rs
use crate::db::Database;             // import (like `import { Database } from "./db"`)

pub fn open() -> Database { … }      // `pub` = exported; without it, private to the module
```

Same idea as our React folders: one module per feature, shared helpers in their own module.

---

## 13. How it fits Chat Finder: a Tauri command

**Rust side** (`src-tauri/src/features/search/commands.rs`):
```rust
#[derive(serde::Serialize)]
pub struct SearchHit { pub message_id: i64, pub chat_name: String, pub snippet: String }

#[tauri::command]                                   // makes it callable from React
pub fn search_keyword(query: String, state: tauri::State<AppState>) -> Result<Vec<SearchHit>, AppError> {
    let db = state.db()?;                           // shared helper, may fail → `?`
    let hits = db.search_fts(&query, 50)?;          // borrow the query text
    Ok(hits)
}
```

**TypeScript side** (`src/lib/tauri.ts` — one typed wrapper per command):
```ts
import { invoke } from "@tauri-apps/api/core";

export type SearchHit = { message_id: number; chat_name: string; snippet: string };

export const searchKeyword = (query: string) =>
  invoke<SearchHit[]>("search_keyword", { query });
```

**React** just calls `await searchKeyword("Zahlungsliste")`. If Rust returns `Err`, the promise rejects.

---

## 14. TypeScript → Rust cheat sheet

| TypeScript | Rust |
|---|---|
| `const` / `let` | `let` / `let mut` |
| `function f(a: number): number` | `fn f(a: i32) -> i32` |
| `interface User { … }` | `struct User { … }` |
| `class` methods | `impl User { fn … }` |
| `"a" \| "b"` | `enum` |
| `switch` | `match` (must cover every case) |
| `T \| undefined` | `Option<T>` → `Some(x)` / `None` |
| `throw` / `try…catch` | return `Result<T, E>` → `Ok` / `Err`, use `?` |
| `arr.map(x => …)` | `v.iter().map(\|x\| …).collect()` |
| `import { x } from "./m"` | `use crate::m::x;` |
| `export` | `pub` |
| `` `Hi ${name}` `` | `format!("Hi {name}")` |
| `console.log` | `println!` (or `log::info!` in the app) |
| npm package | crate (`cargo add …`) |

---

## 15. Want more?

- *The Rust Book* (free, official): https://doc.rust-lang.org/book/ — chapters 1–9 cover everything above in depth.
- *Rust by Example*: https://doc.rust-lang.org/rust-by-example/ — short runnable snippets.
- Tauri commands: https://v2.tauri.app/develop/calling-rust/
