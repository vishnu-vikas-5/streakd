use crate::model::*;
use chrono::{Datelike, Days, NaiveDate, Timelike};
use std::collections::{BTreeMap, BTreeSet};

pub const MAX_FREEZES: u32 = 3;
/// Focus minutes that keep a streak alive without finishing a task.
pub const ACTIVE_MINUTES: u32 = 10;
pub const GRAPH_DAYS: u64 = 371;

#[derive(Clone, Debug, Default, PartialEq)]
pub struct Streak {
    pub current: u32,
    pub best: u32,
    pub freezes: u32,
    pub active_today: bool,
    /// Last day that was active or saved by a freeze.
    pub last_covered: Option<NaiveDate>,
    pub frozen: BTreeSet<NaiveDate>,
}

#[derive(Clone, Copy, Default)]
pub struct Tally {
    pub tasks: u32,
    pub minutes: u32,
}

impl Tally {
    fn active(self) -> bool {
        self.tasks > 0 || self.minutes >= ACTIVE_MINUTES
    }
    fn heat(self) -> u8 {
        match self.tasks + self.minutes.div_ceil(25) {
            0 => 0,
            1 => 1,
            2..=3 => 2,
            4..=6 => 3,
            _ => 4,
        }
    }
}

pub fn tally(events: &[Event]) -> BTreeMap<NaiveDate, Tally> {
    let mut days: BTreeMap<NaiveDate, Tally> = BTreeMap::new();
    for e in events {
        let t = days.entry(e.at.date()).or_default();
        if e.minutes > 0 {
            t.minutes += e.minutes;
        } else {
            t.tasks += 1;
        }
    }
    days
}

/// Replays history day by day. Every 7th streak day earns a freeze; a missed
/// day spends one. Today never breaks a streak, and future days are ignored.
pub fn streak(events: &[Event], today: NaiveDate) -> Streak {
    let days = tally(events);
    let mut s = Streak::default();
    let Some(first) = days.iter().find(|(_, t)| t.active()).map(|(d, _)| *d) else { return s };
    for day in first.iter_days().take_while(|d| *d <= today) {
        if days.get(&day).is_some_and(|t| t.active()) {
            s.current += 1;
            s.best = s.best.max(s.current);
            s.last_covered = Some(day);
            s.active_today = day == today;
            if s.current % 7 == 0 {
                s.freezes = (s.freezes + 1).min(MAX_FREEZES);
            }
        } else if day < today && s.current > 0 {
            if s.freezes > 0 {
                s.freezes -= 1;
                s.frozen.insert(day);
                s.last_covered = Some(day);
            } else {
                s.current = 0;
            }
        }
    }
    s
}

pub fn graph(events: &[Event], s: &Streak, today: NaiveDate) -> Vec<Day> {
    let days = tally(events);
    let start = today - Days::new(GRAPH_DAYS - 1);
    start
        .iter_days()
        .take(GRAPH_DAYS as usize)
        .map(|day| {
            let t = days.get(&day).copied().unwrap_or_default();
            Day { day, tasks: t.tasks, minutes: t.minutes, heat: t.heat(), frozen: s.frozen.contains(&day) }
        })
        .collect()
}

pub fn task_xp(priority: Priority, boss: bool) -> u32 {
    let base = match priority {
        Priority::Low => 10,
        Priority::Normal => 15,
        Priority::High => 25,
    };
    if boss {
        base * 2
    } else {
        base
    }
}

fn level_floor(level: u32) -> u32 {
    50 * level * (level - 1)
}

/// Returns (level, XP where it starts, XP where the next begins).
pub fn level_for(xp: u32) -> (u32, u32, u32) {
    let mut level = 1;
    while level < 1000 && level_floor(level + 1) <= xp {
        level += 1;
    }
    (level, level_floor(level), level_floor(level + 1))
}

pub fn rank(level: u32) -> &'static str {
    match level {
        0..=1 => "Intern",
        2..=3 => "Junior Dev",
        4..=6 => "Mid-level Dev",
        7..=10 => "Senior Dev",
        11..=15 => "Staff Engineer",
        16..=22 => "Principal Engineer",
        _ => "10x Engineer",
    }
}

pub fn achievements(events: &[Event], best: u32) -> Vec<Achievement> {
    let tasks = || events.iter().filter(|e| e.minutes == 0);
    let done = tasks().count();
    let bosses = tasks().filter(|e| e.boss).count();
    let minutes: u32 = events.iter().map(|e| e.minutes).sum();
    let busiest = tally(events).values().map(|t| t.tasks).max().unwrap_or(0);
    let list = [
        ("first", "Initial commit", "Finish your first task", done >= 1),
        ("hundred", "Hundred merged", "Finish 100 tasks", done >= 100),
        ("sprint", "Sprint day", "Finish 10 tasks in one day", busiest >= 10),
        ("week", "Green week", "Reach a 7-day streak", best >= 7),
        ("month", "No red builds", "Reach a 30-day streak", best >= 30),
        ("century", "99.9% uptime", "Reach a 100-day streak", best >= 100),
        ("boss", "Boss down", "Beat your first boss task", bosses >= 1),
        ("raid", "Raid leader", "Beat 25 boss tasks", bosses >= 25),
        ("deep", "Deep work", "Focus for 10 hours in total", minutes >= 600),
        ("flow", "Flow state", "Focus for 50 minutes in one session", events.iter().any(|e| e.minutes >= 50)),
        ("owl", "Night deploy", "Finish a task between midnight and 5 am", tasks().any(|e| e.at.hour() < 5)),
        (
            "friday",
            "Shipped on Friday",
            "Finish a task on a Friday after 4 pm",
            tasks().any(|e| e.at.weekday() == chrono::Weekday::Fri && e.at.hour() >= 16),
        ),
    ];
    list.into_iter().map(|(id, name, how, unlocked)| Achievement { id, name, how, unlocked }).collect()
}

/// How often a loop was kept in a row, as (now, best). Its latest turn may still
/// be open without breaking the run.
pub fn loop_streak(r: &Routine, today: NaiveDate) -> (u32, u32) {
    let from = r.kept.first().copied().map_or(r.start, |d| d.min(r.start));
    // Three years is plenty, and keeps this quick.
    let from = from.max(today - Days::new(1100));
    let turns: Vec<NaiveDate> =
        from.iter_days().take_while(|d| *d <= today).filter(|d| r.repeat.falls_on(*d, r.start)).collect();
    let (mut run, mut best) = (0, 0);
    for (i, day) in turns.iter().enumerate() {
        if r.kept.contains(day) {
            run += 1;
            best = best.max(run);
        } else if i + 1 < turns.len() {
            run = 0;
        }
    }
    (run, best)
}
