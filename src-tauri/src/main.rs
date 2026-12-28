use powerlens::{sensor::Rows,Monitor};
use std::sync::{Mutex,atomic::{AtomicU64,Ordering}};
static LATEST:Mutex<Rows>=Mutex::new(Vec::new());
static PERIOD:AtomicU64=AtomicU64::new(10);
#[tauri::command]
fn snapshot(seconds:u64)->Result<Rows,String>{
if ![5,10,30,60].contains(&seconds){return Err("Invalid sample period".into())}
PERIOD.store(seconds,Ordering::Relaxed);
Ok(LATEST.lock().map_err(|_|"Sampler failed")?.clone())}
fn main(){
if std::env::args().nth(1).as_deref()==Some("--benchmark"){
let mut monitor=Monitor::default();let start=std::time::Instant::now();
for _ in 0..30{std::hint::black_box(monitor.sample());}
println!("30 scans in {:?}",start.elapsed());return}
tauri::Builder::default().setup(|_|{
std::thread::spawn(||{let mut m=Monitor::default();loop{let rows=m.sample();*LATEST.lock().unwrap()=rows;std::thread::sleep(std::time::Duration::from_secs(PERIOD.load(Ordering::Relaxed)))}});Ok(())
}).invoke_handler(tauri::generate_handler![snapshot]).run(tauri::generate_context!()).expect("Desktop startup failed")}
