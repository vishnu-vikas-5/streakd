//! Quick add: `fix login bug #api !high tomorrow`.
//!
//! `#tag` and `!priority` work anywhere. A date only counts as the last word,
//! so "prepare tomorrow morning demo" keeps its wording.
use crate::model::Priority;
use chrono::{Datelike, Days, NaiveDate, Weekday};
use serde::Serialize;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum TokenKind {
    Text,
    Tag,
    Priority,
    Date,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Token {
    pub text: String,
    pub kind: TokenKind,
}

#[derive(Clone, Debug, Default, PartialEq)]
pub struct Parsed {
    pub title: String,
    pub tags: Vec<String>,
    pub priority: Priority,
    pub due: Option<NaiveDate>,
}

fn tag(word: &str) -> Option<String> {
    let name = word.strip_prefix('#')?;
    let valid = name.chars().all(|c| c.is_alphanumeric() || "-_/.".contains(c));
    // "#123" is an issue number, not a tag.
    (valid && name.chars().any(char::is_alphabetic)).then(|| name.to_lowercase())
}

fn priority(word: &str) -> Option<Priority> {
    match word.to_lowercase().as_str() {
        "!high" | "!h" => Some(Priority::High),
        "!normal" | "!med" | "!medium" | "!m" => Some(Priority::Normal),
        "!low" | "!l" => Some(Priority::Low),
        _ => None,
    }
}

fn date(word: &str, today: NaiveDate) -> Option<NaiveDate> {
    let word = word.to_lowercase();
    let weekday = match word.as_str() {
        "today" => return Some(today),
        "tomorrow" | "tmrw" => return today.succ_opt(),
        "monday" => Weekday::Mon,
        "tuesday" => Weekday::Tue,
        "wednesday" => Weekday::Wed,
        "thursday" => Weekday::Thu,
        "friday" => Weekday::Fri,
        "saturday" => Weekday::Sat,
        "sunday" => Weekday::Sun,
        other => {
            if let Some(n) = other.strip_prefix('+').and_then(|r| r.strip_suffix('d')) {
                return today.checked_add_days(Days::new(n.parse::<u16>().ok()?.into()));
            }
            return NaiveDate::parse_from_str(other, "%Y-%m-%d").ok().filter(|d| (2000..3000).contains(&d.year()));
        }
    };
    let ahead = (weekday.num_days_from_monday() + 7 - today.weekday().num_days_from_monday()) % 7;
    today.checked_add_days(Days::new(if ahead == 0 { 7 } else { ahead }.into()))
}

/// Splits the text into coloured runs. Joining every `text` gives the input back.
pub fn tokens(input: &str, today: NaiveDate) -> Vec<Token> {
    let mut out: Vec<Token> = Vec::new();
    for c in input.chars() {
        match out.last_mut() {
            Some(t) if t.text.starts_with(char::is_whitespace) == c.is_whitespace() => t.text.push(c),
            _ => out.push(Token { text: c.into(), kind: TokenKind::Text }),
        }
    }
    for t in &mut out {
        if tag(&t.text).is_some() {
            t.kind = TokenKind::Tag;
        } else if priority(&t.text).is_some() {
            t.kind = TokenKind::Priority;
        }
    }
    let words: Vec<usize> =
        (0..out.len()).filter(|&i| out[i].kind == TokenKind::Text && !out[i].text.trim().is_empty()).collect();
    if let [_, .., last] = words[..] {
        if date(&out[last].text, today).is_some() {
            out[last].kind = TokenKind::Date;
        }
    }
    out
}

pub fn parse(input: &str, today: NaiveDate) -> Parsed {
    let mut p = Parsed::default();
    let mut title: Vec<String> = Vec::new();
    for t in tokens(input, today) {
        match t.kind {
            TokenKind::Text if t.text.trim().is_empty() => {}
            TokenKind::Text => title.push(t.text),
            TokenKind::Tag => {
                let name = tag(&t.text).unwrap_or_default();
                if !p.tags.contains(&name) {
                    p.tags.push(name);
                }
            }
            TokenKind::Priority => p.priority = priority(&t.text).unwrap_or_default(),
            TokenKind::Date => p.due = date(&t.text, today),
        }
    }
    p.title = title.join(" ");
    p
}
