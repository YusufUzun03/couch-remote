//! Maç kabulü yalnız Windows'ta: burada oyun yok sayılır.
use crate::screenshot::Shot;

pub fn running() -> Vec<&'static str> {
    Vec::new()
}

pub fn elevated() -> bool {
    false
}

pub fn shot(_game: &str) -> Option<Shot> {
    None
}

pub fn accept(_game: &str, _pts: &[(f64, f64)]) -> Result<(), &'static str> {
    Err("Bu sistemde desteklenmiyor")
}
