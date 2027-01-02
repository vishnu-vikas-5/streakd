use crate::{desk, model::*, parse, rules, store};
use chrono::{Days, NaiveDate, NaiveDateTime, NaiveTime, TimeDelta};
use serde::{Deserialize, Serialize};
use std::path::PathBuf;

const DONE_SHOWN: usize = 200;
/// The most tasks one loop adds at once after the app was closed for a while.
const CATCH_UP: usize = 7;
/// An alert missed by longer than this is stale: the list already shows the task is late.
const STALE_ALERT: TimeDelta = TimeDelta::hours(12);
const BACKUP_VERSION: u64 = 1;
const MAX_TITLE: usize = 500;
const MAX_SESSION: u32 = 240;

#[derive(Clone, Debug, Deserialize)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum Command {
    Load,
    /// Puts something on the desk, or away.
    Desk {
        id: String,
    },
    /// Replaces everything with a backup made by `Engine::backup`.
    Import {
        text: String,
    },
    Add {
        text: String,
    },
    Edit {
        id: u64,
        text: String,
    },
    Toggle {
        id: u64,
    },
    Delete {
        id: u64,
    },
    /// Puts back a task that was just deleted.
    Restore {
        task: Task,
    },
    Block {
        id: u64,
    },
    EditRoutine {
        id: u64,
        text: String,
    },
    /// The routine stops coming back. What it already added stays on the list.
    StopRoutine {
        id: u64,
    },
    /// Undoes a stop.
    RestoreRoutine {
        routine: Routine,
    },
    Boss {
        id: u64,
    },
    #[serde(rename_all = "camelCase")]
    Focus {
        task_id: Option<u64>,
        minutes: u32,
    },
    Settings {
        settings: Settings,
    },
}

/// A task whose moment has come.
#[derive(Clone, Debug, PartialEq)]
pub struct Alert {
    pub title: String,
    pub late: bool,
}

#[derive(Serialize, Deserialize)]
struct Backup<S> {
    streakd: u64,
    saved: NaiveDateTime,
    state: S,
}

pub struct Engine {
    path: PathBuf,
    state: State,
}

/// The part of the state the Mac widget needs.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct WidgetData<'a> {
    day: NaiveDate,
    streak: u32,
    freezes: u32,
    last_covered: Option<NaiveDate>,
    level: u32,
    rank: &'a str,
    done_today: u32,
    open: usize,
    heat: Vec<WidgetDay>,
    tasks: Vec<WidgetTask<'a>>,
}

#[derive(Serialize)]
struct WidgetDay {
    day: NaiveDate,
    heat: u8,
    frozen: bool,
}

#[derive(Serialize)]
struct WidgetTask<'a> {
    title: &'a str,
    priority: Priority,
    boss: bool,
}

impl Engine {
    pub fn open(path: impl Into<PathBuf>) -> std::io::Result<Self> {
        let path = path.into();
        let mut state = store::load(&path)?;
        // Loops made before streaks were counted get credit for what is in the list.
        for r in &mut state.routines {
            let turns = state.tasks.iter().filter(|t| t.routine == Some(r.id) && t.done.is_some());
            r.kept.extend(turns.filter_map(|t| t.due));
        }
        Ok(Self { path, state })
    }

    pub fn dispatch(&mut self, command: Command, now: NaiveDateTime) -> Result<View, String> {
        let before = self.view(now);
        let previous = self.state.clone();
        let looking = matches!(command, Command::Load);
        if let Err(e) = self.apply(command, now) {
            self.state = previous;
            return Err(e);
        }
        self.add_due_routines(now);
        if !looking {
            // Nobody needs an alert for a time that had passed when they wrote it.
            for t in self.state.tasks.iter_mut().filter(|t| t.created == now) {
                t.alerted = t.alert_time().is_some_and(|when| when <= now);
            }
        }
        let (then, level) = (before.stats.level, rules::level_for(self.xp()).0);
        desk::unlock(then, level, &mut self.state.settings.desk);
        if self.state != previous {
            let json = serde_json::to_vec_pretty(&self.state).map_err(|e| e.to_string())?;
            if let Err(e) = store::write_atomic(&self.path, &json) {
                self.state = previous;
                // Opening the list should work even when the disk is full.
                if !looking {
                    return Err(format!("Could not save your change: {e}"));
                }
            }
        }
        let mut view = self.view(now);
        view.reward = reward(&before, &view);
        self.write_widget(&view);
        Ok(view)
    }

    fn xp(&self) -> u32 {
        self.state.events.iter().map(|e| e.xp).sum()
    }

    /// Called every so often by the app, also while its window is hidden. Adds
    /// loops that have come due and returns the alerts to show, each one once.
    /// The flag says whether the list changed.
    pub fn tick(&mut self, now: NaiveDateTime) -> (Vec<Alert>, bool) {
        let previous = self.state.clone();
        self.add_due_routines(now);
        let mut alerts = Vec::new();
        for t in self.state.tasks.iter_mut().filter(|t| t.done.is_none() && !t.alerted) {
            let Some(late) = t.alert_time().map(|when| now - when).filter(|d| *d >= TimeDelta::zero()) else {
                continue;
            };
            t.alerted = true;
            if late < STALE_ALERT {
                alerts.push(Alert { title: t.title.clone(), late: late >= TimeDelta::minutes(5) });
            }
        }
        if self.state == previous {
            return (alerts, false);
        }
        if let Ok(json) = serde_json::to_vec_pretty(&self.state) {
            // If this can't be saved, the worst case is seeing an alert again.
            let _ = store::write_atomic(&self.path, &json);
        }
        self.write_widget(&self.view(now));
        (alerts, true)
    }

    /// Whether any alert is still to come, so the app knows to stay running.
    pub fn expects_alerts(&self) -> bool {
        self.state.routines.iter().any(|r| r.at.is_some())
            || self.state.tasks.iter().any(|t| t.done.is_none() && !t.alerted && t.alert_time().is_some())
    }

    /// Everything, as text that `Command::Import` can read back.
    pub fn backup(&self, now: NaiveDateTime) -> Result<String, String> {
        let backup = Backup { streakd: BACKUP_VERSION, saved: now, state: &self.state };
        serde_json::to_string_pretty(&backup).map_err(|e| e.to_string())
    }

    fn task(&mut self, id: u64) -> Result<&mut Task, String> {
        self.state.tasks.iter_mut().find(|t| t.id == id).ok_or_else(|| "That task no longer exists.".into())
    }

    fn routine(&mut self, id: u64) -> Result<&mut Routine, String> {
        self.state.routines.iter_mut().find(|r| r.id == id).ok_or_else(|| "That loop no longer exists.".into())
    }

    /// Adds a task for every loop that has come due, whether or not the last one
    /// is finished. Days the app was closed are caught up, up to a week's worth.
    fn add_due_routines(&mut self, now: NaiveDateTime) {
        let today = now.date();
        let State { next_id, tasks, routines, .. } = &mut self.state;
        for r in routines {
            let from = r.added.and_then(|d| d.succ_opt()).map_or(r.start, |d| d.max(r.start));
            let due: Vec<NaiveDate> =
                from.iter_days().take_while(|d| *d <= today).filter(|d| r.repeat.falls_on(*d, r.start)).collect();
            let Some(last) = due.last() else { continue };
            r.added = Some(*last);
            for day in &due[due.len().saturating_sub(CATCH_UP)..] {
                *next_id += 1;
                tasks.push(Task {
                    id: *next_id,
                    title: r.title.clone(),
                    tags: r.tags.clone(),
                    priority: r.priority,
                    due: Some(*day),
                    blocked: false,
                    created: now,
                    done: None,
                    routine: Some(r.id),
                    at: r.at,
                    alerted: false,
                });
            }
        }
    }

    /// Every unfinished task from a loop follows the loop's wording.
    fn match_routine(&mut self, id: u64, now: NaiveDateTime) {
        let Some(r) = self.state.routines.iter().find(|r| r.id == id) else { return };
        for t in self.state.tasks.iter_mut().filter(|t| t.routine == Some(id) && t.done.is_none()) {
            (t.title, t.tags, t.priority) = (r.title.clone(), r.tags.clone(), r.priority);
            if t.at != r.at {
                t.at = r.at;
                t.alerted = t.alert_time().is_some_and(|when| when <= now);
            }
        }
    }

    fn apply(&mut self, command: Command, now: NaiveDateTime) -> Result<(), String> {
        let today = now.date();
        match command {
            Command::Load => {}
            Command::Add { text } => {
                let p = checked(&text, today)?;
                self.state.next_id += 1;
                let id = self.state.next_id;
                if let Some(repeat) = p.repeat {
                    let start = p.due.unwrap_or(today);
                    let (title, tags, priority) = (p.title, p.tags, p.priority);
                    self.state.routines.push(Routine {
                        id,
                        title,
                        tags,
                        priority,
                        repeat,
                        start,
                        added: None,
                        at: p.at,
                        kept: Default::default(),
                    });
                    return Ok(());
                }
                self.state.tasks.push(Task {
                    id,
                    title: p.title,
                    tags: p.tags,
                    priority: p.priority,
                    due: p.due.or_else(|| next_time(p.at, now)),
                    blocked: false,
                    created: now,
                    done: None,
                    routine: None,
                    at: p.at,
                    alerted: false,
                });
            }
            Command::Edit { id, text } => {
                let p = checked(&text, today)?;
                let routine = self.task(id)?.routine.filter(|r| self.state.routines.iter().any(|x| x.id == *r));
                let mut due = p.due;
                let routine = match (routine, p.repeat.clone()) {
                    (None, None) => {
                        due = due.or_else(|| next_time(p.at, now));
                        None
                    }
                    (Some(r), None) => {
                        self.state.routines.retain(|x| x.id != r);
                        None
                    }
                    (Some(r), Some(repeat)) => {
                        let current = self.task(id)?.due;
                        let x = self.routine(r)?;
                        x.reword(&p, &repeat, today);
                        match due {
                            Some(start) => (x.start, x.added) = (start, Some(start)),
                            None => due = current,
                        }
                        Some(r)
                    }
                    (None, Some(repeat)) => {
                        // This task becomes the routine's first turn.
                        self.state.next_id += 1;
                        let r = self.state.next_id;
                        let start = due.unwrap_or(today);
                        due = upcoming(&repeat, start, start);
                        let (title, tags) = (p.title.clone(), p.tags.clone());
                        self.state.routines.push(Routine {
                            id: r,
                            title,
                            tags,
                            priority: p.priority,
                            repeat,
                            start,
                            added: due,
                            at: p.at,
                            kept: Default::default(),
                        });
                        Some(r)
                    }
                };
                let t = self.task(id)?;
                (t.title, t.tags, t.priority, t.routine) = (p.title, p.tags, p.priority, routine);
                if (t.due, t.at) != (due, p.at) {
                    (t.due, t.at) = (due, p.at);
                    t.alerted = t.alert_time().is_some_and(|when| when <= now);
                }
                if let Some(r) = routine {
                    self.match_routine(r, now);
                }
            }
            Command::Toggle { id } => {
                let boss = self.state.boss == Some(Boss { day: today, task_id: id });
                let t = self.task(id)?;
                let turn = t.routine.zip(t.due);
                let finished = t.done.is_none();
                if t.done.take().is_some() {
                    // Taking back a completion takes back what it earned.
                    self.state.events.retain(|e| e.minutes > 0 || e.task_id != Some(id));
                } else {
                    t.done = Some(now);
                    t.blocked = false;
                    let event = Event {
                        at: now,
                        title: t.title.clone(),
                        task_id: Some(id),
                        minutes: 0,
                        xp: rules::task_xp(t.priority, boss),
                        boss,
                    };
                    self.state.events.push(event);
                }
                if let Some((routine, day)) = turn {
                    if let Ok(r) = self.routine(routine) {
                        if finished {
                            r.kept.insert(day);
                        } else {
                            r.kept.remove(&day);
                        }
                    }
                }
            }
            Command::Desk { id } => {
                let level = rules::level_for(self.xp()).0;
                desk::toggle(&id, level, &mut self.state.settings.desk)?;
            }
            Command::Import { text } => {
                let sorry = "That file isn't a Streakd backup.";
                let any: Backup<serde_json::Value> = serde_json::from_str(&text).map_err(|_| sorry)?;
                if any.streakd > BACKUP_VERSION {
                    return Err("That backup is from a newer Streakd. Update the app first.".into());
                }
                let mut state: State = serde_json::from_value(any.state).map_err(|_| sorry)?;
                state.settings.onboarded = true;
                store::copy_aside(&self.path)
                    .map_err(|e| format!("Could not keep a copy of your current tasks: {e}"))?;
                self.state = state;
            }
            Command::Delete { id } => {
                self.task(id)?;
                self.state.tasks.retain(|t| t.id != id);
            }
            Command::Restore { task } => {
                if self.state.tasks.iter().any(|t| t.id == task.id) {
                    return Err("That task is already in your list.".into());
                }
                self.state.next_id = self.state.next_id.max(task.id);
                self.state.tasks.push(task);
            }
            Command::Block { id } => {
                let t = self.task(id)?;
                t.blocked = !t.blocked;
            }
            Command::EditRoutine { id, text } => {
                let p = checked(&text, today)?;
                let Some(repeat) = p.repeat.clone() else {
                    return Err("Say how often, like $daily or $repeat(monday).".into());
                };
                let r = self.routine(id)?;
                r.reword(&p, &repeat, today);
                if let Some(start) = p.due {
                    r.start = start;
                }
                self.match_routine(id, now);
            }
            Command::StopRoutine { id } => {
                self.routine(id)?;
                self.state.routines.retain(|r| r.id != id);
            }
            Command::RestoreRoutine { routine } => {
                if self.state.routines.iter().any(|r| r.id == routine.id) {
                    return Err("That loop is already running.".into());
                }
                self.state.next_id = self.state.next_id.max(routine.id);
                self.state.routines.push(routine);
            }
            Command::Boss { id } => {
                if self.boss_slain(today) {
                    return Err("You already beat today's boss. Pick a new one tomorrow.".into());
                }
                if self.task(id)?.done.is_some() {
                    return Err("Pick a task you haven't finished yet.".into());
                }
                let pick = Boss { day: today, task_id: id };
                self.state.boss = if self.state.boss == Some(pick) { None } else { Some(pick) };
            }
            Command::Focus { task_id, minutes } => {
                if minutes == 0 {
                    return Ok(());
                }
                let minutes = minutes.min(MAX_SESSION);
                let title = task_id
                    .and_then(|id| self.state.tasks.iter().find(|t| t.id == id))
                    .map_or_else(|| "Focus session".into(), |t| t.title.clone());
                self.state.events.push(Event { at: now, title, task_id, minutes, xp: minutes, boss: false });
            }
            Command::Settings { mut settings } => {
                settings.focus_minutes = settings.focus_minutes.clamp(1, MAX_SESSION);
                settings.break_minutes = settings.break_minutes.clamp(1, 60);
                settings.volume = if settings.volume.is_finite() { settings.volume.clamp(0.0, 1.0) } else { 0.5 };
                self.state.settings = settings;
            }
        }
        Ok(())
    }

    fn boss_slain(&self, today: NaiveDate) -> bool {
        self.state.events.iter().any(|e| e.boss && e.at.date() == today)
    }

    fn view(&self, now: NaiveDateTime) -> View {
        let today = now.date();
        let s = &self.state;
        let streak = rules::streak(&s.events, today);
        let xp = s.events.iter().map(|e| e.xp).sum();
        let (level, level_start, level_next) = rules::level_for(xp);
        let today_tally = rules::tally(&s.events).get(&today).copied().unwrap_or_default();
        let boss = s.boss.filter(|b| b.day == today).map(|b| b.task_id);

        let (mut open, mut done): (Vec<_>, Vec<_>) = s
            .tasks
            .iter()
            .map(|t| {
                let routine = s.routines.iter().find(|r| t.routine == Some(r.id));
                let quick = match routine {
                    Some(r) => quick(&t.title, &t.tags, t.priority, None, Some(&r.repeat), t.at),
                    None => quick(&t.title, &t.tags, t.priority, t.due, None, t.at),
                };
                let loop_streak = routine.map_or(0, |r| rules::loop_streak(r, today).0);
                let repeats = routine.map(|r| r.repeat.label());
                TaskView { boss: boss == Some(t.id), quick, repeats, loop_streak, task: t.clone() }
            })
            .partition(|t| t.task.done.is_none());
        open.sort_by_key(|t| {
            let due = t.task.due.unwrap_or(NaiveDate::MAX);
            let later = due > today;
            (!t.boss, later, std::cmp::Reverse(t.task.priority), due, t.task.id)
        });
        done.sort_by_key(|t| std::cmp::Reverse((t.task.done, t.task.id)));
        done.truncate(DONE_SHOWN);

        View {
            today,
            stats: Stats {
                streak: streak.current,
                best: streak.best,
                freezes: streak.freezes,
                active_today: streak.active_today,
                last_covered: streak.last_covered,
                xp,
                level,
                rank: rules::rank(level),
                level_start,
                level_next,
                done_today: today_tally.tasks,
                focus_today: today_tally.minutes,
            },
            graph: rules::graph(&s.events, &streak, today),
            achievements: rules::achievements(&s.events, streak.best),
            boss_slain: self.boss_slain(today),
            standup: standup(s, &open, today),
            tasks: open,
            done,
            routines: s.routines.iter().map(|r| routine_view(r, today)).collect(),
            desk: desk::view(level, &s.settings.desk),
            upcoming: upcoming_alerts(s, now),
            settings: s.settings.clone(),
            reward: None,
        }
    }

    /// The widget is a bonus: failing to write its file must not fail the command.
    fn write_widget(&self, v: &View) {
        let data = WidgetData {
            day: v.today,
            streak: v.stats.streak,
            freezes: v.stats.freezes,
            last_covered: v.stats.last_covered,
            level: v.stats.level,
            rank: v.stats.rank,
            done_today: v.stats.done_today,
            open: v.tasks.len(),
            heat: v.graph[v.graph.len() - 140..]
                .iter()
                .map(|d| WidgetDay { day: d.day, heat: d.heat, frozen: d.frozen })
                .collect(),
            tasks: v
                .tasks
                .iter()
                .take(6)
                .map(|t| WidgetTask { title: &t.task.title, priority: t.task.priority, boss: t.boss })
                .collect(),
        };
        if let Ok(json) = serde_json::to_vec(&data) {
            let _ = store::write_atomic(&self.path.with_file_name("widget.json"), &json);
        }
    }
}

fn checked(text: &str, today: NaiveDate) -> Result<parse::Parsed, String> {
    let p = parse::parse(text, today);
    if p.title.is_empty() {
        return Err("Give the task a name.".into());
    }
    if p.title.chars().count() > MAX_TITLE {
        return Err(format!("Keep task names under {MAX_TITLE} characters."));
    }
    Ok(p)
}

/// The next time the clock shows `at`: today if it is still to come, else tomorrow.
fn next_time(at: Option<NaiveTime>, now: NaiveDateTime) -> Option<NaiveDate> {
    at.and_then(|at| if at > now.time() { Some(now.date()) } else { now.date().succ_opt() })
}

/// Alerts for the coming two weeks, soonest first.
fn upcoming_alerts(s: &State, now: NaiveDateTime) -> Vec<Upcoming> {
    let mut all: Vec<Upcoming> = s
        .tasks
        .iter()
        .filter(|t| t.done.is_none() && !t.alerted)
        .filter_map(|t| Some(Upcoming { title: t.title.clone(), when: t.alert_time()? }))
        .collect();
    for r in &s.routines {
        let Some(at) = r.at else { continue };
        let from = r.added.and_then(|d| d.succ_opt()).map_or(r.start, |d| d.max(r.start));
        let days = from.iter_days().take_while(|d| *d <= now.date() + Days::new(14));
        all.extend(
            days.filter(|d| r.repeat.falls_on(*d, r.start))
                .map(|d| Upcoming { title: r.title.clone(), when: d.and_time(at) }),
        );
    }
    all.retain(|a| a.when > now);
    all.sort_by_key(|a| a.when);
    all.truncate(50);
    all
}

/// The first day from `from` on which a repeat that began on `start` is due.
fn upcoming(repeat: &Every, start: NaiveDate, from: NaiveDate) -> Option<NaiveDate> {
    from.iter_days().take(400).find(|d| repeat.falls_on(*d, start))
}

impl Routine {
    fn reword(&mut self, p: &parse::Parsed, repeat: &Every, today: NaiveDate) {
        (self.title, self.tags, self.priority) = (p.title.clone(), p.tags.clone(), p.priority);
        // "Every 10 days" counts from when you chose it.
        if self.repeat != *repeat && matches!(repeat, Every::Days { .. }) {
            self.start = self.start.max(today);
        }
        self.repeat = repeat.clone();
        self.at = p.at;
    }
}

fn routine_view(r: &Routine, today: NaiveDate) -> RoutineView {
    let from = r.added.and_then(|d| d.succ_opt()).map_or(r.start, |d| d.max(r.start)).max(today);
    // A start still ahead is worth keeping in the text; a past one is just history.
    let start = (r.start > today).then_some(r.start);
    let (streak, best) = rules::loop_streak(r, today);
    RoutineView {
        streak,
        best,
        label: r.repeat.label(),
        quick: quick(&r.title, &r.tags, r.priority, start, Some(&r.repeat), r.at),
        next: upcoming(&r.repeat, r.start, from),
        routine: r.clone(),
    }
}

fn quick(
    title: &str,
    tags: &[String],
    priority: Priority,
    due: Option<NaiveDate>,
    repeat: Option<&Every>,
    at: Option<NaiveTime>,
) -> String {
    let mut out = title.to_string();
    for tag in tags {
        out += &format!(" #{tag}");
    }
    match priority {
        Priority::High => out += " !high",
        Priority::Low => out += " !low",
        Priority::Normal => {}
    }
    if let Some(repeat) = repeat {
        out += &format!(" {}", repeat.command());
    }
    if let Some(at) = at {
        out += &format!(" $at({})", at.format("%H:%M"));
    }
    if let Some(due) = due {
        out += &format!(" {due}");
    }
    out
}

fn reward(before: &View, after: &View) -> Option<Reward> {
    let (b, a) = (&before.stats, &after.stats);
    (a.xp > b.xp).then(|| Reward {
        xp: a.xp - b.xp,
        boss: after.boss_slain && !before.boss_slain,
        level_up: (a.level > b.level).then_some(a.rank),
        streak_up: a.streak > b.streak,
        freeze_earned: a.freezes > b.freezes,
        achievements: after
            .achievements
            .iter()
            .zip(&before.achievements)
            .filter(|(now, then)| now.unlocked && !then.unlocked)
            .map(|(now, _)| now.name)
            .collect(),
        looped: after.routines.iter().find_map(|r| {
            let then = before.routines.iter().find(|b| b.routine.id == r.routine.id)?.streak;
            (r.streak > then && r.streak > 1).then(|| format!("{}: {} in a row", r.routine.title, r.streak))
        }),
        unlocked: after
            .desk
            .iter()
            .zip(&before.desk)
            .filter(|(now, then)| now.unlocked && !then.unlocked)
            .map(|(now, _)| now.name)
            .collect(),
    })
}

fn standup(s: &State, open: &[TaskView], today: NaiveDate) -> String {
    // After a weekend, "yesterday" means the last day anything happened.
    let last = s.events.iter().map(|e| e.at.date()).filter(|d| *d < today).max();
    let heading = match last {
        Some(d) if Some(d) != today.checked_sub_days(Days::new(1)) => d.format("%A, %b %-d").to_string(),
        _ => "Yesterday".into(),
    };
    let on = |day: Option<NaiveDate>| -> Vec<String> {
        let events = || s.events.iter().filter(|e| Some(e.at.date()) == day);
        let mut lines: Vec<String> = events().filter(|e| e.minutes == 0).map(|e| e.title.clone()).collect();
        let minutes: u32 = events().map(|e| e.minutes).sum();
        if minutes > 0 {
            lines.push(format!("{minutes} min of focused work"));
        }
        lines
    };
    let mut now: Vec<String> = on(Some(today)).into_iter().map(|l| format!("{l} (done)")).collect();
    now.extend(
        open.iter()
            .filter(|t| !t.task.blocked && (t.boss || t.task.due.is_none_or(|d| d <= today)))
            .take(5)
            .map(|t| t.task.title.clone()),
    );
    let blocked = open.iter().filter(|t| t.task.blocked).map(|t| t.task.title.clone()).collect();
    let section = |name: &str, lines: Vec<String>, none: &str| {
        let body = if lines.is_empty() { format!("- {none}") } else { format!("- {}", lines.join("\n- ")) };
        format!("{name}\n{body}")
    };
    [
        section(&heading, on(last), "Nothing logged"),
        section("Today", now, "Nothing planned yet"),
        section("Blockers", blocked, "None"),
    ]
    .join("\n\n")
}
