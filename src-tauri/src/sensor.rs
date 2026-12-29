use std::{fs, io::ErrorKind};
#[derive(Clone, Debug, serde::Serialize)]
pub struct Metric {
    pub id: String,
    pub value: Option<String>,
    pub unit: String,
    pub source: String,
    pub time: u64,
    pub status: String,
    pub confidence: String,
    pub error: Option<String>,
}
pub type Rows = Vec<Metric>;
pub fn now() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs()
}
pub fn read(p: &str) -> Result<String, ErrorKind> {
    fs::read_to_string(p)
        .map(|v| v.trim().to_owned())
        .map_err(|e| e.kind())
}
pub fn files(p: &str) -> Vec<String> {
    let mut r: Vec<_> = fs::read_dir(p)
        .into_iter()
        .flatten()
        .flatten()
        .filter_map(|x| x.file_name().into_string().ok())
        .collect();
    r.sort();
    r
}
pub fn state(k: ErrorKind) -> &'static str {
    match k {
        ErrorKind::PermissionDenied => "Permission denied",
        ErrorKind::NotFound => "Unsupported",
        _ => "Unavailable",
    }
}
pub fn add(r: &mut Rows, id: &str, v: Option<String>, unit: &str, p: &str, s: &str) {
    let status = if s == "Measured" && v.is_none() {
        "Unavailable"
    } else {
        s
    };
    r.push(Metric {
        id: id.into(),
        value: v,
        unit: unit.into(),
        source: p.into(),
        time: now(),
        status: status.into(),
        confidence: match status {
            "Measured" => "Driver reported",
            "Calculated" => "Derived",
            "Estimated" => "Approximate",
            _ => "Unknown",
        }
        .into(),
        error: None,
    })
}
pub fn raw(r: &mut Rows, id: &str, p: &str) -> Option<String> {
    match read(p) {
        Ok(v) if !v.is_empty() => {
            add(r, id, Some(v.clone()), "", p, "Measured");
            Some(v)
        }
        other => {
            add(
                r,
                id,
                None,
                "",
                p,
                state(other.err().unwrap_or(ErrorKind::InvalidData)),
            );
            let m = r.last_mut().unwrap();
            m.error = match m.status.as_str() {
                "Unsupported" => None,
                "Permission denied" => Some("This account cannot read the source.".into()),
                _ => Some("The driver returned no usable reading.".into()),
            };
            None
        }
    }
}
pub fn number(r: &mut Rows, id: &str, p: &str, unit: &str, scale: f64, max: f64) -> Option<f64> {
    let v = raw(r, id, p);
    let m = r.last_mut().unwrap();
    m.unit = unit.into();
    let x = v?
        .parse::<f64>()
        .ok()
        .map(|x| x / scale)
        .filter(|x| x.is_finite() && *x >= if unit == "°C" { -60. } else { 0. } && *x <= max);
    m.value = x.map(|v| format!("{v:.4}"));
    if x.is_none() {
        m.status = "Sensor fault".into();
        m.error = Some("Invalid number or out of range".into())
    }
    x
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn limits() {
        let dir = std::env::temp_dir().join(format!("sensor-{}", std::process::id()));
        fs::create_dir(&dir).unwrap();
        let path = dir.join("reading").display().to_string();
        let mut r = vec![];
        assert_eq!(state(ErrorKind::PermissionDenied), "Permission denied");
        assert!(raw(&mut r, "a", &path).is_none());
        for (input, want) in [
            ("-1", None),
            ("NaN", None),
            ("101000000", None),
            ("12300000", Some(12.3)),
        ] {
            fs::write(&path, input).unwrap();
            assert_eq!(number(&mut r, "a", &path, "V", 1e6, 100.), want)
        }
        fs::remove_file(&path).unwrap();
        fs::remove_dir(dir).unwrap();
        assert!(raw(&mut r, "a", &path).is_none())
    }
}
