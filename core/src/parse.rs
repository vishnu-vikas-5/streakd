//! Quick add: `fix login bug #api !high tomorrow`.
//!
//! `#tag`, `!priority` and the loop commands `$daily`, `$weekdays`, `$weekly`,
//! `$monthly`, `$repeat(monday,tuesday)`, `$repeat(10)` (every 10 days) and
//! `$repeat(15th)` (monthly) work anywhere, and so does `$at(8pm)` for an alert. In plain words: A date or a repeat (`daily`, `weekdays`,
//! `every monday`, `every 15th`) only counts at the end, so "prepare tomorrow
//! morning demo" and "daily report" keep their wording.
use crate::model::{Every, Priority};
use chrono::{Datelike, Days, NaiveDate, NaiveTime, Weekday};
use serde::Serialize;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum TokenKind {
    Text,
    Tag,
    Priority,
    Date,
    Repeat,
    Time,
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
    pub repeat: Option<Every>,
    pub at: Option<NaiveTime>,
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

fn weekday(word: &str) -> Option<Weekday> {
    Some(match word {
        "monday" => Weekday::Mon,
        "tuesday" => Weekday::Tue,
        "wednesday" => Weekday::Wed,
        "thursday" => Weekday::Thu,
        "friday" => Weekday::Fri,
        "saturday" => Weekday::Sat,
        "sunday" => Weekday::Sun,
        _ => return None,
    })
}

/// "mon" and "thurs" are only safe inside `$repeat(...)`, where nothing else is meant.
fn short_day(word: &str) -> Option<Weekday> {
    (word.len() >= 2)
        .then_some(["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"])?
        .iter()
        .find(|day| day.starts_with(word))
        .and_then(|day| weekday(day))
}

/// A repeat as written; "weekly" and "monthly" still need to know from when.
enum Spoken {
    Exactly(Every),
    Weekly,
    Monthly,
}

/// "15th" as a day of the month.
fn nth(word: &str) -> Option<Every> {
    let number = ["st", "nd", "rd", "th"].iter().find_map(|end| word.strip_suffix(end))?;
    number.parse().ok().filter(|d| (1..=31).contains(d)).map(|day| Every::Month { day })
}

fn every_days(number: &str) -> Option<Every> {
    match number.parse().ok()? {
        1 => Some(Every::Day),
        count @ 2..=365 => Some(Every::Days { count }),
        _ => None,
    }
}

/// Reads a `$` command. Unknown ones are left alone, since "$20" is just money.
fn command(word: &str) -> Option<Spoken> {
    let name = word.strip_prefix('$')?.to_lowercase();
    Some(match name.as_str() {
        "daily" => Spoken::Exactly(Every::Day),
        "weekdays" => Spoken::Exactly(Every::workdays()),
        "weekly" => Spoken::Weekly,
        "monthly" => Spoken::Monthly,
        _ => {
            let inside = name.strip_prefix("repeat(")?.strip_suffix(')')?;
            let said: Vec<&str> =
                inside.split(|c: char| c == ',' || c.is_whitespace()).filter(|w| !w.is_empty()).collect();
            let every = match said[..] {
                [] => return None,
                ["daily" | "day"] => Every::Day,
                ["weekdays"] => Every::workdays(),
                [one] if one.bytes().all(|b| b.is_ascii_digit()) => every_days(one)?,
                [one] if one.starts_with(|c: char| c.is_ascii_digit()) => nth(one)?,
                _ => Every::week(said.iter().map(|w| weekday(w).or_else(|| short_day(w))).collect::<Option<_>>()?),
            };
            Spoken::Exactly(every)
        }
    })
}

/// `$at(8pm)`, `$at(8:30 am)` or `$at(20:30)`.
fn time(word: &str) -> Option<NaiveTime> {
    let word = word.to_lowercase();
    let inside: String = word.strip_prefix("$at(")?.strip_suffix(')')?.split_whitespace().collect();
    let (clock, half) = match (inside.strip_suffix("am"), inside.strip_suffix("pm")) {
        (Some(clock), _) => (clock, Some(0)),
        (_, Some(clock)) => (clock, Some(12)),
        _ => (inside.as_str(), None),
    };
    let (hour, minute) = clock.split_once(':').unwrap_or((clock, "00"));
    let digits = |s: &str| (1..=2).contains(&s.len()) && s.bytes().all(|b| b.is_ascii_digit());
    if !digits(hour) || !digits(minute) || minute.len() != 2 {
        return None;
    }
    let (hour, minute): (u32, u32) = (hour.parse().ok()?, minute.parse().ok()?);
    let hour = match half {
        Some(half) => (1..=12).contains(&hour).then_some(hour % 12 + half)?,
        None => hour,
    };
    NaiveTime::from_hms_opt(hour, minute, 0)
}

/// Reads a repeat off the end of `words`. Returns how many words it took.
fn repeat(words: &[&str]) -> Option<(usize, Spoken)> {
    let clean: Vec<String> = words.iter().map(|w| w.to_lowercase().trim_end_matches(',').to_string()).collect();
    match clean.last()?.as_str() {
        "daily" | "everyday" => return Some((1, Spoken::Exactly(Every::Day))),
        "weekdays" => return Some((1, Spoken::Exactly(Every::workdays()))),
        "weekly" => return Some((1, Spoken::Weekly)),
        "monthly" => return Some((1, Spoken::Monthly)),
        _ => {}
    }
    let start = clean.iter().rposition(|w| w == "every" || w == "each")?;
    let said: Vec<&str> = clean[start + 1..].iter().map(String::as_str).collect();
    let spoken = match said[..] {
        [] => return None,
        ["day"] => Spoken::Exactly(Every::Day),
        ["weekday"] => Spoken::Exactly(Every::workdays()),
        ["week"] => Spoken::Weekly,
        ["month"] => Spoken::Monthly,
        [one] if one.starts_with(|c: char| c.is_ascii_digit()) => Spoken::Exactly(nth(one)?),
        [count, "days"] => Spoken::Exactly(every_days(count)?),
        _ => {
            let named: Option<Vec<Weekday>> = said.iter().filter(|w| **w != "and").map(|w| weekday(w)).collect();
            Spoken::Exactly(Every::week(named.filter(|d| !d.is_empty())?))
        }
    };
    Some((words.len() - start, spoken))
}

fn date(word: &str, today: NaiveDate) -> Option<NaiveDate> {
    let word = word.to_lowercase();
    let weekday = match word.as_str() {
        "today" => return Some(today),
        "tomorrow" | "tmrw" => return today.succ_opt(),
        other if weekday(other).is_some() => weekday(other)?,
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
    // "$repeat(monday, tuesday)" and "$at(8 pm)" have spaces in them but are one thing.
    let mut i = 0;
    while i < out.len() {
        let word = out[i].text.to_lowercase();
        if (word.starts_with("$repeat(") || word.starts_with("$at(")) && !word.contains(')') {
            if let Some(end) = (i + 1..out.len()).find(|&j| out[j].text.contains(')')) {
                let joined: String = out[i..=end].iter().map(|t| t.text.as_str()).collect();
                if command(&joined).is_some() || time(&joined).is_some() {
                    out.splice(i..=end, [Token { text: joined, kind: TokenKind::Text }]);
                }
            }
        }
        i += 1;
    }
    let (mut looped, mut timed) = (false, false);
    for t in &mut out {
        if !looped && command(&t.text).is_some() {
            t.kind = TokenKind::Repeat;
            looped = true;
        } else if !timed && time(&t.text).is_some() {
            t.kind = TokenKind::Time;
            timed = true;
        } else if tag(&t.text).is_some() {
            t.kind = TokenKind::Tag;
        } else if priority(&t.text).is_some() {
            t.kind = TokenKind::Priority;
        }
    }
    let words: Vec<usize> =
        (0..out.len()).filter(|&i| out[i].kind == TokenKind::Text && !out[i].text.trim().is_empty()).collect();
    // At most one date and one repeat, in either order, leaving at least one word for the name.
    let mut left = &words[..];
    let (mut dated, mut repeats) = (false, looped);
    while left.len() > 1 {
        let tail: Vec<&str> = left[1..].iter().map(|&i| out[i].text.as_str()).collect();
        let (taken, kind) = match repeat(&tail) {
            Some((n, _)) if !repeats => (n, TokenKind::Repeat),
            // "every monday" on its own is a name, not the name "every" due on Monday.
            _ if matches!(out[left[left.len() - 2]].text.to_lowercase().as_str(), "every" | "each") => break,
            _ if !dated && date(tail[tail.len() - 1], today).is_some() => (1, TokenKind::Date),
            _ => break,
        };
        repeats |= kind == TokenKind::Repeat;
        dated |= kind == TokenKind::Date;
        let (rest, used) = left.split_at(left.len() - taken);
        for &i in used {
            out[i].kind = kind;
        }
        left = rest;
    }
    out
}

pub fn parse(input: &str, today: NaiveDate) -> Parsed {
    let mut p = Parsed::default();
    let mut title: Vec<String> = Vec::new();
    let mut spoken: Vec<String> = Vec::new();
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
            TokenKind::Repeat => spoken.push(t.text),
            TokenKind::Time => p.at = time(&t.text),
        }
    }
    let start = p.due.unwrap_or(today);
    let words: Vec<&str> = spoken.iter().map(String::as_str).collect();
    let said = words.first().and_then(|w| command(w)).or_else(|| repeat(&words).map(|(_, spoken)| spoken));
    p.repeat = said.map(|spoken| match spoken {
        Spoken::Exactly(every) => every,
        Spoken::Weekly => Every::week(vec![start.weekday()]),
        Spoken::Monthly => Every::Month { day: start.day() },
    });
    p.title = title.join(" ");
    p
}
