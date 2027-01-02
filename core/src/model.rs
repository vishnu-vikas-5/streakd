use chrono::{Datelike, NaiveDate, NaiveDateTime, NaiveTime, Weekday};
use serde::{Deserialize, Serialize};
use std::collections::BTreeSet;

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Priority {
    Low,
    #[default]
    Normal,
    High,
}

/// How often a routine puts itself on the list.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(tag = "every", rename_all = "lowercase")]
pub enum Every {
    Day,
    Week {
        days: Vec<Weekday>,
    },
    Month {
        day: u32,
    },
    /// Every so many days, counted from the day it starts.
    Days {
        count: u32,
    },
}

const WORKDAYS: [Weekday; 5] = [Weekday::Mon, Weekday::Tue, Weekday::Wed, Weekday::Thu, Weekday::Fri];

impl Every {
    /// One or more weekdays, in order and without repeats.
    pub fn week(mut days: Vec<Weekday>) -> Self {
        days.sort_by_key(|d| d.num_days_from_monday());
        days.dedup();
        if days.len() == 7 {
            Self::Day
        } else {
            Self::Week { days }
        }
    }

    pub fn workdays() -> Self {
        Self::Week { days: WORKDAYS.to_vec() }
    }

    pub fn falls_on(&self, date: NaiveDate, start: NaiveDate) -> bool {
        match self {
            Self::Day => true,
            Self::Week { days } => days.contains(&date.weekday()),
            // The 31st means the last day in shorter months.
            Self::Month { day } => date.day() == (*day).clamp(1, date.num_days_in_month().into()),
            Self::Days { count } => (date - start).num_days() % i64::from((*count).max(1)) == 0,
        }
    }

    /// The command that means this in quick add.
    pub fn command(&self) -> String {
        match self {
            Self::Day => "$daily".into(),
            Self::Week { days } if days[..] == WORKDAYS => "$weekdays".into(),
            Self::Week { days } => {
                let names: Vec<String> = days.iter().map(|d| day_name(*d).to_lowercase()).collect();
                format!("$repeat({})", names.join(","))
            }
            Self::Month { day } => format!("$repeat({})", ordinal(*day)),
            Self::Days { count } => format!("$repeat({count})"),
        }
    }

    pub fn label(&self) -> String {
        match self {
            Self::Day => "every day".into(),
            Self::Week { days } if days[..] == WORKDAYS => "every weekday".into(),
            Self::Week { days } if days.len() == 1 => format!("every {}", day_name(days[0])),
            Self::Week { days } => {
                let names: Vec<String> = days.iter().map(Weekday::to_string).collect();
                format!("every {}", names.join(", "))
            }
            Self::Month { day } => format!("monthly on the {}", ordinal(*day)),
            Self::Days { count } => format!("every {count} days"),
        }
    }
}

fn day_name(day: Weekday) -> &'static str {
    ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"][day.num_days_from_monday() as usize]
}

fn ordinal(n: u32) -> String {
    let end = match (n % 10, n % 100) {
        (_, 11..=13) => "th",
        (1, _) => "st",
        (2, _) => "nd",
        (3, _) => "rd",
        _ => "th",
    };
    format!("{n}{end}")
}

/// A loop: it adds a fresh task each time it is due, finished or not.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Routine {
    pub id: u64,
    pub title: String,
    #[serde(default)]
    pub tags: Vec<String>,
    #[serde(default)]
    pub priority: Priority,
    pub repeat: Every,
    pub start: NaiveDate,
    /// The latest day it has already been added for.
    #[serde(default)]
    pub added: Option<NaiveDate>,
    /// When to send an alert on each of its days.
    #[serde(default)]
    pub at: Option<NaiveTime>,
    /// The days whose task was finished, for the loop's own streak.
    #[serde(default)]
    pub kept: BTreeSet<NaiveDate>,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Task {
    pub id: u64,
    pub title: String,
    #[serde(default)]
    pub tags: Vec<String>,
    #[serde(default)]
    pub priority: Priority,
    #[serde(default)]
    pub due: Option<NaiveDate>,
    #[serde(default)]
    pub blocked: bool,
    pub created: NaiveDateTime,
    #[serde(default)]
    pub done: Option<NaiveDateTime>,
    /// The routine that added this task, if any.
    #[serde(default)]
    pub routine: Option<u64>,
    /// When to send an alert on the due day.
    #[serde(default)]
    pub at: Option<NaiveTime>,
    #[serde(default)]
    pub alerted: bool,
}

impl Task {
    pub fn alert_time(&self) -> Option<NaiveDateTime> {
        Some(self.due?.and_time(self.at?))
    }
}

/// Something that earned XP. Kept after its task is deleted, so history stays true.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Event {
    pub at: NaiveDateTime,
    pub title: String,
    #[serde(default)]
    pub task_id: Option<u64>,
    /// Zero for a finished task, otherwise the length of a focus session.
    #[serde(default)]
    pub minutes: u32,
    pub xp: u32,
    #[serde(default)]
    pub boss: bool,
}

#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Boss {
    pub day: NaiveDate,
    pub task_id: u64,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Settings {
    pub focus_minutes: u32,
    pub break_minutes: u32,
    pub scene: String,
    pub sound: String,
    pub volume: f32,
    /// The welcome tour was finished or skipped.
    pub onboarded: bool,
    /// What is out on the desk.
    pub desk: Vec<String>,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            focus_minutes: 25,
            break_minutes: 5,
            scene: "night".into(),
            sound: "off".into(),
            volume: 0.5,
            onboarded: false,
            desk: Vec::new(),
        }
    }
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct State {
    pub next_id: u64,
    pub tasks: Vec<Task>,
    pub routines: Vec<Routine>,
    pub events: Vec<Event>,
    pub boss: Option<Boss>,
    pub settings: Settings,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TaskView {
    #[serde(flatten)]
    pub task: Task,
    pub boss: bool,
    /// The quick-add text that would recreate this task; used for editing.
    pub quick: String,
    /// "every day", when a routine added this task.
    pub repeats: Option<String>,
    /// How many times in a row its loop has been kept.
    pub loop_streak: u32,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RoutineView {
    #[serde(flatten)]
    pub routine: Routine,
    pub label: String,
    pub quick: String,
    /// The next day it will add itself.
    pub next: Option<NaiveDate>,
    pub streak: u32,
    pub best: u32,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum DeskKind {
    Item,
    Hoodie,
    Headphones,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct DeskView {
    pub id: &'static str,
    pub name: &'static str,
    pub kind: DeskKind,
    pub level: u32,
    pub unlocked: bool,
    pub on: bool,
}

/// An alert still to come. Phones book these ahead, since they pause hidden apps.
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Upcoming {
    pub title: String,
    pub when: NaiveDateTime,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Stats {
    pub streak: u32,
    pub best: u32,
    pub freezes: u32,
    pub active_today: bool,
    pub last_covered: Option<NaiveDate>,
    pub xp: u32,
    pub level: u32,
    pub rank: &'static str,
    pub level_start: u32,
    pub level_next: u32,
    pub done_today: u32,
    pub focus_today: u32,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Day {
    pub day: NaiveDate,
    pub tasks: u32,
    pub minutes: u32,
    /// 0 to 4, like a contribution graph.
    pub heat: u8,
    pub frozen: bool,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Achievement {
    pub id: &'static str,
    pub name: &'static str,
    pub how: &'static str,
    pub unlocked: bool,
}

/// What the last command earned, for the interface to celebrate.
#[derive(Clone, Debug, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Reward {
    pub xp: u32,
    pub boss: bool,
    pub level_up: Option<&'static str>,
    pub streak_up: bool,
    pub freeze_earned: bool,
    pub achievements: Vec<&'static str>,
    /// "Read 5 pages: 12 days in a row".
    pub looped: Option<String>,
    pub unlocked: Vec<&'static str>,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct View {
    pub today: NaiveDate,
    pub tasks: Vec<TaskView>,
    pub done: Vec<TaskView>,
    pub routines: Vec<RoutineView>,
    pub desk: Vec<DeskView>,
    pub upcoming: Vec<Upcoming>,
    pub stats: Stats,
    pub graph: Vec<Day>,
    pub achievements: Vec<Achievement>,
    pub boss_slain: bool,
    pub standup: String,
    pub settings: Settings,
    pub reward: Option<Reward>,
}
