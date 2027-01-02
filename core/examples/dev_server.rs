//! Serves the real engine over HTTP so the interface can run in a plain browser
//! during development: `cargo run -p streakd-core --example dev_server`.
use std::{
    io::{BufRead, BufReader, Read, Write},
    net::TcpListener,
};
use streakd_core::{tokens, Command, Engine};

fn main() {
    let path = std::env::args().nth(1).unwrap_or_else(|| ".dev-data/streakd.json".into());
    let mut engine = Engine::open(path).expect("open data file");
    let listener = TcpListener::bind("127.0.0.1:1421").expect("bind");
    for stream in listener.incoming().flatten() {
        let mut reader = BufReader::new(stream);
        let (mut line, mut length, mut target) = (String::new(), 0, String::new());
        while reader.read_line(&mut line).unwrap_or(0) > 2 {
            if target.is_empty() {
                target = line.clone();
            }
            if let Some(v) = line.to_lowercase().strip_prefix("content-length:") {
                length = v.trim().parse().unwrap_or(0);
            }
            line.clear();
        }
        let mut body = vec![0; length];
        if reader.read_exact(&mut body).is_err() {
            continue;
        }
        let now = chrono::Local::now().naive_local();
        let result = if target.contains("/tokens") {
            Ok(serde_json::to_string(&tokens(&String::from_utf8_lossy(&body), now.date())).unwrap())
        } else if target.contains("/backup") {
            engine.backup(now)
        } else {
            serde_json::from_slice::<Command>(&body)
                .map_err(|e| e.to_string())
                .and_then(|c| engine.dispatch(c, now))
                .map(|v| serde_json::to_string(&v).unwrap())
        };
        let (status, body) = match result {
            Ok(b) => ("200 OK", b),
            Err(e) => ("400 Bad Request", e),
        };
        let _ = write!(
            reader.get_mut(),
            "HTTP/1.1 {status}\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
            body.len()
        );
    }
}
