//! All of Streakd's rules. The shell passes in commands and the current local
//! time; everything the interface shows comes back in a [`View`].
mod desk;
mod engine;
mod model;
mod parse;
mod rules;
mod store;

pub use engine::{Alert, Command, Engine};
pub use model::*;
pub use parse::{parse, tokens, Parsed, Token, TokenKind};
pub use rules::{level_for, streak, Streak};
