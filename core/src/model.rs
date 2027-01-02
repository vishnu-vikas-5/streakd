use chrono::{NaiveDate, NaiveDateTime};
use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Priority {
    Low,
    #[default]
    Normal,
    High,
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
        }
    }
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct State {
    pub next_id: u64,
    pub tasks: Vec<Task>,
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
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct View {
    pub today: NaiveDate,
    pub tasks: Vec<TaskView>,
    pub done: Vec<TaskView>,
    pub stats: Stats,
    pub graph: Vec<Day>,
    pub achievements: Vec<Achievement>,
    pub boss_slain: bool,
    pub standup: String,
    pub settings: Settings,
    pub reward: Option<Reward>,
}
