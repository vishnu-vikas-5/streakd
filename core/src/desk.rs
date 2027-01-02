//! Things for the developer's desk, unlocked by levelling up.
use crate::model::{DeskKind, DeskView};

struct Thing {
    id: &'static str,
    name: &'static str,
    kind: DeskKind,
    level: u32,
}

const fn thing(id: &'static str, name: &'static str, kind: DeskKind, level: u32) -> Thing {
    Thing { id, name, kind, level }
}

use DeskKind::{Headphones, Hoodie, Item};
const THINGS: [Thing; 12] = [
    thing("duck", "Rubber duck", Item, 2),
    thing("sky", "Sky blue", Headphones, 2),
    thing("green", "Forest", Hoodie, 3),
    thing("lamp", "Desk lamp", Item, 4),
    thing("kitten", "Black kitten", Item, 5),
    thing("mint", "Mint", Headphones, 6),
    thing("brick", "Brick", Hoodie, 6),
    thing("trophy", "Trophy", Item, 7),
    thing("glasses", "Glasses", Item, 8),
    thing("navy", "Navy", Hoodie, 9),
    thing("robot", "Little robot", Item, 10),
    thing("gold", "Gold", Headphones, 12),
];

pub fn view(level: u32, on: &[String]) -> Vec<DeskView> {
    THINGS
        .iter()
        .map(|t| {
            let unlocked = level >= t.level;
            let on = unlocked && on.iter().any(|id| id == t.id);
            DeskView { id: t.id, name: t.name, kind: t.kind, level: t.level, unlocked, on }
        })
        .collect()
}

/// Puts a thing out, or away again. Only one hoodie and one pair of headphones fit at a time.
pub fn toggle(id: &str, level: u32, on: &mut Vec<String>) -> Result<(), String> {
    let thing = THINGS.iter().find(|t| t.id == id).ok_or("That isn't something for the desk.")?;
    if level < thing.level {
        return Err(format!("You unlock this at level {}.", thing.level));
    }
    let was_on = on.iter().any(|x| x == id);
    on.retain(|x| x != id);
    if !was_on {
        if thing.kind != Item {
            on.retain(|x| THINGS.iter().all(|t| t.id != x || t.kind != thing.kind));
        }
        on.push(id.into());
    }
    Ok(())
}

/// What the climb from one level to another unlocked. Items go straight onto the
/// desk; clothes wait until you choose them.
pub fn unlock(from: u32, to: u32, on: &mut Vec<String>) {
    for t in THINGS.iter().filter(|t| (from + 1..=to).contains(&t.level) && t.kind == Item) {
        if !on.iter().any(|x| x == t.id) {
            on.push(t.id.into());
        }
    }
}
