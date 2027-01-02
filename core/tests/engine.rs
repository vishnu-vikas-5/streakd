use chrono::{Days, NaiveDate, NaiveDateTime};
use streakd_core::*;

fn d(s: &str) -> NaiveDate {
    s.parse().unwrap()
}
fn at(s: &str) -> NaiveDateTime {
    d(s).and_hms_opt(12, 0, 0).unwrap()
}
fn engine() -> (tempfile::TempDir, Engine) {
    let dir = tempfile::tempdir().unwrap();
    let e = Engine::open(dir.path().join("streakd.json")).unwrap();
    (dir, e)
}
fn add(e: &mut Engine, text: &str, now: NaiveDateTime) -> u64 {
    let v = e.dispatch(Command::Add { text: text.into() }, now).unwrap();
    v.tasks.iter().map(|t| t.task.id).max().unwrap()
}
fn task_events(days: &[&str]) -> Vec<Event> {
    days.iter()
        .map(|s| Event { at: at(s), title: "x".into(), task_id: None, minutes: 0, xp: 15, boss: false })
        .collect()
}
fn run(from: &str, n: u64) -> Vec<Event> {
    (0..n)
        .map(|i| Event {
            at: at(from) + Days::new(i),
            title: "x".into(),
            task_id: None,
            minutes: 0,
            xp: 15,
            boss: false,
        })
        .collect()
}

const FRI: &str = "2027-01-01";

#[test]
fn parses_the_advertised_example() {
    let p = parse("fix login bug #api !high tomorrow", d(FRI));
    assert_eq!(p.title, "fix login bug");
    assert_eq!(p.tags, ["api"]);
    assert_eq!(p.priority, Priority::High);
    assert_eq!(p.due, Some(d("2027-01-02")));
}

#[test]
fn leaves_ordinary_wording_alone() {
    for text in
        ["close #123", "prepare tomorrow morning demo", "tomorrow", "ship it !!", "<b>émoji 🎉</b> & co", "C# notes"]
    {
        let p = parse(text, d(FRI));
        assert_eq!(p.title, text);
        assert!(p.tags.is_empty() && p.due.is_none(), "{text}");
    }
}

#[test]
fn understands_dates() {
    for (word, want) in
        [("friday", "2027-01-08"), ("Monday", "2027-01-04"), ("+3d", "2027-01-04"), ("2027-02-28", "2027-02-28")]
    {
        assert_eq!(parse(&format!("x {word}"), d(FRI)).due, Some(d(want)), "{word}");
    }
    assert_eq!(parse("x 2027-02-30", d(FRI)).due, None);
}

#[test]
fn tokens_rebuild_the_input() {
    for text in ["", "  a  #b !high   today ", "日本語 #タグ tomorrow"] {
        let joined: String = tokens(text, d(FRI)).into_iter().map(|t| t.text).collect();
        assert_eq!(joined, text);
    }
}

#[test]
fn streak_grows_and_today_does_not_break_it() {
    let s = streak(&run("2026-12-28", 4), d(FRI));
    assert_eq!((s.current, s.active_today), (4, false));
    let s = streak(&run("2026-12-28", 5), d(FRI));
    assert_eq!((s.current, s.active_today), (5, true));
}

#[test]
fn a_missed_day_without_a_freeze_resets() {
    let s = streak(&task_events(&["2026-12-29", "2026-12-30", FRI]), d(FRI));
    assert_eq!((s.current, s.best), (1, 2));
}

#[test]
fn a_freeze_covers_one_missed_day_only() {
    let week = run("2026-12-20", 7); // through Dec 26, earns one freeze
    let s = streak(&week, d("2026-12-28"));
    assert_eq!((s.current, s.freezes), (7, 0));
    assert!(s.frozen.contains(&d("2026-12-27")));
    assert_eq!(s.last_covered, Some(d("2026-12-27")));
    assert_eq!(streak(&week, d("2026-12-29")).current, 0);
}

#[test]
fn freezes_are_capped() {
    assert_eq!(streak(&run("2026-01-01", 100), d("2026-04-10")).freezes, 3);
}

#[test]
fn future_events_from_a_wrong_clock_are_ignored() {
    let s = streak(&task_events(&[FRI, "2030-01-01"]), d(FRI));
    assert_eq!((s.current, s.best), (1, 1));
}

#[test]
fn short_focus_does_not_count_but_ten_minutes_does() {
    let (_dir, mut e) = engine();
    let focus = |minutes| Command::Focus { task_id: None, minutes };
    assert_eq!(e.dispatch(focus(9), at(FRI)).unwrap().stats.streak, 0);
    let v = e.dispatch(focus(1), at(FRI)).unwrap();
    assert_eq!((v.stats.streak, v.stats.xp, v.stats.focus_today), (1, 10, 10));
}

#[test]
fn toggling_repeatedly_cannot_farm_xp() {
    let (_dir, mut e) = engine();
    let id = add(&mut e, "a !high", at(FRI));
    for want in [25, 0, 25, 0, 25] {
        assert_eq!(e.dispatch(Command::Toggle { id }, at(FRI)).unwrap().stats.xp, want);
    }
}

#[test]
fn boss_doubles_xp_once_a_day() {
    let (_dir, mut e) = engine();
    let (a, b) = (add(&mut e, "a", at(FRI)), add(&mut e, "b", at(FRI)));
    e.dispatch(Command::Boss { id: a }, at(FRI)).unwrap();
    let v = e.dispatch(Command::Toggle { id: a }, at(FRI)).unwrap();
    let r = v.reward.unwrap();
    assert_eq!((r.xp, r.boss, r.streak_up), (30, true, true));
    assert!(r.achievements.contains(&"Boss down"));
    assert!(e.dispatch(Command::Boss { id: b }, at(FRI)).is_err());
    assert!(e.dispatch(Command::Boss { id: b }, at("2027-01-02")).is_ok());
}

#[test]
fn yesterdays_boss_gives_no_bonus_today() {
    let (_dir, mut e) = engine();
    let id = add(&mut e, "a", at(FRI));
    e.dispatch(Command::Boss { id }, at(FRI)).unwrap();
    assert_eq!(e.dispatch(Command::Toggle { id }, at("2027-01-02")).unwrap().stats.xp, 15);
}

#[test]
fn deleting_keeps_history_and_restore_brings_it_back() {
    let (_dir, mut e) = engine();
    let id = add(&mut e, "a", at(FRI));
    let v = e.dispatch(Command::Toggle { id }, at(FRI)).unwrap();
    let task = v.done[0].task.clone();
    let v = e.dispatch(Command::Delete { id }, at(FRI)).unwrap();
    assert_eq!((v.done.len(), v.stats.xp, v.stats.streak), (0, 15, 1));
    let v = e.dispatch(Command::Restore { task: task.clone() }, at(FRI)).unwrap();
    assert_eq!(v.done[0].task, task);
    assert!(e.dispatch(Command::Restore { task }, at(FRI)).is_err());
}

#[test]
fn editing_round_trips() {
    let (_dir, mut e) = engine();
    let id = add(&mut e, "fix login #api #web !low 2027-03-01", at(FRI));
    let before = e.dispatch(Command::Load, at(FRI)).unwrap().tasks[0].clone();
    let after = e.dispatch(Command::Edit { id, text: before.quick.clone() }, at(FRI)).unwrap().tasks[0].clone();
    assert_eq!(before.task, after.task);
}

#[test]
fn rejects_nameless_tasks() {
    let (_dir, mut e) = engine();
    for text in ["", "   ", "#api !high"] {
        assert!(e.dispatch(Command::Add { text: text.into() }, at(FRI)).is_err());
    }
}

#[test]
fn orders_boss_then_due_then_priority() {
    let (_dir, mut e) = engine();
    add(&mut e, "later !high +5d", at(FRI));
    add(&mut e, "due !low today", at(FRI));
    add(&mut e, "urgent !high today", at(FRI));
    let boss = add(&mut e, "boss !low +9d", at(FRI));
    let v = e.dispatch(Command::Boss { id: boss }, at(FRI)).unwrap();
    let order: Vec<_> = v.tasks.iter().map(|t| t.task.title.as_str()).collect();
    assert_eq!(order, ["boss", "urgent", "due", "later"]);
}

#[test]
fn survives_restart_and_a_damaged_file() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("streakd.json");
    add(&mut Engine::open(&path).unwrap(), "keep me", at(FRI));
    let v = Engine::open(&path).unwrap().dispatch(Command::Load, at(FRI)).unwrap();
    assert_eq!(v.tasks[0].task.title, "keep me");

    std::fs::write(&path, "{\"tasks\": [").unwrap();
    let v = Engine::open(&path).unwrap().dispatch(Command::Load, at(FRI)).unwrap();
    assert!(v.tasks.is_empty());
    assert_eq!(std::fs::read_to_string(dir.path().join("streakd.json.damaged-1")).unwrap(), "{\"tasks\": [");
}

#[test]
fn a_failed_save_is_reported_and_rolled_back() {
    let dir = tempfile::tempdir().unwrap();
    let blocker = dir.path().join("file");
    std::fs::write(&blocker, "").unwrap();
    let mut e = match Engine::open(blocker.join("streakd.json")) {
        Ok(e) => e,
        Err(_) => return, // some systems refuse at open, which is also fine
    };
    assert!(e.dispatch(Command::Add { text: "a".into() }, at(FRI)).is_err());
    assert!(e.dispatch(Command::Load, at(FRI)).unwrap().tasks.is_empty());
}

#[test]
fn standup_lists_last_active_day_today_and_blockers() {
    let (_dir, mut e) = engine();
    let a = add(&mut e, "shipped auth", at(FRI));
    e.dispatch(Command::Toggle { id: a }, at(FRI)).unwrap();
    let b = add(&mut e, "waiting on keys", at(FRI));
    add(&mut e, "write docs", at(FRI));
    let v = e.dispatch(Command::Block { id: b }, at("2027-01-04")).unwrap();
    assert_eq!(v.standup, "Friday, Jan 1\n- shipped auth\n\nToday\n- write docs\n\nBlockers\n- waiting on keys");
}

#[test]
fn levels_start_where_the_last_ended() {
    assert_eq!(level_for(0), (1, 0, 100));
    assert_eq!(level_for(99).0, 1);
    assert_eq!(level_for(100), (2, 100, 300));
}

#[test]
fn widget_file_matches_the_list() {
    let (dir, mut e) = engine();
    add(&mut e, "hello", at(FRI));
    let w: serde_json::Value = serde_json::from_slice(&std::fs::read(dir.path().join("widget.json")).unwrap()).unwrap();
    assert_eq!(w["tasks"][0]["title"], "hello");
    assert_eq!(w["heat"].as_array().unwrap().len(), 140);
}

#[test]
fn data_from_before_the_tour_still_opens() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("streakd.json");
    std::fs::write(&path, r#"{"nextId":1,"tasks":[],"events":[],"settings":{"focusMinutes":50,"scene":"synth"}}"#)
        .unwrap();
    let mut e = Engine::open(&path).unwrap();
    let mut settings = e.dispatch(Command::Load, at(FRI)).unwrap().settings;
    assert_eq!((settings.focus_minutes, settings.scene.as_str(), settings.onboarded), (50, "synth", false));
    settings.onboarded = true;
    e.dispatch(Command::Settings { settings }, at(FRI)).unwrap();
    assert!(Engine::open(&path).unwrap().dispatch(Command::Load, at(FRI)).unwrap().settings.onboarded);
}
