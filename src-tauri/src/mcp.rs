//! "Claude and my build" (Options): lets the Claude app read the user's build, goal and last
//! checked item. The Claude app starts this program with `--mcp` itself and talks to it through
//! its input and output (Model Context Protocol): no network port, no account, no key.
//!
//! That process only reads: it opens no window, sends nothing to the game, reads neither the
//! clipboard nor the screen, and writes no file. It tells nothing until the user ticks
//! "Let Claude read my build" in the options.

use std::fs;
use std::io::{BufRead, Write};
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use tauri::{AppHandle, Manager};

use crate::settings::{self, ClaudeSettings};

/// Same as `identifier` in tauri.conf.json: the app's folder in %APPDATA%.
const IDENTIFIER: &str = "com.lazypoe2.app";
const LAST_ITEM: &str = "last-item.json";
/// Versions of the protocol that start with "initialize", newest first. Newer clients fall back to it.
const PROTOCOLS: [&str; 4] = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];

const OFF: &str = "The player hasn't allowed this yet. In LazyPoe2: Options, \"Claude and my build\", tick \"Let Claude read my build\".";
const INSTRUCTIONS: &str = "A Path of Exile 2 player's build (imported from Path of Building), goal and last checked item. \
    Call get_build before any advice about their character, and get_last_item when they ask about an item. \
    Base the advice on these numbers and texts; the game changes often, so say when something comes from memory. \
    You can't run Path of Building: never present an estimated DPS as calculated.";

/// How to write the player's list of items: Claude can only propose one, the player pastes it.
const WANTED_FORMAT: &str = "LazyPoe2 marks the items checked in game that match this list. You can't change it: to propose one, \
    write it in a code block for the player to paste in LazyPoe2, Options, \"Claude and my build\", \"Items I'm looking for\". \
    Format: \"[Ring] 2\" starts an item (an item type or a unique's name; the number is how many of the lines below are enough, all of them without it), \
    then one modifier per line in the game's exact English text, its number being the minimum (\"20% increased Spell Damage\", \"+25% to Fire Resistance\"), \
    or \"Tag: Critical\" for any modifier with that tag.";

/// The last item checked in game, kept for Claude.
#[derive(Debug, Default, Serialize, Deserialize)]
struct LastItem {
    text: String,
    /// Seconds since 1970.
    at: u64,
}

/// What Claude may read, as it is now.
struct Shared {
    claude: ClaudeSettings,
    item: Option<LastItem>,
}

fn now() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0)
}

fn write_item(dir: &Path, text: &str) -> Result<(), String> {
    let item = serde_json::to_string(&LastItem { text: text.to_string(), at: now() }).map_err(|e| e.to_string())?;
    // Written aside then renamed: never read half written.
    let tmp = dir.join("last-item.json.tmp");
    fs::write(&tmp, item).and_then(|()| fs::rename(&tmp, dir.join(LAST_ITEM))).map_err(|e| e.to_string())
}

/// Keeps the item just copied, only while the user lets Claude read it.
pub fn remember_item(app: &AppHandle, text: &str) {
    if !settings::current(app).claude.enabled {
        return;
    }
    let Ok(dir) = app.path().app_config_dir() else { return };
    if let Err(e) = write_item(&dir, text) {
        crate::log::line(format!("[claude] the last item couldn't be kept: {e}"));
    }
}

/// The program the Claude app has to start: this one, where it is installed.
#[tauri::command]
pub fn claude_program() -> Result<String, String> {
    std::env::current_exe().map(|p| p.to_string_lossy().into_owned()).map_err(|e| e.to_string())
}

/// Started by the Claude app rather than by the user.
pub fn requested() -> bool {
    std::env::args_os().skip(1).any(|a| a == "--mcp")
}

fn load(dir: &Path) -> Shared {
    Shared {
        claude: settings::read_settings(&dir.join("settings.json")).unwrap_or_default().claude,
        item: fs::read_to_string(dir.join(LAST_ITEM)).ok().and_then(|text| serde_json::from_str(&text).ok()),
    }
}

/// Answers the Claude app, one JSON message per line, until it closes the connection.
pub fn serve() {
    let dir = PathBuf::from(std::env::var_os("APPDATA").unwrap_or_default()).join(IDENTIFIER);
    let mut out = std::io::stdout();
    for line in std::io::stdin().lock().lines() {
        let Ok(line) = line else { return };
        if line.trim().is_empty() {
            continue;
        }
        let Some(answer) = handle(&line, || load(&dir)) else { continue };
        if writeln!(out, "{answer}").and_then(|()| out.flush()).is_err() {
            return;
        }
    }
}

fn failure(id: Value, code: i32, message: &str) -> Value {
    json!({ "jsonrpc": "2.0", "id": id, "error": { "code": code, "message": message } })
}

/// The answer to a message; None for those that expect none.
fn handle(line: &str, load: impl Fn() -> Shared) -> Option<Value> {
    let Ok(message) = serde_json::from_str::<Value>(line) else {
        return Some(failure(Value::Null, -32700, "Parse error"));
    };
    let Some(method) = message.get("method").and_then(Value::as_str) else {
        return Some(failure(Value::Null, -32600, "Invalid request"));
    };
    let id = message.get("id")?.clone();
    let params = message.get("params").cloned().unwrap_or(Value::Null);
    let result = match method {
        "initialize" => initialize(&params),
        "ping" => json!({}),
        "tools/list" => json!({ "tools": tools() }),
        "tools/call" => {
            let text = match params.get("name").and_then(Value::as_str) {
                Some("get_build") => build_text(&load().claude),
                Some("get_last_item") => item_text(&load(), now()),
                _ => return Some(failure(id, -32602, "Unknown tool")),
            };
            json!({ "content": [{ "type": "text", "text": text }], "isError": false })
        }
        _ => return Some(failure(id, -32601, "Method not found")),
    };
    Some(json!({ "jsonrpc": "2.0", "id": id, "result": result }))
}

fn initialize(params: &Value) -> Value {
    let asked = params.get("protocolVersion").and_then(Value::as_str).unwrap_or_default();
    let version = PROTOCOLS.into_iter().find(|p| *p == asked).unwrap_or(PROTOCOLS[0]);
    json!({
        "protocolVersion": version,
        "capabilities": { "tools": {} },
        "serverInfo": { "name": "lazypoe2", "title": "LazyPoe2", "version": env!("CARGO_PKG_VERSION") },
        "instructions": INSTRUCTIONS,
    })
}

fn tools() -> Value {
    let tool = |name: &str, title: &str, description: &str| {
        json!({
            "name": name,
            "title": title,
            "description": description,
            "inputSchema": { "type": "object", "properties": {}, "additionalProperties": false },
            "annotations": { "readOnlyHint": true, "openWorldHint": false },
        })
    };
    json!([
        tool(
            "get_build",
            "My Path of Exile 2 build",
            "The player's Path of Exile 2 character as imported from Path of Building (calculated numbers, skills, gear, \
             passive tree), the goal they wrote, the build they aim for if they gave one, and the list of items they look for."
        ),
        tool(
            "get_last_item",
            "The last item I checked",
            "The text of the last item the player checked in Path of Exile 2 with LazyPoe2, with its modifiers and when it \
             was checked. Compare it with the same slot in get_build."
        ),
    ])
}

/// "3 minutes ago".
fn ago(at: u64, now: u64) -> String {
    let seconds = now.saturating_sub(at);
    let (n, unit) = match seconds {
        0..60 => return "less than a minute ago".into(),
        60..3600 => (seconds / 60, "minute"),
        3600..86400 => (seconds / 3600, "hour"),
        _ => (seconds / 86400, "day"),
    };
    format!("{n} {unit}{} ago", if n == 1 { "" } else { "s" })
}

fn build_text(claude: &ClaudeSettings) -> String {
    if !claude.enabled {
        return OFF.into();
    }
    let goal = claude.goal.trim();
    let mut parts = vec![if goal.is_empty() {
        "# Goal\nNot written. Ask the player what they want to improve.".to_string()
    } else {
        format!("# Goal, in the player's words\n{goal}")
    }];
    parts.push(match &claude.build {
        Some(b) => format!("# Current build (imported {})\n{}", ago(b.imported_at, now()), b.text),
        None => "# Current build\nNot imported yet: in LazyPoe2, Options, \"Claude and my build\", paste a Path of Building code.".into(),
    });
    if let Some(b) = &claude.target {
        parts.push(format!("# Build they aim for (imported {})\n{}", ago(b.imported_at, now()), b.text));
    }
    let wanted = claude.wanted.trim();
    parts.push(format!("# Items they look for\n{}\n\n{WANTED_FORMAT}", if wanted.is_empty() { "No list yet." } else { wanted }));
    parts.join("\n\n")
}

fn item_text(shared: &Shared, now: u64) -> String {
    if !shared.claude.enabled {
        return OFF.into();
    }
    match &shared.item {
        Some(item) => format!("Checked {}:\n\n{}", ago(item.at, now), item.text),
        None => "No item checked since this was turned on. In the game: hover an item and press the mod check shortcut (Alt + V unless changed).".into(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::settings::ImportedBuild;

    fn shared(enabled: bool) -> Shared {
        let build = |text: &str| Some(ImportedBuild { title: "Lich, level 73".into(), imported_at: now(), text: text.into() });
        Shared {
            claude: ClaudeSettings { enabled, goal: "More life".into(), build: build("Class: Witch (Lich)"), target: build("Class: Witch, level 95"), wanted: "[Ring] 2".into() },
            item: Some(LastItem { text: "Item Class: Gloves".into(), at: now() }),
        }
    }

    fn ask(line: &str, enabled: bool) -> Option<Value> {
        handle(line, || shared(enabled))
    }

    fn call(tool: &str, enabled: bool) -> String {
        let line = json!({ "jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": { "name": tool, "arguments": {} } }).to_string();
        ask(&line, enabled).unwrap()["result"]["content"][0]["text"].as_str().unwrap().to_string()
    }

    #[test]
    fn a_client_connects_and_lists_the_tools() {
        let hello = |version: &str| {
            let line = json!({ "jsonrpc": "2.0", "id": 0, "method": "initialize", "params": { "protocolVersion": version } }).to_string();
            ask(&line, true).unwrap()
        };
        assert_eq!(hello("2025-06-18")["result"]["protocolVersion"], "2025-06-18");
        assert_eq!(hello("1999-01-01")["result"]["protocolVersion"], "2025-11-25");
        assert_eq!(hello("2025-06-18")["id"], 0);
        assert!(ask(r#"{"jsonrpc":"2.0","method":"notifications/initialized"}"#, true).is_none());
        let list = ask(r#"{"jsonrpc":"2.0","id":"a","method":"tools/list"}"#, true).unwrap();
        assert_eq!(list["id"], "a");
        assert_eq!(list["result"]["tools"].as_array().unwrap().len(), 2);
        // One message per line: an answer never holds a line break.
        assert!(!list.to_string().contains('\n'));
    }

    #[test]
    fn errors_are_answered() {
        assert_eq!(ask("not json", true).unwrap()["error"]["code"], -32700);
        assert_eq!(ask("[]", true).unwrap()["error"]["code"], -32600);
        assert_eq!(ask(r#"{"jsonrpc":"2.0","id":1,"method":"server/discover"}"#, true).unwrap()["error"]["code"], -32601);
        assert_eq!(ask(r#"{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"other"}}"#, true).unwrap()["error"]["code"], -32602);
    }

    #[test]
    fn nothing_is_told_until_allowed() {
        for tool in ["get_build", "get_last_item"] {
            assert_eq!(call(tool, false), OFF);
        }
        let build = call("get_build", true);
        for part in ["More life", "Class: Witch (Lich)", "Class: Witch, level 95", "[Ring] 2", "Tag: Critical"] {
            assert!(build.contains(part), "{part}");
        }
        assert!(call("get_last_item", true).contains("Item Class: Gloves"));
    }

    #[test]
    fn the_item_kept_is_read_back() {
        let dir = std::env::temp_dir().join(format!("lazypoe2-mcp-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        assert!(load(&dir).item.is_none());
        assert!(!load(&dir).claude.enabled);
        write_item(&dir, "Item Class: Boots").unwrap();
        write_item(&dir, "Item Class: Rings").unwrap();
        fs::write(dir.join("settings.json"), r#"{"claude":{"enabled":true,"goal":"g"}}"#).unwrap();
        let shared = load(&dir);
        assert_eq!(shared.item.unwrap().text, "Item Class: Rings");
        assert!(shared.claude.enabled && shared.claude.build.is_none());
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn ages() {
        assert_eq!(ago(100, 130), "less than a minute ago");
        assert_eq!(ago(0, 60), "1 minute ago");
        assert_eq!(ago(0, 7200), "2 hours ago");
        assert_eq!(ago(0, 200_000), "2 days ago");
        assert_eq!(ago(50, 0), "less than a minute ago");
    }

    /// The folder read by this process is the one the app writes to.
    #[test]
    fn same_folder_as_the_app() {
        let config: Value = serde_json::from_str(include_str!("../tauri.conf.json")).unwrap();
        assert_eq!(config["identifier"], IDENTIFIER);
    }
}
