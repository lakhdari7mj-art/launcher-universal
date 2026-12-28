//! Charge du PC. Rien n'est mesuré tant que l'interface ne le demande pas.

use serde::Serialize;
use std::collections::HashMap;
use std::path::PathBuf;
use std::time::{Duration, Instant};
use sysinfo::{Disks, Networks, ProcessRefreshKind, ProcessesToUpdate, System, UpdateKind};

/// Une charge se calcule entre deux lectures. Au-delà, la précédente est trop vieille pour servir.
const STALE: Duration = Duration::from_secs(12);
const FIRST_GAP: Duration = Duration::from_millis(250);
/// Lire l'espace d'un disque en veille peut le réveiller.
const DISKS_EVERY: Duration = Duration::from_secs(60);

#[derive(Clone, Serialize)]
pub struct Drive {
    name: String,
    total: u64,
    free: u64,
}

#[derive(Clone, Debug, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Gpu {
    name: String,
    /// En pour cent.
    load: f64,
    memory_used: u64,
    memory_total: u64,
    /// En degrés. Absente si le pilote ne la donne pas.
    temperature: Option<f64>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Sample {
    cpu: f32,
    cpu_name: String,
    threads: usize,
    memory_used: u64,
    memory_total: u64,
    gpu: Option<Gpu>,
    drives: Vec<Drive>,
    /// Octets par seconde.
    down: u64,
    up: u64,
    /// Secondes depuis le démarrage de Windows.
    uptime: u64,
}

#[derive(Default)]
pub struct Monitor {
    system: System,
    networks: Networks,
    drives: Option<(Instant, Vec<Drive>)>,
    gpu: Option<gpu::Reader>,
    read: Option<Instant>,
}

impl Monitor {
    fn refresh(&mut self) {
        self.system.refresh_cpu_usage();
        self.networks.refresh(true);
        self.gpu.get_or_insert_with(gpu::Reader::new).collect();
        self.read = Some(Instant::now());
    }

    pub fn sample(&mut self) -> Sample {
        if self.read.is_none_or(|t| t.elapsed() > STALE) {
            self.refresh();
            std::thread::sleep(FIRST_GAP);
        }
        let before = self.read.unwrap_or_else(Instant::now);
        self.refresh();
        let seconds = before.elapsed().as_secs_f64().max(0.05);
        self.system.refresh_memory();
        if self.drives.as_ref().is_none_or(|(at, _)| at.elapsed() > DISKS_EVERY) {
            self.drives = Some((Instant::now(), drives()));
        }
        // Un VPN ou une carte virtuelle compte le même trafic une seconde fois : seule la carte la plus active est montrée.
        let (down, up) = self.networks.iter().map(|(_, n)| (n.received(), n.transmitted())).max_by_key(|(d, u)| d + u).unwrap_or_default();
        Sample {
            cpu: self.system.global_cpu_usage(),
            cpu_name: self.system.cpus().first().map(|c| c.brand().trim().to_string()).unwrap_or_default(),
            threads: self.system.cpus().len(),
            memory_used: self.system.used_memory(),
            memory_total: self.system.total_memory(),
            gpu: self.gpu.as_ref().and_then(gpu::Reader::read),
            drives: self.drives.as_ref().map(|(_, d)| d.clone()).unwrap_or_default(),
            down: (down as f64 / seconds) as u64,
            up: (up as f64 / seconds) as u64,
            uptime: System::uptime(),
        }
    }
}

fn drives() -> Vec<Drive> {
    Disks::new_with_refreshed_list()
        .iter()
        .filter(|d| !d.is_removable() && d.total_space() > 0)
        .map(|d| Drive { name: crate::games::drive_of(d.mount_point()), total: d.total_space(), free: d.available_space() })
        .filter(|d| !d.name.is_empty())
        .collect()
}

#[derive(Debug, PartialEq, Serialize)]
pub struct Program {
    name: String,
    /// Part de tout le processeur, en pour cent.
    cpu: f32,
    memory: u64,
}

/// Les programmes qui prennent le plus, un seul par nom : un navigateur en ouvre des dizaines.
#[derive(Default)]
pub struct Programs {
    system: System,
    read: Option<Instant>,
    /// Le fichier de chaque programme déjà montré, pour son icône.
    files: HashMap<String, PathBuf>,
}

impl Programs {
    pub fn file(&self, name: &str) -> Option<PathBuf> {
        self.files.get(name).cloned()
    }

    pub fn list(&mut self) -> Vec<Program> {
        let what = ProcessRefreshKind::nothing().with_cpu().with_memory().with_exe(UpdateKind::OnlyIfNotSet);
        if self.read.is_none_or(|t| t.elapsed() > STALE) {
            self.system.refresh_cpu_usage();
            self.system.refresh_processes_specifics(ProcessesToUpdate::All, true, what);
            std::thread::sleep(FIRST_GAP);
        }
        self.system.refresh_processes_specifics(ProcessesToUpdate::All, true, what);
        self.read = Some(Instant::now());
        let threads = self.system.cpus().len().max(1) as f32;
        let all = self.system.processes().values().map(|p| (p.name().to_string_lossy().into_owned(), p.cpu_usage() / threads, p.memory()));
        let list = heaviest(all);
        for process in self.system.processes().values() {
            let name = process.name().to_string_lossy();
            let name = bare(&name);
            // Un même nom peut cacher un programme sans fichier lisible : le premier trouvé convient.
            if let Some(file) = process.exe().filter(|_| !self.files.contains_key(name) && list.iter().any(|p| p.name == name)) {
                self.files.insert(name.into(), file.into());
            }
        }
        list
    }
}

fn bare(name: &str) -> &str {
    name.strip_suffix(".exe").or_else(|| name.strip_suffix(".EXE")).unwrap_or(name)
}

/// Cinq pour le processeur et cinq pour la mémoire, sans doublon.
fn heaviest(all: impl Iterator<Item = (String, f32, u64)>) -> Vec<Program> {
    const SHOWN: usize = 5;
    // Le temps libre et la mémoire compressée ne sont pas des programmes.
    const SYSTEM: &[&str] = &["", "Idle", "System Idle Process", "Memory Compression", "Registry", "vmmem"];
    let mut groups: HashMap<String, (f32, u64)> = HashMap::new();
    for (name, cpu, memory) in all {
        let name = bare(&name);
        if SYSTEM.contains(&name) {
            continue;
        }
        let group = groups.entry(name.to_string()).or_default();
        group.0 += cpu;
        group.1 += memory;
    }
    let mut list: Vec<Program> = groups.into_iter().map(|(name, (cpu, memory))| Program { name, cpu, memory }).collect();
    list.sort_by(|a, b| b.memory.cmp(&a.memory).then_with(|| a.name.cmp(&b.name)));
    let mut rest = list.split_off(list.len().min(SHOWN));
    let mut by_cpu: Vec<f32> = list.iter().chain(&rest).map(|p| p.cpu).collect();
    by_cpu.sort_by(|a, b| b.total_cmp(a));
    let least = by_cpu.get(SHOWN - 1).copied().unwrap_or(0.0);
    rest.retain(|p| p.cpu > 0.0 && p.cpu >= least);
    list.append(&mut rest);
    list
}

/// Charge d'une carte : celle de son moteur le plus occupé, comme dans le Gestionnaire des tâches.
#[cfg_attr(not(windows), allow(dead_code))]
fn busiest(engines: impl Iterator<Item = (String, f64)>, card: &str) -> f64 {
    let mut totals: HashMap<String, f64> = HashMap::new();
    for (name, load) in engines {
        // « pid_4_luid_0x00000000_0x0000C8F5_phys_0_eng_3_engtype_3D » : une ligne par programme et par moteur.
        let name = name.to_lowercase();
        if let Some(at) = name.find(card) {
            *totals.entry(name[at..].to_string()).or_default() += load;
        }
    }
    totals.into_values().fold(0.0, f64::max).clamp(0.0, 100.0)
}

#[cfg(windows)]
mod gpu {
    use super::{busiest, Gpu};
    use std::ffi::c_void;
    use windows::{
        core::{w, PCWSTR},
        Wdk::Graphics::Direct3D::{
            D3DKMTCloseAdapter, D3DKMTOpenAdapterFromLuid, D3DKMTQueryAdapterInfo, D3DKMT_ADAPTER_PERFDATA, D3DKMT_CLOSEADAPTER, D3DKMT_OPENADAPTERFROMLUID,
            D3DKMT_QUERYADAPTERINFO, KMTQAITYPE_ADAPTERPERFDATA,
        },
        Win32::{
            Foundation::LUID,
            Graphics::Dxgi::{CreateDXGIFactory1, IDXGIFactory1, DXGI_ADAPTER_FLAG_SOFTWARE},
            System::Performance::{
                PdhAddEnglishCounterW, PdhCloseQuery, PdhCollectQueryData, PdhGetFormattedCounterArrayW, PdhOpenQueryW, PDH_FMT_COUNTERVALUE_ITEM_W, PDH_FMT_DOUBLE,
                PDH_HCOUNTER, PDH_HQUERY,
            },
        },
    };

    /// Compteurs de Windows, les mêmes pour toutes les marques.
    pub struct Reader {
        query: PDH_HQUERY,
        load: PDH_HCOUNTER,
        memory: PDH_HCOUNTER,
        card: Option<(String, u64, LUID)>,
    }

    // SAFETY : une requête PDH peut changer de fil tant qu'un seul s'en sert à la fois, ce que garantit `&mut`.
    unsafe impl Send for Reader {}

    impl Reader {
        pub fn new() -> Self {
            let mut reader = Reader { query: PDH_HQUERY::default(), load: PDH_HCOUNTER::default(), memory: PDH_HCOUNTER::default(), card: card() };
            if reader.card.is_some() {
                // SAFETY : les trois adresses sont valides. En cas d'échec, les compteurs restent vides et rien n'est lu.
                unsafe {
                    PdhOpenQueryW(PCWSTR::null(), 0, &mut reader.query);
                    PdhAddEnglishCounterW(reader.query, w!("\\GPU Engine(*)\\Utilization Percentage"), 0, &mut reader.load);
                    PdhAddEnglishCounterW(reader.query, w!("\\GPU Adapter Memory(*)\\Dedicated Usage"), 0, &mut reader.memory);
                }
            }
            reader
        }

        pub fn collect(&mut self) {
            if self.card.is_some() {
                // SAFETY : la requête a été ouverte dans `new`, sinon Windows refuse un identifiant vide.
                unsafe { PdhCollectQueryData(self.query) };
            }
        }

        pub fn read(&self) -> Option<Gpu> {
            let (name, total, luid) = self.card.as_ref()?;
            let tag = format!("luid_0x{:08x}_0x{:08x}", luid.HighPart, luid.LowPart);
            let used: f64 = values(self.memory)?.into_iter().filter(|(n, _)| n.to_lowercase().contains(&tag)).map(|(_, v)| v).sum();
            Some(Gpu {
                name: name.clone(),
                load: busiest(values(self.load)?.into_iter(), &tag),
                memory_used: used as u64,
                memory_total: *total,
                temperature: temperature(*luid),
            })
        }
    }

    impl Drop for Reader {
        fn drop(&mut self) {
            // SAFETY : fermée une seule fois.
            unsafe { PdhCloseQuery(self.query) };
        }
    }

    /// La carte qui a le plus de mémoire : pas la puce du processeur.
    fn card() -> Option<(String, u64, LUID)> {
        // SAFETY : chaque objet rendu par Windows est vérifié avant de servir.
        unsafe {
            let factory: IDXGIFactory1 = CreateDXGIFactory1().ok()?;
            (0..)
                .map_while(|i| factory.EnumAdapters1(i).ok())
                .filter_map(|a| a.GetDesc1().ok())
                .filter(|d| d.Flags & DXGI_ADAPTER_FLAG_SOFTWARE.0 as u32 == 0)
                .max_by_key(|d| d.DedicatedVideoMemory)
                .map(|d| (String::from_utf16_lossy(&d.Description).trim_end_matches('\0').trim().to_string(), d.DedicatedVideoMemory as u64, d.AdapterLuid))
        }
    }

    fn values(counter: PDH_HCOUNTER) -> Option<Vec<(String, f64)>> {
        const MORE_DATA: u32 = 0x8000_07D2;
        let (mut size, mut count) = (0, 0);
        // SAFETY : Windows donne d'abord la taille, puis remplit une zone de cette taille, alignée pour ses lignes.
        // Les noms pointent dans cette zone, qui vit jusqu'à la fin de la fonction.
        unsafe {
            match PdhGetFormattedCounterArrayW(counter, PDH_FMT_DOUBLE, &mut size, &mut count, None) {
                MORE_DATA => {}
                0 => return Some(Vec::new()),
                _ => return None,
            }
            let mut rows = vec![PDH_FMT_COUNTERVALUE_ITEM_W::default(); (size as usize).div_ceil(size_of::<PDH_FMT_COUNTERVALUE_ITEM_W>())];
            if PdhGetFormattedCounterArrayW(counter, PDH_FMT_DOUBLE, &mut size, &mut count, Some(rows.as_mut_ptr())) != 0 {
                return None;
            }
            let valid = rows[..count as usize].iter().filter(|r| r.FmtValue.CStatus <= 1);
            Some(valid.filter_map(|r| Some((r.szName.to_string().ok()?, r.FmtValue.Anonymous.doubleValue))).collect())
        }
    }

    /// La mesure du Gestionnaire des tâches, en dixièmes de degré.
    fn temperature(luid: LUID) -> Option<f64> {
        let mut open = D3DKMT_OPENADAPTERFROMLUID { AdapterLuid: luid, ..Default::default() };
        let mut data = D3DKMT_ADAPTER_PERFDATA::default();
        // SAFETY : la zone donnée a la taille annoncée, et la carte ouverte est refermée.
        let ok = unsafe {
            D3DKMTOpenAdapterFromLuid(&mut open).ok().ok()?;
            let mut query = D3DKMT_QUERYADAPTERINFO {
                hAdapter: open.hAdapter,
                Type: KMTQAITYPE_ADAPTERPERFDATA,
                pPrivateDriverData: &mut data as *mut _ as *mut c_void,
                PrivateDriverDataSize: size_of::<D3DKMT_ADAPTER_PERFDATA>() as u32,
            };
            let ok = D3DKMTQueryAdapterInfo(&mut query).is_ok();
            let _ = D3DKMTCloseAdapter(&D3DKMT_CLOSEADAPTER { hAdapter: open.hAdapter });
            ok
        };
        let degrees = f64::from(data.Temperature) / 10.0;
        (ok && (1.0..150.0).contains(&degrees)).then_some(degrees)
    }
}

#[cfg(not(windows))]
mod gpu {
    pub struct Reader;
    impl Reader {
        pub fn new() -> Self {
            Reader
        }
        pub fn collect(&mut self) {}
        pub fn read(&self) -> Option<super::Gpu> {
            None
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn groups_programs_by_name() {
        let row = |name: &str, cpu, memory| (name.to_string(), cpu, memory);
        let mut all = vec![row("chrome.exe", 1.0, 40), row("chrome.exe", 2.0, 60), row("System Idle Process", 90.0, 0), row("petit.exe", 50.0, 1)];
        all.extend((0..8).map(|i| row(&format!("app{i}"), 0.0, 10 + i)));
        let list = heaviest(all.into_iter());
        assert_eq!(list[0], Program { name: "chrome".into(), cpu: 3.0, memory: 100 });
        assert!(list.iter().any(|p| p.name == "petit"), "un petit programme qui charge le processeur est gardé");
        assert_eq!(list.len(), 6);
    }

    #[test]
    fn reads_the_load_of_one_card() {
        let engine = |pid: u32, card: &str, engine: u32, load| (format!("pid_{pid}_luid_0x00000000_0x{card}_phys_0_eng_{engine}_engtype_3D"), load);
        let all = vec![engine(4, "0000C8F5", 0, 30.0), engine(9, "0000C8F5", 0, 25.0), engine(9, "0000C8F5", 1, 40.0), engine(9, "0000AAAA", 0, 99.0)];
        assert_eq!(busiest(all.into_iter(), "luid_0x00000000_0x0000c8f5"), 55.0);
    }

    #[test]
    fn measures_this_pc() {
        let mut monitor = Monitor::default();
        let first = monitor.sample();
        assert!(first.memory_total > 0 && first.memory_used <= first.memory_total && first.threads > 0);
        std::thread::sleep(FIRST_GAP);
        let start = Instant::now();
        let second = monitor.sample();
        println!("mesure en {:?} : {}", start.elapsed(), serde_json::to_string(&second).unwrap());
        assert!((0.0..=100.0).contains(&second.cpu));
        let mut programs = Programs::default();
        assert!(!programs.list().is_empty());
        let start = Instant::now();
        let list = programs.list();
        println!("programmes en {:?} : {list:?}", start.elapsed());
    }
}
